@echo off
rem Runs the ready-built app on this PC. Needs PHP and MySQL from XAMPP, not npm.
cd /d "%~dp0"
php db\install.php || (pause & exit /b 1)
if exist local-site rmdir /s /q local-site
mkdir local-site
tar -xf familytree-upload.zip -C local-site || (pause & exit /b 1)
set "FT_CONFIG=%~dp0config\config.php"
set "FT_STORAGE=%~dp0storage"
if not exist storage\mail.log type nul > storage\mail.log
start "Family Tree login codes" powershell -NoProfile -Command "Get-Content storage\mail.log -Wait -Tail 0"
start "" http://localhost:8095
php -S localhost:8095 -t local-site
