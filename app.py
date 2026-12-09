import os
import sys
import re
import shutil
import json
import asyncio
from urllib.parse import urlparse
import httpx
import fitz  # PyMuPDF
from ddgs import DDGS
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from rapidocr_onnxruntime import RapidOCR
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_qdrant import QdrantVectorStore
from langchain_ollama import ChatOllama, OllamaEmbeddings
from langchain_core.prompts import ChatPromptTemplate
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, Filter, FieldCondition, MatchValue

from models_registry import CURATED_MODELS

if getattr(sys, "frozen", False):
    BASE_DIR = sys._MEIPASS
    USER_DATA_DIR = os.path.join(os.environ.get("LOCALAPPDATA", os.path.expanduser("~")), "TARZ")
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    USER_DATA_DIR = BASE_DIR

DATA_DIR = os.path.join(USER_DATA_DIR, "data")
DB_PATH = os.path.join(USER_DATA_DIR, "qdrant_db")
DIST_DIR = os.environ.get("TARZ_STATIC_DIR", os.path.join(BASE_DIR, "frontend", "dist"))

EMBEDDING_MODEL = "nomic-embed-text"
EMBEDDING_DIM = 768
DEFAULT_MODEL = "qwen2.5:3b"
OLLAMA_BASE_URL = "http://localhost:11434"

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(DB_PATH, exist_ok=True)

app = FastAPI(title="T.A.R.Z — 16-Bit Notebook Terminal")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

embeddings = OllamaEmbeddings(model=EMBEDDING_MODEL, base_url=OLLAMA_BASE_URL)
client = QdrantClient(path=DB_PATH)

_ocr_engine = None


def get_ocr_engine():
    global _ocr_engine
    if _ocr_engine is None:
        _ocr_engine = RapidOCR()
    return _ocr_engine


