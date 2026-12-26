# Mobile App, LAN Pairing & Self-Hosted Deployment Guide

## 1. Connecting Mobile App to Your Windows Laptop (Mode 1)
1. Start the backend on your laptop via `start.bat` (or `uvicorn backend.main:app --host 0.0.0.0 --port 8000` when you explicitly enable LAN access).
2. Open **Settings** on the Web UI (`http://localhost:3000/settings`) and click **Generate Pairing Code**.
3. Open **FlexSpeak AI** on Android/iOS → **Profile → AI Server Connection**.
4. Enter your laptop's LAN URL (e.g. `http://192.168.1.25:8000`) and the 6-character pairing code (or paste the QR payload).
5. Your mobile device receives a signed device token stored in `expo-secure-store`. Ollama stays bound to `127.0.0.1:11434` on your laptop and is never exposed directly to the network.

## 2. Android APK / AAB & iOS Build Instructions
- **Expo Development Build**:
  ```bat
  cd apps\mobile
  npm install
  npx expo start --dev-client
  ```
- **Android APK (Local)**: Requires JDK 17 + Android SDK (`ANDROID_HOME`). Run `scripts\build-android.bat`.
- **Android AAB (Play Store)**: Run `scripts\build-android.bat aab` (uses `apps/mobile/eas.json` `production` profile).
- **iOS Build**: Configured in `apps/mobile/app.json` (`bundleIdentifier: ai.flexspeak.coach`, background audio & microphone permissions). Building an `.ipa` requires macOS with Xcode or EAS Build (`eas build --platform ios`).

## 3. Self-Hosted Server (Mode 3 - Optional)
```bash
cd infrastructure/docker
docker compose up -d
```
Includes FastAPI, PostgreSQL 16, Redis 7, and Caddy HTTPS/WSS reverse proxy.
