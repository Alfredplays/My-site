# Auto Sync Setup (Exness/MT5 Paper)

There are 2 sync modes:

1. Live bridge mode (recommended): MT5 sends each closed trade to local server instantly.
2. Report folder fallback mode: app parses newest report file on a timer.

Use live bridge first via [MT5_BRIDGE_SETUP.md](C:\Users\HP\Documents\New project\MT5_BRIDGE_SETUP.md).

1. Make sure Node.js is installed on Windows.
2. In this project folder, double-click `RUN_AUTOSYNC.bat`.
3. Open the app at `http://127.0.0.1:3000` (not `file:///...`).
4. In **Auto Sync**:
   - Set poll interval (example: 60 seconds)
   - Click **Start Auto Sync**
5. Optional fallback:
   - Set **Report Folder Path** (example: `C:\Users\HP\Downloads`)
   - Keep MT5 report exports in that folder for backup sync.

If you close the server window, auto sync stops until you run `RUN_AUTOSYNC.bat` again.

## Hosted online

If you deploy the app to a public URL, the live bridge still works. Replace `http://127.0.0.1:3000` with your deployed base URL in MT5, for example `https://your-app.example.com/api/bridge/ingest-trade`.

The report-folder fallback stays local-only because a hosted server cannot read folders from your Windows PC.
