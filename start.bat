@echo off
title Goal-Driven Task Manager, Reminder ^& Time Planner
setlocal enabledelayedexpansion

cd /d "%~dp0"

echo =====================================================================
echo   Goal-Driven Task Manager, Reminder ^& Time Planner
echo   BRD v1.1 - Startup Script
echo =====================================================================
echo.

:: 1. Check for Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please install Node.js from https://nodejs.org and try again.
    echo.
    pause
    exit /b 1
)

:: 2. Check for node_modules, install if missing
if not exist "node_modules\" (
    echo [1/2] Dependencies not found. Running 'npm install'...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install npm dependencies.
        pause
        exit /b 1
    )
    echo [SUCCESS] Dependencies installed successfully.
    echo.
) else (
    echo [1/2] Dependencies verified.
)

:: 3. Start Vite development server
echo [2/2] Launching application on http://localhost:3000 ...
echo Press Ctrl+C in this window to stop the server at any time.
echo.

call npm start
pause
