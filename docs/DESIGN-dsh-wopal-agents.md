# DESIGN — DSH Wopal Agents Plugin

> **Status**: Active
> **Updated**: 2026-12-30
> **Parent**: `./DESIGN.md`（ontology overall design: Module Architecture section）
> **Parent Architecture**: `../../docs/products/wopal-space/DESIGN.md`
> **Parent Product**: `../../docs/products/wopal-space/PRD.md`

---

## Overview and Scope

`@wopal/dsh-wopal-agents` 是本体交付给 Ellamaka 内置 DSH `0.3.0-rc.1` 运行时的多角色插件包，统一承载 `wopal`、`fae`、`rook` 三个角色的定义与装配、按任务会话授权隔离、空间技能直接发现、受保护的用户偏好配置、模型路由与预设界面接管。

插件的角色与维护能力分离、配置和分发决策见[已交付提案](./proposals/implemented/architecture/2026-12-17-dsh-wopal-agents.md)。

插件遵循宿主分层边界：不持有 DSH 运行时闭包、不修改 Ellamaka 宿主源码、不自建插件管理服务或第二套工作流引擎，也不在本体仓库打包跨引擎公共维护技能（`skills/dsh-doc/` 与 `skills/dsh-upgrade-plugin/` 由本体 `skills` 类目独立分发）。

## Package Structure and Distribution

插件源码位于 `dsh/plugins/dsh-wopal-agents/`，包名 `@wopal/dsh-wopal-agents`，与本体 `dsh/plugins/<dsh-xxx>/` 正式包命名规则一致。关键资产与分发契约如下：

