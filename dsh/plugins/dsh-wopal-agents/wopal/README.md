# Wopal（娲婆）

WopalSpace 在 DSH 插件 `@wopal/dsh-wopal-agents` 中唯一的主会话角色。

- 工具呈现：官方 `@deepseek-ai/dsh-tool-registry-ptc`（PTC 模式）。
- 委派入口：`subagent_fae`、`subagent_rook`、官方 `subagent_fork`（不包含通用 `subagent`、`subagent_codex`、`subagent_claude_code`）。
- 实验能力：`ralphEnabled`、`workflowEnabled` 默认关闭；仅在用户显式开启时由宿主动态装配 `workflow-ptc` 与对应工具。
- 技能发现：隔离 `skills` 服务组直接读取当前会话所属空间的 `.wopal/skills/`，不再携带旧的 4 个 Cordis 创作技能（由公共 `dsh-doc`、`dsh-upgrade-plugin` 技能替代）。
