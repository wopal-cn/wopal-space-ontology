# Ontology — Space Soul, Regulations and Capability Genome Toolkit

> **Status**: Active
> **Updated**: 2026-12-22
> **Parent Architecture**: `../../docs/products/wopal-space/DESIGN.md`
> **Parent Product**: `../../docs/products/wopal-space/PRD.md`

---

## Project Role

ontology 是 WopalSpace 的 Space Ontology 层，也是空间灵魂、规约与能力基因工具包的承载面。Agent 身份、规则、技能、命令、插件、DSH 预设与扩展包、模板与辅助脚本在这里沉淀和分发；ellamaka 负责解释执行和共享的确定性本地业务服务，wopal-cli 负责命令行呈现及调用，space runtime 负责当前空间运行态。DSH 内部工具容器适配（`dsh-adapter`）由 Ellamaka 的 `@wopal/ellamaka-cordis` 内置，空间通过 `settings.jsonc` 的 `wopal.pluginConfig.dsh-adapter` 配置行为参数（详见 [工具容器设计](../../projects/ellamaka/docs/DESIGN-dsh.md#internal-adapter)）。

核心职责：空间灵魂可复用、空间规约可分发、空间能力可编排、空间经验可延续。Fork 一个 ontology = 复制一套可持续演化的空间起点。

物理分发以「中央仓库 + 空间装配 worktree」模型：local main 是能力唯一真相源，每个空间是 `space/<name>` 装配 worktree（详见 `./DESIGN-evolution.md`）。加载链路相关变更在用户重启 ellamaka 后完成验证。

---

## Capability Scope

ontology 提供的已交付能力组：

| 能力域     | 已交付能力                                                                                                                             | 明确边界                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Agent 体系 | 4 维核心角色（Wopal/Fae/Rook + Maka）跨类型常驻；类型差异由 skills / rules 能力装配承载，不靠新增代理切分                                  | 不持有 Agent runtime 实现；不硬编码微型工种 |
| 技能生态   | 空间根 / 工作流 / 专用技能池，通过空间装配清单（BOM）按需物化与 JIT 动态注入                                                               | 不判断技能产品价值，不负责 skill 内容设计   |
| 命令体系   | 覆盖空间维护、自进化、文档管理、开发支持与上下文管理，可覆盖内置命令                                                                       | 不实现命令执行引擎                          |
| 规则体系   | 项目级 + 空间级 + 领域专属规则，wopal-plugin 条件匹配注入                                                                                  | 不修改 ellamaka 核心行为                    |
| 运行时插件 | wopal-plugin 提供规则注入、任务委派、记忆系统、上下文管理与 Skill 动态装配，共 8 个工具                                                     | 仅限插件内部，不侵入技能/规则/命令          |
| 模板与装配 | 空间骨架与模板 + 类型装配单（`assembly/archetypes/*.yaml`，声明 agents / skills / rules / commands / plugins 五类能力与 `paths` 通用路径） | 不持有空间运行态实例                        |
| 辅助脚本   | ontology 维护、git hooks 与辅助自动化脚本                                                                                                  | 仅承担辅助维护动作                          |

---

## Module Architecture

ontology 由装配定义与多类能力资产构成。下表把每个模块映射到它的载体目录（`Source Carrier`）与详细设计，`--check-sync` 据此把代码改动分配给对应的子设计。

| 模块       | 职责                                                    | Source Carrier                | Sub-DESIGN                   |
| ---------- | ------------------------------------------------------- | ----------------------------- | ---------------------------- |
| 装配定义   | 类型装配单、空间骨架与模板，是空间初始化的唯一依据      | `assembly/`                   | `./DESIGN-assembly.md`       |
| Agent 体系 | 四维核心角色的灵魂定义与权限基线                        | `agents/`                     | `./DESIGN-capabilities.md`   |
| 技能体系   | 三级技能池，按触发条件注入；开发工作流技能的设计归对应模块 | `skills/`（除专属模块）      | `./DESIGN-capabilities.md`    |
| 命令体系   | 空间维护、进化、文档、开发支持与上下文管理命令          | `commands/`                   | `./DESIGN-capabilities.md`   |
| 规则体系   | 项目级、空间级与 Agent 专属规则                         | `rules/`                      | `./DESIGN-capabilities.md`   |
| 插件体系   | wopal-plugin 与 TUI 品牌插件                            | `plugins/`                    | `./DESIGN-wopal-plugin.md`   |
| DSH 角色插件 | Wopal/Fae/Rook 三角色 DSH 插件包、受保护配置与客户端界面 | `dsh/plugins/dsh-wopal-agents/` | `./DESIGN-dsh-wopal-agents.md` |
| 辅助脚本   | ontology 维护与开发辅助（仓库资产，不随空间装配物化）    | -                             | `./DESIGN-capabilities.md`   |
| 分发与物化 | 来源输入、装配 worktree 物化与运行时加载衔接            | -                             | `./DESIGN-distribution.md`   |
| 进化闭环   | 能力演化、同步与防污染审查                              | `skills/ontology-evolution/`  | `./DESIGN-evolution.md`      |
| 开发工作流 | 决定记录、正式交付检查、实施评审与文档底座的协作契约                | `skills/dev-doc-master/`、`skills/df-proposal/`、`skills/dev-flow/`、`skills/df-proposal-review/`、`skills/df-implement/`、`skills/df-implement-review/`、`rules/coding-workflow.md`、`commands/cupdate-proposal.md` | `./DESIGN-coding-workflow.md` |

装配定义与能力资产是两个层级的语义：装配定义回答「空间该长什么样、该装什么能力」，能力资产是「可被装配的武器本身」。装配定义本身不作为能力资产被装配单声明；其内容作为始终装配清单成员无条件物化进空间（清单与机制见 `./DESIGN-assembly.md` 的 Sparse Materialization Mechanics）。分发与物化模块的大部分实现位于 Ellamaka 与 Wopal CLI 仓库，本设计只描述其契约，因此没有本体侧的载体目录。

---

## Technical Stack Choices

| Domain         | Choice          | Rationale                                                                           | Boundary                                 |
| -------------- | --------------- | ----------------------------------------------------------------------------------- | ---------------------------------------- |
| 声明式格式     | Markdown + YAML | ellamaka 原生支持的声明式格式                                                       | 不承载运行时状态                         |
| 插件运行时     | TypeScript      | OpenCode Plugin SDK 原生语言，Bun 执行                                              | 仅限插件内部，不侵入技能/规则/命令       |
| 辅助脚本       | Shell / Python  | 适合 hooks 安装、开发辅助和轻量自动化                                               | 仅承担辅助维护动作，不替代插件运行时能力 |
| 记忆存储       | LanceDB         | 嵌入式向量数据库，零运维，向量 + FTS + LIKE 混合检索                                | 仅记忆模块使用，不作为空间主存储         |
| 版本控制与分发 | Git             | clone / fork + 装配 worktree 模型；中央仓库承载能力演化，空间 worktree 按装配单物化 | 不替代空间运行态结构                     |

---

## Interfaces and Contracts

### ellamaka Loading Interface

ellamaka 在 wopal-space mode 下从 ontology 加载：

1. `agents/*.md` — Agent 灵魂定义与 frontmatter 权限配置
2. `skills/*/SKILL.md` — 技能元数据与指令（按触发条件注入）
3. `commands/*.md` 与 `commands/wopal/*.md` — 命令定义（可覆盖内置命令）
4. `plugins/<name>/` — 插件目录；在 `config/settings.jsonc` 中以相对路径 `../plugins/<name>` 声明
5. `config/settings.jsonc` + `config/settings.local.jsonc` — 空间级配置（公共 + 私有覆盖）

多数加载链路相关改动以 ellamaka 重启后的加载结果作为验证标准。base capabilities 与 space overlay 的加载优先级见 `./DESIGN-evolution.md`。

### wopal-plugin Tool Interface

| 工具                | 职责                                                                         |
| ------------------- | ---------------------------------------------------------------------------- |
| `wopal_task`        | 非阻塞子会话启动，可携带能力装配参数                                         |
| `wopal_task_output` | 任务状态与输出查询                                                           |
| `wopal_task_reply`  | 双向通信与恢复                                                               |
| `wopal_task_abort`  | 任务终止                                                                     |
| `wopal_task_finish` | 任务完成清理                                                                 |
| `wopal_skill_grant` | 向当前或指定子会话的 Skill Overlay 追加已发现 Skill（只增不减）               |
| `memory_manage`     | LanceDB 记忆 CRUD 与语义检索（list/stats/search/add/update/delete/injected） |
| `context_manage`    | 会话上下文管理（status/dump/compact）+ 蒸馏（distill/confirm/cancel）        |

`wopal_task` 的装配参数只接受能力名称数组。武器库查询由 wopal-cli 的 `wopal space capability list` 命令承载，真相源为 ellamaka 引擎发现层，按 `skill` / `rule` / `tool` 三类返回全局与空间的有效能力集。清单字段、清单契约与派发契约的完整定义见 `./DESIGN-wopal-plugin.md` 的 Skill Dynamic Assembly 章节。

### CLI Command Surface

| 命令                                       | 职责                                            |
| ------------------------------------------ | ----------------------------------------------- |
| `wopal space init`                         | 创建或初始化空间，按装配单物化                  |
| `wopal space status`                       | 只读空间状态与装配状态                          |
| `wopal space sync`                         | 与 local main 双向对齐                          |
| `wopal space capability add/remove`        | 增删空间装配能力                                |
| `wopal space capability list`              | 查询空间有效能力集（skill / rule / tool，全局+空间） |
| `wopal space proposal list/view`、`wopal space issue list/view`、`wopal space plan list/view`、`wopal space df` | 只读提案、Issue、Plan 查询与交付事实记录；本体 Git 由主控按技能指导操作 |
| `wopal ontology install/list/status/sync`  | 本体安装、列举、来源链状态与对齐                |
| `wopal ontology capability list`           | 只读列出本体能力池的全部能力                    |

命令语义与边界见 `./DESIGN-evolution.md` 的 Maintenance and Distribution Command Surface 章节。

### Initialization and Maintenance Targets

Ontology 提供初始化协议，Ellamaka 共享业务服务负责确定性 materialize，Wopal CLI 与远程 onboarding 调用同一服务，`/init` 负责智能校准。CLI 实现建立在 ontology 装配定义与 `/init` 维护机制逐步验证成熟的基础上。

`wopal space init` 是创建/初始化入口。新建、已有目录补齐、合法 space 注册与 active space 设置均由 `space init` 承载。

空间类型选择：

```bash
wopal space init my-space --type coding
wopal space init my-space --type content
```

- `--type` 为必填，`coding` 与 `content` 是当前支持的类型。类型语义由装配单承载，本地中央仓库 `main` 是能力合集，不对应任何空间类型。
- 用户可在初始化后通过 `wopal space capability add/remove` 调整空间装配清单。

clone 模式为默认，`--fork` 进入 fork 模式（详见 `./DESIGN-evolution.md`）。`STRUCTURE.md` 模板中的 ontology source 使用 `${ONTOLOGY_REPO}` 占位符。

User 解析：fork 模式优先从 `origin` remote 解析 GitHub owner；clone 模式依次尝试 `gh api user` 与带 token 的 GitHub API；都失败时回退到 slug 化后的 OS 用户名。

空间装配记录：空间根仓库跟踪 `.wopal-space/space-meta.json` 中的类型、骨架、ontology 来源与本空间能力/通用路径的选择；CLI 只提交其管理的状态变更。同步进度由本体 Git refs 计算，装配详情见 `./DESIGN-assembly.md`。

配置写入 `$WOPAL_HOME/config/settings.jsonc` 的 `ontologies.<name>` 节点（含 `upstream`、`path`、`origin`、`fork`）和 `spaces.<name>` 节点（含 `path`、`name`、`ontology`、`branch`、`type`、`createdAt` 与可选 `skillsDir` / `skillsInboxDir`）。

共享服务负责确定性空间准备；CLI 负责命令编排和输出：

1. 解析 space name/path 与 ontology source。
2. 读取 `assembly/archetypes/<type>.yaml`，得到装配决策与 `schema` 指向。
3. 读取 `assembly/schemas/<schema>.yaml` 与 `assembly/templates/` 素材。
4. 准备 `<space>/.wopal/` 装配 worktree（sparse-checkout 按装配单物化）。
5. 按骨架创建运行态目录与空间级目录。
6. 首次渲染骨架声明的全部文件到空间根与 `.wopal-space/`。
7. 按装配单生成空间特有插件配置到 `settings.local.jsonc`。
8. 写入并在空间根仓库提交 `.wopal-space/space-meta.json` 的空间身份与初始装配选择。
9. rerun 时创建缺失项并保留已有文件内容。
10. 在完整成功后注册 space 并设置 active space。
11. 提供 `wopal space scan` 只读扫描入口，输出 repo / module JSON 事实。
12. 输出下一步：进入 space、启动 ellamaka、运行 `/init` 做首次智能校准。

CLI 边界：

- `wopal space scan` 聚焦 repo / module 事实发现和已有描述提取。`STRUCTURE.md` 读写由 `/init` 负责。
- `/init` 承担 scan JSON 消费、结构更新方案生成和用户确认后的写入。
- 用户与 `/wopal:evolve` 承担运行态文件内容维护。
- 用户确认流程承接 `REGULATIONS.md` 差异吸收。
- 记忆命令承接用户偏好与长期记忆沉淀。
- 项目规则命令承接项目业务规则维护。

`/init` 负责：

1. 读取 `.wopal-space/STRUCTURE.md`。
2. 调用或消费 `wopal space scan` 输出的 repo / module JSON 事实。
3. 按 compact schema 与 managed/user block 规则生成 frontmatter/table diff。
4. 校验 `.wopal-space/` runtime 固定结构，不深扫 runtime 内容，不把 runtime 写入 table。
5. 提示模板与实例文件之间需要用户人工处理的差异。
6. 先输出 plan/diff，等待用户确认后写入。

### Template Contract

各模板的 schema、字段、生成规则与消费规则见 `./DESIGN-assembly.md` 的 Template Contract 章节。

---

## Data and State Model

ontology 本身是无状态的声明式能力包，不持有运行时状态：

| State              | Location                                  | Owner                       | Rules                                                                     |
| ------------------ | ----------------------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| Agent 灵魂定义     | `agents/*.md`                             | ontology                    | 定义者，ellamaka 加载执行                                                 |
| 技能定义           | `skills/*/SKILL.md`                       | ontology                    | 定义者，按触发条件注入                                                    |
| 规则定义           | `rules/*.md`                              | ontology + wopal-plugin     | ontology 定义，wopal-plugin 执行注入                                      |
| 命令定义           | `commands/*.md`                           | ontology + ellamaka         | ontology 定义，ellamaka 执行                                              |
| 辅助脚本           | ontology 仓库根目录 `scripts/`（不进入空间装配） | ontology              | 维护与辅助自动化载体                                                      |
| 装配定义           | `assembly/**`                             | ontology                    | 物化源头，共享服务消费后物化                                              |
| 插件运行时状态     | wopal-plugin 进程内                       | wopal-plugin                | 运行载体，ontology 不持有                                                 |
| 记忆数据           | `$WOPAL_HOME/storage/memory` 下的 LanceDB | memory_manage               | ontology 提供工具，不持有数据                                             |
| 会话状态           | ellamaka session                          | ellamaka                    | ontology 不持有                                                           |
| 空间结构           | `.wopal-space/STRUCTURE.md`               | `/init`                     | ontology 提供模板，不持有实例                                             |
| 空间身份与装配状态 | `.wopal-space/space-meta.json`            | 共享准备服务与 CLI 演进操作 | 空间根仓库跟踪身份与能力/通用路径级选择；执行入口只提交本次管理的状态文件 |
| 空间守则           | `.wopal-space/REGULATIONS.md`             | 用户 + `/wopal:evolve`      | ontology 提供初始化模板，不持有实例                                       |

Runtime 维护由 ontology commands 驱动：`/init`（结构校准）、`/wopal:memo`（日记暂存）、`/wopal:evolve`（经验沉淀）、`/wopal:distill`（记忆蒸馏）、`/cupdate-agent-rules`（项目规范更新）。

### Memory Runtime Files

空间运行时记忆由多层文件/存储组成，各有明确的维护者：

| File / Store       | 职责                             | Maintainer                                           |
| ------------------ | -------------------------------- | ---------------------------------------------------- |
| `memory/USER.md`   | 稳定用户偏好、沟通方式、工作习惯 | `/wopal:evolve`                                      |
| `memory/MEMORY.md` | 适合文件保存的空间级经验         | `/wopal:evolve`                                      |
| `memory/diary/`    | 会话经验和候选沉淀暂存池         | `/wopal:memo` / `/wopal:evolve`                      |
| LanceDB            | 可检索可注入的记忆               | `memory_manage` / `/wopal:distill` / `/wopal:memory` |

规则：

1. USER.md 记录稳定用户偏好和画像。
2. MEMORY.md 记录适合文件保存的空间级经验。
3. LanceDB 记录可检索的知识、经验、避坑。
4. diary 是暂存池，不是最终知识库。
5. 可从代码直接获得的信息不污染长期记忆层。

---

## Development Workflow Contract

开发工作流由 `dev-flow` 单点拥有，是主 Agent 唯一的统一开发入口。它按真实授权来源分流：普通项目与本体在既定设计内获明确授权时直接实施，改变设计时使用获批 Proposal 并按 `Delivery` 进入 Direct 或 Plan；普通项目 Issue 在既定设计内且用户明确选择 Plan 时进入 Plan，本体不使用 Issue。Direct 不建 Plan/Task；Plan 文档自身承载 Task 定义、稳定 ID 与 `- [ ] Done` / `- [x] Done` 勾选进度，格式为 `wopal-plan/v1`，由只读校验器 `python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan 路径>` 把关。

Flow Graph（`.wopal-space/flow-graph.json`，schema `wopal-flow-graph/v1`）是空间根仓库纳入 Git 的交付记录，记录交付节点 `pending → implementing → validating → done`、目标分支、工作区、跨节点依赖、评审与用户验收结论及落地证据；主控通过 `wopal space df status/create/update/remove` 读写，CLI 只做数据管理，不编排流程、不运行 Git、不写 Issue/Plan/Proposal。同一节点关联的多个 Plan 必须属于同一项目、共享同一规范 `Source` 与一次评审、验收和交付；不同 Proposal 或 Issue 分别建节点。Issue 归目标普通项目自身的 GitHub 仓库，查询用 `wopal space issue list/view`，创建、编辑、关闭、合并整理和经授权删除由 Agent 调用带显式 `--repo` 的原生 `gh`。

公共交付 SOP 见 `skills/dev-flow/references/delivery.md`；技能入口、共用的交付纪律与实施纪律分别见 `./DESIGN-coding-workflow.md` 与 `./DESIGN-capabilities.md`。本体使用统一 Proposal 格式（[统一 Proposal 与本体进化流程](./proposals/implemented/process/2026-12-01-unify-proposal-flow.md)）与 `dev-flow` 公共交付 SOP，`ontology-evolution` 提供专业操作指导。本体不使用 Issue；提案与能力同属本体版本历史，走 Proposal 或 Plan 的实施状态仅记在 Flow Graph。注册分支为基线，默认隔离；隔离树只继承已提交内容，不要求注册树的未提交内容提前提交，也不携带或改变它们。用户明确授权时才直接在注册分支实施。详见 `./DESIGN-evolution.md`。

跨项目 Plan 编排方向（依赖 DAG、排期与受控自动实施）尚在产品设计阶段，其范围与验收记录在产品仓库 `docs/products/wopal-space/phases/wopal-space-p4-plan-orchestration.md`。ontology 只发布能力装配与版本，不含工作流状态机，技能也不依赖调度器才能独立使用。

## Business Rules and Failure Boundaries

生效规则：

1. **local main 是能力唯一真相源**：共享能力只在中央仓库维护，空间独有提交是待集成的进化，不是第二套能力池。
2. **装配引用必须解析**：装配单、骨架或模板引用的任何能力缺失，都会让空间装配 fail closed，空间无法初始化。
3. **`.gitignore` 与根 `AGENTS.md` 必须物化**：它们落在稀疏范围外会让敏感文件被误提交、启动入口缺失；原生交付按稀疏和装配完整性核对。
4. **运行时配置只写 `settings.local.jsonc`**：`settings.jsonc` 随空间分支汇入中央能力池，实例相关内容写入会污染所有空间。
5. **能力内容与装配选择正交**：文件是否共享由是否进入本体 Git 决定，能力是否被某空间使用由装配单与 `space-meta.json` 的 `include` / `exclude` 决定。
6. **加载链路改动以重启验证为准**：涉及 `agents/`、`skills/`、`commands/`、`rules/`、`plugins/` 的加载方式变化，须在用户重启 ellamaka 后确认实际加载结果。

失败与恢复：

| 失败 | 表现 | 恢复 |
| --- | --- | --- |
| 装配引用悬空 | 空间初始化 fail closed，报缺失引用与 ontology source | 补齐能力资产或修正装配单，两者同批落地 |
| 必需模板缺失 | 共享服务 fail fast，报告缺失模板，registry 与 active space 不变 | 在 `assembly/templates/` 补文件后重跑 |
| 配置文件被误改 | `settings.jsonc` 被写入实例内容，污染中央能力池 | 回退该文件，改写到 `settings.local.jsonc` |
| 同步碰撞未跟踪文件 | `space sync` 在首个文件变更前拒绝并列出路径 | 用户决定保留则先纳管提交，否则移走或删除 |

已知边界：

- ontology 本身不持有运行态：记忆、会话、空间结构、`space-meta.json` 均归各自 owner，本设计只描述契约。
- 阶段范围与验收归产品仓库 `docs/products/wopal-space/phases/`，架构细节不在其中查找。
- 业务规则统一收在本节与各子设计的 `## Business Rules and Failure Boundaries`，不另设独立规则文件。

## References

| 文档                                | 说明                                |
| ----------------------------------- | ----------------------------------- |
| `../../projects/wopal-cli/docs/DESIGN.md` | wopal-cli 子系统设计 — 统一操作入口 |
