# Desktop Packaging (Optional Tauri Integration)

FlexSpeak AI's Next.js frontend (`http://localhost:3000`) and FastAPI backend (`http://127.0.0.1:8000`) can be wrapped as a native Windows 10/11 desktop app using **Tauri v2**:

1. Install Rust (`rustup`) and the Tauri CLI (`npm install -D @tauri-apps/cli`).
2. Run `npx tauri init` inside `frontend/` pointing `devUrl` to `http://localhost:3000` and `frontendDist` to `../out` (or spawn the FastAPI sidecar via Tauri shell plugin).
3. Run `npx tauri build` to produce an `.msi` / `.exe` installer for Windows 10 and Windows 11.
