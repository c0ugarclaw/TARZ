import asyncio
import json
import re
from fastapi import APIRouter
from langchain_ollama import ChatOllama

from backend.config import settings
from backend.prompts import QUIZ_SYSTEM_PROMPT
from backend.schemas import QuizRequest
from backend.services.vector_store import get_vector_store

router = APIRouter(prefix="/api", tags=["quiz"])


def _extract_questions(raw: str) -> list[dict]:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", (raw or "").strip(), flags=re.IGNORECASE).strip()

    # Repair unescaped LaTeX backslashes (e.g., \Delta, \phi, \frac) before JSON decoding
    repaired = re.sub(r'\\(?!["\\/bfnrtu])', r"\\\\", cleaned)

    for candidate in (cleaned, repaired):
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict) and isinstance(parsed.get("questions"), list):
                return parsed["questions"]
            if isinstance(parsed, list):
                return parsed
        except Exception:
            pass

    start = repaired.find("[")
    end = repaired.rfind("]")
    if start != -1 and end != -1 and end > start:
        return json.loads(repaired[start : end + 1])

    raise ValueError("Could not locate valid JSON array in model output.")


@router.post("/quiz")
async def generate_quiz(req: QuizRequest):
    model_name = req.model or settings.default_chat_model
    search_query = (req.topic or "").strip() or "key concepts definitions formulas theorems summary"
    top_k = getattr(settings, "quiz_top_k", 6)

    try:
        vector_store = get_vector_store(req.notebook_id)
        docs = await asyncio.to_thread(vector_store.similarity_search, search_query, k=top_k)
    except Exception as exc:
        return {"error": f"Vector store error: {exc}"}

    if not docs:
        return {"error": "No indexed content found. Upload a PDF to this notebook first."}

    context = "\n\n---\n\n".join(
        f"[{d.metadata.get('source', 'Doc')}, Page {d.metadata.get('page', 1)}]\n{d.page_content}"
        for d in docs
    )
    topic_clause = f" focused on '{req.topic.strip()}'" if req.topic and req.topic.strip() else ""
    prompt = (
        QUIZ_SYSTEM_PROMPT.format(
            num_questions=req.num_questions,
            topic_clause=topic_clause,
            context=context,
        )
        + '\n\nWrap the array inside a JSON object: {"questions": [...]}. Escape all LaTeX backslashes as \\\\.'
    )

    llm = ChatOllama(
        model=model_name,
        base_url=settings.ollama_base_url,
        temperature=0.2,
        format="json",
    )
    try:
        response = await llm.ainvoke([("human", prompt)])
    except Exception as exc:
        return {"error": f"Ollama error: {exc}"}

    try:
        questions = _extract_questions(response.content)
        normalized = []
        for q in questions:
            if not isinstance(q, dict) or not q.get("question") or not q.get("options"):
                continue
            ans = q.get("answer_index", q.get("correct_index", 0))
            try:
                ans_idx = int(ans)
            except (TypeError, ValueError):
                ans_idx = 0
            opts = [str(opt) for opt in q["options"][:4]]
            if not opts:
                continue
            if ans_idx < 0 or ans_idx >= len(opts):
                ans_idx = 0
            normalized.append(
                {
                    "question": str(q["question"]),
                    "options": opts,
                    "answer_index": ans_idx,
                    "explanation": str(q.get("explanation", "")),
                }
            )
        if not normalized:
            return {"error": "Model returned empty questions list. Try again."}
    except Exception as exc:
        return {"error": f"Failed to parse quiz JSON: {exc}"}

    return {"questions": normalized}