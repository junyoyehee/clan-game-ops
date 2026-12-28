; 「부족의 신 운영툴」 설치 파일 (Inno Setup 6). 짓는 곳은 .github/workflows/installer.yml
; 담는 것: 이 저장소의 운영툴과 Node.js. 게임, 열쇠, Claude와 Codex는 담지 않는다. 게임은 처음 켤 때 앉은 사람의 GitHub 로그인으로 받는다
#ifndef OpsFiles
  #define OpsFiles "..\dist\files"
#endif
#ifndef OpsVer
  #define OpsVer "0.1.0"
#endif
#define OpsName "부족의 신 운영툴"
[Setup]
AppId={{7C0B1B7E-51D5-4C6B-9C0E-5E1B0A7D3F42}
AppName={#OpsName}
AppVersion={#OpsVer}
AppPublisher=부족의 신
DefaultDirName={localappdata}\Programs\ClanGameOps
DefaultGroupName={#OpsName}
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableDirPage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
WizardSizePercent=120,120
WizardImageFile={#OpsFiles}\..\side.bmp
WizardSmallImageFile={#OpsFiles}\..\small.bmp
SetupIconFile=ops.ico
UninstallDisplayIcon={app}\installer\ops.ico
UninstallDisplayName={#OpsName}
OutputDir=..\dist
OutputBaseFilename=ClanGameOps-Setup
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
RestartApplications=no
[Languages]
Name: "ko"; MessagesFile: "compiler:Languages\Korean.isl"
[Messages]
ko.WelcomeLabel1=어서 와요, 부족의 신님
ko.WelcomeLabel2=마을을 돌보는 작업실을 이 컴퓨터에 놓아요.%n%n1. 여기서는 둘 자리와 바로가기만 정해요.%n2. 다 놓으면 마을 그림이 있는 화면이 열려요. 거기서 시험 마을, 도우미(Claude나 Codex), 진짜 게임에 이을지를 하나씩 정해요.%n%n바로 정하기 어려운 것은 「나중에」로 넘겨도 돼요. 넘기면 무엇이 안 되는지 그때 알려 줘요.
ko.SelectDirLabel3=작업실을 놓을 자리예요.
ko.SelectDirBrowseLabel=여기에 게임과 초안, 기록도 함께 쌓여요. 자리가 1GB쯤 남은 곳이 좋아요. 잘 모르겠으면 그대로 두고 「다음」을 눌러요.
ko.SelectTasksLabel2=켜는 법을 정해요. 나중에 바꿔도 돼요.
ko.FinishedHeadingLabel=작업실을 놓았어요
ko.FinishedLabel=이제 마을을 열 차례예요. 처음에는 부품을 받느라 검은 창이 잠깐 떠요. 그다음부터는 운영툴 창 하나만 뜨고, 그 창을 닫으면 꺼져요.
ko.FinishedLabelNoIcons=이제 마을을 열 차례예요. 처음에는 부품을 받느라 검은 창이 잠깐 떠요. 그다음부터는 운영툴 창 하나만 뜨고, 그 창을 닫으면 꺼져요.
[Tasks]
Name: "desktop"; Description: "바탕화면에 바로가기 두기 (두 번 눌러 켜요. 빼면 시작 메뉴에서 켜요)"
[InstallDelete]
; 새 판을 덮어 깔 때 지난 판의 파일이 섞이지 않게 한다. workspace(초안, 설정, 게임)는 건드리지 않는다
Type: filesandordirs; Name: "{app}\apps"
Type: filesandordirs; Name: "{app}\packages"
Type: filesandordirs; Name: "{app}\node"
Type: filesandordirs; Name: "{app}\node_modules"
[Files]
Source: "{#OpsFiles}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
[Icons]
Name: "{group}\{#OpsName}"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\apps\launch\open.wsf"""; WorkingDir: "{app}"; IconFilename: "{app}\installer\ops.ico"
Name: "{group}\처음 설정 다시 하기"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\apps\launch\open.wsf"" --setup"; WorkingDir: "{app}"; IconFilename: "{app}\installer\ops.ico"
Name: "{group}\검은 창으로 켜기"; Filename: "{app}\start.cmd"; Parameters: "--window"; WorkingDir: "{app}"; IconFilename: "{app}\installer\ops.ico"
Name: "{autodesktop}\{#OpsName}"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\apps\launch\open.wsf"""; WorkingDir: "{app}"; IconFilename: "{app}\installer\ops.ico"; Tasks: desktop
[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\apps\launch\open.wsf"""; Description: "지금 켜고 하나씩 정하기"; WorkingDir: "{app}"; Flags: postinstall nowait skipifsilent
[UninstallDelete]
Type: filesandordirs; Name: "{app}\node_modules"
[Code]
var
  GitPage: TOutputMsgWizardPage;
function HasGit: Boolean;
begin
  Result := (FileSearch('git.exe', GetEnv('PATH')) <> '')
    or FileExists(ExpandConstant('{commonpf64}\Git\cmd\git.exe'))
    or FileExists(ExpandConstant('{localappdata}\Programs\Git\cmd\git.exe'));
end;
procedure InitializeWizard;
begin
  GitPage := CreateOutputMsgPage(wpSelectTasks, 'Git이 하나 더 필요해요',
    '게임을 받아 오는 도구예요.',
    '이 컴퓨터에 Git이 없어요.' + #13#10#13#10 +
    '왜 필요한가요?' + #13#10 + '게임은 비공개라 설치 파일에 넣지 않았어요. Git이 여러분의 GitHub 로그인으로 게임을 받아 와요.' + #13#10#13#10 +
    '무엇을 하면 되나요?' + #13#10 + '할 일은 없어요. 처음 켤 때 윈도우의 설치 도구(winget)가 공식 Git을 깔아요. 허락을 묻는 창이 뜨면 「예」를 눌러요.');
end;
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = GitPage.ID) and HasGit;
end;
{ 보이지 않게 켜 둔 운영툴을 먼저 끈다. 이 폴더의 Node로 켠 것만 끈다 }
procedure StopOps;
var
  Dir: String;
  Code: Integer;
begin
  Dir := ExpandConstant('{app}');
  StringChangeEx(Dir, #39, #39#39, True);
  Exec('powershell.exe', '-NoProfile -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq ''' + Dir + '\node\node.exe'' } | Stop-Process -Force"', '', SW_HIDE, ewWaitUntilTerminated, Code);
end;
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopOps;
  Result := '';
end;
function InitializeUninstall: Boolean;
begin
  StopOps;
  Result := True;
end;
procedure CurUninstallStepChanged(Step: TUninstallStep);
begin
  if (Step = usPostUninstall) and DirExists(ExpandConstant('{app}\workspace')) and not UninstallSilent then
    MsgBox('작업실을 치웠어요.' + #13#10#13#10 + '초안과 설정은 지우지 않고 남겨 두었어요. 필요 없으면 이 폴더를 직접 지워요:' + #13#10 + ExpandConstant('{app}\workspace'), mbInformation, MB_OK);
end;
