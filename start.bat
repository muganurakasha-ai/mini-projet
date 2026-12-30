@echo off
setlocal
cd /d "%~dp0"
if not exist "engine\.venv\Scripts\python.exe" (echo Run setup.bat first.& pause& exit /b 1)
if not exist "server\node_modules" (echo Run setup.bat first.& pause& exit /b 1)
if not exist "client\node_modules" (echo Run setup.bat first.& pause& exit /b 1)
if not exist "server\.env" (echo server\.env is missing. Copy your private configuration file into server\.env before starting.& pause& exit /b 1)

start "ParkWise - Python Eligibility Engine" /D "%~dp0engine" cmd /k ".venv\Scripts\python.exe run.py"
start "ParkWise - Express API" /D "%~dp0server" cmd /k "npm run dev"
start "ParkWise - React Frontend" /D "%~dp0client" cmd /k "npm run dev"

echo.
echo ParkWise services are launching in three terminal windows.
echo Frontend: http://localhost:5173
echo API:      http://localhost:4000/api/v1/health
echo Engine:   http://127.0.0.1:5001/health
echo.
echo Leave all three service windows running while presenting.
pause
