import re
from functools import lru_cache
from langchain_ollama import OllamaEmbeddings
from langchain_qdrant import QdrantVectorStore
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams

from backend.config import settings


def collection_name_for(notebook_id: str) -> str:
    safe = re.sub(r"[^a-zA-Z0-9_-]", "_", notebook_id)
    return f"tarz_{safe}"


@lru_cache(maxsize=1)
def get_qdrant_client() -> QdrantClient:
    return QdrantClient(path=settings.qdrant_path)


@lru_cache(maxsize=1)
def get_embeddings() -> OllamaEmbeddings:
    return OllamaEmbeddings(
        model=settings.embedding_model,
        base_url=settings.ollama_base_url,
    )


def ensure_collection(collection_name: str) -> None:
    client = get_qdrant_client()
    existing = [c.name for c in client.get_collections().collections]
    if collection_name not in existing:
        sample_vec = get_embeddings().embed_query("dimension probe")
        client.create_collection(
            collection_name=collection_name,
            vectors_config=VectorParams(size=len(sample_vec), distance=Distance.COSINE),
        )


def get_vector_store(notebook_id: str) -> QdrantVectorStore:
    col_name = collection_name_for(notebook_id)
    ensure_collection(col_name)
    return QdrantVectorStore(
        client=get_qdrant_client(),
        collection_name=col_name,
        embedding=get_embeddings(),
    )