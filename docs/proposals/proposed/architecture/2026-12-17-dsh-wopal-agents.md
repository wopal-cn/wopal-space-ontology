# DSH Wopal Agents 插件重构与跨引擎维护能力

Status: approved

- **Class**: architecture
- **Created**: 2026-12-17
- **Review**: PASS — 2026-12-20
- **Verification**: PENDING
- **Approved**: 2026-12-20 — 愚佛
- **Authorized scope**: 本体 DSH Wopal Agents 插件、三角色装配及会话授权、用户配置和模型路由、公共 DSH 双技能及本体装配、提案所列 AC-1 至 AC-10 的本体侧实施与验证；不授权修改 Ellamaka 宿主、跨仓升级 SOP、Native 引擎、Gateway、真实用户 Profile 或自动安装迁移，跨项目协作和实际用户安装另行授权。
- **Delivery**: direct

## Problem

用户需要在 Ellamaka 的 DSH 引擎中使用 Wopal 组织工作、按任务调用 Fae/Rook，并持续优化团队的工具、技能和模型配置。现有本体以独立的 `@wopal/dsh-presets` 声明式包分发三个角色，缺少完整的按角色能力装配与用户配置契约。公共技能发现依赖 .dsh 映射，内置管理技能与被维护的插件捆绑，且多处操作指引随 DSH 升级而过时。历史上模型与压缩路由硬编码也曾造成兼容故障。

用户既要在 DSH 正常运行时管理其能力，也要在 DSH 或角色插件无法加载时使用 Ellamaka Native 引擎独立诊断、配置和修复，还可能维护自行安装的官方 DSH。目标是在保持两引擎独立生命周期的前提下，让本体交付可安装、可配置、可进化的 DSH 角色插件和跨引擎维护技能，尽量复用官方运行时及供应链，降低后续升级维护成本。

## Design Basis

- [产品意图](../../../../../docs/products/wopal-space/PRD.md)与[产品架构](../../../../../docs/products/wopal-space/DESIGN.md)：引擎双核心协同、空间本体分发、用户运行态与能力资产分层。保留宿主确定 WOPAL_HOME、用户级 DSH Home 与产品版本独立的契约。
- [本体主设计](../../../DESIGN.md)、[能力体系](../../../DESIGN-capabilities.md)、[装配模型](../../../DESIGN-assembly.md)、[分发契约](../../../DESIGN-distribution.md)：保留能力池、空间武器库、角色基线、会话增量装配，以及空间同名优先；改变 DSH Bundles and Profile Boundary 中角色预设独立于其他 DSH 插件的目录和包归属。空间通用技能仍经本体 skills 类目分发，用户运行态不提交到本体。
- [本体进化](../../../DESIGN-evolution.md)、[开发工作流](../../../DESIGN-coding-workflow.md)及[Native 插件设计](../../../DESIGN-wopal-plugin.md)：沿用 ontology-evolution、Proposal 审批、独立评审与交付流程；Native 动态技能装配和现有 Issue/Plan/Task 契约不变。DSH 不复制 Native 专属工具协议。
- [Ellamaka DSH 设计](../../../../../projects/ellamaka/docs/DESIGN-dsh.md)及[升级 SOP](../../../../../projects/ellamaka/docs/references/dsh-upgrade-sop.md)：产品拥有 Home、Profile、闭包、托管依赖、版本/代际保护、Gateway Adapter 与产品安装供应链。本体拥有角色插件及维护技能；目标增加升级时协同维护技能的契约，不改变产品现有 Home 升代规则。
- 技术基线为 Ellamaka 当前锁定的 DSH `0.3.0-rc.1`（官方 tag `dsh-v0.3.0-rc.1`，commit `bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`）。实现以实际目标版本公开 API、配置 Schema 和官方行为为依据，不以参考仓 HEAD 或本机独立安装版本替代。

## Proposal

本体将三角色重构为一个独立 DSH 插件，Host/Client、角色定义和必要的角色专属能力随同一包交付。通用 DSH 维护能力独立于该插件，直接作为两个本体公共技能交付，供 DSH 和 Native 引擎使用。用户可调整共享 Web Profile 中的长期能力名单和模型偏好；Wopal 在创建子会话时按任务装配权限，运行中仅追加技能。插件源码变更仍按既有本体进化流程，经用户显式安装后生效。

本 Proposal 规定本体侧目标交付，获批后方可实施；Ellamaka 升级 SOP 的调整是单独的跨项目依赖，不授权修改其他仓库。保留其他官方/第三方 Preset、插件、Native 引擎、Gateway、现有 DSH Home 和产品保护机制。不新增 DSH fork、宿主配置写入适配器、第二套插件管理服务、自动安装/迁移机制、空间专属 DSH Profile、通用技能兼容性全面治理或 Gateway 增量工具协议。

## Distribution and Runtime Ownership

同一用户产品运行环境（同一 WOPAL_HOME 下实际运行的兼容 DSH 安装）服务多个空间。各空间共享该安装的 Web Profile、已安装插件及用户偏好；会话 cwd 与空间技能来源不同，不形成新的运行环境或安装状态。产品现有多版本分时运行及 Home 保护继续有效。

所有本体正式分发的 DSH 插件包源统一归 `dsh/plugins/<dsh-xxx>/`，目录名以小写 dsh- 开头，与 Package 去除 scope 的名称一致。将 `dsh/agents-presets/` 替换为 `dsh/plugins/dsh-wopal-agents/`，包名 `@wopal/dsh-wopal-agents`，保留角色 ID `wopal`、`fae`、`rook`。每个角色独立维护 DSH persona、preset.patch.yml、角色默认装配及必要专属技能；宿主扩展和客户端扩展属于同一包。已有 `dsh/plugins/dsh-web-fetch-http-fakeip`（`@wopal/dsh-web-fetch-http-fakeip`）符合命名契约，保持独立且不改动。现有 `dsh/plugins/hello-dsh-plugin` 是没有 package.json 的历史 Host/Client 演示源码，含重复嵌套副本，并非可安装发布包；本次明确豁免该既存演示目录，保留原样，不重命名、不补 manifest、不清理副本、不纳入正式发布包清单或安装候选。不得以该例外为新增正式插件包的命名依据。交付后同步 DESIGN-distribution 对正式包与历史演示源码的区别，不合并产品 Gateway Adapter。原四个 DSH 管理技能由后述公共双技能替代，不在新包中保留重复副本。

插件声明准确的 DSH 兼容范围及共享运行时 peerDependencies，发布实际可加载的 Host/Client 入口、patch、必要资源。产品闭包拥有官方依赖；插件不得携带相互冲突的 DSH/Cordis 核心实例。

空间分支是用户选择的构建来源，不是 Profile 持久安装源或运行态软链接。用户同步本体后，按自己的意愿要求 Agent 安装；Agent 核对目标 Web Profile、源包身份和版本，按官方管理机制卸载对应已安装旧包，再以 file: 快照安装新包。首次安装不卸载无关包。每次发布变化后的包内容必须在源码 manifest 递增独立 SemVer 并提交（修复 Patch、兼容功能 Minor、不兼容契约 Major）；不允许同版本不同内容，完全相同的制品复用原版本。空间切换、同步、角色会话创建均不触发插件安装或更新。产品配置重组、热更新和必要重启沿用官方及 Ellamaka 既有机制；不把源码变化直接穿透到用户安装目录。发布前通过构建、类型检查、测试与制品检查，记录源码提交、包版本、目标 DSH 版本及可恢复的 Git 来源。2026-12-29 用户确认：正式或验收安装均先将已验证的本地插件打包，保存至目标 `$WOPAL_HOME/dsh/plugins/` 的稳定版本化 `.tgz` 路径，再从该处进行官方 file: 安装；Agent 将打包与安装作为同一次授权任务执行。版本目录固定 `<package name>/<version>/`（有 scope 使用完整 scope/name），源码提交、目标 DSH 兼容性与校验值只记录在元数据。不允许覆盖制品或直接从源码 checkout 安装。该目录仅提供本地包来源，不增设管理服务、不存用户配置；注册表安装保持官方机制；运行中使用在线官方管理器，离线才用产品 CLI。更新前确认无活动任务、保留用户偏好，优先热加载并验证实际 Host/Client 变化；只在返回 `restart-required` 或诊断确认热加载不可用时请求重启。安装验收核实依赖声明、锁文件、实际解析及依赖修复均独立于原始源码目录；安装完成即可按正常流程清理 worktree，不要求合并后再次安装。用户确认将受管旧制品清理纳入同一次安装任务：在新版本激活、功能与用户资产验证成功后，重新核对全部 Profile 依赖声明和锁文件及在途操作，自动将同包无引用、已取代且无恢复需求的受管旧制品及元数据移出安装包目录。2026-12-30 用户确认：统一移入 `$WOPAL_HOME/backups/dsh/plugins/<timestamp>/<original-relative-directory>/`，保留原相对目录结构并核验，不覆盖；报告备份路径及大小，询问是否删除，未经用户明确同意不删除且不自动过期；删除前复核引用及恢复需求，删除决定不阻断升级完成；状态不明、失败/待重启、仍引用或用户自行保存及归属未知时保留并报告。不重命名在用历史路径，不因目录整理重装。

