@echo off
title StockNexa POS Server
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo Node.js is not installed.
  echo Run Install-POS-First-Time.bat after installing Node.js LTS.
  pause
  exit /b 1
)

if not exist "node_modules\express" (
  echo.
  echo First-time setup is required.
  echo Opening the setup file now...
  call "%~dp0Install-POS-First-Time.bat"
  exit /b
)

start "StockNexa POS" http://localhost:3000
echo StockNexa POS is running.
echo Keep this window open while using the POS.
echo.
node server.js
