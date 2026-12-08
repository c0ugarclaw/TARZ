pyinstaller --noconfirm --onedir --console `
  --name "TARZ" `
  --icon "assets/tarz.ico" `
  --add-data "frontend/dist;frontend/dist" `
  --hidden-import "models_registry" `
  --collect-all "fastembed" `
  --collect-all "rapidocr_onnxruntime" `
  --collect-all "qdrant_client" `
  launcher.py

& "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe" installer.iss