@echo off
setlocal
pushd "%~dp0" || exit /b 1
dotnet publish "GeminiOVR.csproj" -c Release -o app || goto failed
dotnet "app\GeminiOVR.dll" --check-key
if errorlevel 1 (
    echo Copy .env to .env.local and enter your Gemini API key before installing.
    goto failed
)
set "ps=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
"%ps%" -NoProfile -ExecutionPolicy RemoteSigned -File "Configure.ps1" -Action Install || goto failed
"%ps%" -NoProfile -ExecutionPolicy RemoteSigned -File "Configure.ps1" -Action Activate || goto failed
echo Ready. Use Start-Gemini-OVR.cmd to launch.
popd
pause
exit /b 0
:failed
popd
pause
exit /b 1
