@echo off
title StockNexa POS - First-Time Setup
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo Node.js is not installed on this computer.
  echo Please install Node.js LTS first, then run this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo Installing StockNexa POS for first use...
call npm install
if errorlevel 1 (
  echo.
  echo Installation could not finish. Please check your internet connection.
  pause
  exit /b 1
)

echo.
echo Setup is complete. Starting POS now...
call "%~dp0Start-StockNexa-POS.bat"
