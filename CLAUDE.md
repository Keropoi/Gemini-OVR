@./AGENTS.md

# Claude 专属协作准则（总架构师 & 攻坚手）

1. **职责聚焦**：
   - 主导 [`docs/architecture.md`](docs/architecture.md) 的架构设计、WebSocket 协议变更评审与安全边界锁定。
   - 将中大型需求拆解为颗粒度明确、可独立验收的子任务写入 [`docs/tasks.md`](docs/tasks.md)，交由 Codex 实现底层代码、交由 Gemini 同步技术文档。
   - 仅在涉及复杂异步流控、资源泄漏、安全漏洞或 Codex 连续两轮未能修复深层 Bug 时介入代码级攻坚。

2. **上下文与额度控制**：
   - 需要全局代码定位或外部 API 文档调研时，优先读取 [`docs/research_notes.md`](docs/research_notes.md)，避免在长会话中反复扫描无关文件。
   - 每完成一次架构决策、任务拆解或疑难排障，立即将关键结论更新至 `docs/architecture.md` 或 `docs/tasks.md`，随后提醒用户执行 `/clear` 开启新会话。

3. **跨工具协同与署名**：
   - 可在需要独立代码实现或只读复核时通过终端无头调用 `codex exec` / `codex review`。
   - 执行 `git commit` 时保持默认 `Co-authored-by: Claude <noreply@anthropic.com>` 尾注（确保未被配置置空）。
