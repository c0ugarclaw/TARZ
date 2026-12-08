[Setup]
AppName=TARZ
AppVersion=1.0.0-beta.2
AppPublisher=C0UGARCLAW
DefaultDirName={autopf}\TARZ
DefaultGroupName=TARZ
SetupIconFile=assets\tarz.ico
UninstallDisplayIcon={app}\TARZ.exe
Compression=lzma2/fast
SolidCompression=yes
OutputDir=dist_installer
OutputBaseFilename=TARZ-Setup-v1.0.0-beta.2
WizardStyle=modern
PrivilegesRequired=lowest

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "dist\TARZ\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\TARZ"; Filename: "{app}\TARZ.exe"; IconFilename: "{app}\TARZ.exe"
Name: "{group}\Uninstall TARZ"; Filename: "{uninstallexe}"
Name: "{autodesktop}\TARZ"; Filename: "{app}\TARZ.exe"; IconFilename: "{app}\TARZ.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\TARZ.exe"; Description: "{cm:LaunchProgram,TARZ}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\TARZ"

[Code]
var
  DownloadPage: TDownloadWizardPage;
  InstallProgressPage: TOutputProgressWizardPage;

function IsOllamaInstalled(): Boolean;
var
  LocalOllama: String;
begin
  LocalOllama := ExpandConstant('{localappdata}\Programs\Ollama\ollama.exe');
  Result := FileExists(LocalOllama) or FileExists('C:\Program Files\Ollama\ollama.exe');
end;

function OnDownloadProgress(const Url, FileName: String; const Progress, ProgressMax: Int64): Boolean;
begin
  if ProgressMax <> 0 then
    Log(Format('Downloading Ollama: %d of %d bytes', [Progress, ProgressMax]))
  else
    Log(Format('Downloading Ollama: %d bytes', [Progress]));
  Result := True;
end;

procedure InitializeWizard();
begin
  DownloadPage := CreateDownloadPage(
    'Installing AI Engine (Ollama)',
    'TARZ requires Ollama to run local AI models offline. Downloading now...',
    @OnDownloadProgress
  );

  InstallProgressPage := CreateOutputProgressPage(
    'Installing AI Engine (Ollama)',
    'Configuring Ollama background service on your PC...'
  );
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
  TempSetup: String;
begin
  if (CurStep = ssPostInstall) and (not IsOllamaInstalled()) then
  begin
    TempSetup := ExpandConstant('{tmp}\OllamaSetup.exe');

    // Step 1: Show native Inno Setup download progress bar (MB & %)
    DownloadPage.Clear;
    DownloadPage.Add('https://ollama.com/download/OllamaSetup.exe', 'OllamaSetup.exe', '');
    DownloadPage.Show;
    try
      try
        DownloadPage.Download;
      except
        MsgBox('Could not download Ollama automatically (check your internet connection).' #13#10 +
               'You can install it manually anytime from https://ollama.com', mbInformation, MB_OK);
        DownloadPage.Hide;
        Exit;
      end;
    finally
      DownloadPage.Hide;
    end;

    // Step 2: Show native Inno Setup installation progress bar while Ollama installs
    if FileExists(TempSetup) then
    begin
      InstallProgressPage.SetText('Installing Ollama AI Engine (please wait)...', 'Running silent setup...');
      InstallProgressPage.SetProgress(50, 100);
      InstallProgressPage.Show;
      try
        Exec(TempSetup, '/VERYSILENT /NORESTART', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
        InstallProgressPage.SetProgress(100, 100);
      finally
        InstallProgressPage.Hide;
      end;
    end;
  end;
end;