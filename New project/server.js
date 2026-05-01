const http = require("http");
const https = require("https");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { URL } = require("url");
const { exec } = require("child_process");

const HOST = "0.0.0.0";
const PORT = Number(process.env.PORT) || 3000;
const AUTO_OPEN_BROWSER = process.env.AUTO_OPEN_BROWSER !== "0";
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : ROOT;
const BRIDGE_STORE_PATH = path.join(DATA_DIR, "bridge_trades.json");
const MARKET_CACHE_MS = 5000;
const MARKET_HISTORY_LIMIT = 120;

let bridgeState = {
  nextId: 1,
  events: [],
};
let bridgeStoreWritable = true;

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (_err) {
    // A hosted filesystem may be read-only; bridge events will stay in memory in that case.
  }
}

function markBridgeStoreUnavailable(err) {
  if (bridgeStoreWritable) {
    console.warn(`Bridge persistence unavailable at ${BRIDGE_STORE_PATH}: ${String(err.message || err)}`);
  }
  bridgeStoreWritable = false;
}

const marketCache = {
  XAUUSD: { at: 0, data: null, history: [] },
  BTCUSD: { at: 0, data: null, history: [] },
};

function loadBridgeState() {
  ensureDataDir();
  if (!fs.existsSync(BRIDGE_STORE_PATH)) return;
  try {
    const raw = fs.readFileSync(BRIDGE_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.events) && Number.isFinite(parsed.nextId)) {
      bridgeState = parsed;
    }
  } catch (_err) {
    bridgeState = { nextId: 1, events: [] };
  }
}

function saveBridgeState() {
  try {
    ensureDataDir();
    fs.writeFileSync(BRIDGE_STORE_PATH, JSON.stringify(bridgeState, null, 2), "utf8");
    bridgeStoreWritable = true;
  } catch (err) {
    markBridgeStoreUnavailable(err);
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

function openDashboardInBrowser() {
  if (!AUTO_OPEN_BROWSER || process.platform !== "win32") return;
  const url = `http://127.0.0.1:${PORT}`;
  exec(`start "" "${url}"`);
}

function getLanUrls() {
  const interfaces = os.networkInterfaces();
  const urls = [];

  Object.values(interfaces).forEach((entries) => {
    (entries || []).forEach((entry) => {
      if (!entry || entry.internal) return;
      if (entry.family !== "IPv4") return;
      urls.push(`http://${entry.address}:${PORT}`);
    });
  });

  return [...new Set(urls)];
}

function sendFile(res, filePath, contentType) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    res.writeHead(200, { "Content-Type": contentType });
    res.end(data);
  });
}

function clamp0to100(value) {
  return Math.max(0, Math.min(100, Number(value || 0)));
}

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stddev(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) * (v - m), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function signalFromScore(score) {
  if (score <= 20) return "Strong Sell";
  if (score <= 40) return "Sell";
  if (score <= 60) return "Neutral";
  if (score <= 80) return "Buy";
  return "Strong Buy";
}

function httpsGetJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(data));
          } catch (err) {
            reject(err);
          }
        });
      })
      .on("error", reject);
  });
}

function goldApiSymbolFromAsset(asset) {
  if (asset === "XAUUSD") return "XAU";
  if (asset === "BTCUSD") return "BTC";
  return null;
}

function getSessionBaseScore(observedAt = new Date()) {
  const hour = observedAt.getUTCHours() + observedAt.getUTCMinutes() / 60;
  if (hour < 7) return 58;
  if (hour < 12) return 74;
  if (hour < 16) return 88;
  if (hour < 21) return 70;
  return 48;
}

