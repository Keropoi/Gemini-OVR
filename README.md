# Gemini-OVR

[简体中文](README.zh-CN.md)

Gemini-OVR is a non-profit experiment in Mandarin dictation for OVR Toolkit. Speak into your Virtual Desktop headset microphone and watch your words appear on the OVR keyboard. Gemini updates the text as you speak and sends the final sentence through Speech Proxy when you pause.

## Windows quick start

1. Install OVR Toolkit through Steam, open it once, then close it. Connect your headset with Virtual Desktop and enable microphone passthrough.
2. Download the **Windows x64 ZIP** under **Assets** on the [Releases page](https://github.com/Keropoi/Gemini-OVR/releases/latest) and extract it to a folder you plan to keep. The ZIP includes the runtime.
3. Open the included `.env` file with Notepad. Replace `AI APIkey` between the quotes with your own Gemini API key and save. Your Google project needs access to Gemini Live transcription. [Get a Gemini API key](https://aistudio.google.com/api-keys)
4. Double-click `Start-Gemini-OVR.cmd`. On first launch it backs up the original proxy page and selects Speech Proxy in OVR Toolkit. Allow microphone access on the Speech Proxy page, then tap the microphone on the OVR keyboard and speak Mandarin.

Use the same launcher each time you play. To restore your previous OVR voice settings, close OVR Toolkit and run `Restore.cmd`.

If Windows blocks the downloaded PowerShell script, right-click the original ZIP, open **Properties**, select **Unblock** if shown, and extract it again.

## Build from source

On Windows, install the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0). Copy `.env` to `.env.local`, fill in your key, and run `Install.cmd` to build and configure the app. Then use `Start-Gemini-OVR.cmd`.
