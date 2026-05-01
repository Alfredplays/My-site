# Deployment Guide

This app is now set up to run on any Node.js host without hard-coding `127.0.0.1:3000` in the frontend.

## What changed

- The browser now uses the same origin for API calls when the site is hosted online.
- A fallback still exists for local `file:///` use: it targets `http://127.0.0.1:3000`.
- `package.json` now includes a `start` script for hosting platforms.
- `GET /api/health` is available for health checks.
- Bridge event persistence falls back to memory if the host filesystem is read-only.

## Minimum host setup

1. Use Node.js 18 or newer.
2. Run the app with:

```bash
npm start
```

3. Make sure the platform provides the `PORT` environment variable, or let the app default to `3000`.

## Optional environment variables

- `PORT`: port the server should listen on.
- `DATA_DIR`: custom folder for `bridge_trades.json` if you want bridge events written outside the app directory.
- `AUTO_OPEN_BROWSER=0`: disables the local auto-open behavior when you do not want the server to launch a browser window.

## Features that work online

- Main website UI
- Live market fetches through `/api/market/safety`
- MT5 bridge ingestion through `/api/bridge/ingest-trade`
- MT5 bridge polling through `/api/bridge/poll`

## Feature that stays local-only

- Report-folder fallback sync from a Windows path like `C:\Users\HP\Downloads`

That mode only works when the Node server is running on the same machine that has the report files.

## After deployment

Update MT5 to send trades to your deployed endpoint, for example:

```text
https://your-app.example.com/api/bridge/ingest-trade
```
