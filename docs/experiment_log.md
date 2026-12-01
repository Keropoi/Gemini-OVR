# Experiment Log — Gemini-OVR 测试与实验记录

> **维护约定**：Codex 在完成功能改动或回归测试后将原始指标追加至本文件；Gemini 在撰写技术总结、Release Notes 或报告时直接引用本文件数据。

---

## 1. 测试环境基线

| 维度 | 基线配置 |
| :--- | :--- |
| 操作系统 | Windows (x64) |
| 运行时与构建目标 | .NET `net10.0-windows` (`Microsoft.NET.Sdk.Web`) |
| VR 串流与宿主环境 | Virtual Desktop (Microphone Passthrough 开启) + Steam OVR Toolkit (`AppID 1068820`) |
| 上游语音转写模型 | `models/gemini-3.5-transcribe-live` (`cmn-Hans-CN`, `VERBATIM`) |
| 音频采样链路 | WebAudio `16000 Hz` Mono -> `AudioWorklet` PCM16 (`1600 samples / 100 ms / 3200 bytes`) |

---

## 2. 实验与回归记录表

| 日期 | 批次 ID | 执行 Agent | 测试场景 / 样本 | 握手耗时 (ms) | 首字临时结果延迟 (ms) | 尾句确认延迟 (ms) | 结果状态 | 备注 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-12-02 | `EXP-000` | Codex / User | v0.1.0 初始发布实机链路验证（Windows + VD + OVR 简体中文听写） | - | - | - | PASS | 临时文本实时刷新与停顿定稿正常，`Restore.cmd` 可无损还原 |
| 2026-12-02 | `EXP-001` | Codex | Leda 中译日与中文换声，离线主流程 | - | - | - | PASS | .NET 10 Release，模拟 Gemini 音频与分段字幕，验证 WebSocket PCM 往返、停止后尾句和回环 UDP 的 OSC 报文。浏览器模拟检查 OVR 菜单、CABLE Input 播放顺序及听写回传；未调用云端或采集真实麦克风。 |
| 2026-12-02 | `EXP-002` | Codex | 正式 Windows x64 桥接连接 Gemini Live，以同一段 2.85 秒普通话录音验证两种模式 | - | - | - | PASS | 两轮都指定 Leda，收到 24 kHz 单声道 PCM 并在本机 UDP 9000 捕获 `/chatbox/input`。音频时长与字幕见下。 |

输入为「我们去樱花世界好吗？」。本轮测试中，`gemini-3.8-live` 返回了语音，未收到输出转录。语音模式改用 `gemini-3.1-flash-live-preview`，并在日语提示中明确 VRChat 的“世界”译为「ワールド」。重新发布后，经 `/speech?mode=ja` 收到 2.44 秒音频和「桜のワールド、どうかな?」，经 `/speech?mode=zh` 收到 2.90 秒音频和「我们去樱花世界好吗?」。两条字幕均来自实际 OSC 数据包。VB-CABLE 到头显及游戏内显示仍待实机体验。

---

## 3. 标准化命令行复现模板

后续每次修改 `GeminiLive.cs` 或 `SpeechBridge.cs` 后，可使用内置合成测试入口采集可复现数据：

```powershell
# 1. 校验本地密钥解析是否正常（返回码 0 表示有效）
dotnet run --project GeminiOVR.csproj -- --check-key

# 2. 使用标准 16kHz 单声道 16-bit PCM 样本验证云端握手与流式转写
Measure-Command {
    dotnet run --project GeminiOVR.csproj -- --test-pcm ".\samples\mandarin_16k_s16le.pcm"
}
```

### 新增实验记录模板
```markdown
### [EXP-XXX] <测试主题>（YYYY-MM-DD）
- **关联分支 / Commit**：`<branch_or_sha>`
- **测试目的**：
- **自变量 / 改动点**：
- **观测结果**：
  - 成功率：
  - 平均延迟 / P95 延迟：
  - 异常或断线重连表现：
- **结论与后续动作**：
```
