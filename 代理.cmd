@echo off
chcp 65001 >nul
title 白茆chat - API proxy
cd /d "%~dp0"

echo Starting local proxy for the browser...
echo.
node scripts\proxy.mjs

echo.
echo Proxy stopped.
pause
