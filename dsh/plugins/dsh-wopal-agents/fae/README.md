# Fae（精怪仙子）

WopalSpace 在 DSH 中的受限执行者角色，仅由 Wopal 通过 `subagent_fae` 委派启动，不出现在主会话选择器或默认 Preset 候选中。

- 工具呈现：原生工具呈现；本文件声明的提供方不等于默认授权。实际可见与可调用范围由 `wopal_agent_grants` + `FilteredToolRegistry`（`setRoot`）+ `tools.guard` + `system-prompt/assemble` 联合强约束。
- 默认工具：文件操作（`read`、`write`、`edit`、`glob`、`grep`、`read_image`、`apply_patch`）、平台 Shell 与后台任务、技能与协作（`skill`、`todo_write`、`list_agents`、`send_message`）。`web_search`/`web_fetch` 及第三方/MCP 工具按任务授权。
- 默认技能：`df-implement`、`skill-creator`、`space-master`、`dev-flow`、`dev-doc-master`（缺失静默，不阻断启动）。
- 禁止：委派、fork、管理其他 Agent、插件安装/控制、能力授予与配置控制。
