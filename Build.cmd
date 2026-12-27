@echo off
cd /d "%~dp0"
vendor\runtime\python.exe -I -B build.py
if errorlevel 1 (
 pause
 exit /b 1
)
echo Build OK.
pause
