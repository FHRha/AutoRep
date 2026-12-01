@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo [AutoRep] Installing dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)

node scripts\package.mjs local
if errorlevel 1 exit /b 1

echo.
echo [AutoRep] Done! Load unpacked folder in chrome://extensions/:
echo   %~dp0artifacts\unpacked
exit /b 0