安装/卸载结果以官方管理器及实际运行态为准。包已安装或选择启用不代表插件已经激活。需要重启、运行中包不可移除、兼容性拒绝、导入失败或审批拒绝时，报告原因和当前残留状态；由用户决定重启、重试或重新安装可用旧包。不绕过 Home 保护，不在活动任务中擅自重启。不新增自动迁移服务、自动回滚或旧数据转换。配置、会话、凭据及授权记录是用户资产，兼容更新必须原样保留；首次安装继承默认，正常重装和升级验证用户覆盖及历史授权。未来破坏性变更须提供版本明确的迁移说明：随 DSH 升级纳入其唯一指南，仅插件升级由本体提供说明，复用现有 SOP 的人工迁移步骤，Agent 只读核查并经用户单独确认后停用、备份、迁移、验证或恢复；不得自行升代。

## Role and Tool Assembly

Wopal 是本插件唯一主会话角色，Fae 负责执行交付，Rook 独立审查并记录自己的审查结论。Wopal 使用 DSH 官方子 Agent 生命周期、消息和任务协作机制，不让 Fae/Rook 再委派子 Agent 或管理角色授权、插件安装和控制配置。Rook 可以写审查记录，但不代实施者修复成果。

Wopal 的日常独立任务委派采用官方 spawn 后端，限定目标 Preset 为 `fae` 或 `rook`，不提供不指定角色而继承 Wopal Preset 的通用 spawn 入口，也不保留旧预设中的 `subagent_codex`、`subagent_claude_code` 外部 Harness 委派入口（2026-12-22 用户确认：委派入口仅保留 `subagent_fae`、`subagent_rook`、官方 `subagent_fork` 及两个实验开关）。保留官方 `subagent_fork`：用于需要继承已完成对话轮次的分支探索、并行分析和方案推演，不替代实施/独立评审的专业分工。Fork 子会话加入父级 Wopal Preset 代际，拥有独立工具作用域，不复制父级会话局部授权；继承历史是一次性快照，不含进行中轮次。保持官方 fork 默认继承模型及前缀复用语义。用户主动在 Web 界面派生会话的既有行为不变。

Wopal 主会话与 fork 分身的标准委派遵循官方 subagent 深度及并发设置：`maxDepth` 默认 1，`maxActiveSubagents` 默认 8，沿用官方设置入口及实时生效语义，不硬编码覆盖用户值，不另建嵌套管理机制。允许的深度内 Wopal 分身可继续委派 Fae/Rook 或 fork；达到深度上限时遵循官方运行时指引直接完成工作，越界调用由官方执行层拒绝。Wopal persona 及协作指引不得无条件要求委派。所有 Wopal 角色发起的 Fae/Rook 委派均须执行相同任务授权契约，不因委派层级或其他入口而绕过；Fae/Rook 无委派及 fork 能力。不以隐藏单个工具替代实际角色边界。

Ralph 循环（`tool-ralph`）与通用 Workflow 委派（`tool-workflow`）作为高级实验功能，分别默认关闭，用户可在 Wopal 插件配置界面独立开启或关闭。复用官方插件及共享的 `workflow-ptc` 引擎：两者均关闭时不加载专用工作流引擎，任一开启时按官方依赖装配；不自造工作流适配器，不影响普通 PTC 工具执行、官方 spawn/fork 或其他 Preset 的工作流能力。仅 Wopal 角色可使用已开启的实验入口，Fae/Rook 禁授规则不变。锁定版官方工作流创建的子任务继承父级 Preset，未传入普通委派深度上限或本插件逐任务授权，不属于 Fae/Rook 标准协作体系；原有沙箱、审批和提供方约束仍适用。界面在开关旁简短提示「实验功能：可能创建 Wopal 子会话，不遵循 Fae/Rook 角色装配及普通委派深度限制」，不另设弹窗或重复确认。Wopal 不得未经用户明确要求开启，Ralph 的实际调用仍遵循官方直接用户明确请求的使用约束。配置保存、有效状态、依赖失败及必要重组遵循下节的统一配置契约；不能激活时报告原因，不宣称已开启或绕过约束。

插件启用期间，DSH Web 的新主会话选择器、尚可切换 Preset 的会话选择器以及设置中的默认 Preset 选择入口，均只允许选择本插件的 Wopal，不提供 Fae/Rook 作为主会话或默认角色的候选。Fae/Rook 仍可由 Wopal 委派，保留历史会话身份、子会话展示及管理诊断。鉴于锁定版 `0.3.0-rc.1` 的 `ui-settings-general` 构建设置侧栏时读取原始 `ctx.slots.entries('settings.section')`（未按 `id` 去重），直接以高优先级遮蔽 `settings.section` 的 `agent-presets` 会导致重复导航按钮与 React duplicate key；因此经用户确认（2026-12-22），由本插件 `cordis.patch.yml` 停用官方 `ui-agent-preset` 行（`disabled: true`），并通过同一组公开 Client Slot（`conversation.hero.agentPreset`、`conversation.input.left` 中的 `agent-preset`、`conversation.session.header.actions` 中的 `agent-preset`、`settings.section` 中的 `agent-presets` 及 `plugins.add.actions` 中的 `create-plugin`）完整接管全部预设 UI 入口，仅限制本插件的主会话选择候选；保留其他官方/第三方 Preset、Creator 入口、Coding Tools 偏好、会话锁定、加载与失败状态及原有选择和默认值保存流程。停用或卸载本插件包时恢复官方 `ui-agent-preset` 入口。不修改全局 Preset 注册表或将 UI 隐藏充当 Host/API 权限边界。

工具装配分开表达提供方和授权名称：角色 preset.patch.yml 用官方 Cordis plugins 声明原生提供方及参数；实际工具可见性和调用权由目标会话的精确名称名单控制。宿主提供基础服务，已有可共享工具/MCP 不重复安装服务。角色名单不能把不存在的工具变成提供方，也不能绕过工具自身审批、沙箱、平台或用户授权。

保留 Wopal 的 PTC 呈现和 Fae/Rook 的原生工具呈现；锁定版已弃用的 agent-tool-presentation 改为官方 tool-registry-ptc，不自建执行器。受限角色不开放全量 run_code 根工具；可授权的组合工具仅限其实际绑定能力经过相同边界验证者。沿用旧包既有 Profile 品牌覆盖，不新增全局提示词覆盖，不改变其他 Preset 现有呈现。

Wopal 保持官方动态发现与调用能力，不设固定工具白名单。新插件或 MCP 成功激活后，Wopal 能按官方方式发现和使用工具，包括按需加载；仅安装、未激活或未连接的工具不视为可调用。管理入口能查询实际候选工具、名称、来源、配置和可用状态，并区分主控私有工具与目标子角色可用的共享提供方。不以筛选后的当前 Agent 工具列表或手工维护的第三方名称全集替代运行时发现。

Fae/Rook 的默认能力如下。默认名单采用锁定 DSH 版本官方工具目录及实际提供方的精确注册名；平台条件或未注册的可选能力按实际可用性处理。

| 能力及注册名 | Fae | Rook |
| --- | --- | --- |
| 文件操作：`read`、`write`、`edit`、`glob`、`grep`；图片读取：`read_image`（提供方存在时） | 默认 | 默认 |
| 平台 Shell：`bash`（非 Windows）或 `pwsh`（Windows）；自己的后台任务：`job_list`、`job_output`、`job_kill` | 默认 | 默认 |
| 技能与任务协作：`skill`、`todo_write`、`list_agents`、`send_message` | 默认 | 默认 |
| 批量补丁：`apply_patch` | 默认 | 按任务授权 |
| Web：`web_search`、`web_fetch`；浏览器、第三方插件及 MCP 工具按运行时精确名称选择 | 按任务授权 | 按任务授权 |
| 委派、管理其他 Agent、插件安装/控制、能力授予、控制配置 | 禁止 | 禁止 |

在创建 Fae/Rook 子会话时，Wopal 指定额外工具名称集合，与角色当前有效基线取并集，并受角色职责、控制工具禁授规则和目标提供方约束。实际授权名单在首轮模型请求之前确定并保存；不授予通配全量加载器，不允许运行中追加工具。Wopal 主会话及 Wopal fork 子会话的官方动态发现不受此名单限制。

