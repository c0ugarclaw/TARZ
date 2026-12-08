#!/usr/bin/env bash
set -e

echo "==================================================="
echo "  T.A.R.Z OS v1.6 // MADE BY C0UGARCLAW"
echo "==================================================="

if [ ! -d "venv" ]; then
  echo "[1/4] Creating Python virtual environment..."
  python3 -m venv venv
fi
source venv/bin/activate

if [ ! -f "venv/.deps_installed" ]; then
  echo "[2/4] First-time setup: Installing backend packages..."
  pip install --prefer-binary -r requirements.txt
  touch "venv/.deps_installed"
else
  echo "[2/4] Backend packages already installed. Skipping pip check."
fi

if [ ! -d "frontend/dist" ]; then
  echo "[3/4] Building 16-bit React frontend..."
  cd frontend
  npm install
  npm run build
  cd ..
else
  echo "[3/4] Frontend build ready."
fi

if command -v ollama >/dev/null 2>&1; then
  if ! ollama list | grep -q "qwen2.5:3b"; then
    echo "[4/4] Pulling default model qwen2.5:3b..."
    ollama pull qwen2.5:3b
  else
    echo "[4/4] Ollama model qwen2.5:3b ready."
  fi
else
  echo "[WARNING] Ollama not found. Install it from https://ollama.com"
fi

echo "[READY] Launching T.A.R.Z at http://127.0.0.1:8000"
(sleep 2 && (open http://127.0.0.1:8000 2>/dev/null || xdg-open http://127.0.0.1:8000 2>/dev/null)) &
uvicorn app:app --host 127.0.0.1 --port 8000