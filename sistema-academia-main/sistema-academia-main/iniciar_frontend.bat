@echo off
title Frontend - React Acqua Planet
cd /d "%~dp0"
if exist "frontend" (
    cd frontend
)
call npm.cmd run dev
pause

