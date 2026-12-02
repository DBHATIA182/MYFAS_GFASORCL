@echo off
setlocal EnableExtensions
title Push APPTEST changes to Git

REM This file stays in the APPTEST folder. Run it from there, or from the
REM Desktop shortcut. Do not copy this .bat onto the Desktop by itself:
REM it finds the project from its own folder.
set "APP_ROOT=%~dp0"
set "APP_ROOT=%APP_ROOT:~0,-1%"

cd /d "%APP_ROOT%"
if errorlevel 1 (
  echo [ERROR] Could not open "%APP_ROOT%"
  pause
  exit /b 1
)

if not exist "%APP_ROOT%\.git" (
  echo [ERROR] This folder is not a Git clone: "%APP_ROOT%"
  pause
  exit /b 1
)

if not exist "%APP_ROOT%\push-all-to-git.ps1" (
  echo [ERROR] push-all-to-git.ps1 not found in "%APP_ROOT%"
  pause
  exit /b 1
)

echo.
echo Folder: %APP_ROOT%
echo This sends the latest files in this folder to GitHub.
echo It updates the current branch and main.
echo GitHub's home page and the client updater both use main.
echo.
set "COMMIT_MSG="
set /p COMMIT_MSG=Commit message (press Enter for automatic): 

echo.
if "%COMMIT_MSG%"=="" (
  powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%APP_ROOT%\push-all-to-git.ps1"
) else (
  powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%APP_ROOT%\push-all-to-git.ps1" -CommitMessage "%COMMIT_MSG%"
)

if errorlevel 1 (
  echo.
  echo [ERROR] Push to Git failed.
  pause
  exit /b 1
)

echo.
pause
exit /b 0
