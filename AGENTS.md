# Git commit attribution

Keep the user's Git author identity when creating commits. Credit each tool that helped write or edit the staged changes. When you only run Git commands, retain the actual authors' attribution. For other tools, use the collaboration record, original commit trailers, or the user's instructions to determine who contributed.

Select the applicable lines below and place them at the end of the commit message, separated from the body by a blank line. Give each contributing tool its own line. Preserve other co-authors and existing Git trailers, and list each email address only once.

```text
Co-authored-by: Claude <noreply@anthropic.com>
Co-authored-by: Codex <noreply@openai.com>
Co-authored-by: Gemini CLI <218195315+gemini-cli@users.noreply.github.com>
```

When committing from the command line, add each missing attribution with `--trailer "Co-authored-by: Name <email>"`. When squashing commits, carry the co-authors of the combined changes into the final commit message.