对显式任务工具先验证实际精确名称、禁授规则、目标作用域及可用性；按需 MCP 依据服务器 loader 自身目录（必要时辅以限时探测）用官方 `publicToolName` 正向建立公开名与原始名映射，只准备所需精确工具，在首轮前完成加载、核实目标公开名已注册并隐藏未经授权的 loader 和其他工具，同时将该按需加载清单持久保存以供冷恢复与重启重建。显式请求不能满足（含目录中不存在的按需工具）时拒绝本次委派并指出原因，不悄悄少装、替换或安装提供方；默认名单中的可选按需工具若已从服务器目录消失则不加入预加载、不阻断无关委派。默认名单中未注册的可选工具不可调用，并在管理查询中反映实际状态；后续提供方出现也只能匹配已经授权的名称。提供方失效或 Schema 改变可影响真实可用性，不承诺冻结工具实现或永久缓存命中。

工具目录、模型 Schema、工具指引及执行查询必须受同一授权范围约束，覆盖继承、本地及晚注册工具、MCP 与适用的 PTC 通道。优先复用官方 NativeToolRegistry、setRoot、作用域与执行管线；不能仅靠 persona、提示词、前端隐藏或 restrict 的继承掩码实现授权。真实调用仍经官方执行/审批机制。未验证的执行模式不得以“支持授权隔离”交付。

授权以目标作用域内可解析的精确工具名称及角色禁授规则为准（2026-12-29 用户确认：遵循 DSH 允许用户已安装插件按同名覆盖内置工具的正常机制，不额外校验底层提供方归属或拦截同名插件覆盖；已安装的官方、第三方插件与 MCP 工具只要在目标作用域真实注册且不在禁授范围，均可按精确名称授权）。通过 Agent 局部根注册表统一 get/getAll 与实际执行过滤，并在公开 system-prompt/assemble 入口按同一过滤结果生成工具指引：共享 guidance 只接收允许名称，移除仅描述未授权工具的指引。组合工具的实际绑定及执行也须满足同一规则，必要时使用官方 tools.guard；无法证明边界则拒绝授权。该机制管理可信已安装工具的调用范围，不替代 OS 沙箱，不承诺隔离恶意插件代码。

## Space Skills and Session Grants

角色会话直接发现所属空间的 `.wopal/skills/`，按会话 cwd 识别实际空间根，不复制技能、不依赖 .dsh/skills 软链、不把某空间绝对路径写入全局 Profile。空间外会话按可验证的官方来源发现，不猜测其他空间。优先复用 SkillRegistry、SkillProvider、官方 tool-skill 的目录及正文加载机制。空间通用技能同名优先于其他通用来源，其余来源沿用当前版本官方优先级；真正的插件私有技能保持独立来源，不允许外部同名技能冒充。

Wopal 可发现并使用当前空间中适用的技能，包括本 Proposal 的两个公共 DSH 维护技能。已知仅支持 Native 专属工具协议的 agents-collab 不作为 DSH 子角色默认能力；其跨 Harness 改造另行研究。Fae/Rook 的技能默认名单为：

| 角色 | 默认技能 |
| --- | --- |
| Fae | df-implement、skill-creator、space-master、dev-flow、dev-doc-master |
| Rook | df-proposal-review、df-implement-review、ontology-evolution、space-master、dev-flow、dev-doc-master |

默认名单是允许范围，不是必须安装的依赖。当前空间不存在的技能自然不进入目录、不可加载，不告警、不阻断启动。显式技能追加也遵守实际发现语义；不制造缺失技能启动门禁，不扩大空间、角色或私有来源权限。两种维护技能是公共资产，不默认授予受限子角色；任何合法的技能追加不改变其职责、控制工具禁授规则或沙箱权限。

Wopal 在委派 Fae/Rook 时按实际任务可同时指定工具和技能，在运行中可为其指定子会话追加技能（只增不减）。追加只作用于目标会话，不改用户长期配置或其他会话；对跨角色私有来源、跨空间和越权请求拒绝，不接受任意路径作为技能授权。技能目录和按名正文加载必须一致，不因其他 Host 层服务或直接 skill 调用绕过过滤。技能正文及资源由对应技能真实来源按需读取，不复制到会话记录。

每个角色的官方 SkillRegistry、空间 Provider 与 tool-skill 在同一隔离 skills 服务组合内装配，按实际 Agent scope 与 cwd 查询；禁止受限角色回落到未过滤的 Host 技能服务。候选及正文均应用授权名单。受限角色的 SkillProvider 包装在官方 `ctx.skills.registerProvider(control => provider)` 工厂注册时保存该次注册的 `SkillProviderControl.invalidate` 回调；授权追加持久化成功并更新目标 Agent 的有效名单后，调用仍有效的 Provider 注册回调，使官方注册表发现缓存失效，下一次官方 tool-skill pre-step 按实际 scope/cwd 重新发现并追加变化后的目录。失效通知可以使同一注册表的缓存重新计算，但不改变兄弟 Agent 的授权或目录内容；注册释放后不再调用旧回调，恢复或新代际使用其实际注册的回调。不调用不存在的 SkillRegistry 公共 invalidate 方法，不自建目录刷新协议。受限会话授权关联创建时核实的空间身份；cwd 在该空间内变化时正常重新发现，跨空间时不携带旧空间能力或扩大授权。未知空间不猜测来源。

Fae/Rook 子会话授权以会话 ID 关联持久记录：创建时有效工具名单、技能基线及创建时追加、运行中累计追加技能。委派入口预先关联唯一 childId，完成目标提供方准备、授权校验及持久记录后才提交首轮 prompt；禁止使用跨会话共享“下一次委派”变量。复用官方 startActivation、Agent 创建生命周期和可用的持久会话伴随元数据机制；并发创建、恢复及追加必须隔离并避免丢失更新。失败不得留下可运行的未授权子会话；失败记录清理或明确标记不可激活，重试不能误用其他任务授权。

锁定版官方 `tool-subagent` 配置可限定 Preset 和模型选择，但没有逐任务工具/技能参数或预留 childId 的模型调用入口；不得将授权塞入 prompt 或改写官方工具参数。专业角色委派入口仅补充必要的任务授权参数，通过公开 `startActivation({ childId, agentPreset, ... })` 启动官方 spawn；沿用官方消息交付、取消、深度、容量、模型路由校验与生命周期。通过公开的串行 `agent/created` 生命周期事件，在首轮请求放行前对实际 Fae/Rook Agent 作用域应用已保存的授权，复用 NativeToolRegistry/setRoot 及官方技能服务，不修改官方源码或复制子 Agent 调度器。官方 fork 仍由原生工具提供。

委派工具保留 `subagent_fae`、`subagent_rook`，目标角色由入口固定。沿用官方 description、prompt 必填及 name、provider、model、reasoning_effort 可选参数的语义；仅增加 tools、skills 两个可选精确名称数组（省略等于空数组），不接受任意 agent_preset。模型选项遵循官方配对与路由校验。预留 childId 后使用官方 startActivation 和当前深度限制，返回官方 activation/name 结果；继续使用 list_agents、send_message 等官方协作入口。

新增一个 Wopal 专属管理工具 `wopal_agents`，与配置界面共享宿主管理实现，不另设配置真源。操作为 list_capabilities（role：wopal/fae/rook，返回实际候选、名称、来源、可用性及原因）、get_config（返回有效值、默认值、用户覆盖、生效状态及修订）、set_config（field、value、revision）、reset_config（field、revision）和 append_skills（target、skills）。target 使用官方 list_agents 返回的名称/路径，按官方子 Agent 树解析实际 childId；仅接受当前 Wopal 的可核验后代中的 Fae/Rook，不接受裸路径或其他树的会话。追加返回实际新增、已存在及不可用名称，重复追加幂等；配置修改与追加失败须报告原因，不假报成功。Wopal 本身不是附加授权对象；Fae/Rook 不注册管理工具。

授权记录使用官方 StorageDomain 的独立 `wopal_agent_grants` 领域（schema version 1），grants 表按 childId 唯一寻址。记录包含 role、parentId、rootId、spaceRoot（无可识别空间则为空）、冻结的 tools（精确工具名称）、onDemandMcp（可选，创建时核准的按需 MCP 工具准备清单，用于冷恢复与重启前重建）、baseSkills、initialSkills、additionalSkills、state（preparing/active/failed）。创建先持久保存 preparing 记录；实际 agent/created 校验会话身份、角色及空间，完成按需工具准备与作用域装配并持久化 active 后才允许首轮执行。失败清理未创建记录或保留 failed，不复用失败 ID；重启时遗留 preparing/failed 记录不自动授权。恢复仅接受匹配的 active 记录，按已保存的 onDemandMcp 清单（精确 serverName、loaderName、rawToolName、publicName）在冻结边界前重新准备按需 MCP 工具并核实公开名已注册（不开放 loader，服务器断连或准备失败时不放行首轮），追加通过领域事务合并去重，持久化成功后才发布能力变化。Agent 释放、轮次结束、压缩不删除记录。不另建文件数据库或会话生命周期。

