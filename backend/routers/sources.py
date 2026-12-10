import os
import shutil
import fitz  # PyMuPDF
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from backend.config import settings
from backend.schemas import DeleteSourcesRequest
from backend.services.pdf_ingestor import delete_source_vectors, index_pdf_file
from backend.services.vector_store import collection_name_for, get_qdrant_client

router = APIRouter(prefix="/api", tags=["sources"])


def _notebook_dir(notebook_id: str) -> str:
    safe_id = "".join(c if c.isalnum() or c in ("_", "-") else "_" for c in notebook_id)
    path = os.path.join(settings.data_dir, safe_id)
    os.makedirs(path, exist_ok=True)
    return path


def _pdf_meta(filepath: str) -> dict:
    size_kb = max(1, round(os.path.getsize(filepath) / 1024))
    pages = 0
    try:
        with fitz.open(filepath) as doc:
            pages = len(doc)
    except Exception:
        pass
    return {
        "name": os.path.basename(filepath),
        "pages": pages,
        "size_kb": size_kb,
    }


@router.post("/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    notebook_id: str = Form(...),
):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    nb_dir = _notebook_dir(notebook_id)
    dest_path = os.path.join(nb_dir, file.filename)

    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    chunks_indexed = index_pdf_file(dest_path, notebook_id)
    return {
        "status": "indexed",
        "filename": file.filename,
        "notebook_id": notebook_id,
        "chunks": chunks_indexed,
    }


@router.get("/sources")
async def list_sources(notebook_id: str = Query(...)):
    nb_dir = _notebook_dir(notebook_id)
    sources = [
        _pdf_meta(os.path.join(nb_dir, f))
        for f in sorted(os.listdir(nb_dir))
        if f.lower().endswith(".pdf")
    ]
    return {"notebook_id": notebook_id, "sources": sources}


@router.post("/sources/delete")
async def delete_sources(req: DeleteSourcesRequest):
    nb_dir = _notebook_dir(req.notebook_id)
    for fname in req.filenames:
        file_path = os.path.join(nb_dir, fname)
        if os.path.exists(file_path):
            os.remove(file_path)
        delete_source_vectors(req.notebook_id, fname)

    return {"status": "deleted", "filenames": req.filenames}


@router.delete("/notebooks/{notebook_id}")
async def delete_notebook(notebook_id: str):
    nb_dir = _notebook_dir(notebook_id)
    if os.path.exists(nb_dir):
        shutil.rmtree(nb_dir)

    client = get_qdrant_client()
    col_name = collection_name_for(notebook_id)
    existing = [c.name for c in client.get_collections().collections]
    if col_name in existing:
        client.delete_collection(col_name)

    return {"status": "deleted", "notebook_id": notebook_id}