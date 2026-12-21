@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   SO TAY PHAP LUAT DAT DAI ^& THUY LOI (CHE DO RADAR LIVE)
echo ============================================================
python -X utf8 tools\local_server.py
pause

