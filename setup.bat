@echo off
setlocal EnableExtensions
title YouTube to MP3/MP4 ^& Playlist Installer - Setup

set "ROOT=%~dp0"
set "WEB_DIR=%ROOT%web"
set "BIN_DIR=%WEB_DIR%\bin"
set "PATH=%BIN_DIR%;%PATH%"
set "MISSING=0"

echo === YouTube to MP3/MP4 ^& Playlist Installer - Setup ===
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [YOXDUR] Node.js 18+ tapilmadi.
  echo   Qurasdirmaq ucun: winget install OpenJS.NodeJS.LTS
  set "MISSING=1"
) else (
  for /f "delims=" %%v in ('node -v') do echo [OK] Node.js %%v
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
