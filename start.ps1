# Goal-Driven Task Manager, Reminder & Time Planner
# PowerShell Startup Script

Set-Location -Path $PSScriptRoot

Write-Host "=====================================================================" -ForegroundColor Cyan
Write-Host "  Goal-Driven Task Manager, Reminder & Time Planner" -ForegroundColor Green
Write-Host "  BRD v1.1 - Startup Script" -ForegroundColor Cyan
Write-Host "=====================================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check for Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed or not in PATH!" -ForegroundColor Red
    Write-Host "Please install Node.js from https://nodejs.org and try again." -ForegroundColor Yellow
    Read-Host "Press Enter to exit..."
    exit 1
}

# 2. Check for node_modules, install if missing
if (-not (Test-Path "node_modules")) {
    Write-Host "[1/2] Dependencies not found. Running 'npm install'..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Failed to install dependencies." -ForegroundColor Red
        Read-Host "Press Enter to exit..."
        exit 1
    }
    Write-Host "[SUCCESS] Dependencies installed." -ForegroundColor Green
} else {
    Write-Host "[1/2] Dependencies verified." -ForegroundColor Green
}

# 3. Start Vite development server
Write-Host "[2/2] Launching application on http://localhost:3000..." -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the server at any time." -ForegroundColor DarkGray
Write-Host ""

npm start
