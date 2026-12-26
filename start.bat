@echo off
setlocal
cd /d "%~dp0"
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%LOCALAPPDATA%\Microsoft\WinGet\Packages\Ollama.Ollama.Portable_Microsoft.Winget.Source_8wekyb3d8bbwe;%PATH%"

echo Starting FlexSpeak AI...

where ollama >nul 2>nul
if %errorlevel% equ 0 (
    curl -s http://127.0.0.1:11434/api/tags >nul 2>nul
    if %errorlevel% neq 0 (
        echo [STEP] Starting Ollama service...
        start "FlexSpeak-Ollama" /min cmd /c "ollama serve"
        timeout /t 3 /nobreak >nul
    )
)

echo [STEP] Starting FastAPI Backend on http://127.0.0.1:8000 ...
start "FlexSpeak-Backend" /min cmd /c "cd /d %~dp0 && .venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"

echo [STEP] Starting Next.js Frontend on http://localhost:3000 ...
start "FlexSpeak-Frontend" /min cmd /c "cd /d %~dp0frontend && npm.cmd run dev"

echo [STEP] Waiting for backend health check...
set /a retries=0
:wait_loop
curl -s http://127.0.0.1:8000/api/health >nul 2>nul
if %errorlevel% equ 0 goto ready
set /a retries+=1
if %retries% geq 20 goto ready
timeout /t 1 /nobreak >nul
goto wait_loop

:ready
echo [OK] FlexSpeak AI is running! Opening http://localhost:3000
start http://localhost:3000
