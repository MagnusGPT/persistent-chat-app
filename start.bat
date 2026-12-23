@echo off
cd /d "%~dp0"

start "Server 3001" cmd /k "set PORT=3001 && node index.js"
start "Server 3002" cmd /k "set PORT=3002 && node index.js"