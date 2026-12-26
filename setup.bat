@echo off
setlocal enabledelayedexpansion
echo ====================================================
echo   FlexSpeak AI - Windows Setup
echo ====================================================

cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Python 3.11+ not found in PATH. Install Python 3.12 first.
    exit /b 1
)

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found in PATH. Install Node.js 20+ LTS first.
    exit /b 1
)

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo [OK] Created .env from .env.example
)

if not exist ".venv" (
    echo [STEP] Creating Python virtual environment...
    python -m venv .venv
)

echo [STEP] Installing backend Python dependencies...
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r backend\requirements.txt

echo [STEP] Detecting hardware & recommending local models...
python -c "from backend.services.hardware import detect_hardware, recommend_models; import json; print(json.dumps(recommend_models(detect_hardware('.')), indent=2))"

echo [STEP] Initializing SQLite database...
python -c "from backend.database.db import init_db, SessionLocal; from backend.services.curriculum_service import seed_initial_data; init_db(); db=SessionLocal(); seed_initial_data(db); db.close(); print('[OK] Database initialized.')"

echo [STEP] Installing frontend dependencies...
pushd frontend
call npm.cmd install
popd

where ollama >nul 2>nul
if %errorlevel% equ 0 (
    echo [STEP] Checking Ollama and pulling recommended model qwen2.5:3b...
    ollama pull qwen2.5:3b
) else (
    echo [WARN] Ollama CLI not found in PATH. Install Ollama from https://ollama.com and run: ollama pull qwen2.5:3b
)

echo ====================================================
echo   Setup Complete! Run start.bat to launch FlexSpeak AI.
echo ====================================================
pause
