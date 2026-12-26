@echo off
echo Rebuilding SpeakPro AI containers...
docker compose down
docker compose build --no-cache
docker compose up -d
docker compose ps
