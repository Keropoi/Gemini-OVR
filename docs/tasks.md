# Tasks — Gemini-OVR 跨 Agent 协同任务看板

> **使用约定**：
> - **Claude** 负责新增/拆解架构级任务并指定验收标准；
> - **Codex** 负责领取编码与测试类任务，跑通验收命令后将 `[ ]` 改为 `[x]`；
> - **Gemini** 负责领取调研、实验整理与中英文档同步任务。

---

## Phase 0：跨 AI 协作基础设施接入（已完成）

- [x] **[Gemini]** 通读全仓源码，输出模块索引与协议参数基线至 [`docs/research_notes.md`](research_notes.md)
  - 涉及文件：`docs/research_notes.md`
  - 验收方式：核对仓库所有源码文件（C# / JS / PS1 / CMD）均已建立职责与行号映射
- [x] **[Gemini]** 建立系统架构与安全不变量基线文档 [`docs/architecture.md`](architecture.md)
  - 涉及文件：`docs/architecture.md`
  - 验收方式：包含完整时序图、WebSocket 协议定义与 4 条核心安全不变量
- [x] **[Gemini]** 升级根目录三 Agent 规则与 GitHub Contributors 共同作者署名契约
  - 涉及文件：`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/tasks.md`, `docs/experiment_log.md`
  - 验收方式：`git log -1` 包含标准空行分隔的 `Co-authored-by` 尾注，推送至 `main` 后 GitHub 识别共同作者头像

---

## Phase 1：质量加固与可维护性演进（待派发候选）

- [ ] **[Claude]** 评审麦克风设备回退与多语言配置扩展方案
  - 前置输入：[`docs/research_notes.md`](research_notes.md) 第 3 节候选方向 1 & 2
  - 目标产出：在 `docs/architecture.md` 补充 `.env` 可选配置项（如 `GEMINI_OVR_MIC_PATTERN`、`GEMINI_OVR_LANG`）的契约设计，不破坏零配置默认开箱体验
- [ ] **[Codex]** 为密钥解析与协议帧处理建立离线单元测试套件
  - 涉及文件：`tests/GeminiOVR.Tests/`（新建独立测试工程，不影响主程序单目录发布）
  - 测试覆盖：`GeminiLive.ReadApiKey` 多引号/注释边界、`GeminiLive.Transcripts` JSON 解析、`ProviderClosed` 令牌脱敏逻辑
  - 验收命令：`dotnet test` 全部通过，且 `dotnet publish GeminiOVR.csproj -c Release -o app` 保持零警告通过
- [ ] **[Codex]** 增强 `Configure.ps1` 在 OVR Toolkit 上游更新 `proxy.html` 时的诊断输出
  - 涉及文件：`Configure.ps1`
  - 验收命令：PowerShell 语法与模拟目录干跑测试通过，不破坏原有 `$stockHash` 备份恢复链
- [ ] **[Gemini]** 执行 `--test-pcm` 基准测试并更新中英文故障排查文档
  - 涉及文件：`docs/experiment_log.md`, `README.md`, `README.zh-CN.md`
  - 验收标准：实验指标完整落盘，中英文 README 参数与最新代码完全一致

## Leda 最小演示

- [x] 在原 OVR 菜单接入日语同传与中文换声，复用键盘麦克风并保留普通话听写。
- [x] 构建时执行 `dotnet run --project tests/VoiceSmoke.csproj -c Release`，验证两个模式的 Leda 配置、PCM 往返和最终 OSC 字幕。
- [ ] 用户填入 Key 后，在 VRChat 里各说一个问句，确认语言、听感、字幕与延迟。设备兼容性和长时间游玩问题按实机反馈跟进。
