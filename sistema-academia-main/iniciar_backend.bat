@echo off
title Backend - FastAPI Acqua Planet
cd /d "%~dp0"
if exist "sistema-academia-main\backend" (
    cd sistema-academia-main\backend
)
if exist ".\venv\Scripts\activate.bat" (
    call .\venv\Scripts\activate.bat
)
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pause

