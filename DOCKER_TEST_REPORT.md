# SpeakPro AI — Docker Test Report

Date: 2026-12-26  
Docker Engine: `29.10.2`  
Docker Compose: `v5.8.1`

## 1. Configuration Validation

| Check | Result |
|---|---|
| `docker compose config --quiet` | **PASS** (`VALID`) |
| `docker compose -f docker-compose.yml -f docker-compose.dev.yml config --quiet` | **PASS** (`VALID`) |

## 2. Build Issues Encountered & Fixed

1. **Frontend workspace `node_modules` hoisting mismatch** (`next: not found`, exit 127)
   - Fix: Updated `frontend/Dockerfile` to install deterministically from `frontend/package-lock.json` and use `FROM deps AS builder`.
2. **Build-time Google Fonts network failure** (`next/font/google` failed to fetch `Inter` and `Plus Jakarta Sans` inside Docker builder)
   - Fix: Replaced build-time font downloads in `frontend/src/app/layout.tsx` with browser `<link>` loading and explicit CSS font variables in `frontend/src/app/globals.css`.
3. **Explicit `python-dotenv` dependency**
   - Fix: Added `python-dotenv>=1.0.1` to `backend/requirements.txt`.

Final build (`docker compose build`): **PASS** (both `flexspeak-backend` and `flexspeak-frontend` built cleanly, exit code `0`).

## 3. Running Containers & Non-Root Verification

| Container | Status | Ports | Runtime User |
|---|---|---|---|
| `speakpro-backend` | `Up (healthy)` | `0.0.0.0:8000->8000/tcp` | `uid=1001(appuser) gid=1001(appgroup)` |
| `speakpro-frontend` | `Up (healthy)` | `0.0.0.0:3000->3000/tcp` | `uid=1001(nextjs) gid=65533(nogroup)` |

## 4. Live Endpoint & Integration Checks

| Check | Result |
|---|---|
| `GET http://localhost:8000/health` | **PASS** (`{"status":"ok"}`) |
| `GET http://localhost:8000/health/ready` | **PASS** (`{"status":"ready","database":"ok"}`) |
| `GET http://localhost:3000/` | **PASS** (`200 OK`) |
| `GET http://localhost:3000/login` | **PASS** (`200 OK`) |
| `GET http://localhost:3000/register` | **PASS** (`200 OK`) |
| `GET http://localhost:8000/api/v1/auth/google?next=/dashboard` | **PASS** (`303` to `accounts.google.com`, `prompt=select_account`) |
| `GET http://localhost:8000/api/v1/auth/me` (unauthenticated) | **PASS** (`401`) |
| `OPTIONS /api/v1/auth/me` (CORS `Origin: http://localhost:3000`) | **PASS** (`200`, credentials allowed) |
| Backend container DNS for `smtp.gmail.com` | **PASS** (`192.178.158.109`, port `587`, `starttls=True`, `ssl=False`) |
| Backend container reachability to Windows Ollama (`host.docker.internal:11434/api/tags`) | **PASS** (`200 OK`) |

## 5. Persistent Storage & Networking

- Bridge network created: `speakpro-ai-network`
- Named volumes created: `speakpro_data`, `speakpro_models`
- Optional profiles defined: `ollama-local` (with `speakpro_ollama_models`), `proxy` (`nginx:1.27-alpine`)

## 6. Notes

- No Redis/Celery containers were added because the application does not require them.
- Existing SQLite database architecture was preserved via persistent named volume `speakpro_data` without destructive migration.
- `.env` is excluded from all Docker build contexts and images; no secrets were printed or logged.
- Live real Google login in a browser and real Gmail inbox delivery remain manual user confirmations.
