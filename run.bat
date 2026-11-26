@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel% equ 0 (
    py server.py %*
) else (
    python server.py %*
)

if errorlevel 1 pause
endlocal
