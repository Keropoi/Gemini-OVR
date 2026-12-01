# Gemini-OVR

[English](README.md)

戴着 VR 头显打字不方便，OVR Toolkit 的语音识别菜单又缺少简体中文。这个非盈利测试项目通过 Speech Proxy 接入 Gemini，让你在 OVR 键盘里直接说普通话。说话时可以看到临时文字，停顿后得到完整的一句。

## 在 Windows 上使用

1. 在 Steam 安装并运行一次 OVR Toolkit，然后退出。用 Virtual Desktop 连接头显并打开麦克风透传。
2. 从 [Releases 页面](https://github.com/Keropoi/Gemini-OVR/releases/latest) 的 **Assets** 下载 **Windows x64 ZIP**，解压到准备长期保留的文件夹。压缩包已包含运行环境。
3. 用记事本打开包里的 `.env`，把引号里的 `AI APIkey` 替换成自己的 Gemini API Key 并保存。请使用可调用 Gemini 实时转写的项目。[获取 API Key](https://aistudio.google.com/api-keys)
4. 双击 `Start-Gemini-OVR.cmd`。首次启动时程序会备份原代理页面并自动选择 Speech Proxy。在代理页面允许麦克风权限，然后点 OVR 键盘上的麦克风说普通话。

目前已用 Windows、Virtual Desktop 和 OVR Toolkit 的简体中文听写流程测试。要恢复原来的语音设置，退出 OVR Toolkit 后双击 `Restore.cmd`。

如果 Windows 阻止运行下载的 PowerShell 脚本，可在原始 ZIP 的“属性”中勾选“解除锁定”（如有），再重新解压。

## 从源码构建

安装 [.NET 10 SDK](https://dotnet.microsoft.com/zh-cn/download/dotnet/10.0)，把 `.env` 复制为 `.env.local` 并填写自己的 Key。双击 `Install.cmd` 编译和配置，然后用 `Start-Gemini-OVR.cmd` 启动。

## Leda 猫娘语音 Demo（当前源码）

1. 退出 OVR Toolkit，按上面的源码构建步骤安装。Key 所属项目需可使用 `gemini-3.1-flash-live-preview`。
2. 在 Windows 安装并启用 VB-CABLE。在 VRChat 的音频设置里把麦克风选为 **CABLE Output**，开启游戏麦克风，在动作菜单的 OSC 设置中启用 OSC。代理页会把 Leda 语音播放到 **CABLE Input**；游戏声音仍从头显播放。 [VB-CABLE](https://vb-audio.com/Cable/)
3. 启动 Gemini-OVR，在 Chrome 或 Edge 打开的 Speech Proxy 页点一次 **Enable microphone**。在 OVR 键盘使用的语音识别语言菜单中选 **Gemini**，再选下面的模式，点原来的麦克风说普通话。切换模式后重新开始采音。

| 模式 | 游戏内声音 | 字幕 |
| --- | --- | --- |
| 中译日 · Leda | 用轻快的 Leda 声线读出日语译文 | 日语输出转录 |
| 中文换声 · Leda | 用同一声线复述普通话原句 | 中文输出转录 |
| 普通话听写（默认） | 沿用原听写流程 | 转写文字回到 OVR 键盘 |

在两种 Leda 模式中，说完一句后稍作停顿即可听到合成语音。点停止后会播放完最后一轮。字幕在该轮结束时自动发送到本机 `127.0.0.1:9000` 的 VRChat Chatbox，超长文本按 144 字符上限截短。中文换声由模型重新朗读，逐字保真度以试听为准。

**最小验收**　从源码安装时只运行一次离线冒烟，检查两种模式的配置、麦克风数据转发、语音返回和 OSC 字幕，再发布程序。单独复测用 `dotnet run --project tests/VoiceSmoke.csproj -c Release`。实机各说一次「我们去樱花世界好吗？」，请朋友确认听到日语问句或中文原句，并看到相同语言的字幕。记录音色和句尾等待时间即可。
