$Host.UI.RawUI.WindowTitle = "TARZ - Setting up Ollama Environments"
Clear-Host

# --- CONFIGURATION: Required Ollama LLM & Embedding Models ---
$RequiredModels = @(
    @{ Id = "qwen2.5:3b"; Label = "LLM Model: qwen2.5:3b (Qwen 2.5 3B - Default Chat, ~1.9 GB)" },
    @{ Id = "nomic-embed-text"; Label = "Embedding Model: nomic-embed-text (Vector Search, ~274 MB)" }
)

$InstalledComponents = New-Object System.Collections.Generic.List[string]
$AlreadyPresent = New-Object System.Collections.Generic.List[string]
$FailedComponents = New-Object System.Collections.Generic.List[string]

Write-Host "=====================================================" -ForegroundColor Green
Write-Host "   TARZ AI ENGINE & MODEL ENVIRONMENT SETUP" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Write-Host ""

# 1. Locate or Install Ollama
function Get-OllamaPath {
    $cmd = Get-Command ollama -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $paths = @(
        "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe",
        "C:\Program Files\Ollama\ollama.exe"
    )
    foreach ($p in $paths) {
        if (Test-Path $p) { return $p }
    }
    return $null
}

$OllamaExe = Get-OllamaPath

if (-not $OllamaExe) {
    Write-Host "[+] Ollama not found. Downloading and installing Ollama..." -ForegroundColor Yellow
    $InstallerPath = "$env:TEMP\OllamaSetup.exe"
    try {
        Invoke-WebRequest -Uri "https://ollama.com/download/OllamaSetup.exe" -OutFile $InstallerPath -UseBasicParsing
        Write-Host "[+] Running Ollama installer (please wait)..." -ForegroundColor Yellow
        Start-Process -FilePath $InstallerPath -ArgumentList "/VERYSILENT /NORESTART" -Wait
        Remove-Item $InstallerPath -Force -ErrorAction SilentlyContinue

        $OllamaExe = Get-OllamaPath
        if ($OllamaExe) {
            $InstalledComponents.Add("Ollama AI Runtime Engine")
            Write-Host "[OK] Ollama installed successfully." -ForegroundColor Green
        } else {
            $FailedComponents.Add("Ollama AI Runtime Engine")
            Write-Host "[!] Ollama installation finished, but executable was not detected." -ForegroundColor Red
        }
    } catch {
        $FailedComponents.Add("Ollama AI Runtime Engine")
        Write-Host "[!] Failed to download/install Ollama: $_" -ForegroundColor Red
    }
} else {
    $AlreadyPresent.Add("Ollama AI Runtime Engine")
    Write-Host "[OK] Ollama is already installed ($OllamaExe)" -ForegroundColor Cyan
}

# 2. Ensure Ollama Server is Running & Pull Required Models
if ($OllamaExe) {
    Write-Host ""
    Write-Host "[*] Checking Ollama background service..." -ForegroundColor Gray
    try {
        Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 -ErrorAction Stop | Out-Null
    } catch {
        Write-Host "[+] Starting Ollama background server..." -ForegroundColor Yellow
        Start-Process -FilePath $OllamaExe -ArgumentList "serve" -WindowStyle Hidden
        Start-Sleep -Seconds 3
    }

    $ExistingModelsRaw = & $OllamaExe list 2>&1 | Out-String

    foreach ($Entry in $RequiredModels) {
        $ModelId = $Entry.Id
        $ModelLabel = $Entry.Label

        Write-Host ""
        if ($ExistingModelsRaw -match [regex]::Escape($ModelId)) {
            $AlreadyPresent.Add($ModelLabel)
            Write-Host "[OK] Model '$ModelId' is already installed." -ForegroundColor Cyan
        } else {
            Write-Host "[+] Pulling required model: $ModelId ..." -ForegroundColor Yellow
            & $OllamaExe pull $ModelId
            if ($LASTEXITCODE -eq 0) {
                $InstalledComponents.Add($ModelLabel)
                Write-Host "[OK] Model '$ModelId' installed." -ForegroundColor Green
            } else {
                $FailedComponents.Add($ModelLabel)
                Write-Host "[!] Failed to pull model '$ModelId'." -ForegroundColor Red
            }
        }
    }
}

# 3. Print Summary of Installed Components
Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "   ENVIRONMENT SETUP COMPLETE - SUMMARY" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green

if ($InstalledComponents.Count -gt 0) {
    Write-Host "Newly Installed During Setup:" -ForegroundColor Yellow
    foreach ($item in $InstalledComponents) {
        Write-Host "  + $item" -ForegroundColor Green
    }
} else {
    Write-Host "Newly Installed During Setup:" -ForegroundColor Yellow
    Write-Host "  (None - all requirements were already satisfied)" -ForegroundColor Gray
}

if ($AlreadyPresent.Count -gt 0) {
    Write-Host ""
    Write-Host "Already Present on System:" -ForegroundColor Cyan
    foreach ($item in $AlreadyPresent) {
        Write-Host "  * $item" -ForegroundColor Cyan
    }
}

if ($FailedComponents.Count -gt 0) {
    Write-Host ""
    Write-Host "Failed / Needs Attention:" -ForegroundColor Red
    foreach ($item in $FailedComponents) {
        Write-Host "  ! $item" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "Press any button to continue..." -ForegroundColor White -NoNewline
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")