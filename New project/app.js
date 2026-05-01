const STORAGE_KEY = "tradeScaleJournalData_v1";
const AUTO_SYNC_KEY = "tradeScaleJournalAutoSync_v1";
const SETTINGS_KEY = "tradeScaleJournalSettings_v1";

const state = {
  trades: [],
  autoTimer: null,
  marketMeterTimer: null,
  activePage: "dashboard",
  micStream: null,
  micAudioContext: null,
  micAnalyser: null,
  micLevelTimer: null,
  autoConfig: {
    reportsDir: "",
    pollSeconds: 60,
    lastSourceStamp: "",
    lastBridgeEventId: 0,
  },
  settings: {
    theme: "system",
    timezone: "system",
    timeFormat: "12",
    defaultTradeDate: "",
    preferredMicId: "",
    micPermission: "unknown",
  },
};

const els = {
  pageButtons: Array.from(document.querySelectorAll("[data-page-btn]")),
  pages: Array.from(document.querySelectorAll("[data-page]")),
  saveStatus: document.getElementById("save-status"),
  heroWeekPnl: document.getElementById("hero-week-pnl"),
  heroWeekCount: document.getElementById("hero-week-count"),
  heroWinRate: document.getElementById("hero-win-rate"),
  heroTotalTrades: document.getElementById("hero-total-trades"),
  form: document.getElementById("trade-form"),
  useLastTrade: document.getElementById("use-last-trade"),
  symbolChips: Array.from(document.querySelectorAll("[data-symbol-chip]")),
  sideChips: Array.from(document.querySelectorAll("[data-side-chip]")),
  tradeHelper: document.getElementById("trade-helper"),
  syncForm: document.getElementById("sync-form"),
  statementFile: document.getElementById("statement-file"),
  defaultInvested: document.getElementById("default-invested"),
  syncStatus: document.getElementById("sync-status"),
  autoSyncHelp: document.getElementById("auto-sync-help"),
  bridgeEndpoint: document.getElementById("bridge-endpoint"),
  deploymentModeNote: document.getElementById("deployment-mode-note"),
  autoSyncForm: document.getElementById("auto-sync-form"),
  reportsDir: document.getElementById("reports-dir"),
  pollSeconds: document.getElementById("poll-seconds"),
  autoStatus: document.getElementById("auto-status"),
  stopAutoSync: document.getElementById("stop-auto-sync"),
  weekStart: document.getElementById("week-start"),
  journalBody: document.getElementById("journal-body"),
  journalFilter: document.getElementById("journal-filter"),
  journalEmpty: document.getElementById("journal-empty"),
  performanceChart: document.getElementById("performance-chart"),
  statInvested: document.getElementById("stat-invested"),
  statDeposits: document.getElementById("stat-deposits"),
  statMade: document.getElementById("stat-made"),
  statPnl: document.getElementById("stat-pnl"),
  statRr: document.getElementById("stat-rr"),
  scaleAlert: document.getElementById("scale-alert"),
  clearData: document.getElementById("clear-data"),
  calculatorForm: document.getElementById("calculator-form"),
  calcBalance: document.getElementById("calc-balance"),
  calcRiskPercent: document.getElementById("calc-risk-percent"),
  calcEntry: document.getElementById("calc-entry"),
  calcStop: document.getElementById("calc-stop"),
  calcTarget: document.getElementById("calc-target"),
  calcRiskAmount: document.getElementById("calc-risk-amount"),
  calcPositionSize: document.getElementById("calc-position-size"),
  calcRr: document.getElementById("calc-rr"),
  meterForm: document.getElementById("meter-form"),
  meterAsset: document.getElementById("meter-asset"),
  meterTrend: document.getElementById("meter-trend"),
  meterVolatility: document.getElementById("meter-volatility"),
  meterSession: document.getElementById("meter-session"),
  meterMacro: document.getElementById("meter-macro"),
  meterProgressArc: document.getElementById("meter-progress-arc"),
  meterNeedle: document.getElementById("meter-needle"),
  meterScore: document.getElementById("meter-score"),
  meterSignal: document.getElementById("meter-signal"),
  meterMarketStatus: document.getElementById("meter-market-status"),
  internetStatus: document.getElementById("internet-status"),
  meterSessionLabel: document.getElementById("meter-session-label"),
  assistantMic: document.getElementById("assistant-mic"),
  assistantStop: document.getElementById("assistant-stop"),
  assistantQuestion: document.getElementById("assistant-question"),
  assistantAsk: document.getElementById("assistant-ask"),
  assistantUserText: document.getElementById("assistant-user-text"),
  assistantReplyText: document.getElementById("assistant-reply-text"),
  grantMicAccess: document.getElementById("grant-mic-access"),
  refreshMics: document.getElementById("refresh-mics"),
  microphoneSelect: document.getElementById("microphone-select"),
  micLevelBar: document.getElementById("mic-level-bar"),
  micStatus: document.getElementById("mic-status"),
  themeSelect: document.getElementById("theme-select"),
  themeStatus: document.getElementById("theme-status"),
  timezoneSelect: document.getElementById("timezone-select"),
  timeFormatSelect: document.getElementById("time-format-select"),
  defaultTradeDate: document.getElementById("default-trade-date"),
  datetimePreview: document.getElementById("datetime-preview"),
};

let statusTimer = null;

function toCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

function startOfWeek(date) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function formatDateInput(date) {
  return date.toISOString().slice(0, 10);
}

function parseNumber(value) {
  if (value === undefined || value === null) return NaN;
  const cleaned = String(value).trim().replace(/\s/g, "").replace(/,/g, "");
  return Number(cleaned);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.trades));
}

function setSaveStatus(text, tone = "neutral") {
  if (!els.saveStatus) return;
  els.saveStatus.textContent = text;
  els.saveStatus.className = `status-pill ${tone}`;
  if (statusTimer) clearTimeout(statusTimer);
  if (tone !== "neutral") {
    statusTimer = setTimeout(() => {
      els.saveStatus.textContent = "Ready";
      els.saveStatus.className = "status-pill";
    }, 2800);
  }
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  state.trades = raw ? JSON.parse(raw) : [];
}

function saveAutoConfig() {
  localStorage.setItem(AUTO_SYNC_KEY, JSON.stringify(state.autoConfig));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
}

function loadAutoConfig() {
  const raw = localStorage.getItem(AUTO_SYNC_KEY);
  if (!raw) return;
  const parsed = JSON.parse(raw);
  state.autoConfig = {
    reportsDir: parsed.reportsDir || "",
    pollSeconds: Number(parsed.pollSeconds) || 60,
    lastSourceStamp: parsed.lastSourceStamp || "",
    lastBridgeEventId: Number(parsed.lastBridgeEventId) || 0,
  };
}

function loadSettings() {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    state.settings = {
      ...state.settings,
      theme: parsed.theme || "system",
      timezone: parsed.timezone || "system",
      timeFormat: parsed.timeFormat || "12",
      defaultTradeDate: parsed.defaultTradeDate || "",
      preferredMicId: parsed.preferredMicId || "",
      micPermission: parsed.micPermission || "unknown",
    };
  } catch (_err) {
    // Keep defaults if settings are corrupted.
  }
}

