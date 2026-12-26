@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
php db\install.php || (pause & exit /b 1)
start "Family Tree API" cmd /k npm run api
start "Family Tree login codes" cmd /k powershell -NoProfile -Command "if (!(Test-Path storage\mail.log)) { New-Item storage\mail.log | Out-Null }; Get-Content storage\mail.log -Wait -Tail 0"
start "" http://localhost:4200
call npm start
