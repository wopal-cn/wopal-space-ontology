# DESIGN — Capability System

> **Status**: Active
> **Updated**: 2026-12-22
> **Parent**: `./DESIGN.md`（ontology overall design: Module Architecture section）
> **Parent Architecture**: `../../docs/products/wopal-space/DESIGN.md`
> **Parent Product**: `../../docs/products/wopal-space/PRD.md`

---

## Overview and Scope

本体能交付给空间的东西只有五类：Agent 灵魂、技能、命令、规则和插件，另有若干辅助脚本。每一类都有固定目录和固定加载方式：ellamaka 启动时扫描目录，按空间装配单决定哪些出现在当前空间，运行时按触发条件把规则和技能注入会话。这五类合起来就是空间的「武器库」，装配模型决定装哪些，本文件讲每一类长什么样、怎么被加载。

最重要的限制是：本文件只描述已交付的能力形态与加载契约，不评判某个技能该不该存在，也不承载具体能力的内容。技能内部流程归各技能自己的 `SKILL.md`；插件的内部架构归 `./DESIGN-wopal-plugin.md`；装配哪些能力归 `./DESIGN-assembly.md`。

## Agent System

四个核心角色在所有空间类型常驻，类型差异由装配的技能与规则承载，不靠新增代理切分。

| 角色 | 核心职责 | 权限基线要点 |
|------|---------|-------------|
| Wopal（主控） | 意图解析、人机对齐、宏观规划、跨空间记忆承载、任务派发 | 未限制子任务工具，`wopal_skill_grant` 放开，`skill: "*"` 全开；`doom_loop` / `sandbox_escalation` 为 ask |
| Fae（执行） | 编码、重构、构建、测试、写作、编辑、数据处理 | 未限制 `edit` / `bash`，只放开 `df-implement` 与 `skill-creator` 两个技能；`wopal_task*`、`task`、`memory_manage`、`context_manage` 与 `question` 一律 deny，防止套娃 |
| Rook（审查） | 方案、实施成果、文稿与数据的独立审计 | 仅允许 `df-proposal-review` / `df-implement-review` / `ontology-evolution` 三个技能；按评审技能写回自己的记录，不代作者或实施者修订被评审成果 |
| Maka（进化） | 分析会话错误、用户纠偏与记忆经验，撰写进化提案 | `edit` 只放开 `docs/proposals/proposed/`，`skill` 放开 `ontology-evolution` 和 `df-proposal`；只出提案不动刀 |

每个角色拥有明确的职责范围与物理权限沙箱：规划与统筹归 Wopal；全栈实施归 Fae；独立审查归 Rook；提案撰写由 Maka 主责，Wopal 也可以撰写。专职子代理仅在出现真正不同的角色时才新增，默认不增。

### Dynamic Assembly

Agent soul 是角色级的，与空间类型无关。ellamaka 启动时扫描 `.wopal/agents/`，看到的始终是这四个角色；Fae 换的是「武器」而不是执行者，Rook 换的是审校技能而不是审查者。

能力装配分四层，前三层是静态事实，第四层是会话级增量授予：

| 层级 | 决定什么 | 载体 | 生命周期 |
|------|---------|------|---------|
| 能力池 | 中央仓库拥有的全部能力 | central `main` | 跨空间持续 |
| 空间武器库 | 本空间物化了哪些能力 | archetype + sparse-checkout | 空间级 |
| 角色基线 | 角色默认拥有的能力与限制 | `agents/<name>.md` 的 `permission:` | 角色级静态 |
| Session Overlay | 本次会话在角色基线之上额外激活哪些技能 | Session metadata 中的 grant 集合 | Session 生命周期 |

物化进空间的武器库不等于全量授予任何角色。武器库是空间拥有的储备，角色基线是默认授予的子集；Wopal 可以从武器库为具体任务追加基线之外的能力，但不能借 `capabilities` 绕过空间武器库或撤销角色限制。

#### Session Skill Overlay

当前已进入运行的动态装配只覆盖技能。设计目标是把 ellamaka 已发现的 Skill Pool 当作可用武器库，在创建会话和会话运行中把任务真正需要的技能叠加到默认能力之上，同时不破坏 system/tool 前缀缓存。见 [Session Skill 动态装配](./proposals/implemented/feature/2026-10-08-session-skill-assembly.md)。

