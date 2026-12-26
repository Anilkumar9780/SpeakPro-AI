"""Local Ollama LLM client with streaming, auto-model resolution, latency measurement, and embedding support."""

from __future__ import annotations

import json
import time
from collections.abc import AsyncGenerator
from typing import Any

import httpx

from backend.core.config import settings


class OllamaClient:
    """Async client for local Ollama inference."""

    def __init__(self, base_url: str | None = None) -> None:
        self.base_url = (base_url or settings.ollama_base_url).rstrip("/")
        self._cached_models: list[str] = []
        self._client: httpx.AsyncClient | None = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(120.0, connect=5.0),
                limits=httpx.Limits(max_keepalive_connections=4, max_connections=8),
            )
        return self._client

    async def health(self) -> dict[str, Any]:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                data = resp.json()
                models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
                self._cached_models = models
                return {"connected": True, "models": models, "url": self.base_url}
        except Exception as exc:
            return {"connected": False, "models": [], "url": self.base_url, "error": str(exc)}

    async def resolve_chat_model(self, requested: str | None = None) -> str:
        """Return requested model if installed, otherwise pick best installed chat model."""
        target = requested or settings.default_llm_model
        if not self._cached_models:
            await self.health()
        models = self._cached_models
        if not models:
            return target
        if target in models:
            return target
        # Prefer general chat models over coder/embedding models
        preferred_order = [
            "qwen3.5:4b",
            "qwen2.5:3b",
            "qwen3.5:2b",
            "qwen2.5:7b",
            "llama3.1:8b",
            "qwen2.5:1.5b",
        ]
        for cand in preferred_order:
            if cand in models:
                return cand
        for m in models:
            if "embed" not in m.lower():
                return m
        return target

    async def resolve_embed_model(self, fallback: str | None = None) -> str:
        if not self._cached_models:
            await self.health()
        for m in self._cached_models:
            if "embed" in m.lower():
                return m
        return await self.resolve_chat_model(fallback)

    def _build_payload(
        self,
        model: str,
        messages: list[dict[str, str]],
        stream: bool,
        temperature: float,
        format_json: bool = False,
        max_tokens: int | None = None,
    ) -> dict[str, Any]:
        options: dict[str, Any] = {"temperature": temperature, "num_ctx": 4096}
        if max_tokens is not None:
            options["num_predict"] = max_tokens
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "stream": stream,
            "keep_alive": "30m",
            "options": options,
        }
        # Disable chain-of-thought thinking tokens on qwen3/qwen3.5 for low-latency voice coaching
        if "qwen3" in model.lower():
            payload["think"] = False
        if format_json:
            payload["format"] = "json"
        return payload

    async def warmup_chat(self, model: str | None = None) -> bool:
        """Pre-load the chat model into VRAM so Turn 1 has warm latency."""
        try:
            target_model = await self.resolve_chat_model(model)
            payload = self._build_payload(
                target_model,
                [{"role": "user", "content": "hi"}],
                stream=False,
                temperature=0.0,
                max_tokens=1,
            )
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(f"{self.base_url}/api/chat", json=payload)
                return resp.status_code == 200
        except Exception:
            return False

    async def chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.6,
        format_json: bool = False,
    ) -> tuple[str, float]:
        """Run a non-streaming chat completion and return (content, latency_ms)."""
        target_model = await self.resolve_chat_model(model)
        payload = self._build_payload(target_model, messages, stream=False, temperature=temperature, format_json=format_json)

        start = time.perf_counter()
        client = self._get_client()
        resp = await client.post(f"{self.base_url}/api/chat", json=payload)
        resp.raise_for_status()
        data = resp.json()
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        content = data.get("message", {}).get("content", "").strip()
        return content, latency_ms

    async def stream_chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.6,
        max_tokens: int | None = None,
    ) -> AsyncGenerator[str, None]:
        """Stream response tokens from Ollama."""
        target_model = await self.resolve_chat_model(model)
        payload = self._build_payload(
            target_model, messages, stream=True, temperature=temperature, max_tokens=max_tokens
        )
        client = self._get_client()
        async with client.stream("POST", f"{self.base_url}/api/chat", json=payload) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    token = chunk.get("message", {}).get("content", "")
                    if token:
                        yield token
                    if chunk.get("done"):
                        break

    async def embed(self, text: str, model: str | None = None) -> list[float] | None:
        """Generate a local embedding via Ollama if available."""
        target_model = await self.resolve_embed_model(model)
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{self.base_url}/api/embed",
                    json={"model": target_model, "input": text},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    embeddings = data.get("embeddings")
                    if embeddings and isinstance(embeddings[0], list):
                        return embeddings[0]
        except Exception:
            return None
        return None


ollama_client = OllamaClient()
