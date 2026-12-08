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
2. **[Node.js 18+](https://nodejs.org/)**
3. **[Ollama](https://ollama.com/)** (running in the background)

---

## Quick Start (1-Click Install & Launch)

### Windows
1. Clone or download this repository:
   ```bash
   git clone [https://github.com/YOUR_USERNAME/TARZ.git](https://github.com/YOUR_USERNAME/TARZ.git)
   cd TARZ