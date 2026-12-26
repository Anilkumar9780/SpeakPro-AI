# SpeakPro AI — Docker Setup Guide

Run the full SpeakPro AI application (Next.js 15 frontend + FastAPI backend + SQLite persistent storage) with a single command:

```powershell
docker compose up -d --build
```

## Architecture

| Service | Container | Image Base | Port | User |
|---|---|---|---|---|
| `frontend` | `speakpro-frontend` | `node:22-alpine` (multi-stage standalone) | `3000:3000` | `nextjs` (1001) |
| `backend` | `speakpro-backend` | `python:3.12-slim` (multi-stage) | `8000:8000` | `appuser` (1001) |
| `ollama` *(optional)* | `speakpro-ollama` | `ollama/ollama:latest` (`--profile ollama-local`) | internal `11434` | — |
| `nginx` *(optional)* | `speakpro-nginx` | `nginx:1.27-alpine` (`--profile proxy`) | `80:80` | — |

- Network: `speakpro-ai-network` (bridge)
- Persistent Volumes:
  - `speakpro_data` → `/app/data` (SQLite databases, account DBs, uploads, dev-mail)
  - `speakpro_models` → `/app/data/models` (Whisper / Kokoro / VAD models)
  - `speakpro_ollama_models` → `/root/.ollama` (when using `--profile ollama-local`)
- Host Ollama connection (default): `http://host.docker.internal:11434`

> Existing Windows Ollama (`127.0.0.1:11434`) is reached automatically via `host.docker.internal:11434` without duplicating large model files or VRAM usage on the RTX 3050 (6 GB).

## Prerequisites

1. Docker Desktop for Windows with WSL2 backend enabled.
2. Existing `.env` file in the repository root (see `.env.example` for template — never commit `.env`).
3. Ensure host ports `3000` and `8000` are free before starting Docker Compose.

## Common Commands

| Action | Command | Script |
|---|---|---|
| Start (build if needed) | `docker compose up -d --build` | `docker-start.bat` |
| Stop (keeps volumes/data) | `docker compose down` | `docker-stop.bat` |
| Rebuild from scratch | `docker compose build --no-cache && docker compose up -d` | `docker-rebuild.bat` |
| Follow logs | `docker compose logs -f` | `docker-logs.bat` |
| Status | `docker compose ps` | — |
| Development hot-reload | `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` | — |
| Optional Nginx reverse proxy | `docker compose --profile proxy up -d` | — |
| Optional containerized Ollama | `docker compose --profile ollama-local up -d` | — |

> Never run `docker compose down -v` during routine work — that deletes named persistent volumes (`speakpro_data`, `speakpro_models`).

## Health Endpoints

- Backend liveness: `http://localhost:8000/health` → `{"status":"ok","service":"speakpro-backend"}`
- Backend readiness (DB check): `http://localhost:8000/health/ready` → `{"status":"ready","database":"ok"}`
- Frontend: `http://localhost:3000`

## Environment & Security Notes

- Browser-facing URLs (`FRONTEND_URL`, `BACKEND_URL`, `NEXT_PUBLIC_API_BASE`, `GOOGLE_REDIRECT_URI`) use `localhost`, never Docker internal hostnames.
- `.env` is excluded by `.dockerignore` and `.gitignore` so secrets are never baked into Docker image layers.
- Google OAuth callback: `http://localhost:8000/api/v1/auth/google/callback`.
- Gmail SMTP (`smtp.gmail.com:587`, STARTTLS) is loaded at runtime from `.env` via `env_file`.
