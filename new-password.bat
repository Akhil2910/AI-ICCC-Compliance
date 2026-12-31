@echo off
cd /d "%~dp0"
node scripts/new-password.js || (echo Close the black window of the app, then run this again. & pause & exit /b 1)
start "" notepad "storage\PASSWORD.txt"
call start-windows.bat
