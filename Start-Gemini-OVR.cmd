@echo off
setlocal
if not exist "%~dp0app\GeminiOVR.exe" (
    echo Download the Windows ZIP from Releases or run Install.cmd to build from source.
    pause
    exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Configure.ps1" -Action Setup
if errorlevel 1 (
    pause
    exit /b 1
)
start "" "%~dp0app\GeminiOVR.exe"
