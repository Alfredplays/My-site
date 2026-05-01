@echo off
cd /d "%~dp0"
set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" (
  echo Bundled Node runtime not found.
  pause
  exit /b 1
)
"%NODE_EXE%" server.js
pause
