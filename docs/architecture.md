# Architecture — Gemini-OVR 系统架构与模块契约

> **主导角色**：Claude（总架构师 & 攻坚手）  
> **状态**：Baseline v0.1.0 已锁定（任何涉及协议字段、端口、安全校验与备份恢复逻辑的修改必须同步更新本文档）

---

## 1. 端到端系统拓扑与数据流

```mermaid
sequenceDiagram
    participant Mic as Virtual Desktop Mic (16kHz)
    participant Proxy as OVR SpeechProxy (proxy-gemini.js @ localhost:5000)
    participant Bridge as Kestrel SpeechBridge (127.0.0.1:49735/speech)
    participant Gemini as Gemini Live API (BidiGenerateContent WSS)
    participant OVR as OVR Toolkit Keyboard

    OVR->>Proxy: WebGLSpeechDetectionPlugin.Start()
    Proxy->>Mic: getUserMedia + AudioWorklet (PCM16, 3200B/100ms)
    Proxy->>Bridge: WS Connect (Origin: http://localhost:5000)
    Bridge->>Gemini: WSS Connect + Setup (cmn-Hans-CN, VERBATIM)
    Gemini-->>Bridge: {"setupComplete": {}}
    Bridge-->>Proxy: {"ready": true}
    loop 实时语音流 (最长 570s 自动轮转)
        Mic->>Proxy: Float32 -> Int16 PCM Frame (3200 bytes)
        Proxy->>Bridge: Binary WebSocket Frame
        Bridge->>Gemini: realtimeInput.audio (base64 PCM16)
        Gemini-->>Bridge: serverContent (interim / final transcription)
        Bridge-->>Proxy: {"text": "...", "final": false|true}
        Proxy-->>OVR: proxyData("SpeechDetectionGetResult:...")
    end
    OVR->>Proxy: WebGLSpeechDetectionPlugin.Stop()
    Proxy->>Bridge: Text Frame "end"
    Bridge->>Gemini: realtimeInput.audioStreamEnd = true
```

---

## 2. 跨层通信协议契约

### 2.1 `proxy-gemini.js` <-> `SpeechBridge.cs`（本地 WebSocket）
- **连接地址**：`ws://127.0.0.1:49735/speech`
- **握手准入条件**：
  - 必须为 WebSocket 升级请求；
  - `Host` 必须严格等于 `127.0.0.1:49735`（拒绝外部网卡或 DNS 重绑定访问）；
  - `Origin` 必须严格等于 `http://localhost:5000`；
  - 全局 `SemaphoreSlim(1, 1)` 空闲（否则返回 HTTP `409 Conflict`）。
- **上行消息（前端 -> 桥接）**：
  - `Binary` 帧：非空、偶数长度（16-bit 对齐）、单帧完成（`EndOfMessage == true`且 `<= 8192` 字节）的原始 PCM16 音频数据。
  - `Text` 帧 `"end"`：通知当前语音片段正常结束，触发向云端发送 `audioStreamEnd: true` 并留出最长 `1500ms` 排空尾句转写。
- **下行消息（桥接 -> 前端）**：
  - 就绪通知：`{"ready": true}`
  - 识别结果：`{"text": "<string>", "final": <bool>}`
  - 错误通知：`{"error": "<脱敏后的用户可读提示>"}`

### 2.2 `SpeechBridge.cs` / `GeminiLive.cs` <-> Google Gemini Live API
- **认证头**：`x-goog-api-key: <GEMINI_API_KEY>`（仅在服务端内存中持有，绝不下发给浏览器页面）。
- **初始化帧**：指定 `models/gemini-3.5-transcribe-live`、`responseModalities: ["TEXT"]`、`inputAudioTranscription: { languageCodes: ["cmn-Hans-CN"], mode: "VERBATIM" }`。
- **响应大小保护**：单条服务端 JSON 消息最大允许 `1 MiB`（防止异常帧耗尽内存）。

---

## 3. 核心安全与工程不变量（Invariants）

任何 Agent 修改代码时**严禁破坏**以下约束：

1. **零密钥前端暴露**：API Key 只能由本地 `.NET` 进程读取，严禁写入 `proxy.html`、`proxy-gemini.js` 或返回在异常消息中（保留 `ProviderClosed` 的正则脱敏逻辑）。
2. **禁止脚本动态执行**：`proxy-gemini.js` 对 OVR 原生页面注入后，必须维持 `eval(js)` -> `dispatchOvrCommand(js)` 的替换，仅允许白名单内的插件方法及字符串/数值字面量参数执行。
3. **原子可逆安装**：`Configure.ps1` 对 `proxy.html` 和 `OVR Toolkit\settings.json` 的修改必须通过 `AtomicBytes` 在校验预期 SHA-256 一致的前提下执行，且在未备份验证原版 `stockHash` 前不得覆盖目标文件。
4. **单实例生命周期收敛**：桌面无参启动时，桥接进程随 `OVR Toolkit` 进程退出而自动优雅关闭，避免残留后台僵尸监听进程。

## 4. Leda 最小演示接入方案

| 接入点 | 设计 |
| --- | --- |
| OVR 交互 | 通过 Speech Proxy 的 `GetLanguages` / `SetLanguage` 复用 OVR 语言菜单。保留默认普通话听写，增加「中译日 · Leda」和「中文换声 · Leda」。沿用键盘麦克风的启动、停止与取消操作。 |
| 麦克风与桥接 | 继续使用 Virtual Desktop 输入和原有 16 kHz PCM 采集。新模式连接同一 `/speech` 端点，通过 `mode=ja` 或 `mode=zh` 选择本次会话的输出。无参数走原听写协议。 |
| 实时语音 | 桥接在原生音频模型上指定 Leda，分别要求忠实口译成日语或逐字复述普通话。猫娘感来自轻快语调，保留原句的内容与疑问语气。 |
| 声音与字幕 | 将 24 kHz 单声道 PCM 以二进制帧送回代理页，排队播放到 VB-CABLE 的 CABLE Input。桥接拼接同一轮输出转录，在回合结束时发送一次 OSC 到本机 VRChat；语音模式下不再通过 OVR 键盘重复提交字幕。 |
| 收尾 | 停止采音后给最后一轮声音和字幕留出排空时间，取消则释放麦克风并停止播放。继续使用现有回环来源校验、单会话限制和可恢复安装流程。 |
| 验收 | 发布构建加一次覆盖两种模式的离线主流程冒烟。戴头显各说一次「我们去樱花世界好吗？」，由另一端确认日语问句或中文原句、角色音色和对应字幕，记录听感和延迟。 |
