import os
import socket
import sys
import threading
import time
import webbrowser

# Must happen BEFORE importing uvicorn or backend when frozen with console=False
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")

import uvicorn
from backend.config import settings


def _is_port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0


def _open_browser_when_ready(url: str, host: str, port: int) -> None:
    for _ in range(50):
        if _is_port_in_use(host, port):
            webbrowser.open(url)
            return
        time.sleep(0.2)


def main() -> None:
    url = f"http://{settings.host}:{settings.port}"

    if _is_port_in_use(settings.host, settings.port):
        webbrowser.open(url)
        return

    threading.Thread(
        target=_open_browser_when_ready,
        args=(url, settings.host, settings.port),
        daemon=True,
    ).start()

    uvicorn.run(
        "backend.main:app",
        host=settings.host,
        port=settings.port,
        log_config=None,
    )


if __name__ == "__main__":
    main()