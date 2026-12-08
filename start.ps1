$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "=== Starting T.A.R.Z 16-Bit Study Terminal ===" -ForegroundColor Cyan

# 1. Verify uv & Python 3.12 environment
if (-not (Get-Command "uv" -ErrorAction SilentlyContinue)) {
    Write-Host "Installing uv..." -ForegroundColor Yellow
    powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
}

if (-not (Test-Path ".\.venv")) {
    Write-Host "Setting up Python 3.12 virtual environment..." -ForegroundColor Yellow
    uv venv --python 3.12
    uv pip install -r requirements.txt
}

# 2. Ensure Ollama is running & default model is pulled
if (-not (Get-Process -Name "ollama" -ErrorAction SilentlyContinue)) {
    Write-Host "Starting Ollama service..." -ForegroundColor Yellow
    Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Minimized
    Start-Sleep -Seconds 3
}

$defaultModels = @("qwen2.5:3b")
$installed = (ollama list 2>$null) | Out-String
foreach ($m in $defaultModels) {
    if ($installed -notmatch [regex]::Escape($m)) {
        Write-Host "Pulling default model $m..." -ForegroundColor Yellow
        ollama pull $m
    }
}

# 3. Always build React frontend before starting FastAPI so /assets is mounted cleanly
Write-Host "Building React frontend..." -ForegroundColor Yellow
Push-Location .\frontend
if (-not (Test-Path ".\node_modules")) {
    npm install
}
npm run build
Pop-Location

# 4. Run initial ingestion if PDFs exist in ./data and qdrant_db is missing
New-Item -ItemType Directory -Force -Path ".\data" | Out-Null
$pdfs = Get-ChildItem -Path ".\data" -Filter "*.pdf"
if (($pdfs.Count -gt 0) -and (-not (Test-Path ".\qdrant_db"))) {
    Write-Host "Indexing $($pdfs.Count) PDF(s) into local Qdrant..." -ForegroundColor Yellow
    uv run ingest.py
}

# 5. Open browser & start unified FastAPI server
Write-Host "Launching T.A.R.Z at http://localhost:3000" -ForegroundColor Green
Start-Process "http://localhost:3000"
uv run uvicorn app:app --host 0.0.0.0 --port 3000