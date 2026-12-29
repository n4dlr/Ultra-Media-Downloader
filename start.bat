@echo off
setlocal EnableExtensions
title YouTube to MP3/MP4 ^& Playlist Installer

set "ROOT=%~dp0"
set "WEB_DIR=%ROOT%web"
set "BIN_DIR=%WEB_DIR%\bin"
set "PATH=%BIN_DIR%;%PATH%"
if "%PORT%"=="" set "PORT=3000"
if "%HOST%"=="" set "HOST=127.0.0.1"

where node >nul 2>&1
if errorlevel 1 (
  echo [XETA] Node.js tapilmadi. Evvelce setup.bat ise salin.
  pause
  exit /b 1
)

echo === YouTube to MP3/MP4 ^& Playlist Installer ===
echo Server unvani: http://%HOST%:%PORT%
echo Dayandirmaq ucun: Ctrl+C
echo.

start "" "http://%HOST%:%PORT%"
pushd "%WEB_DIR%"
node server.js
popd
pause
