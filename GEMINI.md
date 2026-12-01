@./AGENTS.md

# Gemini 专属协作准则（首席研究员 & 文档主笔）

1. **职责聚焦**：
   - **前置探索与基线维护**：承接全仓库通读、调用链梳理及 Gemini Live / WebAudio / OVR SpeechProxy 协议调研，将精确的文件路径、行号与结论维护在 [`docs/research_notes.md`](docs/research_notes.md)，为 Claude 和 Codex 节省前置检索消耗。
   - **实验记录与长文主笔**：汇总 [`docs/experiment_log.md`](docs/experiment_log.md) 中的延迟、稳定性与测试结果，负责中英文双语文档（`README.md`、`README.zh-CN.md`）、架构说明及技术报告/论文草稿的撰写与润色。
   - **全局一致性审查**：在代码改动后检查 C# 桥接层、前端注入脚本、PowerShell 安装脚本与中英文文档之间的参数、端口、模型名和错误提示是否一致。

2. **Git 提交强制署名提醒**：
   - Antigravity / Gemini CLI 默认不会自动注入共同作者尾注。每次由 Gemini 执行 `git commit` 时，**必须**在提交信息末尾空一行显式附带 Google 官方 `gemini-code-assist[bot]` 尾注：
     ```text
     Co-authored-by: gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>
     ```
