@echo off
setlocal
cd /d "%~dp0"

echo.
echo  PARKWISE - FIRST TIME SETUP
echo  ==========================

where node >nul 2>nul || (echo Node.js is not installed. Install Node.js 20+ first.& pause& exit /b 1)

rem Find the real Python executable. Avoid the Microsoft Store execution alias and py launcher.
set "PYTHON_EXE="
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if not defined PYTHON_EXE if exist "%LOCALAPPDATA%\Programs\Python\Python313\python.exe" set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
if not defined PYTHON_EXE if exist "%LOCALAPPDATA%\Programs\Python\Python311\python.exe" set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
if not defined PYTHON_EXE if exist "%LOCALAPPDATA%\Programs\Python\Python310\python.exe" set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\Python310\python.exe"
if not defined PYTHON_EXE (echo Python 3.10+ was not found in the standard per-user install folder. Install Python and retry.& pause& exit /b 1)

"%PYTHON_EXE%" --version

if not exist "engine\.venv\Scripts\python.exe" (
  echo [1/3] Creating Python virtual environment...
  "%PYTHON_EXE%" -m venv "engine\.venv" || goto :error
) else (
  echo [1/3] Python virtual environment already exists.
)

echo [2/3] Python engine uses only the standard library. No pip packages are required.
echo [3/3] Installing Node dependencies...
cd server
call npm install || goto :error
cd ..
cd client
call npm install || goto :error
cd ..

if not exist "server\.env" echo WARNING: server\.env is not included in this source bundle. Copy your private local server\.env into this folder before running start.bat.

echo.
echo Setup completed. Ensure your private server\.env exists and is configured, then run start.bat to launch ParkWise.
pause
exit /b 0

:error
echo.
echo Setup failed. Check the error above and try again.
pause
exit /b 1
