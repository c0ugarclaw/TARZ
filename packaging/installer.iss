[Setup]
AppName=TARZ
AppVersion=1.0.0-beta.5
AppPublisher=C0UGARCLAW
DefaultDirName={autopf}\TARZ
DefaultGroupName=TARZ
SetupIconFile=..\assets\tarz.ico
WizardImageFile=..\assets\wizard_large.bmp
WizardSmallImageFile=..\assets\wizard_small.bmp
WizardImageStretch=yes
WizardImageBackColor=$001B190D
WizardSmallImageBackColor=$002A2812
UninstallDisplayIcon={app}\tarz.ico
Compression=lzma2/fast
SolidCompression=yes
OutputDir=..\dist_installer
OutputBaseFilename=TARZ-Setup-v1.0.0-beta.5
WizardStyle=modern
PrivilegesRequired=lowest

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\dist\TARZ\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\assets\tarz.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "setup_ollama_env.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\CONTRIBUTING.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\TARZ"; Filename: "{app}\TARZ.exe"; IconFilename: "{app}\tarz.ico"
Name: "{group}\Uninstall TARZ"; Filename: "{uninstallexe}"
Name: "{autodesktop}\TARZ"; Filename: "{app}\TARZ.exe"; IconFilename: "{app}\tarz.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\TARZ.exe"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,TARZ}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\TARZ"
Type: filesandordirs; Name: "{userappdata}\TARZ"
Type: filesandordirs; Name: "{%USERPROFILE}\.tarz"
Type: filesandordirs; Name: "{app}"

[Code]
var
  EnvProgressPage: TOutputProgressWizardPage;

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

  EnvProgressPage := CreateOutputProgressPage(
    'Setting up Ollama environments',
    'Checking Ollama runtime and required AI models in terminal...'
  );
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
  ScriptPath, Params: String;
begin
  if CurStep = ssPostInstall then
  begin
    ScriptPath := ExpandConstant('{app}\setup_ollama_env.ps1');
    Params := Format('-NoProfile -ExecutionPolicy Bypass -File "%s"', [ScriptPath]);

    EnvProgressPage.SetText(
      'Setting up Ollama environments...',
      'Please follow progress in the terminal window and press any key when finished.'
    );
    EnvProgressPage.SetProgress(50, 100);
    EnvProgressPage.Show;
    try
      // Opens visible PowerShell terminal and waits until user presses any key to close it
      Exec('powershell.exe', Params, '', SW_SHOWNORMAL, ewWaitUntilTerminated, ResultCode);
      EnvProgressPage.SetProgress(100, 100);
    finally
      EnvProgressPage.Hide;
    end;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  ResultCode: Integer;
begin
  if CurUninstallStep = usUninstall then
  begin
    Exec('taskkill.exe', '/F /IM TARZ.exe /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Sleep(500);
  end
  else if CurUninstallStep = usPostUninstall then
  begin
    DelTree(ExpandConstant('{localappdata}\TARZ'), True, True, True);
    DelTree(ExpandConstant('{userappdata}\TARZ'), True, True, True);
    DelTree(ExpandConstant('{%USERPROFILE}\.tarz'), True, True, True);
  end;
end;