- **Skill Pool** 以 ellamaka discovery 为唯一来源；插件只消费 name/description 元数据，不重新扫描或复制注册表。
- **Agent baseline** 继续由 `agents/<name>.md` 的 `permission.skill` 表达，动态装配不改写 Agent 配置。
- **Overlay 只增不减**：创建子会话时由 `wopal_task.capabilities.skills` 写入初始 grant，运行时由 `wopal_skill_grant` 追加；两者取并集并确定性排序，不提供 exact-set / subtract / deny / revoke。同一会话的 grant 串行化 read-modify-write，避免并发覆盖。
- **模型可见性**：`experimental.chat.messages.transform` 在保留历史尾部追加只含 `name + description` 的临时快照，不注入正文或路径，不改 system prompt、较早消息与 tool schema。
- **正文加载**仍走 ellamaka 原生 `skill(name)`，由它负责 progressive disclosure；技能 grant 本身不授予脚本执行等其他权限。
- **加载授权**通过通用 `experimental.permission.rules` hook 贡献精确 allow，只参与当次求值，不写 `session.permission`。

工具与规则的动态配置不属于本形态，保持现状。没有 overlay 时，ellamaka 现有 config、agent frontmatter、permission、plugin 与 SDK 行为全部不变。加载与恢复细节见 `./DESIGN-wopal-plugin.md` 的 Skill Dynamic Assembly 章节。

### Outcome-Oriented Prompts

每份 Agent 提示词只承载角色定位、职责边界、能力武器纪律与交互风格。流程分支、操作说教与编程八股由技能与项目规范承载，不进入灵魂层。

## Skill System

技能按职责分三层：

| 层次 | 职责 | 代表 |
|------|------|------|
| 空间根技能 | 流程路由与概念模型入口：场景分流、核心技能导航、协作边界 | `space-master` |
| 工作流技能 | 开发流程入口与交付记录、本体进化与维护执行协议、文档与评审契约、委派 API | `dev-flow`、`ontology-evolution`、`df-proposal`、`dev-doc-master`、`df-*` 系列、`agents-collab` |
| 专用技能 | 独立领域能力 | `git-worktrees`、`skill-creator`、`context-manage` 等 |

每个技能遵循三级加载：元数据（name + description）→ 主体（`SKILL.md` body）→ 资源（`scripts` / `references` / `assets`）。技能池里的能力不因存在就进入某空间，是否装配由装配单与空间选择决定。

`dev-flow` 是普通项目与本体共用的唯一开发流程入口，按真实授权来源在 Direct、Issue 与 Plan 之间分流，并记录 Flow Graph 交付事实；`ontology-evolution` 负责空间自身的本体能力资产与本体 Git 专业指导。四个核心角色在所有空间类型常驻，本体能力进化因此对每个空间可用，不依赖空间是否装配代码开发工作流。实施与交付纪律见 `./DESIGN-evolution.md`，统一 Proposal 与本体交付见[统一 Proposal 与本体进化流程](./proposals/implemented/process/2026-12-01-unify-proposal-flow.md)。

本体资产的全部维护面由 `ontology-evolution` 技能单点拥有：能力进化的完整流程，以及本体维护操作（`ontology sync` / `space sync` / 原生 Git/GitHub PR / 能力装配增删）的执行协议。`space-master` 只保留路由职责——把本体相关请求导向 `ontology-evolution`，不重复维护规范；`wopal/ontology-maintain` 命令是薄触发入口，加载该技能后按其协议执行，自身不承载规范。

跨引擎 DSH 维护能力以两个独立公共技能交付：`skills/dsh-doc/`（技术知识、开发、安装、配置与验证）和 `skills/dsh-upgrade-plugin/`（插件兼容、升级、排障与恢复），基线取自上游 `dsh-v0.3.0-rc.1`（`bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`）。两者随本体 `skills` 类目物化到 `.wopal/skills/`，可被 Native 与 DSH 引擎同时消费，不随 `@wopal/dsh-wopal-agents` 插件打包。Ellamaka 的路径、安装、配置、角色装配与离线限制集中在 `skills/dsh-doc/references/ellamaka.md`；两个技能在写入前均先确认唯一目标安装实例（Ellamaka 内置版或官方独立版）。

## Command System

