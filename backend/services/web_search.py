from ddgs import DDGS
from backend.config import settings


def search_web(query: str, max_results: int | None = None) -> list[dict]:
    limit = max_results or settings.web_max_results
    results: list[dict] = []
    if not query or not query.strip():
        return results

    try:
        raw_items = DDGS().text(query.strip(), max_results=limit)
        if raw_items:
            for item in raw_items:
                if not isinstance(item, dict):
                    continue
                results.append(
                    {
                        "title": item.get("title") or item.get("heading") or "Web Result",
                        "href": item.get("href") or item.get("url") or "",
                        "body": item.get("body") or item.get("snippet") or "",
                    }
                )
    except Exception as exc:
        print(f"[web_search] error: {exc}")

    return results