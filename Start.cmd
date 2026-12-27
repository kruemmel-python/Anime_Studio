@echo off
cd /d "%~dp0"
if not exist "dist\KRYTH\KRYTH.exe" call Build.cmd
if errorlevel 1 exit /b 1
start "" "dist\KRYTH\KRYTH.exe"