| 类别 | 命令 | 载体 |
|------|------|------|
| 空间维护 | `/init`、`wopal space status`、`wopal space sync`、`wopal space capability add/remove` | `commands/init.md`、CLI 命令 |
| 记忆与进化 | `/wopal:memo`、`/wopal:evolve`、`/wopal:distill`、`/wopal:memory`、`/wopal:ontology-maintain` | `commands/wopal/` |
| 唤醒 | `/wopal:summon` | `commands/wopal/summon.md` |
| 文档管理 | `/cupdate-prd`、`/cupdate-design`、`/cupdate-proposal`、`/cupdate-readme`、`/cupdate-agent-rules` | `commands/cupdate-*.md` |
| 开发支持 | `/commit`、`/review` | `commands/commit.md`、`commands/review.md` |
| 上下文管理 | `/context-continue`、`/context-handoff`、`/context-recover` | 薄命令入口 `commands/context-*.md` → `skills/context-manage` |
| 技能与帮助 | `/evaluate-skill`、`/help` | `commands/evaluate-skill.md`、`commands/help.md` |

命令文件只是薄入口：触发条件与参数在前，规范在对应技能里。ontology 命令可覆盖 ellamaka 内置命令。

## Rule System

| 类别 | 职责 | 载体 |
|------|------|------|
| 项目级规则 | 语言与框架约束、测试与验证原则、Git 规范 | `rules/typescript.md`、`rules/python.md`、`rules/testing.md`、`rules/git.md` |
| 流程路由规则 | 跨技能分流边界 | `rules/coding-workflow.md` |
| Agent 专属规则 | Wopal 记忆规则、Fae Astro 规则等定向约束 | `rules/wopal/mem-rule.md`、`rules/fae/astro.md` |

规则发现由 ellamaka 引擎负责，扫描全局 `$WOPAL_HOME/rules/` 与空间 `<spaceRoot>/.wopal/rules/` 两层目录的 `**/*.{md,mdc}` 文件。空间层按相对路径覆盖全局同名；直接子目录名作为 agent 作用域（如 `rules/fae/astro.md` → scope=fae）。每项规则的身份是相对路径（含扩展名）。

规则注入由 wopal-plugin 按 agent 与用户提示匹配执行，为 opt-in，受 `wopal.pluginConfig["wopal-plugin"].rules.enabled` 控制，默认关闭。引擎的发现端点返回完整列表，不按 agent 权限过滤；注入时的条件匹配是运行时行为，与发现层分离。

## Plugin System

插件当前有三个载体，各自职责不同：

| 插件 | 职责 | 详细设计 |
|------|------|---------|
| `wopal-plugin` | 规则注入、任务委派、记忆系统、上下文管理、Skill 动态装配 | `./DESIGN-wopal-plugin.md` |
| `tui-ellamaka` | WopalSpace 模式的 TUI 品牌元素与主题 | `./DESIGN-wopal-plugin.md` |
| `dsh-adapter` | 把 DSH 工具容器投影到 ellamaka 工具注册表；同名条目存在时由 Ellamaka 内置实现优先接管 | `../../projects/ellamaka/docs/DESIGN-dsh.md#internal-adapter` |
| `@wopal/dsh-wopal-agents` | DSH `0.3.0-rc.1` 三角色插件（`wopal`/`fae`/`rook`）、会话授权隔离、受保护配置与 Preset 界面接管 | `./DESIGN-dsh-wopal-agents.md` |

每次 plugin invocation 以 `PluginInput.wopalSpaceRoot` 作为唯一空间根来源，字段缺失表示非 WopalSpace instance。插件目录随装配单声明的段物化为 settings 条目，行为参数走 `wopal.pluginConfig.<插件名>`；具体字段、默认值与加载钩子归各插件的详细设计。

插件静态资源（主题文件、音频、提示词模板）随插件目录放置，由插件按相对路径解析。

## Template System

空间骨架模板素材位于 `assembly/templates/`，由骨架声明决定渲染去向。

