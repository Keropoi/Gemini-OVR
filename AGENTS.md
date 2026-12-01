# Git 提交署名

创建提交时，保留用户的 Git 作者身份。根据本次暂存的改动，给实际参与编写或修改这些内容的工具署名。仅代为执行 Git 命令时，沿用实际作者的署名。涉及其他工具时，以已知的协作记录、原提交署名或用户说明为准。

从下面选择对应的行。将它们放在提交信息末尾，与正文之间留一个空行。多个工具共同参与时，每个工具各占一行。保留其他共同作者和已有的 Git trailers，同一个邮箱只署名一次。

```text
Co-authored-by: Claude <noreply@anthropic.com>
Co-authored-by: Codex <noreply@openai.com>
Co-authored-by: Gemini CLI <218195315+gemini-cli@users.noreply.github.com>
```

用命令行提交时，可为每个缺少的署名传一个 `--trailer "Co-authored-by: 名称 <邮箱>"`。使用 squash 合并时，把所合并改动的共同作者保留在最终提交信息里。
