@echo off
title T.A.R.Z — 16-Bit Notebook Terminal
echo ===================================================
echo   T.A.R.Z OS v1.6 // MADE BY C0UGARCLAW
echo ===================================================
echo.

:: 1. Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed. Please install Python 3.10+ from python.org.
    pause
    exit /b 1
)

:: 2. Create & activate virtual environment
if not exist "venv" (
    echo [1/4] Creating Python virtual environment...
    python -m venv venv
)
call venv\Scripts\activate.bat

:: 3. Install Python dependencies
echo [2/4] Installing backend dependencies...
pip install --upgrade pip -q
pip install -r requirements.txt -q

:: 4. Build frontend if dist is missing
if not exist "frontend\dist" (
    echo [3/4] Building 16-bit React frontend...
    where npm >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Node.js / npm not found. Install Node.js 18+ from nodejs.org.
        pause
        exit /b 1
    )
    pushd frontend
    call npm install
    call npm run build
    popd
) else (
    echo [3/4] Frontend build found. Skipping npm build.
)

:: 5. Check Ollama & default model
where ollama >nul 2>&1
if errorlevel 1 (
    echo [WARNING] Ollama not found in PATH! Download it from https://ollama.com
) else (
    ollama list | findstr "qwen2.5:3b" >nul 2>&1
    if errorlevel 1 (
        echo [4/4] Pulling default model qwen2.5:3b via Ollama...
        ollama pull qwen2.5:3b
    )
)

echo.
echo [READY] Launching T.A.R.Z at http://127.0.0.1:8000
start "" http://127.0.0.1:8000
uvicorn app:app --host 127.0.0.1 --port 8000
pause