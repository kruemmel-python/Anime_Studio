@echo off
cd /d "%~dp0"
py -3.11 build.py
if errorlevel 1 (
 pause
 exit /b 1
)
echo Build OK.
pause
