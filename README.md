<div align="center">
  <img src="assets/tarz.ico" alt="TARZ Logo" width="80" height="80" />
  <h1>TARZ</h1>
  <p><strong>100% Offline, Local-First AI Document & Chat Assistant for Windows</strong></p>
  <p>
    <a href="https://github.com/c0ugarclaw/TARZ/releases/latest">
      <img src="https://img.shields.io/github/v/release/c0ugarclaw/TARZ?style=for-the-badge&color=blue" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows" alt="Windows" />
    <img src="https://img.shields.io/badge/AI%20Engine-Ollama-black?style=for-the-badge" alt="Ollama" />
  </p>
</div>

---

## Overview

**TARZ** is a self-contained desktop AI assistant that runs completely locally on your Windows PC—no cloud APIs, subscriptions, or data leaving your machine. Upload PDFs, run built-in OCR on scanned documents, index them into a local vector database, and chat with your files offline.

## Key Features

- **Zero-Config Windows Installer:** Installs TARZ and automatically downloads & configures the **Ollama** AI engine during setup if it isn't already installed.
- **Automatic Model Bootstrapping:** Launches the background Ollama daemon and pulls `qwen2.5:3b` on first startup so you can start chatting immediately.
- **Local Document RAG & OCR:** Extracts text from PDFs (including scanned pages via RapidOCR), generates local embeddings with FastEmbed, and stores vectors in Qdrant.
- **100% Private & Offline:** All documents, embeddings, and chat history stay safely in `%LOCALAPPDATA%\TARZ`.

---

## Quick Start (Windows)

1. Download the latest installer (**`TARZ-Setup-v1.0.0-beta.2.exe`**) from the [Releases](https://github.com/c0ugarclaw/TARZ/releases/latest) page.
2. Run the setup wizard. If Ollama is not detected on your PC, the wizard will automatically download and install it for you.
3. Launch **TARZ** from your Desktop or Start Menu—your browser will open automatically at `http://127.0.0.1:8000`.

> **Note:** On your very first launch, TARZ automatically downloads the default `qwen2.5:3b` model (~2 GB) in the background. Give it a minute or two depending on your internet speed before sending your first prompt.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React, Vite |
| **Backend & Launcher** | Python 3.11, FastAPI, Uvicorn |
| **LLM Runtime** | Ollama (`qwen2.5:3b` default) |
| **Embeddings & Vector DB** | FastEmbed, Qdrant (Local) |
| **OCR Engine** | RapidOCR (`rapidocr_onnxruntime`) |
| **Packaging & Installer** | PyInstaller, Inno Setup 6 |

---

## Building from Source

### Prerequisites
- Python 3.11+
- Node.js 20+
- [Inno Setup 6](https://jrsoftware.org/isinfo.php) (for compiling the Windows setup wizard)

### 1. Run in Development Mode
```powershell
# Install Python dependencies
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Build the React frontend
cd frontend
npm install
npm run build
cd ..

# Start TARZ
python launcher.py