@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules (call npm ci || (pause & exit /b 1))
call npm run build || (pause & exit /b 1)
start "" cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:4310"
node server/index.js
pause