function getResolvedTimeZone() {
  if (state.settings.timezone && state.settings.timezone !== "system") return state.settings.timezone;
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function hasInternetConnection() {
  return navigator.onLine !== false;
}

function normalizeBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function isLikelyLocalHostname(hostname = window.location.hostname) {
  if (!hostname) return true;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") return true;
  if (/^10\./.test(hostname) || /^192\.168\./.test(hostname)) return true;

  const private172 = hostname.match(/^172\.(\d{1,2})\./);
  if (private172) {
    const secondOctet = Number(private172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }

  return false;
}

function isLikelyLocalRuntime() {
  if (window.location.protocol === "file:") return true;
  return isLikelyLocalHostname(window.location.hostname);
}

function canUseReportFolderFallback() {
  return isLikelyLocalRuntime();
}

function getApiBaseUrl() {
  const configuredBaseUrl = normalizeBaseUrl(
    window.__TRADE_JOURNAL_API_BASE_URL || document.documentElement.dataset.apiBaseUrl || ""
  );
  if (configuredBaseUrl) return configuredBaseUrl;

  const { protocol, origin } = window.location;
  if ((protocol === "http:" || protocol === "https:") && origin && origin !== "null") {
    return normalizeBaseUrl(origin);
  }

  return "http://127.0.0.1:3000";
}

function buildApiUrl(pathname) {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${getApiBaseUrl()}${normalized}`;
}

function apiFetch(pathname, options) {
  return fetch(buildApiUrl(pathname), options);
}

function getBridgeIngestUrl() {
  return buildApiUrl("/api/bridge/ingest-trade");
}

function renderRuntimeModeNotice() {
  const bridgeUrl = getBridgeIngestUrl();
  if (els.bridgeEndpoint) {
    els.bridgeEndpoint.textContent = bridgeUrl;
  }

  if (!els.deploymentModeNote) return;

  if (canUseReportFolderFallback()) {
    els.deploymentModeNote.textContent =
      "Local mode: report-folder fallback can read files from this PC while the server is running here.";
    els.deploymentModeNote.className = "muted small";
  } else {
    els.deploymentModeNote.textContent =
      "Cloud mode: report-folder fallback is disabled because a hosted server cannot read files from your PC. Use the live MT5 bridge URL above or import statement files manually.";
    els.deploymentModeNote.className = "small warn-text";
  }

  if (els.reportsDir) {
    els.reportsDir.disabled = !canUseReportFolderFallback();
    els.reportsDir.placeholder = canUseReportFolderFallback()
      ? "C:\\Users\\HP\\Downloads"
      : "Unavailable when hosted online";
  }
}

function getDateFormatterOptions() {
  return {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: state.settings.timeFormat !== "24",
    timeZone: getResolvedTimeZone(),
  };
}

function getDefaultTradeDate() {
  return state.settings.defaultTradeDate || formatDateInput(new Date());
}

function applyTheme() {
  const resolved =
    state.settings.theme === "system"
      ? (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : state.settings.theme;
  document.documentElement.dataset.theme = resolved;
  els.themeStatus.textContent =
    state.settings.theme === "system"
      ? `Theme follows system. Active theme: ${resolved}.`
      : `Theme set to ${resolved}.`;
}

function renderDateTimePreview() {
  const now = new Date();
  els.datetimePreview.textContent = `Preview: ${now.toLocaleString("en-US", getDateFormatterOptions())}`;
}

function renderSettings() {
  els.themeSelect.value = state.settings.theme;
  els.timezoneSelect.value = state.settings.timezone;
  els.timeFormatSelect.value = state.settings.timeFormat;
  els.defaultTradeDate.value = state.settings.defaultTradeDate;
  applyTheme();
  renderDateTimePreview();
  updateMicStatus();
}

function switchPage(pageName) {
  state.activePage = pageName;
  els.pages.forEach((page) => {
    const isActive = page.dataset.page === pageName;
    page.classList.toggle("hidden", !isActive);
  });
  els.pageButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.pageBtn === pageName);
  });
  if (pageName === "analytics") {
    renderPerformanceChart();
  }
  if (pageName === "settings") {
    renderSettings();
  }
}

function getWeekRange(weekStartValue) {
  const start = new Date(weekStartValue);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

function getTradesForWeek(weekStartValue) {
  const { start, end } = getWeekRange(weekStartValue);
  return state.trades.filter((trade) => {
    const tradeDate = new Date(trade.date);
    return tradeDate >= start && tradeDate < end;
  });
}

function calculateWeeklyStats(weekStartValue) {
  const weekTrades = getTradesForWeek(weekStartValue);

  let invested = 0;
  let deposits = 0;
  let made = 0;
  let pnl = 0;
  let rrSum = 0;
  let rrCount = 0;
  let tradeCount = 0;

  weekTrades.forEach((trade) => {
    if (trade.kind === "deposit") {
      if (trade.pnl > 0) deposits += trade.pnl;
      return;
    }
    if (trade.kind === "withdrawal") return;

    invested += trade.invested;
    pnl += trade.pnl;
    tradeCount += 1;
    if (trade.pnl > 0) made += trade.pnl;

    const hasRr = Number.isFinite(trade.risk) && Number.isFinite(trade.reward) && trade.risk > 0;
    if (hasRr) {
      rrSum += trade.reward / trade.risk;
      rrCount += 1;
    }
  });

  return {
    invested,
    deposits,
    made,
    pnl,
    avgRr: rrCount ? rrSum / rrCount : 0,
    count: tradeCount,
  };
}

function getWinRate(trades) {
  const tradeOnly = trades.filter((trade) => (trade.kind || "trade") === "trade");
  if (!tradeOnly.length) return 0;
  const wins = tradeOnly.filter((trade) => Number(trade.pnl) > 0).length;
  return (wins / tradeOnly.length) * 100;
}

function formatClockTime(date = new Date()) {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: state.settings.timeFormat !== "24",
    timeZone: getResolvedTimeZone(),
  });
}

function getSessionInfo(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: getResolvedTimeZone(),
  });
  const parts = formatter.formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value || "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value || "0");
  const decimalHour = hour + minute / 60;

  if (decimalHour >= 0 && decimalHour < 7) {
    return { name: "Asian Session", summary: "Usually slower and range-heavy for many pairs." };
  }
  if (decimalHour >= 7 && decimalHour < 12) {
    return { name: "London Session", summary: "Usually active with stronger momentum and cleaner moves." };
  }
  if (decimalHour >= 12 && decimalHour < 16) {
    return { name: "London / New York Overlap", summary: "Usually the highest liquidity and strongest movement." };
  }
  if (decimalHour >= 16 && decimalHour < 21) {
    return { name: "New York Session", summary: "Often active early, then slows later in the session." };
  }
  return { name: "After Hours", summary: "Liquidity is often lighter outside the main sessions." };
}

function renderSessionLabel() {
  const session = getSessionInfo();
  if (els.meterSessionLabel) {
    els.meterSessionLabel.textContent = `Trading session: ${session.name}. ${session.summary}`;
  }
}

function updateInternetStatus() {
  const online = hasInternetConnection();
  if (els.internetStatus) {
    els.internetStatus.textContent = online
      ? "Internet status: online. Live market mode is available."
      : "Internet status: offline. Live market mode is paused and the meter stays manual.";
    els.internetStatus.className = online ? "small pos" : "small warn-text";
  }
}

function normalizeHeader(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, " ");
}

function pickDelimiter(raw) {
  const candidates = [",", ";", "\t"];
  let best = ",";
  let bestScore = -1;
  candidates.forEach((candidate) => {
    const score = (raw.match(new RegExp(`\\${candidate}`, "g")) || []).length;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  });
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

function normalizeTableRows(table) {
  return Array.from(table.querySelectorAll("tr")).map((tr) =>
    Array.from(tr.querySelectorAll("th,td")).map((cell) => cell.textContent.trim())
  );
}

function parseHtmlReport(raw) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, "text/html");
  const tables = Array.from(doc.querySelectorAll("table"));
  if (!tables.length) return [];

  const dateAliases = ["close time", "time", "date", "close date", "open time"];
  const pnlAliases = ["profit", "pnl", "pl", "net profit"];

  for (const table of tables) {
    const rows = normalizeTableRows(table).filter((row) => row.some(Boolean));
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
  if (!Number.isNaN(direct.getTime())) return formatDateInput(direct);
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
  const dateRaw = getValueByAliases(row, ["date", "close time", "time", "closed", "close date"]);
  const pnlRaw = getValueByAliases(row, ["pnl", "profit", "profit loss", "pl", "net profit"]);
  const symbolRaw = getValueByAliases(row, ["symbol", "instrument", "pair"]);
  const sideRaw = getValueByAliases(row, ["side", "type", "direction", "action"]);
  const investedRaw = getValueByAliases(row, ["invested", "amount invested", "amount", "notional", "cost"]);
  const riskRaw = getValueByAliases(row, ["risk", "risk r"]);
  const rewardRaw = getValueByAliases(row, ["reward", "reward r"]);

  const date = normalizeDate(dateRaw);
  const pnl = parseNumber(pnlRaw);
  if (!date || !Number.isFinite(pnl)) return null;

  const investedParsed = parseNumber(investedRaw);
  const riskParsed = parseNumber(riskRaw);
  const rewardParsed = parseNumber(rewardRaw);

  return {
    id: crypto.randomUUID(),
    kind: "trade",
    date,
    symbol: String(symbolRaw || "N/A").toUpperCase(),
    side: normalizeSide(sideRaw),
    invested: Number.isFinite(investedParsed) ? investedParsed : defaultInvested,
    pnl,
    risk: Number.isFinite(riskParsed) && riskParsed > 0 ? riskParsed : null,
    reward: Number.isFinite(rewardParsed) && rewardParsed > 0 ? rewardParsed : null,
  };
}

function tradeKey(trade) {
  return `${trade.kind || "trade"}|${trade.date}|${trade.symbol}|${trade.side}|${trade.pnl.toFixed(2)}`;
}

function mergeImportedTrades(imported) {
  const existingKeys = new Set(state.trades.map(tradeKey));
  let added = 0;
  imported.forEach((trade) => {
    const key = tradeKey(trade);
    if (existingKeys.has(key)) return;
    existingKeys.add(key);
    state.trades.push(trade);
    added += 1;
  });
  if (added) {
    saveState();
    renderAll();
  }
  return added;
}

async function onSyncSubmit(event) {
  event.preventDefault();
  const file = els.statementFile.files[0];
  if (!file) return;

  const defaultInvested = Number(els.defaultInvested.value || 0);
  const text = await file.text();
  const lowerName = file.name.toLowerCase();
  const isHtml = lowerName.endsWith(".html") || lowerName.endsWith(".htm") || text.includes("<table");
  const rows = isHtml ? parseHtmlReport(text) : parseCsv(text);
  const imported = rows.map((row) => toImportedTrade(row, defaultInvested)).filter(Boolean);

  if (!imported.length) {
    els.syncStatus.textContent = "No valid rows found. Report needs date/close-time and profit/pnl columns.";
    setSaveStatus("Import found no rows", "warn");
    return;
  }

  const added = mergeImportedTrades(imported);
  els.syncStatus.textContent = `Imported ${added} trades (${imported.length} parsed).`;
  setSaveStatus(`Imported ${added} trades`, "ok");
  els.syncForm.reset();
  els.defaultInvested.value = String(defaultInvested || 100);
}

async function runAutoSyncTick() {
  try {
    const bridgeResp = await apiFetch(`/api/bridge/poll?after=${state.autoConfig.lastBridgeEventId}`);
    if (bridgeResp.ok) {
      const bridgeData = await bridgeResp.json();
      const bridgeEvents = Array.isArray(bridgeData.events) ? bridgeData.events : [];
      if (bridgeEvents.length) {
        const imported = bridgeEvents.map((eventObj) => ({
          id: crypto.randomUUID(),
          kind: eventObj.trade.kind || "trade",
          date: eventObj.trade.date,
          symbol: String(eventObj.trade.symbol || "N/A").toUpperCase(),
          side: eventObj.trade.side || "Long",
          invested: Number(eventObj.trade.invested) || 0,
          pnl: Number(eventObj.trade.pnl) || 0,
          risk: Number.isFinite(eventObj.trade.risk) ? eventObj.trade.risk : null,
          reward: Number.isFinite(eventObj.trade.reward) ? eventObj.trade.reward : null,
        }));
        const added = mergeImportedTrades(imported);
        state.autoConfig.lastBridgeEventId = Number(bridgeData.latestEventId) || state.autoConfig.lastBridgeEventId;
        saveAutoConfig();
        els.autoStatus.textContent = `Live sync: ${added} new items from MT5 bridge (${bridgeEvents.length} events).`;
        return;
      }
      if (Number.isFinite(Number(bridgeData.latestEventId))) {
        state.autoConfig.lastBridgeEventId = Number(bridgeData.latestEventId);
        saveAutoConfig();
      }
    }

    if (!canUseReportFolderFallback()) {
      els.autoStatus.textContent = `Checked ${new Date().toLocaleTimeString()}: waiting for MT5 bridge events at ${getBridgeIngestUrl()}.`;
      return;
    }

    const dir = state.autoConfig.reportsDir.trim();
    if (!dir) {
      els.autoStatus.textContent = `Checked ${new Date().toLocaleTimeString()}: no live events and no report folder set.`;
      return;
    }

    const params = new URLSearchParams({
      dir,
      defaultInvested: String(Number(els.defaultInvested.value || 0)),
    });
    const response = await apiFetch(`/api/sync-latest?${params.toString()}`);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      els.autoStatus.textContent = `Auto sync error: ${data.error || "unable to read report folder"}.`;
      return;
    }

    const data = await response.json();
    const sourceStamp = `${data.sourceFile}|${data.modifiedAt}`;
    if (sourceStamp === state.autoConfig.lastSourceStamp) {
      els.autoStatus.textContent = `Checked ${new Date().toLocaleTimeString()}: no new report yet.`;
      return;
    }

    const imported = (data.trades || []).map((trade) => ({
      id: crypto.randomUUID(),
      kind: trade.kind || "trade",
      date: trade.date,
      symbol: String(trade.symbol || "N/A").toUpperCase(),
      side: trade.side || "Long",
      invested: Number(trade.invested) || 0,
      pnl: Number(trade.pnl) || 0,
      risk: Number.isFinite(trade.risk) ? trade.risk : null,
      reward: Number.isFinite(trade.reward) ? trade.reward : null,
    }));
    const added = mergeImportedTrades(imported);

    state.autoConfig.lastSourceStamp = sourceStamp;
    saveAutoConfig();
    els.autoStatus.textContent = `Auto sync: ${added} new items from ${data.sourceFile} (${data.parsedCount} parsed).`;
  } catch (_err) {
    els.autoStatus.textContent = "Auto sync error: API server not reachable. Start it locally or use your deployed site URL.";
  }
}

function stopAutoSync() {
  if (state.autoTimer) {
    clearInterval(state.autoTimer);
    state.autoTimer = null;
  }
  els.autoStatus.textContent = "Auto sync is off.";
  setSaveStatus("Auto sync stopped", "neutral");
}

function startAutoSync() {
  const pollSeconds = Math.max(15, Number(els.pollSeconds.value || 60));
  state.autoConfig.reportsDir = canUseReportFolderFallback() ? els.reportsDir.value.trim() : "";
  state.autoConfig.pollSeconds = pollSeconds;
  saveAutoConfig();

  if (state.autoTimer) clearInterval(state.autoTimer);
  state.autoTimer = setInterval(runAutoSyncTick, pollSeconds * 1000);
  els.autoStatus.textContent = `Auto sync active: checking every ${pollSeconds}s.`;
  setSaveStatus("Auto sync started", "ok");
  runAutoSyncTick();
}

function onAutoSyncSubmit(event) {
  event.preventDefault();
  startAutoSync();
}

function getScaleUpSignal(activeWeekStart) {
  const thisWeek = calculateWeeklyStats(activeWeekStart);
  const previousWeekStart = new Date(activeWeekStart);
  previousWeekStart.setDate(previousWeekStart.getDate() - 7);
  const prevWeek = calculateWeeklyStats(formatDateInput(previousWeekStart));

  const rules = { minTrades: 5, minAvgRr: 1.8, minWeeklyProfit: 100 };
  const passCurrent =
    thisWeek.count >= rules.minTrades &&
    thisWeek.avgRr >= rules.minAvgRr &&
    thisWeek.pnl >= rules.minWeeklyProfit;
  const passPrevious =
    prevWeek.count >= rules.minTrades &&
    prevWeek.avgRr >= rules.minAvgRr &&
    prevWeek.pnl >= rules.minWeeklyProfit;

  if (passCurrent && passPrevious) {
    return {
      level: "ok",
      text: "Scale-up signal: READY. Two strong weeks in a row. Increase risk slowly (10-20%).",
    };
  }

  return {
    level: "warn",
    text: "Scale-up signal: NOT YET. Need 2 back-to-back weeks with 5+ trades, avg R:R >= 1.8, and >= $100 P/L.",
  };
}

function renderStats() {
  const weekStartValue = els.weekStart.value;
  const stats = calculateWeeklyStats(weekStartValue);
  els.statInvested.textContent = toCurrency(stats.invested);
  els.statDeposits.textContent = toCurrency(stats.deposits);
  els.statMade.textContent = toCurrency(stats.made);
  els.statPnl.textContent = toCurrency(stats.pnl);
  els.statPnl.className = stats.pnl < 0 ? "neg" : "pos";
  els.statRr.textContent = stats.avgRr.toFixed(2);

  const signal = getScaleUpSignal(weekStartValue);
  els.scaleAlert.className = `alert ${signal.level}`;
  els.scaleAlert.textContent = signal.text;

  const weekTrades = getTradesForWeek(weekStartValue).filter((trade) => (trade.kind || "trade") === "trade");
  els.heroWeekPnl.textContent = toCurrency(stats.pnl);
  els.heroWeekPnl.className = stats.pnl < 0 ? "neg" : "pos";
  els.heroWeekCount.textContent = String(stats.count);
  els.heroWinRate.textContent = `${Math.round(getWinRate(weekTrades))}%`;
  els.heroTotalTrades.textContent = String(countTrades("trade"));
}

function removeTrade(id) {
  state.trades = state.trades.filter((trade) => trade.id !== id);
  saveState();
  renderAll();
}

function getFilteredTrades() {
  const filter = els.journalFilter?.value || "all";
  const sorted = [...state.trades].sort((a, b) => new Date(b.date) - new Date(a.date));
  if (filter === "wins") return sorted.filter((trade) => Number(trade.pnl) > 0);
  if (filter === "losses") return sorted.filter((trade) => Number(trade.pnl) < 0);
  if (filter === "this-week") {
    const { start, end } = getWeekRange(els.weekStart.value);
    return sorted.filter((trade) => {
      const tradeDate = new Date(trade.date);
      return tradeDate >= start && tradeDate < end;
    });
  }
  return sorted;
}

function renderJournal() {
  const sorted = getFilteredTrades();
  els.journalBody.innerHTML = "";
  els.journalEmpty.classList.toggle("hidden", sorted.length > 0);

  sorted.forEach((trade) => {
    const row = document.createElement("tr");
    const kind = trade.kind || "trade";
    const rr =
      kind === "trade" && Number.isFinite(trade.risk) && Number.isFinite(trade.reward) && trade.risk > 0
        ? trade.reward / trade.risk
        : null;
    const typeLabel = kind === "deposit" ? "Deposit" : kind === "withdrawal" ? "Withdrawal" : "Trade";
    const pnlClass = trade.pnl < 0 ? "neg" : "pos";

    row.innerHTML = `
      <td>${trade.date}</td>
      <td>${trade.symbol}</td>
      <td>${trade.side}</td>
      <td>${toCurrency(trade.invested)}</td>
      <td class="${pnlClass}">${toCurrency(trade.pnl)}</td>
      <td>${rr === null ? "-" : rr.toFixed(2)}</td>
      <td>${typeLabel}</td>
      <td><button type="button" data-id="${trade.id}">Delete</button></td>
    `;
    els.journalBody.appendChild(row);
  });
}

function getDailyPerformanceSeries() {
  const map = new Map();
  state.trades.forEach((trade) => {
    if ((trade.kind || "trade") !== "trade") return;
    const key = trade.date;
    map.set(key, (map.get(key) || 0) + Number(trade.pnl || 0));
  });
  return [...map.entries()]
    .map(([date, pnl]) => ({ date, pnl }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function renderPerformanceChart() {
  const canvas = els.performanceChart;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const width = Math.floor(rect.width);
  const height = Math.floor(rect.height);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const points = getDailyPerformanceSeries();
  const pad = { top: 18, right: 16, bottom: 30, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  ctx.strokeStyle = "#dbe4f0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, pad.top + plotH);
  ctx.lineTo(pad.left + plotW, pad.top + plotH);
  ctx.stroke();

  if (!points.length) {
    ctx.fillStyle = "#64748b";
    ctx.font = "14px Space Grotesk, sans-serif";
    ctx.fillText("No trade performance data yet.", pad.left + 8, pad.top + plotH / 2);
    return;
  }

  let minY = Math.min(...points.map((p) => p.pnl));
  let maxY = Math.max(...points.map((p) => p.pnl));
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  const yRange = maxY - minY;
  const xAt = (i) => (points.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (points.length - 1)) * plotW);
  const yAt = (v) => pad.top + ((maxY - v) / yRange) * plotH;

  const zeroY = yAt(0);
  if (zeroY >= pad.top && zeroY <= pad.top + plotH) {
    ctx.strokeStyle = "#cbd5e1";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(pad.left + plotW, zeroY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = "#0f766e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((point, i) => {
    const x = xAt(i);
    const y = yAt(point.pnl);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  points.forEach((point, i) => {
    const x = xAt(i);
    const y = yAt(point.pnl);
    ctx.fillStyle = point.pnl >= 0 ? "#166534" : "#b91c1c";
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  const first = points[0].date;
  const last = points[points.length - 1].date;
  ctx.fillStyle = "#475569";
  ctx.font = "12px Space Grotesk, sans-serif";
  ctx.fillText(first, pad.left, height - 8);
  const lastWidth = ctx.measureText(last).width;
  ctx.fillText(last, pad.left + plotW - lastWidth, height - 8);

  ctx.fillStyle = "#334155";
  ctx.fillText(toCurrency(maxY), 6, pad.top + 4);
  ctx.fillText(toCurrency(minY), 6, pad.top + plotH);
}

function updateCalculator() {
  const balance = Number(els.calcBalance.value || 0);
  const riskPercent = Number(els.calcRiskPercent.value || 0);
  const entry = Number(els.calcEntry.value || 0);
  const stop = Number(els.calcStop.value || 0);
  const target = Number(els.calcTarget.value || 0);

  const riskAmount = balance * (riskPercent / 100);
  const perUnitRisk = Math.abs(entry - stop);
  const perUnitReward = Math.abs(target - entry);
  const positionSize = perUnitRisk > 0 ? riskAmount / perUnitRisk : 0;
  const rr = perUnitRisk > 0 ? perUnitReward / perUnitRisk : 0;

  els.calcRiskAmount.textContent = toCurrency(riskAmount);
  els.calcPositionSize.textContent = Number.isFinite(positionSize) ? positionSize.toFixed(4) : "0";
  els.calcRr.textContent = Number.isFinite(rr) ? rr.toFixed(2) : "0.00";
}

function onCalculatorSubmit(event) {
  event.preventDefault();
  updateCalculator();
}

function clamp0to100(value) {
  return Math.max(0, Math.min(100, Number(value || 0)));
}

function formatSignedPercent(value) {
  const number = Number(value || 0);
  const sign = number > 0 ? "+" : "";
  return `${sign}${number.toFixed(3)}%`;
}

function updateSafetyMeter(override = null) {
  const asset = override?.asset || els.meterAsset.value;
  const values = override
    ? {
        trend: clamp0to100(override.trend),
        volatility: clamp0to100(override.volatility),
        session: clamp0to100(override.session),
        macro: clamp0to100(override.macro),
      }
    : {
        trend: clamp0to100(els.meterTrend.value),
        volatility: clamp0to100(els.meterVolatility.value),
        session: clamp0to100(els.meterSession.value),
        macro: clamp0to100(els.meterMacro.value),
      };
  const { trend, volatility, session, macro } = values;

  const safetyScore =
    typeof override?.score === "number"
      ? Math.round(override.score)
      : Math.round(0.35 * trend + 0.25 * session + 0.25 * (100 - volatility) + 0.15 * (100 - macro));
  let signal = override?.signal || "Neutral";
  if (!override?.signal) {
    if (safetyScore <= 20) signal = "Strong Sell";
    else if (safetyScore <= 40) signal = "Sell";
    else if (safetyScore <= 60) signal = "Neutral";
    else if (safetyScore <= 80) signal = "Buy";
    else signal = "Strong Buy";
  }

  const angle = Math.max(0, Math.min(180, safetyScore * 1.8));
  const total = Number(els.meterProgressArc.dataset.arcLength || 0);
  const progress = (total * safetyScore) / 100;
  const remaining = Math.max(0, total - progress);
  els.meterProgressArc.style.strokeDashoffset = `${remaining}`;

  els.meterNeedle.style.transform = `rotate(${angle - 90}deg)`;
  els.meterScore.textContent = `Safety Score: ${safetyScore}/100`;
  els.meterSignal.textContent = `Signal (${asset}): ${signal}`;
  els.meterSignal.className =
    signal === "Strong Buy" || signal === "Buy"
      ? "pos"
      : signal === "Strong Sell" || signal === "Sell"
        ? "neg"
        : "muted";
  renderSessionLabel();
}

function onMeterSubmit(event) {
  event.preventDefault();
  updateSafetyMeter();
  if (hasInternetConnection()) {
    loadLiveMarketForMeter();
  } else {
    els.meterMarketStatus.textContent = "Offline: meter updated from your manual values.";
  }
}

function syncMeterInputsFromLive(data) {
  if (!data) return;
  els.meterTrend.value = String(Math.round(data.trend));
  els.meterVolatility.value = String(Math.round(data.volatility));
  els.meterSession.value = String(Math.round(data.session));
  els.meterMacro.value = String(Math.round(data.macro));
}

function marketStatusText(data) {
  const sourceText = data.source ? ` via ${data.source}` : "";
  const updatedText = data.updatedAtReadable ? `, updated ${data.updatedAtReadable}` : "";
  if (data.asset === "BOTH" && Array.isArray(data.legs)) {
    const gold = data.legs.find((item) => item.asset === "XAUUSD");
    const btc = data.legs.find((item) => item.asset === "BTCUSD");
    const goldTxt = gold ? `Gold ${gold.lastPrice} (${formatSignedPercent(gold.changePct)})` : "Gold n/a";
    const btcTxt = btc ? `BTC ${btc.lastPrice} (${formatSignedPercent(btc.changePct)})` : "BTC n/a";
    return `Live${sourceText}: ${goldTxt} | ${btcTxt}${updatedText}`;
  }
  return `Live${sourceText}: ${data.asset} ${data.lastPrice} (${formatSignedPercent(data.changePct)})${updatedText}`;
}

async function loadLiveMarketForMeter() {
  const asset = els.meterAsset.value;
  if (!hasInternetConnection()) {
    els.meterMarketStatus.textContent = "Offline: live market feed is paused. Manual meter values remain active.";
    return;
  }
  try {
    const response = await apiFetch(`/api/market/safety?asset=${encodeURIComponent(asset)}`);
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      els.meterMarketStatus.textContent = `Live market error: ${payload.error || "unavailable"}`;
      return;
    }
    const data = await response.json();
    syncMeterInputsFromLive(data);
    updateSafetyMeter(data);
    els.meterMarketStatus.textContent = marketStatusText(data);
  } catch (_err) {
    els.meterMarketStatus.textContent = "Live market error: server or internet unavailable.";
  }
}

function startMarketMeterPolling() {
  if (state.marketMeterTimer) clearInterval(state.marketMeterTimer);
  state.marketMeterTimer = setInterval(() => {
    if (hasInternetConnection()) {
      loadLiveMarketForMeter();
    }
  }, 12000);
  if (hasInternetConnection()) {
    loadLiveMarketForMeter();
  } else {
    els.meterMarketStatus.textContent = "Offline: waiting for internet before using live market data.";
  }
}

function renderAll() {
  renderJournal();
  renderStats();
  if (state.activePage === "analytics") renderPerformanceChart();
  updateCalculator();
  updateSafetyMeter();
}

function getCurrentWeekStats() {
  return calculateWeeklyStats(els.weekStart.value);
}

function countTrades(kind = "trade") {
  return state.trades.filter((trade) => (trade.kind || "trade") === kind).length;
}

function getAssistantReply(questionRaw) {
  const question = String(questionRaw || "").toLowerCase().trim();
  const stats = getCurrentWeekStats();
  const totalTrades = countTrades("trade");
  const deposits = countTrades("deposit");
  const withdrawals = countTrades("withdrawal");
  const meterLine = els.meterSignal.textContent || "Signal: Neutral";
  const weekTrades = getTradesForWeek(els.weekStart.value).filter((trade) => (trade.kind || "trade") === "trade");
  const wins = weekTrades.filter((trade) => Number(trade.pnl) > 0).length;
  const losses = weekTrades.filter((trade) => Number(trade.pnl) < 0).length;
  const bestTrade = weekTrades.reduce((best, trade) => (best === null || trade.pnl > best.pnl ? trade : best), null);
  const worstTrade = weekTrades.reduce((worst, trade) => (worst === null || trade.pnl < worst.pnl ? trade : worst), null);
  const activeTime = formatClockTime();
  const activeDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: getResolvedTimeZone(),
  });
  const session = getSessionInfo();
  const online = hasInternetConnection();
  const conversationalMode = online;

  const casualReplies = [
    {
      test: () => question.includes("hello") || question.includes("hi") || question === "hey" || question.startsWith("hey "),
      reply: "Hey. I’m here and ready to help with quick chat, your trade journal, or the live safety meter.",
    },
    {
      test: () => question.includes("how are you"),
      reply: "I’m doing well. I’m ready to keep things simple and help with quick questions.",
    },
    {
      test: () => question.includes("what can you do") || question.includes("help me"),
      reply:
        "I can answer quick everyday questions, summarize your trade stats, talk through the safety meter, and help with simple trade calculations. I’m not meant for deep long-form conversations.",
    },
    {
      test: () => question.includes("thank you") || question.includes("thanks"),
      reply: "You’re welcome. Ask me another quick one whenever you want.",
    },
    {
      test: () => question.includes("good morning"),
      reply: `Good morning. Current app time is ${activeTime} in ${getResolvedTimeZone()}.`,
    },
    {
      test: () => question.includes("good night"),
      reply: "Good night. Make sure your risk is set before the next session.",
    },
    {
      test: () => question.includes("who are you"),
      reply: "I’m your lightweight trade assistant in this app. I handle quick questions, trade stats, and live meter guidance.",
    },
  ];

  if (!question) return "I did not catch that. Ask again.";
  if (question.includes("how much") && (question.includes("made") || question.includes("profit"))) {
    return `For the selected week, total made is ${toCurrency(stats.made)} and total P/L is ${toCurrency(stats.pnl)}.`;
  }
  if (question.includes("invested")) {
    return `For the selected week, total invested is ${toCurrency(stats.invested)}.`;
  }
  if (question.includes("risk") && question.includes("reward")) {
    return `Your average risk reward this week is ${stats.avgRr.toFixed(2)}.`;
  }
  if (question.includes("win rate") || (question.includes("wins") && question.includes("loss"))) {
    return `This week you have ${wins} wins, ${losses} losses, and a ${Math.round(getWinRate(weekTrades))}% win rate.`;
  }
  if (question.includes("best trade")) {
    if (!bestTrade) return "There is no completed trade in the selected week yet.";
    return `Your best trade this week is ${bestTrade.symbol} ${bestTrade.side} for ${toCurrency(bestTrade.pnl)} on ${bestTrade.date}.`;
  }
  if (question.includes("worst trade")) {
    if (!worstTrade) return "There is no completed trade in the selected week yet.";
    return `Your worst trade this week is ${worstTrade.symbol} ${worstTrade.side} for ${toCurrency(worstTrade.pnl)} on ${worstTrade.date}.`;
  }
  if (question.includes("time")) {
    return `Current app time is ${activeTime} in ${getResolvedTimeZone()}.`;
  }
  if (question.includes("date") || question.includes("today")) {
    return `Today is ${activeDate} in ${getResolvedTimeZone()}.`;
  }
  if (question.includes("session")) {
    if (question.includes("what") || question.includes("which") || question.includes("current")) {
      return `Current trading session is ${session.name}. ${session.summary}`;
    }
    if (question.includes("best")) {
      return "The London and New York overlap is usually the busiest trading session, while the best one still depends on your strategy and asset.";
    }
    return `We are currently in ${session.name}. ${session.summary}`;
  }
  if (question.includes("scale") || question.includes("ready")) {
    return els.scaleAlert.textContent;
  }
  if (question.includes("signal") || question.includes("buy") || question.includes("sell")) {
    return meterLine.replace("Signal", "Current safety signal");
  }
  if (
    question.includes("calculate") ||
    question.includes("position size") ||
    question.includes("risk amount") ||
    (question.includes("trade") && question.includes("calculator"))
  ) {
    return `Current calculator values give a risk amount of ${els.calcRiskAmount.textContent}, position size of ${els.calcPositionSize.textContent}, and planned R:R of ${els.calcRr.textContent}.`;
  }
  if (question.includes("meter") || question.includes("gold") || question.includes("btc") || question.includes("bitcoin")) {
    const liveState = hasInternetConnection() ? els.meterMarketStatus.textContent : "Live market mode is offline right now.";
    return `${meterLine}. ${liveState}`;
  }
  if (question.includes("how many") && question.includes("trade")) {
    return `You have ${totalTrades} trade entries, ${deposits} deposits, and ${withdrawals} withdrawals saved.`;
  }
  if (question.includes("help")) {
    return "Try asking: How much did I make this week, what is my average risk reward, or what is the current buy sell signal.";
  }
  if (conversationalMode) {
    const matchedReply = casualReplies.find((item) => item.test());
    if (matchedReply) return matchedReply.reply;
    if (question.includes("weather") || question.includes("news") || question.includes("tell me something")) {
      return "I can do light conversation here, but I’m still focused on this trading app. Ask me something quick, or ask about your trades, meter, or calculator.";
    }
  }
  if (!conversationalMode) {
    return "Internet is offline right now. I can still answer trade journal and calculator questions, but broader quick chat is paused until you’re back online.";
  }
  return "I can answer dashboard questions about profits, invested amount, risk reward, scale signal, and buy sell safety signal.";
}

function speakText(text) {
  if (!("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

let recognition = null;

function updateMicStatus() {
  const permission = state.settings.micPermission;
  const deviceLabel = els.microphoneSelect.selectedOptions[0]?.textContent || "No microphone selected";
  if (permission === "granted") {
    els.micStatus.textContent = `Microphone access granted. Selected device: ${deviceLabel}.`;
    return;
  }
  if (permission === "denied") {
    els.micStatus.textContent = "Microphone access was denied. Re-enable microphone permission in your browser/site settings.";
    return;
  }
  els.micStatus.textContent = "Microphone permission not granted yet. Click the button above to allow it in the browser.";
}

function stopMicLevelMonitor() {
  if (state.micLevelTimer) {
    clearInterval(state.micLevelTimer);
    state.micLevelTimer = null;
  }
  if (state.micAudioContext) {
    state.micAudioContext.close().catch(() => {});
    state.micAudioContext = null;
  }
  state.micAnalyser = null;
  if (els.micLevelBar) {
    els.micLevelBar.style.width = "0%";
  }
}

function startMicLevelMonitor(stream) {
  stopMicLevelMonitor();
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor || !stream) return;

  const context = new AudioContextCtor();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);

  state.micAudioContext = context;
  state.micAnalyser = analyser;

  const data = new Uint8Array(analyser.fftSize);
  state.micLevelTimer = window.setInterval(() => {
    if (!state.micAnalyser) return;
    state.micAnalyser.getByteTimeDomainData(data);
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const normalized = Math.abs(data[i] - 128) / 128;
      if (normalized > peak) peak = normalized;
    }
    const width = Math.min(100, Math.round(peak * 220));
    if (els.micLevelBar) {
      els.micLevelBar.style.width = `${width}%`;
    }
    if (state.settings.micPermission === "granted") {
      els.micStatus.textContent =
        width > 4
          ? "Microphone access granted. I can hear input coming in."
          : "Microphone access granted. Speak closer or louder to test input.";
    }
  }, 120);
}

async function refreshMicrophoneDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    els.micStatus.textContent = "This browser cannot list microphone devices.";
    return;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const mics = devices.filter((device) => device.kind === "audioinput");
    els.microphoneSelect.innerHTML = "";
    if (!mics.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No microphone detected";
      els.microphoneSelect.appendChild(option);
    } else {
      mics.forEach((mic, index) => {
        const option = document.createElement("option");
        option.value = mic.deviceId;
        option.textContent = mic.label || `Microphone ${index + 1}`;
        if (mic.deviceId === state.settings.preferredMicId) option.selected = true;
        els.microphoneSelect.appendChild(option);
      });
      if (!state.settings.preferredMicId && mics[0]) {
        state.settings.preferredMicId = mics[0].deviceId;
        saveSettings();
      }
    }
    updateMicStatus();
  } catch (_err) {
    els.micStatus.textContent = "Unable to read microphone devices.";
  }
}

async function requestMicAccess() {
  if (!navigator.mediaDevices?.getUserMedia) {
    els.micStatus.textContent = "This browser does not support microphone access.";
    setSaveStatus("Mic access unsupported", "warn");
    return false;
  }

  try {
    if (state.micStream) {
      state.micStream.getTracks().forEach((track) => track.stop());
    }
      const constraints = state.settings.preferredMicId
        ? {
            audio: {
              deviceId: { ideal: state.settings.preferredMicId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          }
        : { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
      state.micStream = await navigator.mediaDevices.getUserMedia(constraints);
      state.settings.micPermission = "granted";
      saveSettings();
      setSaveStatus("Microphone ready", "ok");
      startMicLevelMonitor(state.micStream);
      await refreshMicrophoneDevices();
      return true;
  } catch (_err) {
    state.settings.micPermission = "denied";
    saveSettings();
    updateMicStatus();
    setSaveStatus("Microphone denied", "warn");
    return false;
  }
}

async function ensureMicAccess() {
  if (state.settings.micPermission === "granted") return true;
  return requestMicAccess();
}

async function startVoiceAssistant() {
  const micReady = await ensureMicAccess();
  if (!micReady) {
    const msg = "Microphone access is not enabled yet. Open Settings and grant microphone access, then try again.";
    els.assistantReplyText.textContent = msg;
    speakText(msg);
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    const msg = "Voice recognition is not supported in this browser. Use Chrome or Edge, or type your question below.";
    els.assistantReplyText.textContent = msg;
    speakText(msg);
    return;
  }
  if (!recognition) {
    recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let finalTranscript = "";
      let interimTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || "";
        if (result.isFinal) finalTranscript += transcript;
        else interimTranscript += transcript;
      }

      if (interimTranscript) {
        els.assistantUserText.textContent = interimTranscript;
        els.assistantReplyText.textContent = "Listening...";
      }

      if (finalTranscript.trim()) {
        els.assistantUserText.textContent = finalTranscript.trim();
        const reply = getAssistantReply(finalTranscript.trim());
        els.assistantReplyText.textContent = reply;
        speakText(reply);
        els.assistantMic.textContent = "Start Listening";
      }
    };

    recognition.onerror = (event) => {
      const error = event?.error || "unknown";
      const errorMessage =
        error === "no-speech"
          ? "I did not hear speech clearly. Check the mic level in Settings, then try again."
          : error === "not-allowed"
            ? "Browser microphone access was blocked. Open Settings and grant microphone access first."
            : "I could not hear clearly. Try again, or type your question below.";
      els.assistantReplyText.textContent = errorMessage;
      els.assistantMic.textContent = "Start Listening";
    };

    recognition.onstart = () => {
      els.assistantReplyText.textContent = "Listening now. Ask your question.";
    };

    recognition.onnomatch = () => {
      els.assistantReplyText.textContent = "I heard audio but could not match the words. Try again more clearly.";
    };

    recognition.onend = () => {
      els.assistantMic.textContent = "Start Listening";
    };
  }
  els.assistantMic.textContent = "Listening...";
  recognition.start();
}

function stopVoiceAssistant() {
  if (recognition) recognition.stop();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  els.assistantMic.textContent = "Start Listening";
}

function askAssistantQuestion(question) {
  const text = String(question || "").trim();
  if (!text) {
    els.assistantReplyText.textContent = "Type or say a question first.";
    return;
  }
  els.assistantUserText.textContent = text;
  const reply = getAssistantReply(text);
  els.assistantReplyText.textContent = reply;
  speakText(reply);
}

function handleConnectivityChange() {
  updateInternetStatus();
  if (hasInternetConnection()) {
    els.assistantReplyText.textContent = "Internet is back. Quick chat mode and live market mode are available again.";
    loadLiveMarketForMeter();
  } else {
    els.meterMarketStatus.textContent = "Offline: live market feed is paused. Manual meter values remain active.";
    els.assistantReplyText.textContent =
      "Internet is offline. I can still help with your saved trade stats and calculator, but casual chat is paused.";
  }
}

function onAssistantAsk() {
  askAssistantQuestion(els.assistantQuestion.value);
}

function onTradeSubmit(event) {
  event.preventDefault();
  const formData = new FormData(els.form);
  const riskValue = Number(formData.get("risk"));
  const rewardValue = Number(formData.get("reward"));
  const trade = {
    id: crypto.randomUUID(),
    kind: "trade",
    date: formData.get("date"),
    symbol: String(formData.get("symbol")).toUpperCase().trim(),
    side: formData.get("side"),
    invested: Number(formData.get("invested")),
    pnl: Number(formData.get("pnl")),
    risk: Number.isFinite(riskValue) && riskValue > 0 ? riskValue : null,
    reward: Number.isFinite(rewardValue) && rewardValue >= 0 ? rewardValue : null,
  };
  state.trades.push(trade);
  saveState();
  els.form.reset();
  document.getElementById("date").value = getDefaultTradeDate();
  els.tradeHelper.textContent = `Saved ${trade.symbol} ${trade.side} trade for ${toCurrency(trade.pnl)}.`;
  setSaveStatus("Trade saved", "ok");
  renderAll();
}

function applyLastTradeSettings() {
  const latestTrade = [...state.trades]
    .filter((trade) => (trade.kind || "trade") === "trade")
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

  if (!latestTrade) {
    els.tradeHelper.textContent = "No previous trade found yet. Save one trade first, then reuse its settings.";
    setSaveStatus("No last trade yet", "warn");
    return;
  }

  document.getElementById("date").value = getDefaultTradeDate();
  document.getElementById("symbol").value = latestTrade.symbol || "";
  document.getElementById("side").value = latestTrade.side || "Long";
  document.getElementById("invested").value = Number.isFinite(latestTrade.invested) ? String(latestTrade.invested) : "";
  document.getElementById("risk").value = Number.isFinite(latestTrade.risk) ? String(latestTrade.risk) : "";
  document.getElementById("reward").value = Number.isFinite(latestTrade.reward) ? String(latestTrade.reward) : "";
  els.tradeHelper.textContent = `Loaded recent settings from ${latestTrade.symbol} ${latestTrade.side}. Enter the new P/L and save.`;
  setSaveStatus("Last trade loaded", "ok");
}

function onSymbolChipClick(event) {
  const button = event.currentTarget;
  document.getElementById("symbol").value = button.dataset.symbolChip || "";
  els.tradeHelper.textContent = `Symbol set to ${button.dataset.symbolChip}.`;
}

function onSideChipClick(event) {
  const button = event.currentTarget;
  document.getElementById("side").value = button.dataset.sideChip || "Long";
  els.tradeHelper.textContent = `Side set to ${button.dataset.sideChip}.`;
}

function onJournalClick(event) {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  removeTrade(button.dataset.id);
}

function onClearData() {
  const confirmed = window.confirm("Clear all trades? This cannot be undone.");
  if (!confirmed) return;
  state.trades = [];
  saveState();
  els.tradeHelper.textContent = "All saved trades were cleared.";
  setSaveStatus("All trades cleared", "warn");
  renderAll();
}

function onThemeChange() {
  state.settings.theme = els.themeSelect.value;
  saveSettings();
  applyTheme();
  setSaveStatus("Theme updated", "ok");
}

function onTimeZoneChange() {
  state.settings.timezone = els.timezoneSelect.value;
  saveSettings();
  renderDateTimePreview();
  renderSessionLabel();
  setSaveStatus("Time zone updated", "ok");
}

function onTimeFormatChange() {
  state.settings.timeFormat = els.timeFormatSelect.value;
  saveSettings();
  renderDateTimePreview();
  setSaveStatus("Time format updated", "ok");
}

function onDefaultTradeDateChange() {
  state.settings.defaultTradeDate = els.defaultTradeDate.value;
  saveSettings();
  document.getElementById("date").value = getDefaultTradeDate();
  renderDateTimePreview();
  setSaveStatus("Default date updated", "ok");
}

function onMicrophoneSelectChange() {
  state.settings.preferredMicId = els.microphoneSelect.value;
  saveSettings();
  updateMicStatus();
  setSaveStatus("Microphone preference saved", "ok");
  if (state.settings.micPermission === "granted") {
    requestMicAccess();
  }
}

function init() {
  loadState();
  loadAutoConfig();
  loadSettings();

  const today = new Date();
  const weekStart = startOfWeek(today);
  els.weekStart.value = formatDateInput(weekStart);
  document.getElementById("date").value = getDefaultTradeDate();
  els.reportsDir.value = state.autoConfig.reportsDir;
  els.pollSeconds.value = String(state.autoConfig.pollSeconds);
  renderRuntimeModeNotice();

  els.pageButtons.forEach((btn) =>
    btn.addEventListener("click", () => switchPage(btn.dataset.pageBtn))
  );
  els.form.addEventListener("submit", onTradeSubmit);
  els.useLastTrade.addEventListener("click", applyLastTradeSettings);
  els.symbolChips.forEach((button) => button.addEventListener("click", onSymbolChipClick));
  els.sideChips.forEach((button) => button.addEventListener("click", onSideChipClick));
  els.syncForm.addEventListener("submit", onSyncSubmit);
  els.autoSyncForm.addEventListener("submit", onAutoSyncSubmit);
  els.stopAutoSync.addEventListener("click", stopAutoSync);
  els.weekStart.addEventListener("change", renderAll);
  els.journalBody.addEventListener("click", onJournalClick);
  els.journalFilter.addEventListener("change", renderJournal);
  els.clearData.addEventListener("click", onClearData);
  els.calculatorForm.addEventListener("submit", onCalculatorSubmit);
  els.meterForm.addEventListener("submit", onMeterSubmit);
  els.assistantMic.addEventListener("click", startVoiceAssistant);
  els.assistantStop.addEventListener("click", stopVoiceAssistant);
  els.assistantAsk.addEventListener("click", onAssistantAsk);
  els.assistantQuestion.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onAssistantAsk();
    }
  });
  els.grantMicAccess.addEventListener("click", requestMicAccess);
  els.refreshMics.addEventListener("click", refreshMicrophoneDevices);
  els.microphoneSelect.addEventListener("change", onMicrophoneSelectChange);
  els.themeSelect.addEventListener("change", onThemeChange);
  els.timezoneSelect.addEventListener("change", onTimeZoneChange);
  els.timeFormatSelect.addEventListener("change", onTimeFormatChange);
  els.defaultTradeDate.addEventListener("change", onDefaultTradeDateChange);
  ["input", "change"].forEach((eventName) => {
    els.meterAsset.addEventListener(eventName, () => {
      updateSafetyMeter();
      if (hasInternetConnection()) {
        loadLiveMarketForMeter();
      } else {
        els.meterMarketStatus.textContent = "Offline: asset changed, using manual meter values.";
      }
    });
    els.meterTrend.addEventListener(eventName, updateSafetyMeter);
    els.meterVolatility.addEventListener(eventName, updateSafetyMeter);
    els.meterSession.addEventListener(eventName, updateSafetyMeter);
    els.meterMacro.addEventListener(eventName, updateSafetyMeter);
  });
  window.addEventListener("resize", () => {
    if (state.activePage === "analytics") renderPerformanceChart();
  });

  const arcLength = els.meterProgressArc.getTotalLength();
  els.meterProgressArc.dataset.arcLength = String(arcLength);
  els.meterProgressArc.style.strokeDasharray = `${arcLength}`;
  els.meterProgressArc.style.strokeDashoffset = `${arcLength}`;

  switchPage("dashboard");
  renderSettings();
  renderAll();
  startMarketMeterPolling();
  refreshMicrophoneDevices();
  updateInternetStatus();
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (state.settings.theme === "system") applyTheme();
    });
  }
  window.addEventListener("online", handleConnectivityChange);
  window.addEventListener("offline", handleConnectivityChange);
}

init();