- **构建与导出**：`dsh/plugins/dsh-wopal-agents/src/{shared,host,client}` 经 `dsh/plugins/dsh-wopal-agents/scripts/build.mjs` 编译为提交在 Git 中的 `lib/{shared,host,client}`；对外导出 `.`（Host 主入口）、`./space-skills`、`./orchestrator-tools`、`./ptc-registry`（角色的程序化工具调用装配）、`./client`、`./locale/*.json`、`./icon` 与 `./package.json`。
- **兼容与依赖锁**：`engines.dsh` 与 `@deepseek-ai/dsh*` `peerDependencies` 精确锁定目标版本 `0.3.0-rc.1`（`engines.dsh` 启用预发布 semver 校验，范围声明 `^0.3.0` 会拒绝 `0.3.0-rc.1`）。`@deepseek-ai/*` 仅声明在 `peerDependencies`，唯一运行时第三方依赖为 `yaml`。
- **Bundle patch 与品牌覆盖**：`cordis.patch.yml` 插入稳定配置条目 `wopal-agents`，停用 `harness-dev-context` 与官方 `ui-agent-preset` 行。Host 插件挂载时通过 `systemPrompt.section()` 动态覆盖 `harness:identity`，卸载时释放该覆盖，保持 `systemPrompt` 服务和现有会话运行。本插件负责该 Profile 的预设界面入口。
- **动态预设注册**：`wopal/`、`fae/`、`rook/` 下的 `preset.patch.yml` 由 Host 插件动态读取并通过 `ctx.agentPresets.register()` 注册新代际，不列入 `package.json` 的 `dsh.bundle.patch` 以免重复注册。
- **快照安装**：遵循[统一分发及更新契约](./DESIGN-distribution.md#dsh-bundles-and-profile-boundary)。本地安装包统一保存在 `$WOPAL_HOME/dsh/plugins/`，按完整包名/独立 SemVer 版本存放，发布新内容必须升版，官方管理器从该处进行 `file:` 安装；兼容更新实际生效并核验用户资产后按统一分发契约自动将无引用旧制品移至 Wopal Home 插件备份目录，报告路径及大小并询问是否删除；未经用户明确同意不删除备份；安装后的依赖声明、锁文件及实际解析均不依赖开发 checkout，移除源码目录不要求重新安装。插件包与角色配置身份独立于开发 checkout；安装或重装必须保留用户的稀疏覆盖、会话和 `wopal_agent_grants`；不得以删除这些数据代替恢复。通过官方管理器返回的保存状态、`application`、`warnings` 和 `restartReason`（如有）区分已安装、已激活、失败和需重启，并以实际新会话及历史会话恢复验证生效。
- **用户资产边界**：插件包只持有代码、默认值和静态资源。首次安装没有用户覆盖时使用默认值；兼容性更新只替换程序和默认值，未覆盖字段继承新版默认，已覆盖字段（含空列表）原样保留。用户配置、会话、凭据及授权持久记录归用户所有，不是插件可重建的制品，卸载、重装和更新均不得清空、重置或覆盖。更新前后核对配置身份、实际覆盖值和已有授权；不通过重新授予权限或重建会话伪造恢复成功。
- **破坏性变更处理**：插件升级若不兼容已有用户数据，开发交付须提供精确来源/目标插件及 DSH 版本、受影响字段或存储、转换规则、备份、验证和失败恢复说明。随 DSH 升级时并入产品唯一迁移指南；仅插件升级时由本体交付说明，复用 [Ellamaka 升级 SOP](../../projects/ellamaka/docs/references/dsh-upgrade-sop.md) 的人工迁移纪律。Agent 先只读核对、说明影响，经用户单独确认后停止相关使用者并备份实际将改动的数据，按受支持入口迁移、核验或恢复；未知值、冲突或缺少安全入口时停止，不猜测转换。仅插件变更不自行提升 DSH Home 代际；产品代际仍由原有 SOP 决定。不新增自动迁移服务、状态机或制品管理服务；仅保留官方安装所需的稳定本地包来源。
- **配套版本维护**：本包的 DSH 兼容声明仅覆盖已验证版本，精确锁定不表示对未来版本自动兼容。Ellamaka 内置 DSH 变更时，本体维护者按目标版本公开 API、配置 Schema、官方升级指南及实际依赖适配 Host/Client、角色装配、授权存储恢复和公共维护技能，产出独立的兼容制品及证据；不能以放宽版本范围替代测试。产品侧升级交付遵循 [Ellamaka 升级 SOP](../../projects/ellamaka/docs/references/dsh-upgrade-sop.md)，插件保持独立安装，真实用户 Profile 更新仍需用户授权。

## Role Assembly and Delegation Boundaries

| 角色 ID | 定位 | 工具呈现 | 委派与控制边界 |
| --- | --- | --- | --- |
| `wopal` | 唯一主会话编排角色 | `tool-registry-ptc`（PTC） | 可动态发现已激活工具/MCP；仅提供 `subagent_fae`、`subagent_rook`、官方 `subagent_fork` 及专属管理工具 `wopal_agents` |
| `fae` | 受限执行子角色 | 原生工具 | 禁止委派、fork、控制、配置、插件管理、`run_code`、`wait_agent`、`interrupt_agent` 与实验工具 |
| `rook` | 受限独立审查子角色 | 原生工具 | 同上；可写自己的审查记录，不代实施者修改成果 |

通用无角色 `subagent` 以及外部 Harness 委派入口 `subagent_codex`、`subagent_claude_code` 均不注册。官方 `subagent_fork` 保持默认继承模型、一次性已完成历史快照与独立作用域语义；标准委派沿用官方 `maxDepth` 与 `maxActiveSubagents` 设置。

### Default Tool and Skill Baselines

默认基线由 `src/shared/contract.ts` 定义（Shell 工具按平台选取 `bash` 或 `pwsh`）：

| 角色 | 默认工具 | 默认技能 |
| --- | --- | --- |
| `fae` | `read`、`write`、`edit`、`glob`、`grep`、`read_image`、`<shell>`、`job_list`、`job_output`、`job_kill`、`skill`、`todo_write`、`list_agents`、`send_message`、`apply_patch` | `df-implement`、`skill-creator`、`space-master`、`dev-flow`、`dev-doc-master` |
| `rook` | `read`、`write`、`edit`、`glob`、`grep`、`read_image`、`<shell>`、`job_list`、`job_output`、`job_kill`、`skill`、`todo_write`、`list_agents`、`send_message`（`apply_patch` 按任务授权） | `df-proposal-review`、`df-implement-review`、`ontology-evolution`、`space-master`、`dev-flow`、`dev-doc-master` |

默认技能是允许范围而非启动依赖：空间缺失某技能时自然不进入目录，不告警、不阻断启动。

### Experimental Workflow Toggles

`ralphEnabled`（`tool-ralph`）与 `workflowEnabled`（`tool-workflow`）默认均为 `false`。两者均关闭时不向 `wopal` 预设挂载 `workflow-ptc`；任一开启时按官方依赖装配对应工具与 `workflow-ptc`，并通过重建 `wopal` 预设代际生效。实验开关永不向 `fae`/`rook` 授权。界面在开关旁显示风险提示：`实验功能：可能创建 Wopal 子会话，不遵循 Fae/Rook 角色装配及普通委派深度限制`。

## Scoped Tool Isolation and Space Skills

- **工具隔离**：受限子角色在 `agent/created` 同步阶段通过 Agent 局部 `FilteredToolRegistry` + `setRoot` 统一约束 `get`、`getAll`、模型 Schema 与实际执行，并叠加 `tools.guard` 与公开 `system-prompt/assemble` 指引过滤。当 `scopeOf(agentCtx)` 缺失时采取 fail-closed 策略拒绝未授权调用。
- **禁授与作用域发现**：精确工具名单拒绝通配符与 `FORBIDDEN_RESTRICTED_TOOLS`（委派、管理、插件管理、控制配置、MCP loader、`run_code` 等）；显式任务工具按目标角色作用域内实际注册的精确名称校验，或匹配活跃按需 MCP 服务器目录中正向计算得到的公开工具名；允许用户已安装插件合法覆盖内置工具以及第三方非 MCP 工具按精确名授权；不可用或禁授工具在启动子会话前拒绝委派，不悄悄少装或替换。
- **按需 MCP 目录与正向命名**：按需 MCP 工具目录（`src/host/mcp-catalog.ts`）读取服务器 loader 自身公开的 `guidance.text` 目录（必要时辅以 `mcpManager.probeFromClient` 限时探测），用官方 `publicToolName` 正向计算每个原始名的公开名建立映射，绝不从公开名反推原始名。可选基线工具若已从服务器目录消失则不加入本次预加载清单（保留在冻结允许名单中并在管理查询中标为不可用），不阻断无关委派；显式任务请求该缺失工具则明确拒绝。
- **空间技能与官方技能发现**：`./space-skills` 在各角色隔离的 `skills` 服务组（`group: true` + `isolate: { skills: true }`）内按会话 `cwd` 识别所属空间根并直接读取 `.wopal/skills/`，不依赖 `.dsh/skills` 软链接。受限角色（`fae`/`rook`）同时在隔离注册表内挂载经授权过滤的官方 `FileSystemSkillProvider`，保留空间外及官方来源发现能力与官方优先级，空间同名技能优先，插件私有来源不被外部同名覆盖。
- **运行中只增不减**：`SkillProvider` 在 `ctx.skills.registerProvider(control => provider)` 注册时保存 `control.invalidate` 回调；向受限子会话追加技能并持久化成功后触发该回调刷新发现缓存，不影响兄弟会话，释放后不再调用旧回调。

## Session Grants Persistence and Recovery

授权记录保存在官方 `StorageDomain` 的 `wopal_agent_grants` 领域（schema version 1，Web 默认 JSON 后端），以 `childId` 唯一寻址：

| 字段 | 含义 |
| --- | --- |
| `role` / `parentId` / `rootId` / `spaceRoot` | 会话身份、父根谱系与创建时核实的空间根（无空间为空） |
| `tools` | 首轮前冻结的精确工具名单 |
| `onDemandMcp` | 可选，首轮前核准的按需 MCP 工具加载清单（`serverName`、`loaderName`、`rawToolName`、`publicName`），用于冷恢复与重启前重建 |
| `baseSkills` / `initialSkills` / `additionalSkills` | 创建基线、创建时追加与运行中累计追加的技能集合 |
| `state` | `preparing`、`active` 或 `failed` |

创建流程先写入 `preparing` 记录，再调用官方 `startActivation({ childId, agentPreset, ... })`；串行 `agent/created` 校验身份、角色与空间，按需准备获批的 MCP 工具并核实目标公开名已实际注册在 Agent 作用域内，再完成作用域装配、写入 `active` 后才放行首轮请求。冷恢复与重启后恢复只接受匹配的 `active` 记录，在冻结执行边界前按已持久化的 `onDemandMcp` 清单重新准备并可调用核实（不开放 loader、不新增未授权工具），遗留的 `preparing`/`failed` 或缺失记录拒绝自动授权。Agent 释放、轮次结束与压缩永不删除授权记录。

Wopal 专属管理工具 `wopal_agents` 共享宿主管理实现，提供 `list_capabilities`、`get_config`、`set_config`、`reset_config` 与 `append_skills` 操作；`append_skills` 按官方子 Agent 树校验目标为当前 Wopal 可核验后代中的 `fae`/`rook`，去重幂等合并，失败不发布变化。

## Protected Configuration and Model Routing

稳定顶层配置条目 ID 为 `wopal-agents`，用户长期偏好以稀疏单字段形式写入 Web Profile 的 `cordis.patch.yml`，包含 10 个字段：`faeTools`、`rookTools`、`faeSkills`、`rookSkills`（完整字段级替换，支持显式 `[]` 与单字段重置）、`wopalModel`、`faeModel`、`rookModel`、`compactionModel`、`ralphEnabled`、`workflowEnabled`。

- **受保护写入与覆盖诊断**：UI（`/api/wopal-agents/{config,config/set,config/reset,capabilities}`）与 `wopal_agents` 共用受保护的 `ctx.configEditor.edit(...)` 入口。在锁内通过 `@deepseek-ai/dsh-app-boot`（`loadProfileDirectory`、`loadOptionalPatches`、`readProfilePatches`）与 `@deepseek-ai/cordis-plugin-include`（`applyEntryPatches`）计算官方索引，识别 `ok`、`home-overridden`、`overlay-overridden`、`home-and-overlay-overridden` 与 `configuration-unavailable`。非 `ok` 状态拒绝保存与重置并保持各层文件字节不变；同时校验修订冲突与 `fiber.uid` 一致性。
- **热更新与代际重组**：volatile 字段通过 `loader/volatile-update` 串行重组；影响预设组合的开关或非 volatile 压缩配置变化通过重建预设代际生效，不强制重建既有会话。
- **模型路由**：
  - Wopal 新主会话：在 `agent/inbox/claimed` 读取官方 `modelSelection` 会话投影。实际 Preset 为 `wopal` 且不存在待用或已用模型时，才通过 `agent.model.select()` 写入完整 `wopalModel`（含思考等级），由 DSH 官方 `llm.prepareCall` 在实际请求准备时解析实时 Adapter、校验模型与思考等级。插件不维护 Host 模型目录缓存，也不在无法阻断请求的通知中校验并抛出模型不可用错误。无效路由由官方请求机制明确拒绝，不静默回退。保留用户的首次显式选择、已用模型及 fork 继承，不写入官方全局默认。
  - `fae`/`rook` 委派：委派显式模型 > 角色专属默认模型 > 官方 `subagentModelSelection.defaultRoute()` > 委派者当前有效模型，遵守官方 `subagentModelSelection` 授权校验（未启用或服务缺失时显式任务模型只允许委派者当前 provider/model），启动前异步调用官方 `llm.resolveCallConfig` 校验选定的实时路由与思考等级，失败或取消时不创建子会话授权或启动子会话；不持久化 Adapter 自动补齐的默认值。
  - 压缩：`compactionModel` 映射至官方 `compaction-basic` 的 `summarizationProvider`/`summarizationModel` 成对字段（未配置保持官方空值）。 锁定版压缩接口没有独立思考等级；不保存或展示不可生效的摘要思考等级。

## Client UI Takeover and Restoration

因 DSH `0.3.0-rc.1` 的 `ui-settings-general` 构建设置侧栏时直接读取未按 `id` 去重的 `ctx.slots.entries('settings.section')`，本插件在 `cordis.patch.yml` 中停用官方 `ui-agent-preset`，并通过同一组公开 Client Slot 接管全部预设界面入口并新增设置页：

| Slot | ID | 职责 |
| --- | --- | --- |
| `conversation.hero.agentPreset` | 默认 | 新主会话预设选择（过滤 `fae`/`rook`） |
| `conversation.input.left` | `agent-preset` | 尚可切换会话的预设选择（过滤 `fae`/`rook`，遵守会话锁定） |
| `conversation.session.header.actions` | `agent-preset` | 只读会话头标签（保留历史 `fae`/`rook` 与子会话身份） |
| `settings.section` | `agent-presets` | 默认预设管理（过滤 `fae`/`rook`，保留官方/第三方 Preset、Coding Tools 偏好与 `创建插件`） |
| `plugins.add.actions` | `create-plugin` | Creator 入口（启动 `cordis` 预设草稿） |
| `settings.section` / `settings.section.icon` | `wopal-agents` | 10 字段稀疏配置、覆盖诊断、三角色就绪状态与实验开关提示 |

设置页面按模型、角色能力、高级实验及诊断分组，后两组默认折叠。模型选择通过官方 `remote.models.catalog()` 读取实时模型目录，优先显示 Ellamaka 内置 Wopal Gateway Adapter（provider `wopal`）提供的模型，同时保留其他已注册提供方；根据官方模型/凭据更新事件重新加载，不直连 Gateway、不保存第二份目录。Wopal/Fae/Rook 的模型选择和模型支持的思考等级组成同一字段，切换模型时仅保留同一路由仍有效的等级，否则采用该模型声明的默认等级或省略。目录暂不可用或模型被移除时保留已保存的选择，不自动改写；配置页面不替代 DSH 的会话模型选择器，用户仍可为主会话与可继续的本地子会话手动切换模型及思考等级，作用于下一次请求，不改角色默认偏好。

空白 Wopal 主会话未显式选模时，输入框原生模型选择器和 `/model` 通过同一官方 `modelDirectories` 会话目录展示实际配置的 Wopal 默认模型和思考等级；预设入口不重复显示模型。切换其他 Preset 或取消角色默认时恢复官方默认展示，显式选择和已有会话优先使用官方会话投影。客户端只调整未选模草稿的目录展示，保持官方选择和加载机制，不调用选模 RPC 自动写入全局默认；真实路由仍由首轮输入认领钩子确定。角色默认暂不可用时不显示另一模型冒充有效路由。绑定随会话与服务生命周期释放，停用插件恢复官方目录。

工具/技能选择器通过现有 `/capabilities` 获取当前主会话 `cwd` 对应空间和角色的候选项，复用按需 MCP loader 已发布的目录，不提前加载工具。未找到当前会话空间时明确提示，已配置但暂不可用的名称仍显示且允许移除；禁授项不可新增。可搜索多选与模型选择按用户操作自动单字段保存，支持单字段恢复默认；保存期间串行化交互，配置读取、修订冲突或写入失败时保留已知值并要求刷新，模型目录故障不阻断其他配置。技术字段、修订和覆盖来源收在诊断区域，阻断性错误直接可见。

客户端通过 `configForms.developerTools.enabled`（带 `this` 绑定回退）读取 Coding Tools 偏好，并按 `{ ok, value: { presets } }` 解包 `remote.agentPresets.list()`、透传 `expectedRevision` 调用 `remote.settings.update()`。停用或卸载本插件后，官方 `ui-agent-preset` 入口自动恢复。

## Business Rules and Failure Boundaries

生效规则：

1. **包版本精确锁定**：`engines.dsh` 与 `@deepseek-ai/dsh*` peer 须与 Ellamaka 支持的 DSH 目标版本（`0.3.0-rc.1`）一致，`lib/` 须随 `src/` 同步提交。
2. **单一真相源注册**：角色 `preset.patch.yml` 仅由 Host 动态注册，禁止同时放入 `dsh.bundle.patch`。
3. **授权首轮冻结与 fail-closed**：受限子角色工具集合首轮前冻结且运行中不可扩大；作用域或授权记录不可验证时拒绝执行。
4. **受保护配置写入**：所有偏好修改与重置须经受保护的 `configEditor.edit` 锁内来源校验，禁止手写 YAML 或绕过 Home/overlay 覆盖保护。
5. **授权记录持久保留**：Agent 释放、轮次结束与压缩不删除 `wopal_agent_grants` 记录。

失败与恢复：

| 失败 | 表现 | 恢复 |
| --- | --- | --- |
| Home 或 overlay 覆盖 `wopal-agents` | 诊断返回对应覆盖状态，HTTP 返回 `409` 且拒绝写入 | 按诊断来源检查并移除高层覆盖后重试保存或重置 |
| 修订冲突或 `fiber.uid` 变更 | 编辑在锁内抛错，各层文件不变 | 重新加载最新配置后重试 |
| 显式工具/技能或模型不可用 | 委派在子会话启动前拒绝并返回原因 | 修正请求名称、提供方或模型路由后重新委派 |
| 遗留 `preparing`/`failed` 或缺失授权记录 | 拒绝自动授权与首轮执行 | 不复用失败 ID；重新发起合法委派 |
| 插件缺失或加载失败 | Web Profile 不挂载 `wopal-agents` | 使用 Native 引擎与产品 CLI 诊断、卸载或重装有效 `file:` 快照 |

已知边界：

- 仅覆盖可信已安装工具的调用范围隔离，不替代 OS 沙箱。
- 实测多轮免费模型提示词缓存命中率与 prefill/TTFT 不属于本模块静态保证，需在具备已授权测试路由时实测记录。
- Ellamaka 项目拥有 DSH 升级发布检查，插件兼容制品及验证证据由本体提供；官方独立版及其他第三方插件不因此获得未验证的兼容承诺。
