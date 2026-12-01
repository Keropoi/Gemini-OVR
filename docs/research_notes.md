# Research Notes — Gemini-OVR 基线代码摸底与调研笔记

> **维护者**：Gemini（首席研究员 & 文档主笔）  
> **用途**：供 Claude（架构设计/疑难排障）与 Codex（模块开发/测试编写）直接索引关键实现位置与协议细节，避免重复全仓扫描消耗额度。

---

## 1. 基线代码全景索引（精确到文件与行号）

| 模块文件 | 核心职责与关键行号索引 |
| :--- | :--- |
| `GeminiOVR.csproj` | `.NET 10` (`net10.0-windows`)、`Microsoft.NET.Sdk.Web`、`WinExe` 输出类型（L1-L10）；排除 `app/**`、`.env`、`.env.local`（L9）。 |
| `Program.cs` | CLI 参数路由：`--check-key` 校验密钥存在性（L9-L10）；`--test-pcm <path>` 读取本地 PCM16 文件按 `3200` 字节（100ms）分片发送并输出最终转写文本（L11-L28）；无参启动桥接并拉起 OVR（异常弹窗 `MessageBoxW`），`--bridge` 仅常驻桥接服务（L29-L36）。 |
| `SpeechBridge.cs` | Kestrel 仅监听 `127.0.0.1:49735`（L8, L15），暴露 `/speech` WebSocket 端点（L18）；校验 `Host == 127.0.0.1:49735` 且 `Origin == http://localhost:5000`（L41-L43）；`SemaphoreSlim(1,1)` 限制单并发会话，冲突返回 `409`（L9, L44）；`launchOvr` 模式下通过 `steam://rungameid/1068820` 启动 `OVR Toolkit` 并在其退出后自动停服（L20-L28）；`Upload` / `Download` 双向协程转发音频与转写事件（L90-L117）。 |
| `GeminiLive.cs` | 默认模型常量 `gemini-3.5-transcribe-live`（L7），连接 `BidiGenerateContent` WebSocket 端点（L8）；按 `.env.local` -> `.env` -> 进程环境变量 -> 用户环境变量顺序读取 `GEMINI_API_KEY`（L10-L35）；握手发送 `cmn-Hans-CN` + `VERBATIM` 配置并等待 `setupComplete`（L46-L52）；解析 `interimInputTranscription`（临时）与 `inputTranscription`（最终）（L80-L86）；`ProviderClosed` 对大于等于 30 位的疑似令牌做 `[redacted]` 脱敏（L94-L103）。 |
| `proxy-gemini.js` | `dispatchOvrCommand` 白名单正则解析替代原生 `eval(js)`（L3-L18）；通过 `proxyData('SpeechDetectionGetResult:...')` 回传识别结果且 `confidence: 1` 确保临时结果可见（L27-L31）；内联 `AudioWorkletProcessor` 将浮点音频量化为 `1600` 采样点（100ms @ 16kHz）的 `Int16Array` PCM16 帧（L32-L46）；匹配 `/virtual desktop audio/i` 麦克风设备（L118-L130）；每 `570000ms`（9 分 30 秒）发送 `'end'` 主动轮转会话以规避上游 10 分钟连接上限（L89-L93）。 |
| `Configure.ps1` | 自动检索注册表与 Steam `libraryfolders.vdf` 定位 `OVR Toolkit` 目录（L7-L33）；核对原版 `proxy.html` 的固定 `stockHash`（`3D638F77...`，L6）；在 `%LOCALAPPDATA%\OVR-Gemini` 保存原版备份 `proxy.original.html`、已安装哈希 `proxy.installed.sha256` 与原语音提供商状态 `prior-provider.txt`（L37-L40）；`AtomicBytes` 原子替换 `proxy.html` 与 `settings.json` 中的 `UseGoogleCloud` 字段，支持 `Setup` / `Install` / `Activate` / `Restore` 四种动作（L43-L117）。 |

---

## 2. 核心参数速查表

- **本地桥接端点**：`ws://127.0.0.1:49735/speech`
- **OVR SpeechProxy 页面源**：`http://localhost:5000`
- **音频规格**：单声道（Mono）、`16000 Hz`、16-bit 有符号小端整数 PCM（`audio/pcm;rate=16000`）
- **帧大小**：前端每次推送 `1600` 个采样点 = `3200 bytes`（即 `100 ms` 音频），单帧接收缓冲区上限 `8192 bytes`
- **前端预连接缓冲上限**：最多缓存 `100` 帧（约 `10 s` 音频），超时阈值 `15 s`
- **会话主动轮转周期**：`570,000 ms`（9.5 分钟），重试上限连续 2 次（间隔 `600ms * retries`）

---

## 3. 后续演进候选方向（供 Claude 架构评估）

1. **音频设备兼容性扩展**：当前 `proxy-gemini.js`（L118-L129）强绑定名称匹配 `/virtual desktop audio/i` 的输入设备；若用户使用 Steam Link、Quest Link 或物理无线麦克风，可考虑增加可回退设备选择或配置项。
2. **多语言/方言动态切换**：当前 `SetLanguage` 为空实现（`proxy-gemini.js` L177），后端固定 `cmn-Hans-CN`（`GeminiLive.cs` L48），可评估映射 OVR 语言菜单或 `.env` 配置。
3. **OVR Toolkit 版本升级适配**：`Configure.ps1`（L6）依赖硬编码 `$stockHash` 保证绝对安全备份，若上游 OVR Toolkit 更新 `proxy.html` 会触发拦截保护，可补充哈希校验失败时的诊断提示与适配流程。
4. **自动化单元与集成测试补齐**：目前已有 `--test-pcm` 端到端烟雾入口，尚未建立离线单元测试工程（如针对 `.env` 正则解析、WebSocket 帧边界、`dispatchOvrCommand` 安全白名单的 xUnit 测试）。