恢复从保存的会话授权重建有效范围，不重新应用当前默认名单，也不因更新角色、切换模型或插件晚注册而扩大授权。持久记录不可读或无法安全建立过滤时不得开放未授权工具或发起首轮请求；提供方或空间技能实际缺失仍遵循前述可用性规则。已有合法历史会话不要求数据迁移；无法安全恢复时说明限制，不以全开放代替恢复。技能追加通过官方 tool-skill 的增量目录和正文按需机制生效，不主动重写历史系统提示词。

子会话工具列表稳定是减少提示词缓存失效的设计约束；技能追加优先保持已有请求前缀。提供方更新、模型切换、压缩或路由能力差异仍可能失去缓存。不得凭添加能力标志宣称 Gateway 支持增量工具更新，不以新建自有上下文系统实现装配。

## User Configuration and Model Routing

插件的版本化默认定义与用户长期覆盖分开。角色定义、原生提供方组合、默认名单、persona 和必要资源由本体包维护；各空间共享的用户长期名单、Wopal/Fae/Rook 模型偏好和压缩路由保存在实际 Web Profile 的 `$WOPAL_HOME/dsh/home/profiles/web/cordis.patch.yml`。使用稳定独立的顶层配置条目，默认值由插件 Schema 提供；避免把整个 preset.plugins 或完整默认配置复制进用户覆盖。用户长期覆盖只保存明确修改的字段。偏好不是本体版本内容，不自动同步到其他用户或空间分支。

稳定配置条目 ID 为 `wopal-agents`；字段契约如下，不将当前有效配置整体保存为覆盖。字段名为本插件契约，而非 DSH 原生字段。

| 字段 | 类型 | 未覆盖时默认 |
| --- | --- | --- |
| faeTools、rookTools | 精确工具名称数组，去重，不允许通配符 | 对应角色默认能力表（平台条件按实际注册处理） |
| faeSkills、rookSkills | 精确技能名称数组，去重，不允许路径或通配符 | 对应角色默认技能表 |
| wopalModel、faeModel、rookModel | 可选完整对象 {provider, model, reasoningEffort?}，非空字符串 | 未指定，按模型路由契约 |
| compactionModel | 可选完整对象 {provider, model}，非空字符串 | 未指定，沿用官方会话摘要路由 |
| ralphEnabled、workflowEnabled | 布尔值 | false |

名单和模型偏好按下一次相应创建/选路读取；启停实验功能及官方非 volatile 压缩配置变更通过 Preset 代际生效，已有组合不强制重建。设置界面复用官方 settings.section 扩展入口，展示覆盖/继承状态、实际可用性和生效范围；修改和重置以单字段及修订冲突保护为单位。模型配置使用官方 `remote.models.catalog()` 的可搜索选择器，优先展示 Ellamaka 内置 Wopal Gateway Adapter 提供的动态模型目录，不直连 Gateway 或维护第二份模型清单；独立 DSH 中其他已配置提供方仍可使用。Wopal/Fae/Rook 的思考等级只从所选模型声明的等级中选择，允许沿用模型默认；压缩摘要沿用锁定版官方 provider/model 契约，不展示无效的独立思考等级配置。保留 DSH 原有会话模型和思考等级选择入口，手动调整仅作用于相应主会话或可继续的子会话，从下一次模型请求生效。工具/技能以当前会话所属空间及实际角色能力目录为候选，通过可搜索多选界面修改；禁止授予的项不可选，已保存但暂不可用的项保留并可移除。选择后单字段保存，支持单项恢复默认，实验功能和技术诊断默认折叠，覆盖冲突及保存失败显式显示。

Wopal 管理入口与插件配置 UI 复用官方 Settings/ConfigEditor，查询有效值、继承默认值及修改结果。可热更字段采用官方 volatile 配置及就地读取，基线变化影响之后创建的会话，不改已有子会话授权。需要原生提供方或代码变化时按官方重组/安装机制处理；不承诺全部代码都能热替换。仅在用户要求配置调整时保存，加载技能不构成修改配置授权。

高级实验功能使用两个独立布尔偏好（Ralph、Workflow，默认均为 false），与其他用户偏好一样采用稳定配置条目和 Web Profile 稀疏覆盖，分别恢复默认。启停是 Wopal Preset 组合变化，依照官方重组及代际规则生效；界面区分已保存偏好与当前实际可用状态，不承诺已存在的会话立即重组。保留已生效的受限角色授权，不把实验开关当作工具授权或沙箱提权。

工具与技能名单各自为字段级完整覆盖：未修改字段自动采用新版默认值；已修改字段（包括 []）完全保留用户选择，升级不自动合并新增默认项，也不补回用户移除项。主动重置字段则恢复当前版默认值，不误清其他字段。保留角色的独立禁授边界及实际提供方限制。正常重装和升级保留稳定配置身份、覆盖值及未修改字段的继承语义。

Home、启动 overlay 等既有上层优先级保持不变。正常操作只写 Web Profile；在已有 Home 覆盖使官方编辑器选择 Home 或 overlay 遮盖目标时，须识别并报告实际状态，不能默默写入 Home 或宣称保存成功。遵循官方校验、修订冲突、锁和失败恢复，不引入显式 Home writer、手写 YAML 作为日常保存方式、新 watcher 或 DSH fork。

本插件的 UI 与 Wopal 写操作共用受保护的官方 ConfigEditor.edit 入口，不另外写配置文件。官方 Settings 可用于读取描述和有效配置，但其直接 mutate/replace 写操作不能保证只写 Web Profile，不能绕开这项检查。共享入口仍须保留修订冲突检测、字段校验与单字段重置语义。覆盖判定遵循锁定版 ConfigEditor 的实际条目身份与官方 patch 索引，不根据 YAML 文本搜索、字段值是否相等或 Home 文件是否存在猜测写入层：

- 通过公开 `configEditor.entries()` 取得唯一、当前有效且属于本包的 `wopal-agents` 条目；使用实际 `ctx.profileContext`。以 `@deepseek-ai/dsh-app-boot` 的 `loadProfileDirectory('dsh', dir, installAnchor)` 读取 bundle 与 profile 层，按其顺序展开为 prefix；以 `loadOptionalPatches('dsh', join(home, PROFILE_PATCH_FILENAME)) ?? []` 读取 Home 层；以 `readProfilePatches('dsh', profileContext, loadedProfile)` 读取含 Home、启动 overlay 及宿主实际注入层的完整 patch 顺序。分别对 prefix+Home 与完整列表的独立副本调用 `@deepseek-ai/cordis-plugin-include` 的 `applyEntryPatches([], patches).index`。不得调用 ConfigEditor 私有 load/target 或另写 patch 合成器。
- Home 的 config 覆盖与官方 target 同口径：目标声明 `index.entry(id)` 为 embedded 且 index 小于 prefix 长度，`index.key(id, 'config')` 为 patch 且 index 落在 Home 层范围，即判为 Home 覆盖；匹配由官方索引处理条目 ID、可选模块名、insert 与 config key 归属。空 config、显式空名单及与低层相同的值仍属于覆盖；同 ID 但不同模块名的不匹配行、只改 disabled 而不覆盖 config 的行不据此判为 Home config 覆盖。若条目被高层声明、替换、禁用、失去唯一身份或无法确定实际来源，则拒绝普通保存而不尝试编辑另一个条目。
- 完整索引中目标 config 或声明来自 prefix+Home 之后的层，即判为 overlay 遮盖；保留官方的启动层顺序与有效配置，包括与低层值相同的覆盖。两层同时覆盖时报告两层来源。界面和管理查询分别返回 `home-overridden`、`overlay-overridden`、`home-and-overlay-overridden` 或无法安全识别/编辑时的 `configuration-unavailable`，指出实际层、条目及应由用户检查的配置来源。它们是本插件的诊断状态，不宣称是 DSH 原生错误码；不显示秘密值。
- 保存前可只读诊断；真正的修改或重置必须在官方 edit(entry, (current, inherited) => next) 回调内重新读取并检查上述来源（此时处于官方 Profile manifest 与 Home patch 锁及适用 HMR 串行保护内），任一覆盖、身份不一致、修订冲突或读取失败均抛错，不返回待写值。若官方在进入回调前已拒绝或最终 reconciliation 拒绝，则保留原错误并按当前只读索引补充可证实的来源；来源可能已变或不可确定时报告不确定、要求重新加载，不猜测为某一层。成功以官方编辑及有效值复核为准，失败不绕过锁重试、不改 Home/overlay；对外部不遵循锁的编辑不承诺原子性，检测到冲突立即停止并重新读取实际状态。

