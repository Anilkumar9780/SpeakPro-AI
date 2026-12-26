# FlexSpeak AI — Known Issues & Limitations (Module 1)

1. **Kokoro-ONNX Runs on CPU (`onnxruntime`)**:
   - Currently `kokoro-onnx` synthesizes on CPU, which takes ~1.5–4s per phrase depending on sentence length. Switching `onnxruntime` to `onnxruntime-gpu` (CUDA) or using shorter phrases reduces TTFA further.
2. **Physical Device Testing Pending**:
   - Automated tests verify VAD, STT, TTS, WebSocket streaming, barge-in cancellation, and live Ollama inference using simulated PCM16 audio fixtures. Live browser microphone echo cancellation (especially laptop speakers without headphones) and 30-minute continuous wall-clock sessions require manual verification in Chrome/Edge.
3. **Playwright E2E Browser Suite**:
   - Playwright browser automation is not installed in the workspace; frontend verification currently uses `tsc --noEmit`, `next build`, and HTTP/CSS/WS endpoint probes.
