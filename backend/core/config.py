from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_DATA_DIR = ROOT_DIR / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "FlexSpeak AI"
    host: str = "127.0.0.1"
    port: int = 8000
    frontend_origin: str = "http://localhost:3000"

    data_dir: Path = DEFAULT_DATA_DIR
    models_dir: Path = DEFAULT_DATA_DIR / "models"
    database_url: str = f"sqlite:///{(DEFAULT_DATA_DIR / 'flexspeak.db').as_posix()}"
    save_audio_recordings: bool = False

    ollama_base_url: str = "http://127.0.0.1:11434"
    default_llm_model: str = "qwen2.5:3b"

    whisper_model: str = "base.en"
    whisper_device: str = "auto"
    whisper_compute_type: str = "auto"

    tts_engine: str = "kokoro"
    tts_voice: str = "af_heart"
    tts_speed: float = 1.0

    vad_silence_ms: int = 900
    vad_threshold: float = 0.5


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
settings.models_dir.mkdir(parents=True, exist_ok=True)
