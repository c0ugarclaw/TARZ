#!/usr/bin/env bash
set -e

echo "==================================================="
echo "  T.A.R.Z OS v1.6 // MADE BY C0UGARCLAW"
echo "==================================================="

# 1. Python venv
if [ ! -d "venv" ]; then
  echo "[1/4] Creating Python virtual environment..."
  python3 -m venv venv
fi
source venv/bin/activate

# 2. Backend dependencies
echo "[2/4] Installing backend dependencies..."
pip install --upgrade pip -q
pip install -r requirements.txt -q

# 3. Frontend build
if [ ! -d "frontend/dist" ]; then
  echo "[3/4] Building 16-bit React frontend..."
  cd frontend
  npm install
  npm run build
  cd ..
fi

# 4. Pull default Ollama model if installed
if command -v ollama >/dev/null 2>&1; then
  if ! ollama list | grep -q "qwen2.5:3b"; then
    echo "[4/4] Pulling default model qwen2.5:3b..."
    ollama pull qwen2.5:3b
  fi
else
  echo "[WARNING] Ollama not found. Install it from https://ollama.com"
fi

echo "[READY] Launching T.A.R.Z at http://127.0.0.1:8000"
(sleep 2 && (open http://127.0.0.1:8000 2>/dev/null || xdg-open http://127.0.0.1:8000 2>/dev/null)) &
uvicorn app:app --host 127.0.0.1 --port 8000