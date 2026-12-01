# AGENTS.md — Gemini-OVR 跨 AI 协作契约

本项目采用 **“Git 仓库 + 共享 Markdown 契约为单一事实来源，官方订阅版 CLI 为执行端”** 的三 Agent（Claude / Codex / Gemini）协同研发与文档工作流。所有接入本仓库的 Agent 在开始任务前必须先阅读本文件与 `docs/` 下对应的交接文档。

---

## 1. 项目概览与核心目录

**Gemini-OVR** 是面向 Windows VR 场景（OVR Toolkit + Virtual Desktop）的实时普通话语音转写适配器：通过向 OVR Toolkit 的本地 `SpeechProxy` 注入音频采集脚本，经本地 .NET 10 Kestrel WebSocket 桥接服务接入 Google Gemini Live（`BidiGenerateContent`）流式语音识别接口，实现说话时实时上屏临时结果、停顿时提交完整语句。

### 核心文件职责
- `Program.cs`：CLI 与桌面入口（支持 `--check-key`、`--test-pcm <file>`、`--bridge` 与默认启动 OVR 模式）。
- `SpeechBridge.cs`：本地回环 WebSocket 服务端（`127.0.0.1:49735/speech`），负责来源校验、单会话互斥锁、OVR 进程生命周期监听与双向流转发。
- `GeminiLive.cs`：Gemini Live WebSocket 客户端，负责 `.env.local` / `.env` / 环境变量密钥解析、16kHz PCM16 音频帧发送、流式转写结果解析与敏感信息脱敏。
- `proxy-gemini.js`：注入 OVR Toolkit `SpeechProxy/proxy.html` 的前端脚本，负责 Virtual Desktop 麦克风枚举、16kHz `AudioWorklet` 采样、断线重连、9.5 分钟会话无感轮转与安全指令分发（替代原生 `eval`）。
- `Configure.ps1` / `Install.cmd` / `Start-Gemini-OVR.cmd` / `Restore.cmd`：基于 SHA-256 校验与原子文件替换的安装、备份、激活与一键还原脚本。
- `docs/`：跨 Agent “共享白板”与交接文档目录（见第 3 节）。

---

## 2. 三 Agent 角色分工与额度策略

严禁混用高成本架构模型做低密度体力活，按职能边界分工：

| Agent（推荐终端） | 核心角色 | 负责范围 | 额度保护铁律 |
| :--- | :--- | :--- | :--- |
| **Claude** (`Claude Code`) | 总架构师 & 攻坚手 | 系统架构演进、跨端协议与安全边界设计、复杂异步/WebSocket 死锁与竞态根因排查、核心文档逻辑精修 | 只承接高决策密度任务；禁止做全库盲搜或批量样板代码；阶段结论写入 `docs/` 后立即 `/clear`。 |
| **Codex** (`Codex CLI / Desktop`) | 主力工程师 & 独立审稿人 | 按 `docs/tasks.md` 实现 C# / JS / PowerShell 模块、编写单元测试与 `--test-pcm` 回归脚本、执行 `codex review` 审查 | 承接目标明确、可通过编译或命令行验证的编码任务；单轮修 Bug 连续两次未果则收口日志移交 Claude。 |
| **Gemini** (`Antigravity / Gemini CLI`) | 首席研究员 & 文档主笔 | 全仓代码通读与前置定位、Gemini Live / WebAudio 协议调研、实验数据分析、中英 README 与技术报告撰写、跨文件一致性审查 | 作为高上下文吞吐主力，优先承接仓库检索、外部资料整合与长文撰写，把精简路径与行号喂给 Claude / Codex。 |

---

## 3. 共享白板（状态落盘契约）

**交接靠文件，不靠聊天记录。** 任何跨工具接力必须读写以下四个标准文件：

1. [`docs/research_notes.md`](docs/research_notes.md)（**Gemini 主导**）：代码库全景解析、外部 API / 协议调研笔记、精确到文件与行号的前置定位摘要。
2. [`docs/architecture.md`](docs/architecture.md)（**Claude 主导并锁定**）：模块边界、WebSocket 消息契约、状态机流转与安全不变量。未经架构评审不得破坏其中列出的不变量。
3. [`docs/tasks.md`](docs/tasks.md)（**Claude 拆解 / 全员更新**）：精确到文件级别的任务 Checklist，包含负责 Agent、前置依赖与客观验收命令。完成并跑通验收后立即勾选。
4. [`docs/experiment_log.md`](docs/experiment_log.md)（**Codex 记录数据 / Gemini 汇总分析**）：`--test-pcm` 合成音频基准、端到端转写延迟、重连与会话轮转压测记录，供技术报告与 Release Notes 直接引用。

