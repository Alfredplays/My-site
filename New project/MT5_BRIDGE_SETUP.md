# MT5 Live Bridge Setup (Instant Closed-Trade Sync)

## 1) Keep local server running
From PowerShell:

```powershell
cd "C:\Users\HP\Documents\New project"
node server.js
```

## 2) Add the EA in MT5
1. Open MT5 desktop.
2. Press `F4` to open MetaEditor.
3. In MetaEditor, create a new Expert Advisor file named `MT5_TradeBridge`.
4. Paste code from [MT5_TradeBridge.mq5](C:\Users\HP\Documents\New project\MT5_TradeBridge.mq5).
5. Compile (press `F7`) and confirm `0 error(s)`.

## 3) Allow MT5 WebRequest to your journal URL
1. MT5 -> `Tools` -> `Options` -> `Expert Advisors`.
2. Check `Allow WebRequest for listed URL`.
3. Add the base URL for the server you are using:
   - Local: `http://127.0.0.1:3000`
   - Hosted: `https://your-app.example.com`
4. Click `OK`.

## 4) Attach EA to chart
1. Open any chart (any symbol/timeframe).
2. In Navigator -> Expert Advisors -> drag `MT5_TradeBridge` onto chart.
3. Enable `Algo Trading` button (top toolbar should be green).
4. In EA inputs, keep:
   - `UseFixedInvestedAmount = true`
   - `FixedInvestedAmount = 100`

## 5) Enable app polling
1. Open your journal URL, such as [http://127.0.0.1:3000](http://127.0.0.1:3000) or your deployed site.
2. In `Auto Sync`, click `Start Auto Sync`.
3. Keep `Poll Every` at 15-60s.

Now when a trade closes in MT5, it should appear in the journal automatically.

## If not updating
1. Check MT5 `Experts` tab for `TradeBridge` errors.
2. Confirm server window is still running.
3. Confirm URL whitelist includes the exact base URL you are using.
