[Setup]
AppName=TARZ
AppVersion=1.0.0-beta.2
AppPublisher=C0UGARCLAW
DefaultDirName={autopf}\TARZ
DefaultGroupName=TARZ
SetupIconFile=assets\tarz.ico
WizardImageFile=assets\wizard_large.bmp
WizardSmallImageFile=assets\wizard_small.bmp
WizardImageStretch=yes
WizardImageBackColor=$001B190D
WizardSmallImageBackColor=$002A2812
UninstallDisplayIcon={app}\tarz.ico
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
Source: "assets\tarz.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\TARZ"; Filename: "{app}\TARZ.exe"; IconFilename: "{app}\tarz.ico"
Name: "{group}\Uninstall TARZ"; Filename: "{uninstallexe}"
Name: "{autodesktop}\TARZ"; Filename: "{app}\TARZ.exe"; IconFilename: "{app}\tarz.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\TARZ.exe"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,TARZ}"; Flags: nowait postinstall skipifsilent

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
  // Retro monospace terminal font across the entire wizard
  WizardForm.Font.Name := 'Consolas';
  WizardForm.Font.Size := 9;
  WizardForm.Font.Color := $001E2906;                // Deep forest-obsidian text (#06291e)

  // Header stays dark CRT emerald; body & pages use soft light mint-emerald (#d1fae5)
  WizardForm.Color := $00E5FAD1;                     // Light mint-emerald (#d1fae5)
  WizardForm.WelcomePage.Color := $00E5FAD1;
  WizardForm.FinishedPage.Color := $00E5FAD1;
  WizardForm.InnerPage.Color := $00E5FAD1;
  WizardForm.MainPanel.Color := $002A2812;           // Dark CRT emerald header (#12282a)

  // Keep small header icon flush inside MainPanel height
  WizardForm.WizardSmallBitmapImage.Top := 0;
  WizardForm.WizardSmallBitmapImage.Height := WizardForm.MainPanel.Height;
  WizardForm.WizardSmallBitmapImage.Width := WizardForm.MainPanel.Height;
  WizardForm.WizardSmallBitmapImage.Left := WizardForm.MainPanel.Width - WizardForm.WizardSmallBitmapImage.Width;

  // Header typography (on dark CRT panel)
  WizardForm.PageNameLabel.Font.Name := 'Consolas';
  WizardForm.PageNameLabel.Font.Style := [fsBold];
  WizardForm.PageNameLabel.Font.Color := $00B7E76E;  // Bright mint (#6ee7b7)
  WizardForm.PageDescriptionLabel.Font.Name := 'Consolas';
  WizardForm.PageDescriptionLabel.Font.Color := $00E5FAD1;

  // Welcome & Finish page typography (on light emerald body)
  WizardForm.WelcomeLabel1.Font.Name := 'Consolas';
  WizardForm.WelcomeLabel1.Font.Style := [fsBold];
  WizardForm.WelcomeLabel1.Font.Color := $00374D06;  // Deep emerald (#064d37)
  WizardForm.WelcomeLabel2.Font.Name := 'Consolas';
  WizardForm.WelcomeLabel2.Font.Color := $001E2906;

  WizardForm.FinishedHeadingLabel.Font.Name := 'Consolas';
  WizardForm.FinishedHeadingLabel.Font.Style := [fsBold];
  WizardForm.FinishedHeadingLabel.Font.Color := $00374D06;
  WizardForm.FinishedLabel.Font.Name := 'Consolas';
  WizardForm.FinishedLabel.Font.Color := $001E2906;

  // Inner page labels & task list
  WizardForm.SelectDirLabel.Font.Color := $001E2906;
  WizardForm.SelectDirBrowseLabel.Font.Color := $001E2906;
  WizardForm.DiskSpaceLabel.Font.Color := $00374D06;
  WizardForm.SelectTasksLabel.Font.Color := $001E2906;
  WizardForm.TasksList.Color := $00F3FDF7;           // Crisp pale mint list box (#f7fdf3)
  WizardForm.TasksList.Font.Name := 'Consolas';
  WizardForm.TasksList.Font.Color := $001E2906;
  WizardForm.DirEdit.Font.Name := 'Consolas';
  WizardForm.DirEdit.Font.Color := $001E2906;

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