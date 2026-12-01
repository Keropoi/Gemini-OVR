# Gemini-OVR

戴着 VR 头显打字不方便，OVR Toolkit 的语音识别菜单又缺少简体中文。这个非盈利测试项目通过 Speech Proxy 接入 Gemini，让你在 OVR 键盘里直接说普通话。说话时可以看到临时文字，停顿后得到完整的一句。

## 在 Windows 上使用

1. 在 Steam 安装并运行一次 OVR Toolkit，然后退出。用 Virtual Desktop 连接头显并打开麦克风透传。电脑上还需要安装 [.NET 8 SDK](https://dotnet.microsoft.com/zh-cn/download/dotnet/8.0)。
2. 下载并解压本仓库，把根目录的 `.env` 复制为 `.env.local`，用自己的 Gemini API Key 替换引号里的占位文字。请使用已开通 Gemini 实时转写的项目。如果账户采用预付费，预付余额需要大于零。[获取 API Key](https://aistudio.google.com/api-keys)
3. 双击 `Install.cmd`。安装程序会找到 OVR Toolkit，备份原代理页面，并把语音提供方切换为 Speech Proxy。
4. 以后用 `Start-Gemini-OVR.cmd` 启动。首次使用时，在 Speech Proxy 页面允许麦克风权限，然后点 OVR 键盘上的麦克风说普通话。

目前已用 Windows、Virtual Desktop 和 OVR Toolkit 的简体中文听写流程测试。要恢复原来的语音设置，退出 OVR Toolkit 后双击 `Restore.cmd`。
