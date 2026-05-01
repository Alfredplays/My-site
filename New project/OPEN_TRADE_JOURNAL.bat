@echo off
setlocal
cd /d "%~dp0"

set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" (
  echo Bundled Node runtime not found.
  pause
  exit /b 1
)

start "Trade Journal Server" /min "%NODE_EXE%" "%~dp0server.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:3000"
exit /b 0
