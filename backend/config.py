import os
import sys
from pathlib import Path
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _get_app_storage_root() -> Path:
    """Return %LOCALAPPDATA%\\TARZ when running as a frozen .exe, or project root in dev."""
    if getattr(sys, "frozen", False):
        local_app_data = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        root = Path(local_app_data) / "TARZ"
    else:
        root = Path(__file__).resolve().parent.parent
    root.mkdir(parents=True, exist_ok=True)
    return root


def _default_dir(folder_name: str) -> str:
    path = _get_app_storage_root() / folder_name
    path.mkdir(parents=True, exist_ok=True)
    return str(path)


def _resolve_frontend_dist() -> str:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return str(Path(sys._MEIPASS) / "frontend" / "dist")
    return str(Path(__file__).resolve().parent.parent / "frontend" / "dist")


class Settings(BaseSettings):
    app_name: str = "T.A.R.Z"
    version: str = "1.0.0-beta.5"
    app_version: str = "1.0.0-beta.5"

    # Server Configuration
    host: str = "127.0.0.1"
    port: int = 8000

    # Local Ollama Configuration
    ollama_base_url: str = "http://127.0.0.1:11434"
    default_chat_model: str = "qwen2.5:3b"
    embedding_model: str = "nomic-embed-text"

    # Storage & Bundle Paths
    data_dir: str = _default_dir("data")
    qdrant_dir: str = _default_dir("qdrant_db")
    qdrant_path: str | None = None
    frontend_dist_dir: str = _resolve_frontend_dist()

    # RAG Retrieval, Quiz, Web Search & Chunking Parameters
    chunk_size: int = 900
    chunk_overlap: int = 150
    chat_top_k: int = 4
    quiz_top_k: int = 6
    similarity_threshold: float = 0.45
    web_max_results: int = 5

    @model_validator(mode="after")
    def _sync_qdrant_paths(self) -> "Settings":
        if not self.qdrant_path:
            self.qdrant_path = self.qdrant_dir
        elif not self.qdrant_dir:
            self.qdrant_dir = self.qdrant_path
        Path(self.qdrant_path).mkdir(parents=True, exist_ok=True)
        return self

    model_config = SettingsConfigDict(
        env_prefix="TARZ_",
        env_file=".env",
        extra="ignore",
    )


settings = Settings()