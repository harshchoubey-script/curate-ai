@echo off
setlocal EnableExtensions

cd /d "%~dp0"
title Curate AI - Stop Server

set "NO_PAUSE=0"
if /I "%~1"=="--no-pause" set "NO_PAUSE=1"

echo ========================================================
echo   Stopping Curate AI Server Stack...
echo ========================================================
echo.

docker compose down
if errorlevel 1 (
    echo [ERROR] Could not stop Docker Compose services.
    if "%NO_PAUSE%"=="0" pause
    exit /b 1
)

echo.
echo All Curate AI containers stopped cleanly.
if "%NO_PAUSE%"=="0" pause
exit /b 0
