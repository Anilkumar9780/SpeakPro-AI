@echo off
echo Starting SpeakPro AI with Docker Compose...
docker compose up -d --build
if errorlevel 1 (
    echo Failed to start Docker Compose stack.
    exit /b 1
)
docker compose ps
echo.
echo Frontend: http://localhost:3000
echo Backend:  http://localhost:8000/health
