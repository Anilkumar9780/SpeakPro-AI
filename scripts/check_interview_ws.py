"""Exercise a real FlexSpeak server. Run with .venv/Scripts/python scripts/check_interview_ws.py."""

import asyncio
import io
import json
import wave
from datetime import datetime

import httpx
import websockets


def log(*args):
    print(datetime.now().isoformat(timespec="milliseconds"), *args, flush=True)


async def main():
    base = "http://127.0.0.1:8000/api/v1/interviews"
    async with httpx.AsyncClient(timeout=30) as client:
        created = await client.post(base, json={
            "candidate_name": "Anil Kumar",
            "target_role": "Frontend Developer (React / Next.js)",
            "interview_type": "HR Interview",
            "duration_minutes": 30,
        })
        iid = created.raise_for_status().json()["id"]
        try:
            # The application starts via REST. Connecting triggers the opening automatically.
            (await client.post(f"{base}/{iid}/start")).raise_for_status()
            log("started", iid)
            async with websockets.connect(f"ws://127.0.0.1:8000/ws/interviews/{iid}?audio=binary") as ws:
                async with asyncio.timeout(120):
                    await check_opening(ws)
        finally:
            (await client.delete(f"{base}/{iid}")).raise_for_status()


async def check_opening(ws):
    events, phrases = [], []
    total = 0
    pending = None
    async for frame in ws:
        if isinstance(frame, bytes):
            log("binary", len(frame))
            assert pending and len(frame) == pending["audio_bytes"]
            with wave.open(io.BytesIO(frame)) as audio:
                assert audio.getframerate() == 24000 and audio.getnchannels() == 1
                assert any(audio.readframes(audio.getnframes()))
            total += len(frame)
            phrases.append(pending["text"])
            pending = None
            continue
        msg = json.loads(frame)
        event = msg.get("state", msg["type"])
        events.append(event)
        log(event, msg.get("text", msg.get("question_text", "")))
        if event == "error":
            raise RuntimeError(msg["message"])
        if event == "opening_question":
            opening = msg["question_text"]
            assert all(s in opening for s in ("Anil", "Frontend Developer", "HR Interview"))
        if event == "ai_audio_chunk":
            assert not pending and msg["seq"] == len(phrases)
            assert msg["tts_engine"] == "kokoro" and msg["wordTimings"] and msg["audioDuration"] > 0
            pending = msg
        if event == "ai_complete":
            assert events[:5] == ["ready", "SESSION_READY", "GENERATING_FIRST_QUESTION",
                                  "opening_question", "tts_started"]
            assert "AI_SPEAKING" in events and "WAITING_FOR_CANDIDATE" not in events
            assert total == msg["audio_bytes"] > 0 and len(phrases) == msg["chunks"]
            assert " ".join(phrases) == opening == msg["question_text"]
            assert msg["progress"]["core_questions_asked"] == 1
            log("verified", total, "bytes")
            return
    raise RuntimeError("Socket closed before ai_complete")


if __name__ == "__main__":
    asyncio.run(main())
