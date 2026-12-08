import os
import shutil
import subprocess
import socket
import threading
import time
import urllib.request
import json
import webbrowser
import uvicorn


def find_ollama_exe() -> str | None:
    found = shutil.which("ollama")
    if found:
        return found

    candidates = [
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Ollama", "ollama.exe"),
        r"C:\Program Files\Ollama\ollama.exe",
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    return None


def is_port_open(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False


def bootstrap_ollama(default_model: str = "qwen2.5:3b"):
    ollama_bin = find_ollama_exe()
    if not ollama_bin:
        return

    # 1. Start Ollama daemon if not already running
    if not is_port_open("127.0.0.1", 11434):
        creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        subprocess.Popen(
            [ollama_bin, "serve"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=creation_flags,
        )
        for _ in range(20):
            if is_port_open("127.0.0.1", 11434):
                break
            time.sleep(0.5)

    # 2. Check if any models exist; if empty, auto-pull qwen2.5:3b in background
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if not data.get("models"):
                print(f"[TARZ] First-time setup: pulling {default_model} in background...")
                creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                subprocess.Popen(
                    [ollama_bin, "pull", default_model],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=creation_flags,
                )
    except Exception:
        pass


def wait_and_open_browser(host: str, port: int):
    url = f"http://{host}:{port}"
    for _ in range(40):
        if is_port_open(host, port):
            webbrowser.open(url)
            return
        time.sleep(0.5)


if __name__ == "__main__":
    threading.Thread(target=bootstrap_ollama, args=("qwen2.5:3b",), daemon=True).start()

    host = "127.0.0.1"
    port = 8000
    threading.Thread(target=wait_and_open_browser, args=(host, port), daemon=True).start()

    from app import app
    uvicorn.run(app, host=host, port=port, log_level="warning")