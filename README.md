# T.A.R.Z — 16-Bit Notebook & Exam Prep Terminal

> **Local-first AI study workspace** with isolated PDF notebooks, hybrid DuckDuckGo web expansion, KaTeX math rendering, OCR for scanned PDFs, and a graded MCQ Exam Arena — wrapped in a 16-bit retro console UI.  
> *Made by **C0UGARCLAW***

---

## Features

- **Isolated Study Notebooks:** Create separate workspaces for each subject with independent PDF libraries, Qdrant vector indexes, chat logs, and pinned Studio Notes.
- **100% Local RAG + OCR:** Parses text PDFs and scanned pages automatically via PyMuPDF + RapidOCR and indexes them locally with FastEmbed & Qdrant.
- **Hybrid Web Expansion (`WEB: ON` / `WEB EXPAND`):** Zero-API-key DuckDuckGo integration lets T.A.R.Z expand on concepts from your notes using live web context.
- **Interactive Exam Arena:** Generates multi-question MCQs with instant grading, score breakdown, and cited explanations.
- **Cartridge Model Switcher:** Switch between or download local Ollama models (`qwen2.5:3b`, etc.) directly from the top bar.

---

## Prerequisites

1. **[Python 3.10+](https://www.python.org/downloads/)** (check *"Add Python to PATH"* during Windows setup)
2. **[Ollama](https://ollama.com/)** (running in the background)
3. **[Node.js 18+](https://nodejs.org/)** *(only required if cloning source code directly; not needed if downloading a Release ZIP)*

---

## Quick Start (1-Click Install & Launch)

### Option A: Download Pre-Built Release (Easiest — No Node.js Needed)
1. Go to the **[Releases](../../releases)** page and download the latest `TARZ-v*.zip`.
2. Extract the ZIP folder.
3. Double-click **`install_and_run.bat`** (Windows) or run **`./install_and_run.sh`** (macOS/Linux).

### Option B: Clone from Source

#### Windows
1. Clone this repository:
   ~~~bash
   git clone [https://github.com/YOUR_USERNAME/TARZ.git](https://github.com/YOUR_USERNAME/TARZ.git)
   cd TARZ
   ~~~
2. Double-click **`install_and_run.bat`** (or run it in terminal). It automatically creates a virtual environment, installs dependencies, builds the frontend, pulls `qwen2.5:3b`, and opens `[http://127.0.0.1:8000](http://127.0.0.1:8000)`.

#### macOS / Linux
~~~bash
git clone [https://github.com/YOUR_USERNAME/TARZ.git](https://github.com/YOUR_USERNAME/TARZ.git)
cd TARZ
chmod +x install_and_run.sh
./install_and_run.sh
~~~