@echo off
setlocal
pushd "%~dp0" || exit /b 1
if exist "GeminiOVR.csproj" (
    dotnet publish "GeminiOVR.csproj" -c Release -o app || goto failed
)
set "ps=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
"%ps%" -NoProfile -ExecutionPolicy RemoteSigned -File "Configure.ps1" -Action Setup || goto failed
echo Ready. Use Start-Gemini-OVR.cmd to launch.
popd
pause
exit /b 0
:failed
popd
pause
exit /b 1