---

## 4. 编码、安全与并行隔离规范

### 工程与安全红线
- **严禁提交密钥与构建产物**：真实 API Key 仅存放在被 `.gitignore` 忽略的 `.env.local` 或系统环境变量中；仓库内的 `.env` 必须保持占位模板状态，且错误输出不得泄露完整 Key。
- **保持 OVR 可恢复性**：任何对 `Configure.ps1` 或 `proxy-gemini.js` 的改动，必须保证 `proxy.original.html` 备份 SHA-256 校验与 `Restore.cmd` 一键无损还原能力完好。
- **本地监听最小暴露面**：`SpeechBridge` 仅绑定 `127.0.0.1:49735`，保留 `Host` 与 `Origin: http://localhost:5000` 强校验；前端维持 `dispatchOvrCommand` 白名单分发，禁止恢复 `eval()`。

### 本地多工具启动与并行防冲突规范
- **共享同一本地仓库根目录**：
  - `GEMINI.md` 与 `CLAUDE.md` 均在首行通过 `@./AGENTS.md` 引入本文件，协作契约与 Git 提交署名规则只需在此维护一份。
  - 若使用带「打开文件夹」功能的本地编程工具（如 Antigravity、Codex Desktop、VS Code），直接打开本仓库根目录（当前本机路径：`C:\Users\24349\Documents\ChatGPT\Ovrtool_VRC实时语音同传`）；同一 Windows 账号下操作无需额外配置 Windows 文件共享。
  - 若使用 `Gemini CLI` 与 `Claude Code`，可打开两个 PowerShell 窗口并先进入仓库目录：
    ```powershell
    Set-Location -LiteralPath 'C:\Users\24349\Documents\ChatGPT\Ovrtool_VRC实时语音同传'
    ```
    随后在第一个窗口运行 `gemini`，在第二个窗口运行 `claude`（弹出信任目录提示时确认路径一致即可）。若终端提示命令无法识别，可按官方文档安装：[Gemini CLI 安装说明](https://geminicli.com/docs/get-started/installation/) · [Claude Code 快速开始](https://code.claude.com/docs/en/quickstart)。
- **同目录可见性与防互相覆盖**：
  - 多个 Agent 打开同一目录时，均能直接看到对方已保存但尚未提交的改动。
  - **同一目录同时开工**：严格采用“一写一读 / 职责错开”（例如一个修改业务代码，另一个仅做只读审查或独立编写 `docs/` 文档），避免同时改写同一文件。
  - **多路并行改写代码**：当需要两个 Agent 同时改动代码文件时，利用 `git worktree` 挂载独立工作目录与分支（如 `feat/codex-*`、`docs/gemini-*`），完成后再合并回 `main` 并执行异构交叉审查（如 `codex review` 或 `claude -p`）。

---

## 5. Git Commit 署名规范（Contributors 头像关联）

提交代码时**必须保留用户本人的 Git Author 身份**（本仓库已配置为关联 GitHub 的 `26355034+Keropoi@users.noreply.github.com`），并在提交说明正文下方**空一行**后，按实际参与本次改动的工具追加对应的 `Co-authored-by` 尾注：

```text
Co-authored-by: Claude <noreply@anthropic.com>
Co-authored-by: Codex <noreply@openai.com>
Co-authored-by: Gemini CLI <218195315+gemini-cli@users.noreply.github.com>
```

> **说明**：GitHub 右侧 **Contributors** 栏对 `Co-authored-by` 仅统计 `User` 类型账号（忽略 `[bot]` 类型）。因此 Gemini 统一使用 `218195315+gemini-cli@users.noreply.github.com`（对应 `@gemini-cli` 终端图标账号），确保与 `@codex`、`@claude` 一样稳定显示在仓库主页 Contributors 列表中。

### 执行要点
- `Co-authored-by:` 必须位于 commit message 最底部，且与正文之间**至少保留一个空行**。
- 仅标注实际参与编写、修改或审查当前暂存改动的 Agent；若仅代为执行 Git 命令，保留实际作者署名；多 Agent 协作完成同一提交时，每个邮箱单独占一行且不重复。
- 命令行提交可使用多个 `-m` 参数或 `--trailer`：
  ```bash
  git commit -m "docs: update architecture and handoff notes" \
    --trailer "Co-authored-by: Gemini CLI <218195315+gemini-cli@users.noreply.github.com>"
  ```
- Squash / Rebase 合并分支时，需保留各子提交中所有参与 Agent 的 `Co-authored-by` 尾注，合入默认分支 `main` 后即可在 GitHub 右侧 Contributors 栏显示对应头像。
