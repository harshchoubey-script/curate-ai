@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"
title Curate AI - Server Launcher

set "DO_BUILD=0"
set "NO_OPEN=0"
set "NO_PAUSE=0"

for %%A in (%*) do (
    if /I "%%~A"=="--build" set "DO_BUILD=1"
    if /I "%%~A"=="--no-open" set "NO_OPEN=1"
    if /I "%%~A"=="--no-pause" set "NO_PAUSE=1"
)

echo ========================================================
echo   Curate AI Smart Showroom - Starting Server Stack
echo ========================================================
echo.

where docker >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker CLI not found. Please install Docker Desktop first.
    goto :fail
)

if not exist ".env" (
    if exist ".env.example" (
        echo [Setup] Creating .env from .env.example...
        copy /Y ".env.example" ".env" >nul
    )
)

docker info >nul 2>&1
if errorlevel 1 call :start_docker
if errorlevel 1 goto :fail

echo [1/3] Starting containers (app, nginx, postgres, redis, queue, reverb, scheduler)...
if "%DO_BUILD%"=="1" (
    docker compose up -d --build
) else (
    docker compose up -d
)
if errorlevel 1 (
    echo [ERROR] Failed to start Docker Compose services.
    goto :fail
)

echo.
echo [2/3] Ensuring database migrations are up to date...
docker compose exec -T app php artisan migrate --force

echo.
echo [3/3] Checking service health...
docker compose ps

echo.
echo ========================================================
echo   Curate AI Server is LIVE!
echo   Storefront  : http://localhost:8000/s/kashi-zari
echo   Staff Login : http://localhost:8000/login
echo   Owner Panel : http://localhost:8000/shops/kashi-zari/owner
echo   Floor Desk  : http://localhost:8000/shops/kashi-zari/floor
echo   Stop Server : Run stop-server.bat
echo ========================================================
echo.

if "%NO_OPEN%"=="0" (
    start "" "http://localhost:8000/s/kashi-zari"
)

if "%NO_PAUSE%"=="0" pause
exit /b 0

:start_docker
echo [Docker] Docker Desktop is not running yet. Launching Docker Desktop...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
    start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else (
    echo [ERROR] Could not find Docker Desktop. Please start Docker manually and retry.
    exit /b 1
)
set /a WAIT_COUNT=0
:wait_docker_loop
timeout /t 3 /nobreak >nul
docker info >nul 2>&1
if not errorlevel 1 exit /b 0
set /a WAIT_COUNT+=1
if !WAIT_COUNT! LSS 30 goto :wait_docker_loop
echo [ERROR] Timed out waiting for Docker Engine to start.
exit /b 1

:fail
echo.
if "%NO_PAUSE%"=="0" pause
exit /b 1
