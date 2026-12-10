import os
import fitz  # PyMuPDF
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from qdrant_client.models import FieldCondition, Filter, MatchValue

from backend.config import settings
from backend.services.vector_store import collection_name_for, get_qdrant_client, get_vector_store


def index_pdf_file(filepath: str, notebook_id: str) -> int:
    filename = os.path.basename(filepath)

    # Remove any existing vectors for this filename first to prevent duplicates on re-upload
    delete_source_vectors(notebook_id, filename)

    raw_docs: list[Document] = []
    with fitz.open(filepath) as pdf:
        for page_idx, page in enumerate(pdf, start=1):
            text = page.get_text("text").strip()
            if not text:
                continue
            raw_docs.append(
                Document(
                    page_content=text,
                    metadata={
                        "source": filename,
                        "page": page_idx,
                        "notebook_id": notebook_id,
                    },
                )
            )

    if not raw_docs:
        return 0

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = splitter.split_documents(raw_docs)

    if not chunks:
        return 0

    vector_store = get_vector_store(notebook_id)
    vector_store.add_documents(chunks)
    return len(chunks)


def delete_source_vectors(notebook_id: str, filename: str) -> None:
    client = get_qdrant_client()
    col_name = collection_name_for(notebook_id)
    existing = [c.name for c in client.get_collections().collections]
    if col_name not in existing:
        return

    client.delete(
        collection_name=col_name,
        points_selector=Filter(
            must=[
                FieldCondition(
                    key="metadata.source",
                    match=MatchValue(value=filename),
                )
            ]
        ),
    )