| Template | 渲染目标 | 职责 |
|----------|---------|------|
| `root-AGENTS.md` | `<space>/AGENTS.md` | 启动入口，指向 STRUCTURE / USER / REGULATIONS |
| `gitignore` | `<space>/.gitignore` | 忽略运行态噪音，防止日志、缓存、备份误提交 |
| `STRUCTURE.md` | `.wopal-space/STRUCTURE.md` | 空间结构模板 |
| `REGULATIONS.md` | `.wopal-space/REGULATIONS.md` | 空间守则模板 |
| `memory/USER.md` | `.wopal-space/memory/USER.md` | 用户档案模板 |
| `memory/MEMORY.md` | `.wopal-space/memory/MEMORY.md` | 文件型长期记忆模板 |
| `BOOTSTRAP.md` | `<space>/BOOTSTRAP.md` | 首次启动引导，`/init` 完成后删除 |
| `command.md` | 命令文件 | 命令模板 |

模板字段定义、生成规则与消费规则见 `./DESIGN-assembly.md` 的 Template Contract 章节。

> 文档撰写模板（PRD / DESIGN / AGENTS.md）是技能资产，随 `dev-doc-master` 与 `space-master` 技能分发，由 `/cupdate-*` 命令消费，不进入空间装配。

## Script System

| 脚本 | 职责 |
|------|------|
| `git-hooks/commit-msg` | 校验提交信息符合 Conventional Commits |
| `setup-git-hooks.sh` | 安装 git hooks |
| `emt` | 便携式 ellamaka 启动器 |
| `ellamaka-serve` | 无头 ellamaka 服务管理（start/stop/status/restart/logs） |
| `oc-auto-approve.py` | 本地辅助自动化脚本 |

上表脚本位于 ontology 仓库根目录的 `scripts/` 下。它们是仓库维护资产，不随空间装配物化（`assembly/archetypes/coding.yaml` 的 `paths` 段不含 `scripts`），因此对任意空间都不可执行，只在维护本体仓库时使用。脚本只承担辅助维护动作，不替代插件运行时能力。

## Business Rules and Failure Boundaries

生效规则：

1. **五类能力各有固定目录**：`agents/`、`skills/`、`commands/`、`rules/`、`plugins/`。新增能力进入对应类目，不另开目录。
2. **技能池存在不等于空间拥有**：技能是否出现在某空间，由装配单与空间选择决定（见 `./DESIGN-assembly.md`）。
3. **规则注入是 opt-in**：`rules.enabled` 默认 `false`，关闭时规则发现整体跳过，不产生注入。
4. **角色权限只写在 agent frontmatter**：权限基线属于角色本身，不进装配单；用户空间级覆盖只写 `settings.local.jsonc` 的 `ellamaka.agent.<name>.permission`。
5. **动态装配只增不减**：Session Skill Overlay 只追加技能，不撤销、不重写 Agent 配置、不改 system prompt。
6. **grant 必须通过 discovery 校验**：任一名称未知或未物化即整次原子失败，不允许部分生效。
7. **规则身份是相对路径**：空间层按相对路径覆盖全局同名，直接子目录名即 agent 作用域。
8. **命令是薄入口**：命令文件只写触发条件与参数，规范由技能承载，避免同一规则出现两份。

失败与恢复：

| 失败 | 表现 | 恢复 |
| --- | --- | --- |
| 技能名无效 | `wopal_skill_grant` 整次原子失败，overlay 不变 | 用 `wopal space capability list --type skill` 核对名称后重试 |
| overlay 读取失败 | 插件贡献零规则，原有 agent/session baseline 继续求值（fail-deny） | 检查 session metadata 与引擎连接；baseline 仍保证受限角色安全 |
| Skill catalog 注入失败 | 记单条 WARN 并跳过本轮动态目录，已保留消息历史不改 | 下一次正常请求重新生成快照；无需人工修补历史 |
| 压缩期间触发 transform | 插件在该窗口跳过动态技能目录 | 压缩完成后丢弃 overlay 派生缓存，从 metadata 重建 |
| 规则目录不可读 | 引擎记录扫描错误并返回空列表，不中断启动 | 检查目录权限与路径 |
| 插件依赖缺失 | 模块降级并记 warn，降级以模块为粒度 | 补齐依赖或关闭对应能力开关 |

已知边界：

- 本文件只描述加载契约与已交付形态，不含任何技能内部流程。
- 能力内容的价值判断与内容设计不归 ontology；ontology 只保证可发现、可装配、可加载。
- 特定空间专属路径、项目名、客户名不得写进 `skills/` 与 `agents/`，这些细节留在项目 `AGENTS.md` 或空间记忆。
