import json
import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from backend.config import settings
from backend.schemas import PullModelRequest

router = APIRouter(prefix="/api/models", tags=["models"])

MODEL_CATALOG = [
    {
        "id": "qwen2.5:3b",
        "name": "Qwen 2.5 (3B)",
        "tag": "FAST",
        "size": "1.9 GB",
        "description": "Fast, balanced local model ideal for rapid study Q&A and MCQs.",
    },
    {
        "id": "llama3.2:3b",
        "name": "Llama 3.2 (3B)",
        "tag": "COMPACT",
        "size": "2.0 GB",
        "description": "Meta's lightweight instruction model for crisp summaries.",
    },
    {
        "id": "qwen2.5:7b",
        "name": "Qwen 2.5 (7B)",
        "tag": "PRO",
        "size": "4.7 GB",
        "description": "Higher reasoning accuracy for complex math, science, and formulas.",
    },
    {
        "id": "deepseek-r1:7b",
        "name": "DeepSeek-R1 (7B)",
        "tag": "REASONING",
        "size": "4.7 GB",
        "description": "Step-by-step chain-of-thought reasoning for tough exam problems.",
    },
]


def _is_base_model(model_id: str) -> bool:
    base = settings.default_chat_model.removesuffix(":latest")
    target = model_id.removesuffix(":latest")
    return target == base


@router.get("")
async def list_models():
    installed_names: set[str] = set()
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(f"{settings.ollama_base_url}/api/tags")
            resp.raise_for_status()
            data = resp.json()
            installed_names = {
                m["name"]
                for m in data.get("models", [])
                if not m["name"].startswith(settings.embedding_model)
            }
    except Exception:
        pass

    catalog_ids = {m["id"] for m in MODEL_CATALOG}
    result = []

    for item in MODEL_CATALOG:
        is_inst = item["id"] in installed_names or f"{item['id']}:latest" in installed_names
        result.append(
            {
                **item,
                "installed": is_inst,
                "is_base": _is_base_model(item["id"]),
            }
        )

    for name in sorted(installed_names):
        base = name.removesuffix(":latest")
        if name not in catalog_ids and base not in catalog_ids:
            result.append(
                {
                    "id": name,
                    "name": name,
                    "tag": "LOCAL",
                    "size": "INSTALLED",
                    "description": "Custom local Ollama model.",
                    "installed": True,
                    "is_base": _is_base_model(name),
                }
            )

    return {"models": result}


@router.post("/pull")
async def pull_model(req: PullModelRequest):
    async def event_stream():
        try:
            async with httpx.AsyncClient(timeout=None) as client:
                async with client.stream(
                    "POST",
                    f"{settings.ollama_base_url}/api/pull",
                    json={"name": req.model, "stream": True},
                ) as resp:
                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        data = json.loads(line)
                        total = data.get("total", 0)
                        completed = data.get("completed", 0)
                        percent = int((completed / total) * 100) if total > 0 else 0
                        payload = {"percent": percent, "status": data.get("status", "")}
                        yield f"data: {json.dumps(payload)}\n\n"
            yield f"data: {json.dumps({'percent': 100, 'status': 'done'})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.delete("/{model_name:path}")
async def delete_model(model_name: str):
    if _is_base_model(model_name):
        raise HTTPException(
            status_code=400,
            detail=f"Base model '{model_name}' cannot be deleted.",
        )

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.request(
                "DELETE",
                f"{settings.ollama_base_url}/api/delete",
                json={"model": model_name},
            )
            resp.raise_for_status()
        return {"status": "deleted", "model": model_name}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))