模型路由契约：

| 操作 | 选择顺序 |
| --- | --- |
| Wopal 新主会话 | 会话显式选择 > Wopal 专属默认模型 > 官方 Web Profile 默认 |
| Fae/Rook 委派 | 委派时显式指定的有效模型 > 用户对应角色专属默认模型 > DSH 官方默认子 Agent 模型 > 委派者当前有效模型 |
| 手动和自动压缩 | 用户指定完整 provider/model；否则沿用官方最近完成回答的模型 > 最近已路由请求 > AgentOptions 模型 |

模型候选来自官方实时目录；显式任务模型遵循官方 subagent model-selection 授权规则，读取实时允许路由；角色专属默认模型为用户配置，优先于官方 subagentModelSelection.defaultRoute()，两者均未指定才继承委派者当前有效模型。不得将角色默认值误当成模型自主选择权限或绕过官方实际路由校验。保留官方 Fork 默认继承模型，不套用独立角色默认模型回退链。Wopal 主会话专属默认值仅在首次输入认领时、实际 Preset 为 wopal 且官方模型选择投影尚无显式或已用路由时，通过公开 agent.model.select() 写入会话；使用 agent/inbox/claimed 接入并先记录完整路由与思考等级，避免空白会话切换 Preset 时遗留默认路由；实际请求准备由官方 DSH 通过实时 Adapter 校验，失败则明确拒绝请求，不在不可阻断的认领通知中以自建模型目录缓存拦截。Fae/Rook 在启动前通过官方 llm.resolveCallConfig 校验选定路由与思考等级，保留官方显式模型授权（未启用或缺失时仅允许委派者当前 provider/model），不维护第二份 Host 模型目录。配置及自动应用不写官方全局默认；保留官方用户手动选模流程本身已有的默认值保存语义。2026-12-29 用户确认：空白 Wopal 主会话未显式选模时，原生会话模型选择器直接展示 Wopal 默认模型及思考等级；不在 Preset 入口重复展示模型。切换其他 Preset 或取消角色默认时恢复官方默认展示；显式选择及已有会话保持优先。复用官方会话模型目录，不复制模型目录或持久化选模状态，不通过自动选模 RPC 写官方全局默认。长期偏好更新不覆盖已选模型。压缩复用官方 compaction-basic 的 summarizationProvider/summarizationModel 配对字段（未指定为官方空值），不重写摘要算法；待选模型尚未实际完成回答时不抢先用其摘要。失效的显式模型、已配置默认模型或压缩模型明确报错，不静默切换 provider/model。历史硬编码 wopal-ai 路由不是默认值。

## Cross-Engine DSH Maintenance Skills

本体公共技能保留官方 `dsh-doc` 和 `dsh-upgrade-plugin` 两个入口，分别位于 skills/dsh-doc 与 skills/dsh-upgrade-plugin。两者经本体能力装配物化到空间 .wopal/skills，不随 Wopal Agents 插件打包，不依赖 DSH 正常启动。当前实际存在的 `assembly/archetypes/coding.yaml` 默认纳入这两个维护技能，遵守用户的空间装配选择；未来新增空间类型按既有装配契约另行确定默认范围，本次不新增假定存在的 content 装配单。技能变化随正常本体同步生效，不要求重新安装 DSH 插件。源插件未物化时，按既有能力装配机制或用户确认的源位置取得，不自动选择其他空间版本。

以上游对应版本的官方技能为基线，保留名称、原始职责、内容、引用/模板结构及官方独立安装版维护流程。核对许可、来源 tag/commit 和资源完整性。仅增加目标选择、跨引擎工具可用性分支和 Ellamaka 特殊化说明。dsh-doc 负责 DSH 技术知识、开发、安装、配置、验证；dsh-upgrade-plugin 负责插件兼容、升级、排障与恢复。将 Ellamaka 路径、安装、配置、角色装配和离线限制集中在 dsh-doc 的 references/ellamaka.md（按需读取），升级技能引用同一环境契约并补充必要的升级排障分支。保留官方工具设计和上下文优化知识，不新建第三个管理技能或重复官方 API 手册。版本敏感事实以被维护安装的实时接口、文档和官方升级指南为准，不把本体技能基线版本当作所有目标的运行版本。

### Identify the Target Installation

Agent 所在引擎与用户要求维护的 DSH 安装实例是独立维度。Native Agent 或 DSH Agent 都能维护官方独立版或 Ellamaka 内置版。实际写操作前确认唯一目标、运行版本、安装锚点、Home、Profile、已安装包身份及当前可用的操作入口。两实例并存不能依据 PATH、cwd、环境变量缺失或当前引擎猜测操作对象；在线工具只在确认指向目标实例时使用。目标无法确认则停在只读诊断，说明缺失信息；不得修改另一实例。

| 事项 | 官方独立版 DSH | Ellamaka 内置 DSH |
| --- | --- | --- |
| 安装/文档定位 | 按官方源码、npm、Desktop 等实际分发识别；遵循目标版本官方文档定位规则 | 以产品实际运行版本及安装锚点为准；使用产品的版本闭包及托管运行时 |
| Home、Profile | 用户实际 DSH_HOME 和目标 Profile | 实际 WOPAL_HOME/dsh/home，角色插件明确 Web Profile |
| 插件管理 | 官方 plugin_manager、官方目标 CLI 或 UI | 目标在线官方管理工具，或 Ellamaka 产品 CLI |
| 配置、升级 | 官方配置、credentials、兼容及升级契约 | 复用官方机制，同时遵守产品 Home/闭包保护、共享 Profile 和本体角色配置契约 |
| 独立修复 | 官方支持的离线入口，按具体安装类型处理 | Native 使用产品 CLI 和已授权文件/诊断工具，不依赖故障 DSH 插件的工具 |

官方独立版保留其合法安装和开发方式，不强行套用 Ellamaka 的 Web Profile、托管 pnpm、Home 代际或本体 file: 约束；本体发布包仍遵循既定快照分发纪律。无对应工具、CLI 或可核验文档时如实报告限制，不切换目标实例以获得工具。

### Ellamaka Adaptation

说明应至少覆盖以下稳定产品差异：

- 实际 WOPAL_HOME 默认 ~/.wopal（不是一律固定）；区分空间本体源、产品 DSH Home、用户 Web Profile、产品 `$WOPAL_HOME/dsh/closures/<dshVersion>/` 与已安装用户包。通过运行时 Inspect（如 Runtime.getVersion、Config.listConfigs）及可核验产品/安装锚点定位同版本资料，检查实际 Schema 和 exports；不使用参考仓 HEAD、系统独立 DSH、profile 中偶然存在的 DSH 包或任意 PATH Node/pnpm 代替实际运行时。
- 开发在可维护源码目录，按实际 manifest/兼容范围/peerDependencies/Bundle/exports/files 及必要 Host/Client 制品、图标和资源检查包。DSH 正常运行且权限允许时使用实际可用的官方 plugin_manager、Inspect 及配置入口；保证 Wopal 装配所需管理工具。Native 或在线工具不可用时使用产品 CLI。CLI 插件管理显式指定 `ellamaka dsh plugin --profile web`，检查 list、remove、add、启停结果；本体本地包明确 file: 绝对源目录。使用经过核验的产品入口及 WOPAL_HOME，不硬编码默认 DSH_HOME，不直接在用户 Profile 运行 pnpm，不误向 ellamaka-tools 安装。官方管理审批、依赖构建审批、Home guard 继续有效。
- 诊断可使用现有 `ellamaka dsh plugin --profile web list --json`、`ellamaka dsh --dump-config --profile web`、默认配置查询及适用的产品迁移说明。仅读取需要的字段、脱敏凭据。不把 CLI list 的依赖记录当作运行中挂载证据；检查安装来源、版本、实际应用状态、新会话能力和用户配置。必要时使用官方 UI，区分需重启、操作失败、选择启用及实际已激活。
- 插件配置查真实 Schema、条目 ID、配置所有权及生效层；普通配置用官方机制，秘密用 credentials，角色配置按 User Configuration and Model Routing 契约。Wopal 能查询当前候选工具/技能，调整长期名单、默认角色定义及任务授权并验证；明确何时改本体源码、何时保存 Web Profile，何时只是追加当前会话技能。
- 升级排障保留官方技能顺序：定位拒绝层、准确包/条目、来源、版本和错误；根据目标版本升级指南及实时接口区分声明不兼容和实际接口破坏。修复可维护源码再打包安装，注册表包选择兼容发行版，闭包/产品故障交对应产品维护；不修改已安装依赖副本或滥用版本豁免。
- DSH 无法启动时，Native Agent 仍可加载本体技能，检查实际目标并通过官方/产品支持的 CLI 启停、卸载或替换故障包。配置损坏时优先采用产品已有恢复及迁移指南中适用的离线入口。普通离线字段修改必须有产品允许的操作依据；没有支持的写入途径就报告限制，不自造在线 RPC、不绕过 Home 保护。确需人工定点离线修复，须用户授权、停止相关使用者、核实前置条件、备份受影响数据并验证恢复；不成为日常配置写入机制。现有产品代际迁移与本体插件普通安装替换是不同操作。

