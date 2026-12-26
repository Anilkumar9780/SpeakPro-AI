@echo off
echo Stopping FlexSpeak AI services...

taskkill /FI "WINDOWTITLE eq FlexSpeak-Backend*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq FlexSpeak-Frontend*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq FlexSpeak-Ollama*" /T /F >nul 2>nul

echo [OK] FlexSpeak AI application-owned processes stopped.
