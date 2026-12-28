@echo off
rem Double-click to open the ops tool. Messages in Korean come from apps/launch.
chcp 65001 >nul
cd /d "%~dp0"
if exist "%~dp0node\node.exe" set "PATH=%~dp0node;%PATH%"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramFiles%\Git\cmd;%LOCALAPPDATA%\Programs\Git\cmd"
if "%~1"=="--have" goto :have
where node >nul 2>nul || call :get OpenJS.NodeJS.LTS "Node.js" https://nodejs.org || goto :stop
where git >nul 2>nul || call :get Git.Git "Git" https://git-scm.com || goto :stop
node -e "const [a,b]=process.versions.node.split('.');process.exit(a>22||(a==22&&b>=13)?0:1)"
if errorlevel 1 (
  echo Node.js is too old. Install the LTS version from https://nodejs.org and run this again.
  goto :stop
)
if not exist "node_modules\@anthropic-ai\claude-agent-sdk\package.json" (
  node apps\launch\parts.mjs
  call npm ci --ignore-scripts --omit=optional --no-audit --no-fund
  if errorlevel 1 goto :stop
)
if "%~1"=="--get" exit /b 0
rem One block: cmd reads it whole, so an update may replace this file while it runs.
(
  node apps\launch\index.mjs %*
  if errorlevel 1 goto :stop
  exit /b 0
)
:get
echo %~2 is missing. Installing...
where winget >nul 2>nul && winget install --id %1 -e --source winget --accept-package-agreements --accept-source-agreements
if exist "%ProgramFiles%\nodejs\node.exe" if "%~1"=="OpenJS.NodeJS.LTS" exit /b 0
where git >nul 2>nul && if "%~1"=="Git.Git" exit /b 0
echo Could not install %~2. Get it from %3 and run this again.
exit /b 1
:have
where node >nul 2>nul || exit /b 1
where git >nul 2>nul || exit /b 1
if not exist "node_modules\@anthropic-ai\claude-agent-sdk\package.json" exit /b 1
exit /b 0
:stop
if not defined CI if not defined OPS_APP pause
exit /b 1