### Skill Evolution and Upgrade SOP

本体技能维护使用既有 ontology-evolution、Proposal、授权和验证流程。每次 Ellamaka 内置 DSH 版本升级，必须对比来源/目标精确版本官方两个技能及其引用和模板，优先同步上游内容、复核少量 Ellamaka 专属适配，记录基线来源及适配差异。上游无变更时仍核对兼容性并记录结果，不强制无意义的编辑。

本体负责技能资产、空间装配与实际验证；Ellamaka 项目现有 DSH 升级 SOP 负责将该维护环节纳入调查、升级范围和验收交付，关联本体版本/交付证据。引擎版本更新本身不等于全部升级交付完成。2026-12-29 用户确认将 Wopal Agents 作为 Ellamaka 内置 DSH 升级必检配套插件，保持独立发布及用户显式安装；同时授权两个项目的相关守则、设计与 SOP 文档修订，不授权宿主代码或自动安装变更。每次版本升级须提供目标版本兼容制品、真实隔离环境验证、公共维护技能同步证据及显式用户升级路径，证据缺失不得完成升级发布。SOP 由 Ellamaka 项目独立维护，本 Proposal 不授予其他跨仓写权限。技能检查或同步不引起 Home 升代，不增加自动升级或迁移服务。

## Design Decisions

- 选择 file: 快照与显式安装，而不是随空间切换的动态插件装配或软链接。这样空间源码可独立演化，用户运行环境保持确定，使用官方供应链处理依赖和恢复。
- 用户长期配置选择 Web Profile 的稀疏字段覆盖，不补写 Home 专用适配器。名单采用完整字段替换，使用户已删除的工具/技能不会被新版默认悄悄加回；代价是用户覆盖字段需要主动重置才能获得新版默认。
- 子会话工具首轮固定、技能运行中可追加。减少工具 Schema 变化的缓存代价，保留技能按需披露；不为保缓存牺牲主控动态插件发现。运行时依赖可用性仍可变化。
- 公共维护技能采用上游双技能与集中产品适配，不继续四技能私有分发，也不另造单技能体系。维护能力不能与被维护的插件共存亡；上游同步成为产品升级纪律。

## Acceptance criteria

实施 Agent 在真实 Ellamaka 锁定版本、隔离 WOPAL_HOME/DSH_HOME 和独立官方 DSH 测试安装中验证。优先用官方公开接口与实际测试入口，最小探针用于证明机制，真实会话、安装和恢复用于证明跨组件契约。测试不改真实用户 Profile，不消耗未经授权的付费模型额度；如需真实模型请求，核实测试路由和授权。独立审查者复核交付版本、实际结果与未验证项，用户只负责需要人工判断的界面/体验验收和最终接受。

1. **AC-1 — 本体与分发**：检查包身份、角色 ID、各自定义、Host/Client 制品及实际 file: 安装包资源；检查 dsh/plugins 全部目录，正式包目录及 manifest 名称匹配，既有 dsh-web-fetch-http-fakeip 不变，唯一既存豁免 hello-dsh-plugin 演示目录及副本保持原样且不作为正式发布包或安装候选，相关分发文档明确区分。从隔离 Profile 显式卸载旧包并安装新包，验证仅目标 Web Profile 改变、旧角色包目录/引用清理、依赖共享及其他插件正常。切换空间和本体同步不得自动改变安装。验证从稳定本地安装包 file: 安装，实际依赖声明、锁文件与解析均无临时源码路径；在隔离 Home 删除测试源码后验证重载及官方依赖修复，不重复安装；验证新内容版本递增、同版本不同内容拒绝、相同制品复用、升级成功自动移入统一备份目录（含历史路径、元数据、校验值及无覆盖约束），报告路径及大小、未经明确同意保留、同意后复核再删除；失败或其他 Profile 引用时原地保留、热加载后 Host/Client 新代码生效及用户偏好、会话、凭据和历史授权保留；验证首次安装默认、兼容更新覆盖保留和破坏性变更的明确人工迁移边界；模拟失败/需重启并核对真实状态及产品允许的恢复方式；无新增自动迁移、闭包修改或 Native 改造。
2. **AC-2 — 角色入口与边界**：在真实 Web 中验证新主会话、尚可切换 Preset 的会话及设置的默认 Preset 三个选择入口，本插件只提供 Wopal 且无重复导航项；其他 Preset、Creator、Coding Tools 偏好、加载与失败状态、会话锁定及原有选择流程保持可用，历史身份、子会话展示及管理诊断不受影响。停用或卸载本插件包后验证官方 `ui-agent-preset` 入口恢复。Wopal 经官方 spawn 委派 Fae/Rook 并收发任务消息，不提供通用无角色 spawn 及 `subagent_codex`/`subagent_claude_code`；Ralph 和通用 Workflow 默认不可调用，用户分别开启、同时开启、分别关闭及恢复默认时，验证官方工具与引擎实际装配、简短界面风险提示、依赖失败诊断及生效代际；普通 PTC 工具执行与其他 Preset 既有工作流能力不受影响。保留官方 fork，验证已完成历史快照、原模型及独立作用域。在官方深度 1 与 2 下验证 Wopal 分身分别无法与可以继续标准委派受控角色，超限实际拒绝、并发受官方设置控制。显式开启的实验模式与标准协作边界区分，Fae/Rook 不因实验开关而获得委派能力；其他路径不绕过受限角色授权。角色 persona/职责正确；测试 Fae/Rook 不能调用控制、授予、插件管理、委派或 fork 工具，Rook 可写自己的审查记录。不可把 UI 隐藏视为调用授权。
3. **AC-3 — 工具装配**：真实 Preset 和 Agent 下检查三角色默认工具能力及精确名称；通过运行时发现真实第三方/MCP 候选（包括合法插件覆盖内置工具与第三方非 MCP 工具），Wopal 可按需调用，子角色首轮前准备选定工具并真正执行。对未授权、同层注册、晚注册、禁授工具、不可用提供方、按需 loader 和适用 PTC 执行路径进行负向验证，模型 Schema、指引、get/getAll 不得暴露未授权工具，execute 不得接受未授权调用。非法显式工具请求拒绝且无未授权子会话。权限/审批拒绝不可被技能或名单绕过。
4. **AC-4 — 空间技能与共享双技能**：两个不同空间直接发现各自 .wopal/skills，无 .dsh 软链依赖；同名空间技能目录、正文及资源解析一致，插件私有来源不被替换。验证 Fae/Rook 默认技能、缺失不告警/不阻断、创建时技能授权、运行中只追加技能且只影响指定会话；通过实际 Provider 注册时获得的回调，在追加持久化成功后使缓存失效，验证下一次官方目录及正文可见性一致，失败写入不发布新增授权，兄弟 Agent 不产生无关替换目录，释放/恢复后不依赖旧回调。尝试越权按名加载失败。核对实际 coding.yaml 的双技能默认装配，无虚构 content 装配；Native 与 DSH 在同一空间均通过原生 skill 加载 dsh-doc、dsh-upgrade-plugin 及全部所需相对引用；更新技能不用重装插件，不出现重复入口。
5. **AC-5 — 会话持久化和恢复**：通过两个专业委派入口并发启动不同授权的真实子会话，验证首轮授权隔离及官方消息继续流程；授权真实按需 MCP 工具并在执行后释放、冷恢复及重启恢复，确认原工具自动重建且可调用，未授权工具与 loader 仍不可见不可执行；通过管理工具向指定后代追加技能后中断/重启恢复原授权，改变用户基线只影响新会话。检查跨树、跨空间、错误角色、重复追加、创建失败、持久写入失败、preparing/failed 或缺失记录、授权追加并发与提供方失效路径，确保无权限扩大、串权或可运行的未授权会话。确认 Agent 释放、轮次结束、压缩不清理记录。检查已有合法历史会话的恢复，不强制迁移旧数据。
6. **AC-6 — 用户配置**：实际管理入口与 UI 读写同一有效配置；仅修改一个名单或模型字段，确认 Web Profile 稀疏保存、其他字段不变，volatile 更新不重启插件且新会话读新值。测试显式 []、单字段恢复默认、重装及新默认版本：覆盖保留、未覆盖继承。使用官方索引验证仅 Profile、Home config 覆盖（包括空 config、空名单及相同值）、同 ID 不同模块名不匹配、仅非 config Home patch、仅 overlay 遮盖及两层同时覆盖；分别核对诊断状态，遮盖时拒绝保存/重置、Profile/Home/overlay 字节不变、有效值仍来自官方组合。条目重声明、禁用、读取失败、修订冲突、官方回调前拒绝和最终 reconciliation 失败不得误写或谎报生效；来源无法确认时报告不确定。移除高层 config 覆盖后恢复正常 Profile 写入。真实 Web HMR/重组和必要重启后的有效值一致，不污染其他 Preset 或已有授权快照。 实际设置界面无需编辑 JSON 或逗号名单；通过真实能力目录选择、自动单字段保存和恢复默认，验证搜索、缺失项保留、禁授项不可新增、实验与诊断默认折叠以及读取/保存冲突提示。
7. **AC-7 — 模型路由**：用可观察请求捕获或受控实际路由验证 blank session、首次输入前双向切换 Preset、用户显式选择、Wopal 默认/官方默认、Fae/Rook 任务显式模型/角色默认/官方子 Agent 默认/委派者当前模型的四级优先级、官方模型选择授权、Fork 原模型继承、手动和自动压缩的准确 provider/model（包括 pending 模型切换与最近回答模型不同时）。显式或配置的无效值错误明确、不静默切换；专属默认配置及自动应用不写官方全局默认，官方用户手动选择行为保持不变。已有会话选择在偏好变更后保持。验证压缩配置重组的生效代际及界面提示。 实际模型选择器从 DSH 官方目录获取 Wopal Gateway 的模型及对应思考等级，验证空白 Wopal 会话在首条输入前原生选择器展示实际角色默认、切换 Preset 时恢复相应默认、显式选模优先及无重复模型提示；验证选择、保存、恢复默认、目录变化/失效不覆盖旧值，以及主会话和可继续子会话通过原生界面手动调整模型和思考等级后不改变角色默认偏好；摘要仅选择官方支持的 provider/model。
8. **AC-8 — 上下文成本**：比较实际模型请求中的角色工具 Schema、指引、技能目录；确认子会话首轮确定工具范围且没有运行中追加工具入口，合法技能追加使用官方增量机制、不主动重写已存在请求前缀；观察支持路由的缓存 token、prefill/TTFT（如有可靠且已授权的测试条件），区分前缀保持证据与实测命中，不承诺性能提升数值。不修改 Gateway 增量协议。
9. **AC-9 — 跨引擎维护**：以同机隔离的官方独立 DSH 与 Ellamaka 内置版为目标，分别从 Native/DSH Agent 依据两个技能识别真实安装版本、Home、Profile、资料、管理工具或 CLI。测试官方版维护流程、Ellamaka file: 安装/配置/升级排障、非默认 Home、两实例并存与目标不明时的只读行为；验证不改非目标实例。使测试 Wopal Agents 插件缺失或激活失败，Native 不依赖故障 DSH 仍能按产品支持入口诊断并修复/替换，恢复真实 DSH 新会话。配置损坏、版本不兼容、权限拒绝、产品保护及缺少离线编辑入口时如实报告，不绕过保护。独立版实际操作和离线恢复以真实验证判定，不凭文档声称通过。
10. **AC-10 — 持续维护与交付**：审查两技能与准确上游版本的差异及引用完整性，确认产品适配集中、官方流程保留、无重复旧技能。验证本体角色优化经过既有进化授权、显式安装及新会话生效。跨项目升级 SOP 协作条款必须由对应 Ellamaka 项目确认并形成可核验交付关联；检查发布门禁明确阻断缺少配套兼容制品、验证证据或公共技能同步证据的升级，且不承诺未经验证的未来版本兼容、不新增自动安装；本体交付不擅自修改宿主文件。交付后按实际结果同步本体受影响的现状 DESIGN，不提前写入未实现行为。

