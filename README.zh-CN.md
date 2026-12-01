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