function buildMarketMetrics(prices, observedAt = new Date()) {
  const filtered = prices.filter((v) => Number.isFinite(v));
  if (!filtered.length) return null;

  const first = filtered[0];
  const last = filtered[filtered.length - 1];
  const changePct = filtered.length >= 2 && first ? ((last - first) / first) * 100 : 0;

  const returns = [];
  for (let i = 1; i < filtered.length; i++) {
    const prev = filtered[i - 1];
    if (!prev) continue;
    returns.push((filtered[i] - prev) / prev);
  }

  const volPct = stddev(returns) * 100;

  const trend = clamp0to100(50 + changePct * 320);
  const volatility = clamp0to100(20 + volPct * 4200);
  const sessionBase = getSessionBaseScore(observedAt);
  const session = clamp0to100(sessionBase + Math.abs(changePct) * 110 - Math.max(0, volatility - 25) * 0.15);
  const macro = clamp0to100(34 + volatility * 0.55 + Math.max(0, -changePct) * 180);

  const score = Math.round(0.38 * trend + 0.27 * session + 0.2 * (100 - volatility) + 0.15 * (100 - macro));

  return {
    lastPrice: Number(last.toFixed(2)),
    changePct: Number(changePct.toFixed(3)),
    trend: Number(trend.toFixed(1)),
    volatility: Number(volatility.toFixed(1)),
    session: Number(session.toFixed(1)),
    macro: Number(macro.toFixed(1)),
    score,
    signal: signalFromScore(score),
  };
}

function recordMarketSnapshot(asset, price, updatedAt) {
  const cached = marketCache[asset];
  if (!cached) return [];
  if (!Array.isArray(cached.history)) cached.history = [];
  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice)) return cached.history;

  const normalizedUpdatedAt = updatedAt || new Date().toISOString();
  const lastEntry = cached.history[cached.history.length - 1];
  if (!lastEntry || lastEntry.price !== numericPrice || lastEntry.updatedAt !== normalizedUpdatedAt) {
    cached.history.push({
      price: numericPrice,
      updatedAt: normalizedUpdatedAt,
    });
  }

  if (cached.history.length > MARKET_HISTORY_LIMIT) {
    cached.history = cached.history.slice(-MARKET_HISTORY_LIMIT);
  }

  return cached.history;
}

async function fetchAssetMarket(asset) {
  const now = Date.now();
  const cached = marketCache[asset];
  if (cached && cached.data && now - cached.at < MARKET_CACHE_MS) {
    return cached.data;
  }

  const goldApiSymbol = goldApiSymbolFromAsset(asset);
  if (!goldApiSymbol) throw new Error("Unsupported asset");

  const url = `https://api.gold-api.com/price/${goldApiSymbol}`;
  const payload = await httpsGetJson(url);
  const price = Number(payload?.price);
  if (!Number.isFinite(price)) throw new Error("Market price unavailable");

  const updatedAt = payload?.updatedAt || new Date().toISOString();
  const history = recordMarketSnapshot(asset, price, updatedAt);
  const metrics = buildMarketMetrics(history.map((entry) => entry.price), new Date(updatedAt));
  if (!metrics) throw new Error("Not enough market data");

  const result = {
    asset,
    source: "Gold API",
    ...metrics,
    updatedAt,
    updatedAtReadable: payload?.updatedAtReadable || null,
  };
  marketCache[asset] = {
    ...cached,
    at: now,
    data: result,
    history,
  };
  return result;
}

function averageMarketData(a, b) {
  const trend = (a.trend + b.trend) / 2;
  const volatility = (a.volatility + b.volatility) / 2;
  const session = (a.session + b.session) / 2;
  const macro = (a.macro + b.macro) / 2;
  const score = Math.round(0.35 * trend + 0.25 * session + 0.25 * (100 - volatility) + 0.15 * (100 - macro));

  return {
    asset: "BOTH",
    source: a.source || b.source || "Gold API",
    trend: Number(trend.toFixed(1)),
    volatility: Number(volatility.toFixed(1)),
    session: Number(session.toFixed(1)),
    macro: Number(macro.toFixed(1)),
    score,
    signal: signalFromScore(score),
    lastPrice: null,
    changePct: Number(((a.changePct + b.changePct) / 2).toFixed(3)),
    legs: [a, b],
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt,
  };
}