### Verification Boundaries

目前已通过的基础可行性验证来自锁定版真实依赖的隔离探针：NativeToolRegistry/setRoot 对合成 Agent scope 的工具可见/执行过滤、实际 MCP stdio 指定工具加载及 loader 隐藏、SkillRegistry 作用域增量隔离、Client Slot 优先级、Settings/ConfigEditor 稀疏名单保存、模拟默认值升级、显式空名单及单字段重置。官方 Settings 在已有 Home 覆盖时选择 Home；新增官方 ConfigEditor.edit 回调探针已验证在官方锁内检查目标 Home 覆盖并拒绝写入，两层文件均不变、尊重有效 Home 值、移除覆盖后正常 Web Profile 保存。仍须在实际 UI/管理入口验证完整修订冲突、复杂覆盖、overlay 及外部非协作编辑，不将基础探针描述为生产实现。

针对独立评审指出的覆盖判定细节，使用 Ellamaka 实际已安装的官方 cordis-plugin-include 和 dsh-app-boot 验证公开导出及 applyEntryPatches 索引：仅 Profile、Home 空 config、Home 显式空名单、同 ID 异模块名、Home 仅 disabled、overlay 同值 config、Home+overlay 共七组均符合上述来源判定（操作 d766bd34-8221-44ba-bf8e-7b9e7f03cac0）。本次为纯索引探针，不代替完整 ConfigEditor 锁内写入、上层重声明、复杂覆盖或回调前拒绝的 AC-6 验收。

新增实际文件系统探针已验证官方 SkillRegistry/FileSystemSkillProvider 在两个独立 scope 中直接发现各自空间 .wopal/skills、同名目录/正文/资源路径一致优先及兄弟/Host 隔离；新增 StorageDomain + JSON 后端探针已验证按 childId 持久保存、并发追加不丢更新、重建宿主后读取及删除持久化。两者验证基础机制，不是完整 Agent 或生产 Web 后端验收。

锁定版真实 Ellamaka Web 组合隔离探针已加载旧 Fae/Rook Preset，并使用官方 spawn/startActivation 的两个预留 childId 并发启动真实 Agent；串行 agent/created 回调通过实际 Agent 作用域 setRoot 安装两个独立名称过滤器。模拟 LLM 捕获的两个首轮请求工具名单分别仅为 read、glob，两次执行均 completed，未调用真实模型。该探针使用 standard 父角色、关闭 PTC、内存授权表，证明创建接入点及首轮工具隔离，不证明完整 Wopal Preset、持久恢复、技能/MCP 授权或所有执行路径。原 Wopal Preset 在关闭 PTC 的诊断环境中因 workflow-ptc/tool-ralph 依赖缺失而不能加载；不据此认定正常 PTC 环境不兼容。

进一步使用实际 Web 组合的官方 StorageDomain/json 后端保存独立 Fae 授权，结束首轮并释放 Agent，关闭及重新打开领域后使用官方 subagents.sendMessage 冷恢复同一 childId。agent/created 回调分别以 startup、resume 来源应用保存的 read 名单，两次模拟模型请求均只有 read；另一个未持久授权的 Rook 在创建回调中拒绝，未发布可运行 Agent、未发出模型请求（探针操作 78eb39e8-951a-461d-ad10-cd243d2c3e4c）。证明实际创建/冷恢复接入点与 Web 持久领域结合可行；仍不等同于宿主进程重启、完整技能/MCP 授权、授权写入失败或所有执行通道验收。

进一步在真实 Web 组合中验证最小角色 Preset、独立 skills 服务组及官方 tool-skill：两个实际 Agent 分别从 alpha/beta 空间 cwd 读取技能；允许技能返回正确正文，未授权技能返回 SKILL_NOT_FOUND；追加仅更新指定 Agent 的目录及正文可见性，兄弟会话不变。原生根工具过滤及公开 system-prompt/assemble 共享 guidance 过滤同时生效，未授权本地工具返回 UNKNOWN_TOOL。通过官方模型选择投影、agent/inbox/claimed 与 agent.model.select 捕获首次模型请求：Wopal 默认、显式选择、空白 Wopal 切出、空白其他角色切入的路由依次为 role-default、explicit、host-default、role-default（探针操作 5663cee5-e538-45a4-b89e-3d382970c30c）。均为模拟 LLM、隔离 Profile，不证明完整生产插件、真实 UI 或所有调用路径。

实验组合探针使用锁定版实际 Web、官方 Preset 注册表及官方 workflow-ptc/tool-ralph/tool-workflow，以不执行程序的 PtcRuntime 测试替身提供依赖。默认关闭、仅 Ralph、同时开启、仅 Workflow、再次关闭五组工具枚举与预期一致，持有旧代际的 scope 保留原组合；旧 Wopal 显示 run_code、旧 Fae/Rook 显示原生工具（操作 d387123c-390a-4962-843c-81bec31fe7c7）。实际 Node PTC 初始化探针被外层 macOS 沙箱拒绝嵌套 sandbox-exec（ca84d355-2e71-42df-b947-dcdbb66702a7），并非已证实的 DSH 不兼容；不将组合探针视为真实 PTC 执行、工作流行为或 HMR 验收。

