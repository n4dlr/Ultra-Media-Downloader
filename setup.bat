@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Ultra Media Downloader - Setup

set "ROOT=%~dp0"
set "WEB_DIR=%ROOT%web"
set "BIN_DIR=%WEB_DIR%\bin"
set "PATH=%BIN_DIR%;%PATH%"
set "MISSING=0"

echo === Ultra Media Downloader - Setup ===
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [YOXDUR] Node.js 18+ tapilmadi.
  echo   Qurasdirmaq ucun: winget install OpenJS.NodeJS.LTS
  set "MISSING=1"
) else (
  for /f "delims=" %%v in ('node -v') do set "NODE_VERSION=%%v"
  for /f "tokens=1 delims=v." %%m in ('node -v') do set "NODE_MAJOR=%%m"
  if not defined NODE_MAJOR (
    echo [XETA] Node.js versiyasini oxumaq mumkun olmadi.
    set "MISSING=1"
  ) else if !NODE_MAJOR! LSS 18 (
    echo [XETA] Node.js 18+ lazimdir ^(hazirda: !NODE_VERSION!^).
    set "MISSING=1"
  ) else (
    echo [OK] Node.js !NODE_VERSION!
  )
)

where yt-dlp >nul 2>&1
if errorlevel 1 (
  echo [YOXDUR] yt-dlp tapilmadi.
  echo   Standalone ucun:  winget install yt-dlp.yt-dlp
  echo   ve ya yt-dlp.exe faylini web\bin\ qovluguna atin.
  set "MISSING=1"
) else (
  for /f "delims=" %%v in ('yt-dlp --version') do echo [OK] yt-dlp %%v
)

where ffmpeg >nul 2>&1
if errorlevel 1 (
  echo [YOXDUR] ffmpeg tapilmadi.
  echo   Qurasdirmaq ucun: winget install Gyan.FFmpeg
  set "MISSING=1"
) else (
  echo [OK] ffmpeg tapildi
)

where ffprobe >nul 2>&1
if errorlevel 1 (
  echo [YOXDUR] ffprobe tapilmadi ^(WhatsApp cevirme ve media yoxlamasi ucun lazimdir^).
  echo   ffmpeg paketinin ffprobe.exe fayli PATH daxilinde olmalidir.
  set "MISSING=1"
) else (
  echo [OK] ffprobe tapildi
)

where gallery-dl >nul 2>&1
if errorlevel 1 (
  echo [YOXDUR] gallery-dl tapilmadi.
  echo   Qurasdirmaq ucun: pip install -U gallery-dl
  set "MISSING=1"
) else (
  for /f "delims=" %%v in ('gallery-dl --version') do echo [OK] gallery-dl %%v
)

echo.
echo Web testleri ise salinir...
pushd "%WEB_DIR%"
call npm test
set "TEST_ERR=%errorlevel%"
popd

echo.
if "%MISSING%"=="0" if "%TEST_ERR%"=="0" (
  echo Setup hazirdir! Baslatmaq ucun: start.bat
) else (
  echo Yuxaridaki catismayan proqramlari qurasdirib yeniden yoxlayin.
)
pause
