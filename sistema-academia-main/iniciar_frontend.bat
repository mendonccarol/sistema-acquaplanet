@echo off
title Frontend - React Acqua Planet
cd /d "%~dp0"
if exist "sistema-academia-main\frontend" (
    cd sistema-academia-main\frontend
)
call npm.cmd run dev
pause

