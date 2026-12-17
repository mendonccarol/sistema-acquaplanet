@echo off
title Sistema Academia Acqua Planet
cd /d "%~dp0"
echo ========================================================
echo   Iniciando Sistema Academia Acqua Planet...
echo ========================================================
start "Backend - FastAPI" call iniciar_backend.bat
start "Frontend - Vite React" call iniciar_frontend.bat
echo.
echo Servicos disparados com sucesso:
echo - Backend:  http://localhost:8000 (Swagger docs: http://localhost:8000/docs)
echo - Frontend: http://localhost:5173
echo.
timeout /t 5

