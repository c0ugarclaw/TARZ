# Contributing to T.A.R.Z

Thanks for your interest in contributing to **T.A.R.Z**! Whether you are fixing a bug, improving the RAG pipeline, or polishing the 16-bit terminal UI, your contributions are welcome.

---

## Local Development Setup

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & `npm`
- **Ollama** running locally (`http://localhost:11434`)

### 1. Pull Required Ollama Models
```bash
ollama pull qwen2.5:3b
ollama pull nomic-embed-text