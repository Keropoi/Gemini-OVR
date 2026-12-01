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

## Leda voice demo (source build)

Close OVR Toolkit and build the current source. The voice modes use `gemini-3.1-flash-live-preview`. Install VB-CABLE, select **CABLE Output** as the microphone in VRChat, unmute it and enable OSC in the Action Menu. Keep game audio on your headset. [VB-CABLE](https://vb-audio.com/Cable/)

Launch Gemini-OVR and click **Enable microphone** in the Chrome or Edge Speech Proxy tab. In OVR's recognition language menu, select **Gemini**, then **中译日 · Leda** for Mandarin-to-Japanese or **中文换声 · Leda** to repeat Mandarin in the same playful voice. Tap the usual keyboard microphone to speak. Select **普通话听写** for the original keyboard dictation. Mode changes take effect on the next microphone session.

The proxy plays generated speech to **CABLE Input**. At the end of each turn, the bridge posts the output transcript to the local VRChat Chatbox on UDP port 9000. Source installation runs one offline smoke check for both modes before publishing. To repeat it, run `dotnet run --project tests/VoiceSmoke.csproj -c Release`. In VR, try one question in each mode and check the language, wording, voice and caption with another listener.
