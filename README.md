<div align="center">
  <img src="assets/tarz-banner.svg" alt="T.A.R.Z 16-Bit Notebook Terminal" width="100%" />

  <br /><br />

  <!-- Release & Status Badges -->
  <a href="../../releases">
    <img src="https://img.shields.io/badge/RELEASE-v1.0.0--BETA-10b981?style=for-the-badge&logo=github&logoColor=white" alt="Release" />
  </a>
  <img src="https://img.shields.io/badge/STATUS-ACTIVE_TERMINAL-06b6d4?style=for-the-badge&logo=gnubash&logoColor=white" alt="Status" />
  <img src="https://img.shields.io/badge/PLATFORM-WINDOWS_%7C_MAC_%7C_LINUX-f59e0b?style=for-the-badge&logo=windows&logoColor=white" alt="Platform" />
  <img src="https://img.shields.io/badge/AUTHOR-C0UGARCLAW-f43f5e?style=for-the-badge&logo=gamepad&logoColor=white" alt="Author" />

  <br />

  <!-- Tech Stack Colorful Badges -->
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Ollama_Local_LLM-000000?style=for-the-badge&logo=ollama&logoColor=white" alt="Ollama" />
  <img src="https://img.shields.io/badge/Qdrant_Vector_DB-DC244C?style=for-the-badge&logo=qdrant&logoColor=white" alt="Qdrant" />
  <img src="https://img.shields.io/badge/DuckDuckGo_Web-DE5833?style=for-the-badge&logo=duckduckgo&logoColor=white" alt="DuckDuckGo" />
  <img src="https://img.shields.io/badge/KaTeX_Math-3B82F6?style=for-the-badge&logo=latex&logoColor=white" alt="KaTeX" />

  <p>
    <strong>Local-first AI study workspace</strong> with isolated PDF notebooks, hybrid DuckDuckGo web expansion, KaTeX math rendering, OCR for scanned PDFs, and a graded MCQ Exam Arena — wrapped in a 16-bit retro console UI.
  </p>
</div>

---

## Core Modules

| Module | Badge | Capabilities |
| :--- | :--- | :--- |
| **Isolated Notebooks** | ![RAG](https://img.shields.io/badge/VECTOR_ISOLATED-10b981?style=flat-square) | Separate workspaces per subject with independent PDF libraries, Qdrant vector indexes, chat logs, and pinned Studio Notes. |
| **Local RAG + OCR** | ![OCR](https://img.shields.io/badge/PYMUPDF_+_RAPIDOCR-3b82f6?style=flat-square) | Parses native text PDFs and scanned pages automatically and indexes them locally via FastEmbed & Qdrant. |
| **Hybrid Web Expansion** | ![Web](https://img.shields.io/badge/KEYLESS_DDGS-f97316?style=flat-square) | Toggle `WEB: ON` or click `WEB EXPAND` on any generated answer to pull live web context from extracted concepts. |
| **Exam Arena** | ![Quiz](https://img.shields.io/badge/MCQ_SIMULATOR-a855f7?style=flat-square) | Generates multi-question MCQs with instant grading, score breakdown, and page-cited explanations. |
| **Cartridge Switcher** | ![Models](https://img.shields.io/badge/OLLAMA_HOTSWAP-eab308?style=flat-square) | Switch between or pull local Ollama models (`qwen2.5:3b`, etc.) directly inside the terminal header. |

---

## Prerequisites

1. **[Python 3.10+](https://www.python.org/downloads/)** *(check "Add Python to PATH" during Windows setup)*
2. **[Ollama](https://ollama.com/)** *(running in the background)*
3. **[Node.js 18+](https://nodejs.org/)** *(only needed if cloning source code; not required for Release ZIPs)*

---

## Quick Start (1-Click Install & Launch)

### Option A: Download Pre-Built Release (Fastest — No Node.js Required)
1. Open the **[Releases](../../releases)** page and download the latest `TARZ-v*.zip`.
2. Extract the archive anywhere on your computer.
3. Double-click **`install_and_run.bat`** (Windows) or run **`./install_and_run.sh`** (macOS / Linux).

### Option B: Clone from Source

#### Windows
~~~bash
git clone https://github.com/YOUR_USERNAME/TARZ.git
cd TARZ
install_and_run.bat
~~~

#### macOS / Linux
~~~bash
git clone https://github.com/YOUR_USERNAME/TARZ.git
cd TARZ
chmod +x install_and_run.sh
./install_and_run.sh
~~~