def safe_id(notebook_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", notebook_id or "default")
    return cleaned[:48] or "default"


def get_notebook_dir(notebook_id: str) -> str:
    nb_dir = os.path.join(DATA_DIR, safe_id(notebook_id))
    os.makedirs(nb_dir, exist_ok=True)
    return nb_dir


def get_vector_store(notebook_id: str) -> QdrantVectorStore:
    col_name = f"tarz_nb_{safe_id(notebook_id)}"
    if not client.collection_exists(col_name):
        client.create_collection(
            collection_name=col_name,
            vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
        )
    return QdrantVectorStore(
        client=client,
        collection_name=col_name,
        embedding=embeddings,
    )


def run_web_search(query: str, max_results: int = 4) -> tuple[str, list[str]]:
    """Fetches live web snippets via DuckDuckGo without requiring an API key."""
    try:
        blocks = []
        domains = []
        with DDGS() as ddgs:
            results = list(ddgs.text(query, max_results=max_results))
        for r in results:
            title = r.get("title", "Web Result")
            href = r.get("href", "")
            body = r.get("body", "")
            domain = urlparse(href).netloc.replace("www.", "") or "web"
            blocks.append(f"[WEB: {title} ({domain})]\n{body}")
            label = f"🌐 {domain}"
            if label not in domains:
                domains.append(label)
        return "\n---\n".join(blocks), domains
    except Exception:
        return "", []


def build_web_query(question: str, web_query: str, pdf_docs: list[Document]) -> str:
    """Builds a focused search engine query from generated context or PDF key terms."""
    if web_query.strip():
        cleaned = re.sub(r"[#*_`$\\(){}\[\]]", " ", web_query)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return cleaned[:180]

    q_clean = question.strip()
    if len(q_clean.split()) <= 5 and pdf_docs:
        first_line = pdf_docs[0].page_content.strip().splitlines()[0][:80]
        return f"{q_clean} {first_line}".strip()[:180]
    return q_clean[:180]


notebook_prompt_template = ChatPromptTemplate.from_messages([
    (
        "system",
        "You are T.A.R.Z, a retro-console exam prep assistant. Use the provided NOTEBOOK SOURCES as your primary authority. "
        "If WEB SEARCH RESULTS are also provided, use them to expand explanations, give real-world context, or fill missing gaps.\n\n"
        "STRICT FORMATTING & ANTI-LOOP RULES:\n"
        "1. Organize your answer into clear, scannable bullet points (`- `) and numbered steps.\n"
        "2. NEVER repeat the same formula, sentence, or bullet point twice.\n"
        "3. Wrap block equations in `$$ ... $$` on their own line and inline symbols in `$ ... $`. NEVER put backticks around math.\n"
        "4. Highlight **key terms, formulas, and definitions** in bold.\n"
        "5. Cite exact source files/pages e.g. `(Notes.pdf · p.4)` or web domains e.g. `(wikipedia.org)`.\n"
        "6. Once all distinct relevant points are listed, STOP immediately.\n\n"
        "CONVERSATION HISTORY:\n{chat_history}\n\n"
        "NOTEBOOK SOURCES:\n{context}\n\n"
        "WEB SEARCH RESULTS:\n{web_context}",
    ),
    ("human", "{question}"),
])

quiz_prompt_template = ChatPromptTemplate.from_messages([
    (
        "system",
        "You are an exam question generator. You MUST generate EXACTLY {num_questions} distinct multiple-choice questions "
        "based strictly on the provided SOURCES.\n"
        "Return ONLY valid JSON matching this exact schema with {num_questions} items in the `questions` array:\n"
        '{{"questions": [\n'
        '  {{"question": "Question 1 text...", "options": ["Option A", "Option B", "Option C", "Option D"], "answer_index": 0, "explanation": "Reason with citation e.g. (Notes.pdf · p.2)"}},\n'
        '  {{"question": "Question 2 text...", "options": ["Option A", "Option B", "Option C", "Option D"], "answer_index": 2, "explanation": "Reason with citation"}}\n'
        ']}}\n'
        "CRITICAL RULES:\n"
        "- Do NOT stop after 1 question. Output ALL {num_questions} questions inside `questions`.\n"
        "- Each question must have 4 distinct options and integer `answer_index` (0, 1, 2, or 3).\n"
        "- Avoid repeating any of these already-generated questions:\n{avoid_list}\n"
        "- Use LaTeX (`$...$`) for math symbols where appropriate, escaping backslashes in JSON (`\\\\frac`).\n\n"
        "SOURCES:\n{context}",
    ),
    ("human", "Create {num_questions} different exam MCQs now."),
])


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    question: str
    history: list[ChatMessage] = []
    notebook_id: str = "default"
    model: str = DEFAULT_MODEL
    temperature: float = 0.2
    web_search: bool = False
    web_query: str = ""


class QuizRequest(BaseModel):
    notebook_id: str = "default"
    num_questions: int = 5
    topic: str = ""
    model: str = DEFAULT_MODEL


class DeleteSourcesRequest(BaseModel):
    notebook_id: str = "default"
    filenames: list[str]


class PullRequest(BaseModel):
    model: str


@app.get("/api/models")
async def list_models():
    installed_names = set()
    try:
        async with httpx.AsyncClient(timeout=5.0) as http:
            res = await http.get(f"{OLLAMA_BASE_URL}/api/tags")
            installed_names = {m["name"] for m in res.json().get("models", [])}
    except Exception:
        pass

    catalog = []
    curated_ids = set()
    for item in CURATED_MODELS:
        curated_ids.add(item["id"])
        is_installed = (
            item["id"] in installed_names
            or f"{item['id']}:latest" in installed_names
        )
        catalog.append({**item, "installed": is_installed})

    for name in sorted(installed_names):
        if name not in curated_ids and not name.startswith(EMBEDDING_MODEL):
            catalog.append({
                "id": name,
                "name": name,
                "tag": "LOCAL",
                "size": "Local",
                "description": "Installed in your local Ollama library.",
                "provider": "ollama",
                "installed": True,
            })

    return {"models": catalog}


@app.post("/api/models/pull")
async def pull_model(req: PullRequest):
    async def pull_stream():
        async with httpx.AsyncClient(timeout=None) as http:
            async with http.stream(
                "POST",
                f"{OLLAMA_BASE_URL}/api/pull",
                json={"name": req.model, "stream": True},
            ) as res:
                async for line in res.aiter_lines():
                    if not line:
                        continue
                    data = json.loads(line)
                    total = data.get("total", 0)
                    completed = data.get("completed", 0)
                    pct = round((completed / total) * 100) if total else 0
                    yield f"data: {json.dumps({'status': data.get('status', ''), 'percent': pct})}\n\n"

    return StreamingResponse(pull_stream(), media_type="text/event-stream")


def index_pdf_file(fpath: str, fname: str, vector_store: QdrantVectorStore) -> int:
    splitter = RecursiveCharacterTextSplitter(chunk_size=750, chunk_overlap=80)
    doc = fitz.open(fpath)
    raw_docs = []
    ocr_engine = None

    for idx, page in enumerate(doc):
        text = page.get_text("text").strip()
        if len(text) < 30 and page.get_images(full=True):
            if ocr_engine is None:
                ocr_engine = get_ocr_engine()
            pix = page.get_pixmap(dpi=110, colorspace=fitz.csGRAY)
            result, _ = ocr_engine(pix.tobytes("png"))
            text = "\n".join(line[1] for line in result) if result else ""
        if text.strip():
            raw_docs.append(
                Document(page_content=text, metadata={"file_name": fname, "page": idx + 1})
            )

    doc.close()
    chunks = splitter.split_documents(raw_docs)
    if chunks:
        vector_store.add_documents(chunks)
    return len(chunks)


@app.get("/api/sources")
async def list_sources(notebook_id: str = "default"):
    nb_dir = get_notebook_dir(notebook_id)
    sources = []
    for fname in sorted(os.listdir(nb_dir)):
        if fname.lower().endswith(".pdf"):
            fpath = os.path.join(nb_dir, fname)
            try:
                doc = fitz.open(fpath)
                pages = len(doc)
                doc.close()
            except Exception:
                pages = 0
            sources.append({
                "name": fname,
                "pages": pages,
                "size_kb": round(os.path.getsize(fpath) / 1024, 1),
            })
    return {"sources": sources}


@app.post("/api/upload")
async def upload_pdf(file: UploadFile = File(...), notebook_id: str = Form("default")):
    nb_dir = get_notebook_dir(notebook_id)
    dest_path = os.path.join(nb_dir, file.filename)
    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    vector_store = get_vector_store(notebook_id)
    chunk_count = await asyncio.to_thread(index_pdf_file, dest_path, file.filename, vector_store)
    return {"status": "indexed", "file": file.filename, "chunks": chunk_count}


@app.post("/api/sources/delete")
async def delete_sources(req: DeleteSourcesRequest):
    nb_dir = get_notebook_dir(req.notebook_id)
    col_name = f"tarz_nb_{safe_id(req.notebook_id)}"
    to_remove = set(req.filenames)

    for fname in to_remove:
        clean_name = os.path.basename(fname)
        fpath = os.path.join(nb_dir, clean_name)
        if os.path.isfile(fpath):
            os.remove(fpath)
        if client.collection_exists(col_name):
            client.delete(
                collection_name=col_name,
                points_selector=Filter(
                    must=[FieldCondition(key="metadata.file_name", match=MatchValue(value=clean_name))]
                ),
            )

    return {"status": "deleted", "removed": list(to_remove)}


@app.delete("/api/notebooks/{notebook_id}")
async def delete_notebook_data(notebook_id: str):
    nb_dir = os.path.join(DATA_DIR, safe_id(notebook_id))
    if os.path.isdir(nb_dir):
        shutil.rmtree(nb_dir, ignore_errors=True)
    col_name = f"tarz_nb_{safe_id(notebook_id)}"
    if client.collection_exists(col_name):
        client.delete_collection(col_name)
    return {"status": "removed"}


def parse_quiz_json(raw: str) -> list[dict]:
    match = re.search(r"\{[\s\S]*\}", raw)
    if not match:
        return []

    json_str = match.group(0)
    json_str = re.sub(r",\s*([}\]])", r"\1", json_str)
    json_str = re.sub(r'\\(?!["\\/bfnrtu])', r"\\\\", json_str)

    parsed = json.loads(json_str)

    candidates = []
    if isinstance(parsed.get("questions"), list):
        candidates = parsed["questions"]
    elif "question" in parsed and "options" in parsed:
        candidates = [parsed]
    else:
        for val in parsed.values():
            if isinstance(val, dict) and "question" in val and "options" in val:
                candidates.append(val)
            elif isinstance(val, list):
                candidates.extend(val)

    valid = []
    for q in candidates:
        if (
            isinstance(q, dict)
            and isinstance(q.get("question"), str)
            and isinstance(q.get("options"), list)
            and len(q["options"]) >= 2
        ):
            opts = [str(opt) for opt in q["options"][:4]]
            while len(opts) < 4:
                opts.append("None of the above")
            valid.append({
                "question": q["question"].strip(),
                "options": opts,
                "answer_index": int(q.get("answer_index", 0)) % 4,
                "explanation": str(q.get("explanation", "")).strip(),
            })
    return valid


@app.post("/api/quiz")
async def generate_quiz(req: QuizRequest):
    target_count = max(3, min(req.num_questions, 15))
    vector_store = get_vector_store(req.notebook_id)
    retriever = vector_store.as_retriever(search_kwargs={"k": 12})
    search_q = req.topic.strip() or "key concepts definitions formulas theorems principles"
    docs = await retriever.ainvoke(search_q)

    if not docs:
        return {"questions": [], "error": "No indexed PDF content found in this notebook."}

    context_blocks = [
        f"[{d.metadata.get('file_name', 'Source')} · p.{d.metadata.get('page', 0)}]\n{d.page_content}"
        for d in docs
    ]
    context_str = "\n---\n".join(context_blocks)

    llm = ChatOllama(
        model=req.model,
        temperature=0.4,
        base_url=OLLAMA_BASE_URL,
        format="json",
        repeat_penalty=1.18,
        num_predict=2048,
    )
    chain = quiz_prompt_template | llm

    collected = []
    seen_questions = set()

    for _ in range(3):
        remaining = target_count - len(collected)
        if remaining <= 0:
            break

        avoid_str = (
            "\n".join(f"- {q['question']}" for q in collected)
            if collected
            else "None"
        )

        res = await chain.ainvoke({
            "num_questions": remaining,
            "avoid_list": avoid_str,
            "context": context_str,
        })

        try:
            batch = parse_quiz_json(res.content.strip())
            for item in batch:
                norm = item["question"].lower()
                if norm not in seen_questions and len(collected) < target_count:
                    seen_questions.add(norm)
                    collected.append(item)
        except Exception:
            continue

    if not collected:
        return {"questions": [], "error": "Could not generate valid MCQs. Try clicking Generate Exam again."}

    return {"questions": collected}


@app.post("/api/chat")
async def chat(req: ChatRequest):
    llm = ChatOllama(
        model=req.model,
        temperature=req.temperature,
        base_url=OLLAMA_BASE_URL,
        repeat_penalty=1.22,
        repeat_last_n=128,
        num_predict=1024,
    )

    history_str = "\n".join(
        f"{'User' if m.role == 'user' else 'Assistant'}: {m.content[:700]}"
        for m in req.history[-6:]
        if m.content.strip()
    ) or "None"

    prev_user_msgs = [m.content for m in req.history if m.role == "user" and m.content.strip()]
    search_query = f"{prev_user_msgs[-1]} — {req.question}" if prev_user_msgs else req.question

    vector_store = get_vector_store(req.notebook_id)
    retriever = vector_store.as_retriever(search_kwargs={"k": 8})
    docs = await retriever.ainvoke(search_query)

    context_blocks, citations = [], []
    for doc in docs:
        file_name = doc.metadata.get("file_name", "Unknown")
        page = doc.metadata.get("page", 0)
        context_blocks.append(f"[{file_name} · p.{page}]\n{doc.page_content}")
        cite = f"{file_name} · p.{page}"
        if cite not in citations:
            citations.append(cite)

    web_context_str = "Disabled"
    if req.web_search:
        ddg_query = build_web_query(req.question, req.web_query, docs)
        web_text, web_domains = await asyncio.to_thread(run_web_search, ddg_query, 4)
        if web_text:
            web_context_str = web_text
            for d in web_domains:
                if d not in citations:
                    citations.append(d)

    context_str = "\n---\n".join(context_blocks) or "No PDF sources loaded."
    chain = notebook_prompt_template | llm

    async def rag_stream():
        yield f"data: {json.dumps({'type': 'sources', 'sources': citations})}\n\n"
        async for chunk in chain.astream({
            "chat_history": history_str,
            "context": context_str,
            "web_context": web_context_str,
            "question": req.question,
        }):
            if chunk.content:
                yield f"data: {json.dumps({'type': 'token', 'content': chunk.content})}\n\n"

    return StreamingResponse(rag_stream(), media_type="text/event-stream")


if os.path.isdir(os.path.join(DIST_DIR, "assets")):
    app.mount("/assets", StaticFiles(directory=os.path.join(DIST_DIR, "assets")), name="assets")


@app.get("/{full_path:path}")
async def serve_react(full_path: str):
    file_path = os.path.join(DIST_DIR, full_path)
    if full_path and os.path.isfile(file_path):
        return FileResponse(file_path)
    return FileResponse(os.path.join(DIST_DIR, "index.html"))