@echo off
setlocal
cd /d "%~dp0"
title Grid Mobile - Expo Go
where node >nul 2>&1
if errorlevel 1 goto neednode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit((a===22&&b>=13)||(a===24&&b>=3)||a>=26?0:1)"
if errorlevel 1 goto neednode
if not exist "node_modules\expo\bin\cli" (
  echo Installing Grid dependencies. Keep this window open.
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
echo Starting Expo Go. Scan the NEW QR from this window on the same Wi-Fi.
set EXPO_UNSTABLE_BONJOUR=0
call npm run start -- --clear --lan
if errorlevel 1 goto failed
exit /b 0
:neednode
echo Install Node.js 24 LTS from https://nodejs.org/ then reopen this file.
pause
exit /b 1
:failed
echo Grid did not start. Check the error above and the troubleshooting section in README.md.
pause
exit /b 1
