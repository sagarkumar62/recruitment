@echo off
title Redrob AI Recruiter Sourcing System
echo ===================================================
echo   Redrob AI Recruiter - Starting Candidate Discover
echo ===================================================
echo.

:: Check Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python is not installed or not in PATH.
    echo Please install Python 3.8+ and try again.
    pause
    exit /b 1
)

echo [INFO] Python found.
echo.

:: Check Flask installation
echo [INFO] Verifying Flask dependencies...
python -c "import flask" >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Installing Flask...
    pip install flask
) else (
    echo [INFO] Flask is already installed.
)
echo.

:: Start Browser in background
echo [INFO] Launching Redrob AI Recruiter Dashboard...
start http://127.0.0.1:5000/
echo.

:: Start Flask app
echo [INFO] Initializing candidate database indices (100,000 records)...
echo [INFO] This might take 3-5 seconds on first boot...
echo.
cd backend
python app.py
cd ..

pause