function parseNumber(value) {
  if (value === undefined || value === null) return NaN;
  const cleaned = String(value).trim().replace(/\s/g, "").replace(/,/g, "");
  return Number(cleaned);
}

function normalizeHeader(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/[^a-z0-9]+/g, " ");
}

function pickDelimiter(raw) {
  const candidates = [",", ";", "\t"];
  let best = ",";
  let bestScore = -1;
  for (const candidate of candidates) {
    const score = (raw.match(new RegExp(`\\${candidate}`, "g")) || []).length;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function parseCsv(raw) {
  const delimiter = pickDelimiter(raw);
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(delimiter).map(normalizeHeader);
  return lines.slice(1).map((line) => {
    const cols = line.split(delimiter);
    const row = {};
    headers.forEach((header, idx) => {
      row[header] = cols[idx] !== undefined ? cols[idx].trim() : "";
    });
    return row;
  });
}

function stripTags(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function parseHtmlReport(raw) {
  const tableMatches = raw.match(/<table[\s\S]*?<\/table>/gi) || [];
  const dateAliases = ["close time", "time", "date", "close date", "open time"];
  const pnlAliases = ["profit", "pnl", "pl", "net profit"];

  for (const tableHtml of tableMatches) {
    const rowMatches = tableHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const rows = rowMatches.map((rowHtml) => {
      const cellMatches = rowHtml.match(/<(th|td)[\s\S]*?<\/(th|td)>/gi) || [];
      return cellMatches.map(stripTags).filter((c) => c.length > 0);
    }).filter((row) => row.length > 0);

    if (rows.length < 2) continue;

    const headerIndex = rows.findIndex((row) => {
      const normalized = row.map(normalizeHeader);
      const hasDate = normalized.some((h) => dateAliases.includes(h));
      const hasProfit = normalized.some((h) => pnlAliases.includes(h));
      return hasDate && hasProfit;
    });

    if (headerIndex < 0) continue;

    const headers = rows[headerIndex].map(normalizeHeader);
    const dataRows = rows.slice(headerIndex + 1).filter((cells) => {
      const joined = cells.join(" ").toLowerCase();
      return !(joined.includes("total") || joined.includes("balance") || joined.includes("summary"));
    });

    return dataRows.map((cells) => {
      const row = {};
      headers.forEach((header, idx) => {
        row[header] = cells[idx] !== undefined ? cells[idx] : "";
      });
      return row;
    });
  }

  return [];
}

function getValueByAliases(row, aliases) {
  const keys = Object.keys(row);
  const foundKey = keys.find((key) => aliases.includes(key));
  return foundKey ? row[foundKey] : "";
}

function normalizeDate(rawDate) {
  const value = String(rawDate || "").trim();
  if (!value) return null;
  const direct = new Date(value);
  if (!Number.isNaN(direct.getTime())) {
    return direct.toISOString().slice(0, 10);
  }
  const ymdDotMatch = value.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/);
  if (ymdDotMatch) {
    const [, y, m, d] = ymdDotMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dotMatch = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (dotMatch) {
    const [, d, m, y] = dotMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return null;
}

function normalizeSide(rawSide) {
  const side = String(rawSide || "").toLowerCase();
  if (side.includes("buy") || side.includes("long")) return "Long";
  if (side.includes("sell") || side.includes("short")) return "Short";
  return "Long";
}

function toImportedTrade(row, defaultInvested) {
  const dateRaw = getValueByAliases(row, ["date", "close time", "time", "closed", "close date", "open time"]);
  const pnlRaw = getValueByAliases(row, ["pnl", "profit", "profit loss", "pl", "net profit"]);
  const symbolRaw = getValueByAliases(row, ["symbol", "instrument", "pair"]);
  const sideRaw = getValueByAliases(row, ["side", "type", "direction", "action"]);
  const investedRaw = getValueByAliases(row, ["invested", "amount invested", "amount", "notional", "cost", "volume"]);
  const riskRaw = getValueByAliases(row, ["risk", "risk r"]);
  const rewardRaw = getValueByAliases(row, ["reward", "reward r"]);

  const date = normalizeDate(dateRaw);
  const pnl = parseNumber(pnlRaw);
  if (!date || !Number.isFinite(pnl)) return null;

  const investedParsed = parseNumber(investedRaw);
  const riskParsed = parseNumber(riskRaw);
  const rewardParsed = parseNumber(rewardRaw);

  return {
    date,
    symbol: String(symbolRaw || "N/A").toUpperCase(),
    side: normalizeSide(sideRaw),
    invested: Number.isFinite(investedParsed) ? investedParsed : defaultInvested,
    pnl,
    risk: Number.isFinite(riskParsed) && riskParsed > 0 ? riskParsed : null,
    reward: Number.isFinite(rewardParsed) && rewardParsed >= 0 ? rewardParsed : null,
  };
}

function getLatestReportFile(reportsDir) {
  const entries = fs.readdirSync(reportsDir, { withFileTypes: true });
  const filePaths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(reportsDir, entry.name))
    .filter((filePath) => /\.(csv|txt|html|htm)$/i.test(filePath));

  if (!filePaths.length) return null;

  let latest = null;
  for (const filePath of filePaths) {
    const stat = fs.statSync(filePath);
    if (!latest || stat.mtimeMs > latest.mtimeMs) {
      latest = { filePath, mtimeMs: stat.mtimeMs };
    }
  }
  return latest;
}

function handleSyncLatest(reqUrl, res) {
  const reportsDir = reqUrl.searchParams.get("dir");
  const defaultInvested = Number(reqUrl.searchParams.get("defaultInvested") || "100");

  if (!reportsDir) {
    sendJson(res, 400, { error: "Missing dir query param" });
    return;
  }
  if (!fs.existsSync(reportsDir) || !fs.statSync(reportsDir).isDirectory()) {
    sendJson(res, 400, { error: "Report folder path is invalid" });
    return;
  }

  const latest = getLatestReportFile(reportsDir);
  if (!latest) {
    sendJson(res, 404, { error: "No report files found (.csv/.txt/.html/.htm)" });
    return;
  }

  const text = fs.readFileSync(latest.filePath, "utf8");
  const isHtml = /\.(html|htm)$/i.test(latest.filePath) || text.includes("<table");
  const rows = isHtml ? parseHtmlReport(text) : parseCsv(text);
  const trades = rows.map((row) => toImportedTrade(row, defaultInvested)).filter(Boolean);

  sendJson(res, 200, {
    sourceFile: path.basename(latest.filePath),
    sourcePath: latest.filePath,
    modifiedAt: new Date(latest.mtimeMs).toISOString(),
    parsedCount: trades.length,
    trades,
  });
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function normalizeBridgeTrade(input) {
  const date = String(input.date || "").slice(0, 10);
  const kindRaw = String(input.kind || "trade").toLowerCase().trim();
  const kind = kindRaw === "deposit" || kindRaw === "withdrawal" ? kindRaw : "trade";
  const symbol = String(input.symbol || (kind === "deposit" ? "DEPOSIT" : "N/A")).toUpperCase().trim();
  const side = String(input.side || (kind === "trade" ? "Long" : "Cash")).trim();
  const invested = Number(input.invested);
  const pnl = Number(input.pnl);
  const risk = input.risk === null || input.risk === undefined ? null : Number(input.risk);
  const reward = input.reward === null || input.reward === undefined ? null : Number(input.reward);
  const sourceId = String(input.sourceId || "").trim();

  if (!date || !isFiniteNumber(pnl) || !sourceId) return null;

  return {
    kind,
    date,
    symbol,
    side,
    invested: isFiniteNumber(invested) ? invested : 0,
    pnl,
    risk: isFiniteNumber(risk) && risk > 0 ? risk : null,
    reward: isFiniteNumber(reward) && reward >= 0 ? reward : null,
    sourceId,
  };
}

async function handleBridgeIngest(req, res) {
  try {
    const body = await readRequestBody(req);
    const parsed = JSON.parse(body || "{}");
    const trade = normalizeBridgeTrade(parsed);
    if (!trade) {
      sendJson(res, 400, { error: "Invalid trade payload" });
      return;
    }

    const exists = bridgeState.events.some((event) => event.trade.sourceId === trade.sourceId);
    if (exists) {
      sendJson(res, 200, { ok: true, duplicate: true });
      return;
    }

    const event = {
      id: bridgeState.nextId++,
      createdAt: new Date().toISOString(),
      trade,
    };
    bridgeState.events.push(event);

    if (bridgeState.events.length > 5000) {
      bridgeState.events = bridgeState.events.slice(-5000);
    }

    saveBridgeState();
    sendJson(res, 200, { ok: true, duplicate: false, eventId: event.id });
  } catch (_err) {
    sendJson(res, 400, { error: "Invalid JSON body" });
  }
}

function handleBridgePoll(reqUrl, res) {
  const after = Number(reqUrl.searchParams.get("after") || "0");
  const safeAfter = Number.isFinite(after) ? after : 0;
  const events = bridgeState.events.filter((event) => event.id > safeAfter);
  const latestEventId = bridgeState.events.length ? bridgeState.events[bridgeState.events.length - 1].id : 0;
  sendJson(res, 200, {
    latestEventId,
    events,
  });
}

function handleHealth(res) {
  sendJson(res, 200, {
    ok: true,
    uptimeSeconds: Math.round(process.uptime()),
    bridgeEvents: bridgeState.events.length,
    persistence: bridgeStoreWritable ? "enabled" : "memory-only",
  });
}

async function handleMarketSafety(reqUrl, res) {
  try {
    const assetRaw = String(reqUrl.searchParams.get("asset") || "XAUUSD").toUpperCase();
    if (assetRaw === "BOTH") {
      const [gold, btc] = await Promise.all([fetchAssetMarket("XAUUSD"), fetchAssetMarket("BTCUSD")]);
      sendJson(res, 200, averageMarketData(gold, btc));
      return;
    }

    if (assetRaw !== "XAUUSD" && assetRaw !== "BTCUSD") {
      sendJson(res, 400, { error: "asset must be XAUUSD, BTCUSD, or BOTH" });
      return;
    }

    const result = await fetchAssetMarket(assetRaw);
    sendJson(res, 200, result);
  } catch (err) {
    sendJson(res, 502, { error: "Failed to fetch live market data", detail: String(err.message || err) });
  }
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "GET" && reqUrl.pathname === "/api/sync-latest") {
    handleSyncLatest(reqUrl, res);
    return;
  }
  if (req.method === "POST" && reqUrl.pathname === "/api/bridge/ingest-trade") {
    handleBridgeIngest(req, res);
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/api/bridge/poll") {
    handleBridgePoll(reqUrl, res);
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/api/health") {
    handleHealth(res);
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/api/market/safety") {
    handleMarketSafety(reqUrl, res);
    return;
  }

  if (req.method === "GET" && (reqUrl.pathname === "/" || reqUrl.pathname === "/index.html")) {
    sendFile(res, path.join(ROOT, "index.html"), "text/html; charset=utf-8");
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/styles.css") {
    sendFile(res, path.join(ROOT, "styles.css"), "text/css; charset=utf-8");
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/app.js") {
    sendFile(res, path.join(ROOT, "app.js"), "application/javascript; charset=utf-8");
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

loadBridgeState();
server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.log(`Trade journal is already running at http://${HOST}:${PORT}`);
    openDashboardInBrowser();
    process.exit(0);
    return;
  }
  console.error("Server error:", err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Trade journal server running at http://127.0.0.1:${PORT}`);
  const lanUrls = getLanUrls();
  lanUrls.forEach((url) => console.log(`Phone/LAN access: ${url}`));
  openDashboardInBrowser();
});
