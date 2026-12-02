@echo off
setlocal
cd /d "%~dp0"
title FinTrack

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Pasang dulu dari https://nodejs.org lalu jalankan file ini lagi.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Pertama kali dijalankan, memasang paket. Mohon tunggu...
  call npm install
  if errorlevel 1 (
    echo Gagal memasang paket. Periksa koneksi internet lalu coba lagi.
    pause
    exit /b 1
  )
)

start "FinTrack Server" /min cmd /c "node server.js || pause"

set /a tries=0
:wait
curl -s -o nul http://localhost:3000/index.html
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 40 goto ready
ping -n 1 -w 500 192.0.2.1 >nul
goto wait

:ready
start "" msedge --app=http://localhost:3000
exit