压缩路由依据锁定版官方 compaction-basic 配置、摘要路由实现及 compaction-loop-repro 等测试确认：完整显式摘要路由优先，未指定时沿用官方最近回答/请求/AgentOptions 顺序；配置按官方非 volatile 组合重组。本提案保留官方算法，实际请求测试列入 AC-7。维护入口已核对 Ellamaka dsh-cli/dsh-official 产品实现及锁定版真实官方 CLI help（隔离 DSH_HOME、托管 Node 24.22.3，操作 9c59166c-5eb3-4fc4-bccc-cedc2416fb87），确认 profile 插件管理、配置查询及官方独立启动入口，未安装、卸载或破坏真实目标；不据此宣称跨引擎恢复已完成。

定稿的关键机制已有公开接口依据及上述基础可行性证据，未发现必须修改 DSH 或 Ellamaka 宿主的前提。真实 PTC 沙箱、完整角色插件的所有执行通道与模型路由、完整持久重启、实际 UI/管理入口、实际 Web HMR、两类目标安装与跨引擎恢复、完整包升级及缓存性能均保留为实施验收，不以探针代替 AC。若独立评审或实施发现官方公开机制不能满足关键契约，或需增加 DSH fork、Ellamaka 宿主接口、额外权限、改变用户可见行为或跨仓改动，停止受影响部分并提交用户决策，不以隐式变更设计继续实施。

证据可追溯性边界：上述操作 ID 是作者探针的执行标识，不是可长期依赖的归档证据；历史冷恢复操作的 MCP 记录当前不可取回。工具/技能/模型组合与实验开关组合的临时探针源码仍在空间 .wopal-space/.tmp 下（分别为 wopal-review-contract.RUJi4dpS/probe.ts、wopal-review-composition.PocBfXve/probe.ts），未形成完整可独立重放的归档环境及原始日志。独立评审可核查公开接口与现存源码，不必采信未独立复验的作者结论；正式 AC-2/AC-3 必须在允许真实 DSH 沙箱初始化的隔离测试环境中执行 PTC，而非以关闭沙箱或模拟运行时结果替代。

## Review and Verification

- **Verdict**: PASS
- **Scope**: partial — 沿用上一轮（`e27f1c7d`）独立实现评审通过结论，本轮仅复审 `e27f1c7d50786d13b1973e97a4873a6da68fa375..96aee201581f4cb139d387e72e7722c5700870cc` 增量变更及其直接关联影响；其余未测端到端项见下方剩余风险。
- **Date**: 2026-12-30
- **Findings**: 0 Blocker / 0 Warning
- **Candidate**: 全量 `30fbfe473db9aaf326e4497b68c7cdd14820e99c..96aee201581f4cb139d387e72e7722c5700870cc`；本轮增量 `e27f1c7d50786d13b1973e97a4873a6da68fa375..96aee201581f4cb139d387e72e7722c5700870cc`（11 commits / 38 files）；分支 `ontology/wopal-workspace/dsh-wopal-agents`，目标 `space/wopal-workspace`，Flow Graph 节点 `9e31d056-e3ad-4152-b583-726cc3bc90e7`。
- **Review scope**: 复核设置页可搜索模型/能力选择器改造、`remote.models` 命名空间注入、空白 Wopal 主会话原生模型目录展示（`modelDirectories` 绑定与释放）、实时 Adapter 路由校验（移除 Host 静态目录缓存，改为委派前 `llm.resolveCallConfig` 与首轮认领交由官方 `llm.prepareCall` 拒绝无效路由）、按需 MCP 目录只读暴露、发布与旧制品备份契约文档（DESIGN/AGENTS/双技能）同步，以及对应回归测试与发布制品。

### Review Dimensions

| Dimension | Actual checks | Result |
| --- | --- | --- |
| Code correctness | `WopalAgentsSection` / `settings-options` 交互与单字段保存保护、`model-default-view` 对照锁定版 `0.3.0-rc.1` `ModelDirectory.syncInputs()` 语义、`model-routing` 实时 Adapter 预检与首轮认领行为、`capability-registry` 按需 MCP 只读暴露、`remote.models` 与 `modelDirectories` 注入边界 | Passed（增量复审范围） |
| Code quality | 已废弃缓存/提示辅助函数清理（无残留死代码或孤儿依赖）、`package.json` 版本升至 `1.0.2` 与锁定 peer 约束、`lib/` 产物同步、54 项自动化测试断言有效性 | Passed（增量复审范围） |
| Delivery quality | 候选提交/分支/Flow Graph 状态一致性、DESIGN / `AGENTS.md` / `AGENTS.zh-CN.md` / `dsh-doc` & `dsh-upgrade-plugin` 中英文同步、提案/规则/文档集/打包门禁 | Passed（部分端到端项仍为剩余风险） |

### Verification Results

**本轮独立执行**

- 核对工作树干净、分支 `ontology/wopal-workspace/dsh-wopal-agents`、HEAD 为 `96aee201581f4cb139d387e72e7722c5700870cc`，增量 `e27f1c7d..96aee201` 为 11 commits / 38 files，未触碰宿主、Native 引擎或真实用户 Profile；Flow Graph 节点 `9e31d056-e3ad-4152-b583-726cc3bc90e7` 处于 `validating` 且 `reviewCommit` 一致、`reviewResult` 为 `null`；`git diff --check` 通过。
- `fnm exec --using=24 npm test && npm run typecheck && npm run check:lib && npm pack --dry-run --json`：8 个测试文件 / 54 项测试全部通过（含新增 `model-default-view.spec.ts`、实时 `LlmRuntime` 路由/思考等级/拒绝回归及真实 Cordis `Service` 命名空间注入回归）；Host/Client 类型检查通过；`lib/` 与源码构建完全一致；打包产物确认 `@wopal/dsh-wopal-agents@1.0.2` 共 47 个文件（79,023 bytes），无多余文件。
- 独立对照锁定官方 tag `dsh-v0.3.0-rc.1`（`labs/ref-repos/deepseek-harness`）核实 `ui-model-selection` 的 `ModelDirectory.syncInputs()` 与 `ModelDirectoryResolver`，确认 `model-default-view.ts` 的 `current`、`routable`、`retainedEffort` 及释放恢复逻辑一致，不调用自动选模 RPC、不写全局默认。
- 机械门禁：`verify-proposals.py`（6 files，PASS）、`verify-agents.py` 对 `dsh-wopal-agents/AGENTS.md` 与 `dsh-web-fetch-http-fakeip/AGENTS.md` 均 PASS、`verify-docset.py --check-sync` 确认代码与 DESIGN 同步通过且本次变更文档无断链。

**复用已有验证证据（内容与环境仍有效）**

- 隔离验证目录 `.wopal-space/.tmp/wopal-agents-verify.6PGIxime` 下的实境验证记录：真实 PTC 执行与沙箱隔离、真实会话 Wopal/Fae/Rook 默认与显式模型选择、手动上下文压缩模型、独立 DSH Web 真实浏览器自动化（预设切换、配置保存与恢复、实验开关、在线卸载重装及用户配置保留）。

### Remaining Risks and Other Notes

- **未完成全面端到端验证项**（非本轮代码缺陷，须在验收/后续维护中知悉）：
  1. 自动上下文压缩已由 Owner 确认跳过；
  2. 高级实验工作流（`tool-ralph` / `tool-workflow`）的实际任务执行未做端到端实测；
  3. 真实外部 MCP 服务异常断连后的恢复路径未做端到端实测；
  4. 真实跨版本 DSH 升级流程未做端到端演练（Ellamaka 宿主热加载及 pnpm 环境问题已由其他 Agent 单独跟进，不纳入本轮整改）。
- **轻量观察（非缺陷）**：`model-default-view.ts` 在初始 `/api/wopal-agents/config` 请求尚在途或首次请求失败时，`WopalModelDefaultController` 状态保持 `undefined`，界面会暂不回显全局默认模型以免闪现错误默认，待刷新成功后恢复；符合不误导默认路由的意图。
- 本轮评审仅回写本提案最新评审结论，未修改实现代码、测试或 Flow Graph，未执行 Git 提交、合并或代替 Owner 验收。

## References

- [DeepSeek Harness 官方源码参考仓](../../../../../labs/ref-repos/deepseek-harness)：锁定 tag dsh-v0.3.0-rc.1 的 Cordis 工具/技能/Agent/Preset、MCP、Settings、ConfigEditor、PluginManager、HMR 文档与实现，以及官方 dsh-doc 和 dsh-upgrade-plugin 技能。
