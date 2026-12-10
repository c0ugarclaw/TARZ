import asyncio
import json
import os
import re
import fitz  # PyMuPDF
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response, StreamingResponse
from langchain_ollama import ChatOllama

from backend.config import settings
from backend.prompts import RAG_SYSTEM_PROMPT
from backend.schemas import ChatRequest
from backend.services.vector_store import get_vector_store
from backend.services.web_search import search_web

router = APIRouter(prefix="/api", tags=["chat"])

FORMULA_CUES = ("formula", "formulas", "formula sheet", "equations", "equation", "derive", "derivation")


def _safe_notebook_dir(notebook_id: str) -> str:
    safe_id = "".join(c if c.isalnum() or c in ("_", "-") else "_" for c in (notebook_id or ""))
    return os.path.join(settings.data_dir, safe_id)


def _notebook_has_pdfs(notebook_id: str) -> bool:
    if not notebook_id:
        return False
    nb_dir = _safe_notebook_dir(notebook_id)
    if not os.path.isdir(nb_dir):
        return False
    try:
        return any(f.lower().endswith(".pdf") for f in os.listdir(nb_dir))
    except OSError:
        return False


def _is_formula_sheet_request(question: str) -> bool:
    q = (question or "").lower()
    return any(cue in q for cue in FORMULA_CUES)


def _sanitize_history_for_prompt(history: list, is_formula_req: bool) -> list[tuple[str, str]]:
    """Keep recent turns while trimming bloated formula dumps that cause repetition loops."""
    messages: list[tuple[str, str]] = []
    for msg in (history or [])[-6:]:
        role = "human" if getattr(msg, "role", "user") == "user" else "assistant"
        content = (getattr(msg, "content", "") or "").strip()
        if not content:
            continue
        if role == "assistant" and is_formula_req and len(content) > 1200:
            content = content[:1200].rstrip() + "\n...[previous formula output trimmed to avoid repetition]..."
        messages.append((role, content))
    return messages


@router.get("/page-image")
async def get_pdf_page_image(
    notebook_id: str = Query(...),
    filename: str = Query(...),
    page: int = Query(1, ge=1),
):
    """Render a 1-indexed PDF page as a PNG image for diagram/figure viewing."""
    nb_dir = os.path.abspath(_safe_notebook_dir(notebook_id))
    safe_name = os.path.basename(filename)
    pdf_path = os.path.abspath(os.path.join(nb_dir, safe_name))

    if not pdf_path.startswith(nb_dir + os.sep) or not os.path.isfile(pdf_path):
        raise HTTPException(status_code=404, detail="PDF file not found.")

    try:
        with fitz.open(pdf_path) as doc:
            if len(doc) == 0:
                raise HTTPException(status_code=400, detail="PDF has no pages.")
            page_idx = min(max(page - 1, 0), len(doc) - 1)
            pix = doc[page_idx].get_pixmap(matrix=fitz.Matrix(1.6, 1.6), alpha=False)
            img_bytes = pix.tobytes("png")
        return Response(
            content=img_bytes,
            media_type="image/png",
            headers={"Cache-Control": "public, max-age=3600"},
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to render page: {exc}")


@router.post("/chat")
async def chat_stream(req: ChatRequest):
    model_name = req.model or settings.default_chat_model
    is_formula_req = _is_formula_sheet_request(req.question)
    context_blocks: list[str] = []
    source_labels: list[str] = []
    page_refs: list[dict] = []

    if req.notebook_id and _notebook_has_pdfs(req.notebook_id):
        try:
            vector_store = get_vector_store(req.notebook_id)
            scored_docs = await asyncio.to_thread(
                vector_store.similarity_search_with_relevance_scores,
                req.question,
                k=settings.chat_top_k,
                score_threshold=settings.similarity_threshold,
            )
            for d, _score in scored_docs:
                src = d.metadata.get("source", "Document")
                page = int(d.metadata.get("page", 1))
                context_blocks.append(f"[Document: {src}, Page {page}]\n{d.page_content}")
                label = f"{src} · p.{page}"
                if label not in source_labels:
                    source_labels.append(label)
                    page_refs.append({"source": src, "page": page})
        except Exception:
            pass

    if getattr(req, "web_search", False):
        try:
            search_q = (getattr(req, "web_query", None) or "").strip() or req.question
            web_results = await asyncio.to_thread(search_web, search_q)
            for item in web_results or []:
                context_blocks.append(
                    f"[Web: {item.get('title', 'Web Result')}]({item.get('href', '')})\n{item.get('body', '')}"
                )
                web_label = f"WEB: {str(item.get('title', 'Result'))[:28]}"
                if web_label not in source_labels:
                    source_labels.append(web_label)
        except Exception:
            pass

    system_prompt = RAG_SYSTEM_PROMPT
    if is_formula_req:
        system_prompt = (
            f"{RAG_SYSTEM_PROMPT}\n\n"
            "STRICT FORMULA SHEET RULES: List each formula ONCE with its name, variables, and meaning. "
            "Never repeat sections, equations, or bullet points, and stop as soon as the sheet is complete."
        )

    messages: list[tuple[str, str]] = [("system", system_prompt)]
    messages.extend(_sanitize_history_for_prompt(req.history or [], is_formula_req))

    if context_blocks:
        joined_context = "\n\n---\n\n".join(context_blocks)
        user_payload = (
            f"REFERENCE MATERIAL:\n{joined_context}\n\n"
            f"USER QUESTION:\n{req.question}"
        )
    else:
        user_payload = req.question

    messages.append(("human", user_payload))

    temp = 0.15 if is_formula_req else req.temperature
    llm = ChatOllama(
        model=model_name,
        base_url=settings.ollama_base_url,
        temperature=temp,
        repeat_penalty=1.18 if is_formula_req else 1.05,
        num_predict=900,
    )

    async def event_generator():
        yield f"data: {json.dumps({'type': 'sources', 'sources': source_labels, 'page_refs': page_refs})}\n\n"
        try:
            async for chunk in llm.astream(messages):
                if chunk.content:
                    yield f"data: {json.dumps({'type': 'token', 'content': chunk.content})}\n\n"
        except Exception as exc:
            err_msg = f"\n\n- **MODEL ERROR:** {exc}"
            yield f"data: {json.dumps({'type': 'token', 'content': err_msg})}\n\n"
        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")