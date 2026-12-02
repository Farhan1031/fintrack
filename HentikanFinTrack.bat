@echo off
taskkill /fi "WINDOWTITLE eq FinTrack Server*" /t /f >nul 2>nul
echo FinTrack dihentikan.
timeout /t 2 >nul
