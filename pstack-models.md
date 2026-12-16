# pstack in OpenCode, in this repo

This file replaces `~/.cursor/rules/pstack-models.mdc` for pstack skills run here. When a skill names that path, read the role lines below instead.

Tool mapping: Cursor `Task` is the `subagent` tool here. `generalPurpose` delegates use `general` unless a role line or the skill says otherwise. `poteto-agent` and `comment-sicko` are the agents in `.opencode/agents/`. `AskQuestion` is the `question` tool. A todolist is the todo tools enabled in `opencode.jsonc`. Cursor-only features such as Bugbot and Cursor Automations are skipped with one line saying so.

# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model (omit the subagent `model`). Alias entries in a panel list still count toward their fan-out.
# defaults: 3
# budget: large (xhigh)
feature, refactoring: inherit-parent
bug-fix: inherit-parent
perf-issue: inherit-parent
hillclimb: inherit-parent
judgment and prose: inherit-parent
arena runners: inherit-parent, inherit-parent, inherit-parent
arena cross-judge pool: inherit-parent, inherit-parent
swarm workers: inherit-parent
interrogate reviewers: inherit-parent, inherit-parent, inherit-parent
