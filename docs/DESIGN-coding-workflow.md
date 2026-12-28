# DESIGN — Coding Workflow

> **Status**: Active
> **Updated**: 2026-12-28
> **Parent**: `./DESIGN.md`（ontology overall design: Module Architecture section）
> **Parent Architecture**: `../../docs/products/wopal-space/DESIGN.md`
> **Parent Product**: `../../docs/products/wopal-space/PRD.md`

---

## Overview and Scope

本模块描述 coding 空间里"一项业务变更从决定到落地"的工作流能力现状：谁写决定、谁审决定、谁实施、谁验收，以及各环节的产物放在哪里、由哪个脚本把关。

已落地的能力分四层：

- **文档底座** `dev-doc-master`：产品 PRD、产品 DESIGN、项目/模块现状 DESIGN 的写作与确定性校验，是正文表达标准的**唯一**来源。
- **决定记录** `df-proposal`：业务/项目 Proposal 的设计分析、分轮讨论、确定目标规格、批准记录、验收前授权调整维护、生命周期迁移、已实施决策的再变更分流，配套确定性校验器 `verify-proposals.py` 与薄命令 `/cupdate-proposal`（[统一 Proposal 与本体进化流程](./proposals/implemented/process/2026-12-01-unify-proposal-flow.md)）。
- **统一开发入口** `dev-flow`：主 Agent 唯一的开发流程入口，按真实授权来源分流 Direct、Issue 与 Plan；拥有公共交付 SOP、Project-owned Issue 与 Plan 组织指南，以及只读 Plan 文档校验器 `verify-plan.py` 和统一交付检查器 `verify-flow.py`（[统一开发工作流](./proposals/implemented/architecture/2026-12-01-refactor-dev-flow.md)）。
- **实施前评审** `df-proposal-review`：对 Plan、本体进化提案、业务 Proposal、设计文档的独立评审，三种模式分流。

实施与实施后评审两个流程技能的**现状契约**（授权输入、隔离工作树入口、交付门禁、对抗式评审范围）也由本模块描述，并消费 `dev-flow` 的交付节点与进度契约：

- **实施** `df-implement`：四类授权来源统一输入，普通项目和本体按各自的隔离入口实施。是否独立评审按交付路径区分：获批 Proposal 或获明确实施授权的普通项目 Issue（Direct 或 Plan）均须独立实施评审和验证。无 Proposal 或 Issue 来源、既定设计内获明确授权的小修不强制评审；实施出口跑适用的机械门禁和受影响的验证，报告携带 `DESIGN Sync` 证据块。
- **实施后评审** `df-implement-review`：提供实施评审和全仓审计两种模式，独立检查代码正确性、代码规范性和交付质量。

`Owned Here`：以上技能的流程契约、目录契约、校验规则与相互路由边界，以及 `dev-flow` 的授权分流、Plan 文档格式、Issue 归属和 Flow Graph 交付事实契约；`dev-flow` 没有 Plan 生命周期状态机，`df-implement` / `df-implement-review` 不含自有状态机，本模块只约束其输入输出契约与路由位置。

不在此模块（各自在别处拥有）：

- 本体专业操作（`ontology-evolution`）——本模块只定义它在流程里的位置与交接口，不复制其内部规则。
- `AGENTS.md` / `README.md` 治理（`space-master`）。

`Source Carrier`：`skills/dev-doc-master/`、`skills/df-proposal/`、`skills/df-proposal-review/`、`skills/df-implement/`、`skills/df-implement-review/`、`skills/dev-flow/`、`commands/cupdate-proposal.md`、`rules/coding-workflow.md`、`assembly/archetypes/coding.yaml`。

## Usage and Interface Contracts

### Skill Entry Points

| 技能 | 何时加载 | 命令入口 | 配套脚本 |
|---|---|---|---|
| `dev-doc-master` | 编写、更新、按模块拆分或校验 PRD、产品 DESIGN、项目/模块现状 DESIGN 及领域术语表 GLOSSARY | `/cupdate-prd`、`/cupdate-design` | `skills/dev-doc-master/scripts/verify-docset.py` |
| `df-proposal` | 分析讨论设计、编写确定的目标规格、判断是否需要 Proposal、记录批准与 `Delivery`、迁移或归档已交付决策 | `/cupdate-proposal` | `skills/df-proposal/scripts/verify-proposals.py` |
| `dev-flow` | 统一开发入口：按真实授权来源分流直接实施的小修、Proposal 与 Plan，组织 Plan 与 Issue，记录适用的 Flow Graph 交付事实，并运行只读文档与交付检查 | 无独立命令，由请求方直接加载 | `skills/dev-flow/scripts/verify-plan.py`、`skills/dev-flow/scripts/verify-flow.py` |
| `df-proposal-review` | 实施前独立评审 Plan、本体进化提案、业务 Proposal、设计文档 | 无独立命令，由请求方直接加载 | 复用 `verify-plan.py`、`verify-proposals.py` 与 `verify-docset.py`，自身不带脚本 |
| `df-implement` | 实施已批准 Proposal（`Delivery: direct`）、明确 Issue、既定设计内的明确用户请求或 Plan Task：实施代码、测试，维护 Proposal 并依次同步现状 DESIGN 与各层级规约 | 无独立命令，由请求方直接加载 | 复用上述校验器，自身不带脚本 |
| `df-implement-review` | 独立评审和验证指定变更或完整交付，或审计指定仓库或目录的当前质量 | 无独立命令，由请求方直接加载 | 复用上述校验器，自身不带脚本 |

Coding 和 Content 默认装配这六个技能及共用的 `rules/testing.md`，供没有项目专属验证设计时使用。装配单引用任一不存在的能力会让空间装配 fail closed，因此挂载与资产必须同批落地。

### `df-proposal-review` Review Contract

业务 Proposal 评审架构继承、设计确定性、契约完整性、决策、技术与交付可行性及可证伪验收；Plan 评审当前授权目标的实施覆盖和任务衔接，不重复审批已认可决定；文档评审区分产品前瞻规划与项目/模块现状。提案驱动 Plan 以当前 Proposal 为目标依据，未明确变更的上层设计约束继续有效，现状 DESIGN 用于核实现有事实。既定设计内的工作按授权及适用 Active DESIGN 实施。

评审先核查实质，再复用适用机械门禁。错误方案、关键目标或验收缺失、未授权的 Plan 范围、虚假证据，以及受评审现状 DESIGN 或各级规约违反权威技能 SOP、质量要求或相互不一致，判为 Blocker；非关键验证缺口、已授权调整尚未同步提案或有证据的冗余成本判为 Warning；合理技术建议为 Info。未验证事项不冒充缺陷或已通过。

开工前评审完全可选、由用户按需决定：主控可以询问是否需要评审及由谁评审，用户也可以直接批准。安排评审时由用户确认评审者，正式评审者写入自己的结论，不修订方案、不替用户审批；需要复审或换人时同样由用户确认。报告用简明的范围、结论、证据、影响和验收要求说明实际发现。

### `df-implement` Implementation Contract

实施技能不绑定 Plan 状态机，也没有自有状态机。它的现状契约：

- **授权输入**：已批准 Proposal（`Delivery: direct`，按 `## Proposal` 中的目标设计与范围）、明确 Issue、既定设计内的明确用户请求、可选 Plan Task 四选一；Issue 不能授权设计变更，本体接受既定设计内的明确请求及获批本体 Proposal，不使用 Issue；按实际持有的授权路由，不按文件名猜来源。
- **隔离入口**：普通项目的 Direct 由 `git-worktrees` 建立隔离工作树（既定设计内的明确用户请求由主控准备工作区，不登记 Flow Graph）；本体 Direct 由主控走 `dev-flow` 公共交付流程，按 [本体进化设计](./DESIGN-evolution.md#isolation-and-validation) 建立稀疏工作树，不用普通项目的 `git-worktrees`。主控已指派工作树或处于活跃 worktree 验收期就地修阻塞问题时直接复用，不另建第二棵树；非隔离须经用户明确授权。隔离分支起点即 `<delivery-base>`。
- **同交付同步**：Proposal 是获批变更的唯一目标依据，未变更的既有架构及契约继续有效，Plan 组织实施。用户在测试或验证中明确授权的调整按 `df-proposal` 优先融入当前提案。代码和测试实施验证后，调用 `dev-doc-master` 同步实际变化的项目/模块现状 DESIGN 与受影响术语表，再按 `space-master` 审查、同步和加固受影响的项目、模块、目录、文档等各级规约。纯内部改动无需制造文档变更。并行任务只改授权写集，主控协调共享成果。
- **交付出口门禁**：文档目录受 `dev-doc-master` 治理时运行 `verify-docset.py --check-sync --base <delivery-base>`（从项目工作树根目录执行，脚本路径按技能实际安装位置解析；跨多提交或独立分支必须传覆盖整次交付的基线；`--check-sync` 对所有受治理交付必开，纯内部重构以附加在 `--check-sync` 上的 `--pure-refactor "<reason>"` 免除 DESIGN 同步要求留痕待审，不能单独替代门禁）；涉及 Proposal 内容或生命周期时运行 `verify-proposals.py <proposals-root> [--link-scope <docs-dir>]...`，各级规约执行 `space-master` 的适用检查。交付不能靠修改校验器掩盖成果问题；校验器的授权变更有独立回归。
- **交付报告**：沿用 `Done` / `Touched` / `Verified` / `DESIGN Sync` / `Task Verification Commands` / `Skipped` / `Notes/deviations` 字段，必填 `DESIGN Sync` 块（Worktree / Delivery base / Gates / Docs synced / Drift report 五个子字段）；缺块或空块的报告按未完成退回。
- **边界**：实施者不 commit（受委派时）、不审批、不编辑 Plan、不勾 Task Done、不自签验收；进行中旧 Plan 保持原有合同不被追溯改写。

### `df-implement-review` Review Contract

评审技能没有自有状态机。它的现状契约：

- **实施评审**：以用户实施要求或相关 Proposal、Plan、Issue、设计规约和工程守则为依据，检查指定未提交变更、提交、PR 或完整交付。多提交交付覆盖完整基线，与交付出口 `--check-sync --base` 范围一致；检查变更的直接影响，不将无关历史技术债列为交付缺陷。
- **正式交付的实施评审和验证**：实施完成且约定技术检查已跑完，主控报告候选版本、证据和缺项，请用户确认独立评审者后交接。必做独立实施评审，评审者写回实际结论，不代实施者修改成果。Blocker 必须解决并验证，Warning 修复或由用户明确接受。全部发现处置且必要验证通过后，主控记录评审阶段通过。Issue Direct 的评审者直接返回独立报告，不虚构 Proposal、Plan 或本地评审字段；主控将实际结论及可追溯证据记入 Graph。无 Proposal 或 Issue 来源的小修不强制派审或记录该阶段。
- **全仓审计**：以指定仓库或目录的当前代码、设计规约和工程守则为依据，检查现有缺陷、规范问题及技术债，不要求存在 diff 或 Proposal，不作交付通过裁决。
- **三个维度**：代码正确性、代码规范性、交付质量。交付质量检查测试及验证证据、适用的 Proposal、DESIGN、术语表和工程守则；实施评审核实完整基线上的文档同步门禁及纯内部重构豁免。分别引用 `df-proposal`、`dev-doc-master`、`space-master` 和 `rules/testing.md` 的权威要求。
- **严重度**：按技能中的三维度定级表判断实际影响和强制要求；一个问题只报告一次，取满足的最高级别。严重缺陷、强制标准违约及虚假验证为 Blocker，非关键缺陷和有实际维护影响的问题为 Warning，非缺陷的可选优化为建议。
- **报告**：实施评审使用 PASS / REVISE / BLOCK 并以两轮收敛为目标；全仓审计按影响、收益和成本排列缺陷及优化建议，由用户决定是否实施。两种模式均报告实际检查范围、问题证据、修复与验收要求及验证限制。

### Routing Contract

`rules/coding-workflow.md` 拥有跨技能的路由边界，是技能之间的**唯一**分流权威：

- 按场景给出首选入口与明确排除项，不做能力细节的二次定义；
- 实施与评审技能（`df-implement`、`df-implement-review`）在交付出口与评审时调用两个能力底座，不复制其细则；
- 本体按是否改变设计分流，不开 Issue；本体专业操作由 `ontology-evolution` 提供，`dev-flow` 按真实授权组织直接实施或获批 Proposal 交付。

规则的中文审核版位于 `docs/LANG/zh-CN/rules/coding-workflow.md`，两份语义保持一致，`keywords` 集合逐项相同。

## Proposal Lifecycle

产品、普通项目与本体共用同一套 Proposal 规范。这是本模块的核心契约。

### Directory Layout

Proposal 根目录按归属确定：

- 产品级 `docs/products/{product}/proposals/`
- 项目级 `projects/{project}/docs/proposals/`；本体项目用 `.wopal/docs/proposals/`。项目级只授权一个项目；产品级提案协调跨项目目标与各自批准的子提案。

根目录下的相对路径为 `{lifecycle}/{class}/yyyy-mm-dd-<slug>.md`：

- `lifecycle` 是闭集 `proposed | implemented | rejected | archived`，`archived/` 下没有 `implemented` 层；
- `class` 是六类闭集 `feature | bug-fix | simplification | architecture | process | testing`；
- 文件名日期取**首次提出日**，迁移与归档都不改名。

目录本身是索引：单数 `proposal/` 目录、未知分类目录、集中式 `INDEX.md` 都被校验器拒绝。

### State Transitions

```text
proposed ──用户批准（开工前评审可选）──▶ approved ──全范围交付、用户授权收尾──▶ implemented ──用户要求归档──▶ archived
    │                         │
    └────用户否决─────────────┴──▶ rejected
```

| 状态 | 位置 | 迁移条件 |
|---|---|---|
| `proposed` | `proposed/<class>/` | 未批准的草稿或已定稿提案；实质设计未决时不可批准 |
| `approved` | `proposed/<class>/` | 用户明确批准（开工前评审可选）；文件留在原目录 |
| `implemented` | `implemented/<class>/` | 批准范围全部交付、验收和验证通过，用户明确同意收尾；改写为现在时 |
| `rejected` | `rejected/<class>/` | 用户明确放弃整项未交付 Proposal 时迁入，保留提案身份和 `Status: rejected — <一行理由>`；删除另行授权 |
| （冻结） | `archived/<class>/` | 已实施记录完成使命；`Status` 仍为 `implemented`，另加 `Archived: YYYY-MM-DD` |

不变量：

1. **不存在过程状态**。`implementing`、`verifying`、`done` 都不是 Proposal 状态；实施里程碑由 Flow Graph 记录，Plan 只组织任务。
2. **部分交付不迁移**。批准范围未全部交付时，文件留在 `proposed/`，`Status: approved` 不变。
3. **单个 Plan 完成不触发迁移**。Plan 记录批准与任务进度；单个 Task 或节点完成不改变提案状态。用户同意收尾且整项交付条件满足时才迁移。
4. **格式有效不等于授权**。校验器能确认授权字段的存在与写法，不能证明有人批准过；审批是人的动作。

### Header Fields

| 字段 | 何时必填 | 约束 |
|---|---|---|
| `Status` | 恒填 | `proposed` / `approved` / `implemented` / `rejected — <理由>`；须与所在 `lifecycle` 目录匹配 |
| `Class` | 恒填 | 六类闭集；须与所在 `class` 目录匹配 |
| `Created` | 恒填 | 首次提出日期 |
| `Review` | 可选（仅开工前评审执行时填写） | `PASS / REVISE / BLOCK — YYYY-MM-DD`，未做开工前评审省略该行；后续按用户意愿修订不覆盖已通过结论 |
| `Verification` | 新建提案与 Plan 均填写 | 实施评审与验证，初始为 `PENDING`，收尾定为 `PASS — YYYY-MM-DD`，不可跳过 |
| `Approved` | `Status: approved` | 日期 + 批准人 |
| `Delivery` | `Status: approved` | 只允许 `direct` 或 `plan` |
| `Archived` | `archived/` 必填 | `YYYY-MM-DD`，紧贴 `Status: implemented` 下一行 |

### Review and Verification Metadata

新建提案与 Plan 只写 `- **Verification**: PENDING`；开工前 `Review` 完全可选，未安排评审时省略该行，安排时由评审者写入 `PASS / REVISE / BLOCK — YYYY-MM-DD` 与 `## Review`。走 Proposal 或 Plan 的工作必做独立实施评审，`Verification` 不可跳过，由评审者写入 `PASS / REVISE / BLOCK — YYYY-MM-DD` 与 `## Review and Verification`。

评审记录跟随所属文档：Proposal 在分配实施工作区前归集成分支，分配后归实际交付 worktree 及分支；Plan 始终归空间根仓库。主控提审时指定受检版本及写回工作区、分支和路径，评审者核对后本人写回；归属不符或无法写回则报告，不写其他检出的副本。具体规则见[评审记录归属](../skills/dev-flow/references/delivery.md#review-record-location)。

每阶段只保留最新一轮评审详情，复审直接更新，不要求逐轮提交 Git。Blocker 修复并验证、Warning 修复或由用户接受且必要验证通过后，评审阶段通过。批准时删除 `## Review`（做过评审则保留 `Review: PASS — YYYY-MM-DD`）；收尾时删除 `## Review and Verification`，记录 `Verification: PASS — YYYY-MM-DD`。后续修订不降级已通过的 `Review`，是否复审或退回由用户决定。分批交付的局部详情以 `- **Scope**: partial — <覆盖范围>` 紧接 Verdict 行，整项未通过前 `Verification` 保持 `PENDING`。

### Body Skeleton

| 生命周期 | 必填章节 | 禁用章节 |
|---|---|---|
| `proposed/`（含 `approved`） | `## Problem`、`## Design Basis`、`## Proposal`、`## Acceptance criteria` | — |
| `implemented/` | `## Problem`、`## Design Basis`、`## Decision`、`## Consequences` | `## Proposal`、`## Plan`、`## Migration plan`、`## Acceptance criteria` |
| `rejected/` | `## Problem`、`## Design Basis`、`## Proposal` | — |
| `archived/` | 不校验骨架（正文冻结） | — |

Agent 主动调查并分轮讨论，逐批将用户确认的设计契约落实到有效提案草稿；范围或契约尚不足以入稿时记临时讨论决议。送审前按 `df-proposal` 核对全部适用目标规格与验收；原则不能替代接口、数据及行为契约。

`## Design Decisions` 按需记录有长期价值的最终选择及理由。风险控制写进目标契约及验收；迁入 `implemented/` 时 `## Proposal` 改为 `## Decision`，仅仍生效的剩余风险与代价写入 `## Consequences`，保留设计依据与重要决策。

### Delivery Mode

`Delivery` 由**用户**决定，Agent 不代选：

- `direct` — 不拆 Plan；本体由 `dev-flow` 公共 SOP 编排并默认使用本体隔离树，用户明确授权才直接在注册分支实施。
- `plan` — 启用 `dev-flow` 组织的 Plan/Task；普通项目与本体均可选择，本体 Plan 只允许 Proposal 来源，不使用 Issue。

主控优先建议 `direct`；仅当实施组织确需独立任务安排时建议 `plan`。项目数量、技术难度及分批验证不单独构成 Plan 的理由，用户决定交付方式。

### Project-owned Issue and Plan Format

Issue 归目标普通项目自身的 GitHub 仓库，不集中在空间根仓库，也不以 `project/*` 标签路由。查询用 `wopal space issue list/view`，创建、编辑、关闭、合并整理及经授权删除由 Agent 调用带显式 `--repo` 的原生 `gh`；身份由完整 `host/owner/repo#number` 确定，跨项目同号不混淆。本体不使用 Issue。Issue 不能授权设计变更，超出既定设计时返回 `df-proposal`。

Plan 文档由 Agent 直接编辑，CLI 只提供 `wopal space plan list/view` 只读查询。格式为 `wopal-plan/v1`：`# <title>` 后紧接顶层列表元数据 `- **Format**` / `- **Project ID**` / `- **Source**` / `- **Design Source**`，四个共享键各自最多出现一次（重复报 `PLAN_FORMAT_INVALID`，解析器不择一取值）；`Source` 只允许 `proposal:<projectId>:<name>`（`<projectId>` 必须等于本文件 `Project ID`，`<name>` 为 `yyyy-mm-dd-slug` 形式的提案文件名主干）或普通项目的 `issue:<host>/<owner>/<repo>#<number>`（`.wopal` 禁止 Issue 来源）；Task 块匹配 `### Task <id>: <title>`，ID 同 Plan 内唯一，进度由每个 Task 块内唯一一行 `- [ ] Done` / `- [x] Done` 表达。缺少 `Format` 的旧格式文件被 `plan list` 跳过、点查报 `PLAN_LEGACY_FORMAT_UNSUPPORTED`；未知 `Format` 报 `PLAN_FORMAT_UNSUPPORTED`。

新 Plan 另有 `Status: proposed / approved / done`、`Verification` 与可选 `Review` 字段，由技能内校验器检查，CLI 查询不解释它们。用户批准实施安排后才写 `approved`；交付条件满足且用户明确授权收尾后才写 `done` 并移入同项目 `done/`。Plan 不重复记录实施中或验证中的进度。

### Flow Graph Delivery Facts

Flow Graph 位于 `<space>/.wopal-space/flow-graph.json`（schema `wopal-flow-graph/v1`），是空间根仓库纳入 Git 的交付记录，锁与原子写临时文件不纳入 Git。每个节点代表一次需独立实施评审的验收和正式交付。获批项目级或本体 Direct Proposal、获批 Plan、明确授权实施的普通项目 Issue Direct 默认登记 `pending`，无需二次入队授权；用户明确延期时等待。产品级父提案只协调子提案，不登记父节点；草稿、未经实施授权的 Issue、无 Proposal 或 Issue 来源的既定设计内小修不登记。Direct 不关联 Plan。节点状态只能 `pending → implementing → validating → done`，`validating` 可退回 `implementing`；`source`、`projectId`、`workflowMode` 创建后不可变，节点 ID 不复用。`source` 规范定位串为 `proposal:<projectId>:<name>`、`issue:<host>/<owner>/<repo>#<number>` 或普通 Direct 的 `request:<opaque-ref>`；`plan` 模式禁止 `request`，本体只允许 `proposal`。Plan 模式下 `planIds` 至少一项，同一节点关联的多个 Plan 必须同属一个项目、共享同一规范 `Source` 且共享工作区、评审、用户验收和正式交付；不同 Proposal 或 Issue 分别建节点。

主控通过 `wopal space df status/create/update/remove` 读写，`--confirm` 是显式写入请求，不等于用户批准。`delivery` 只在 `done` 时存在，取 `merged`（含授权非隔离落地，带真实 `landedCommit`）、`pr`（带真实 `prUrl`）或 `no-change`（无 `landedCommit`）。交付范围或工作身份（`reviewCommit`、`targetBranch`、`planIds` 集合增删、`worktree` 的 `branch`/`baseCommit`/`relativePath`）变化时，旧 `reviewResult` 与 `userAcceptance` 必须在同一原子 patch 中一并清空并重新验证；仅顺序变化不失效。验收期间在当前 worktree 单独提交、且不改变已审功能或契约的脚手架/开发脚本小修，无需改动 `reviewCommit` 或清空已通过的评审结论，合入时随分支 squash 或单独摘取。主控在获批、入队、开工、返工、送审、评审、验收、交付及节点移除等关键里程碑保存实际记录：Proposal 归所属仓库，Plan 与 Graph 归空间根仓库。CLI/SDK 不执行 Git；主控按[交付指南](../skills/dev-flow/references/delivery.md#git-checkpoints-for-delivery-records)提交、核对版本及证据，并在移除节点前确认完整记录已进入 Git 历史。提交失败或并发冲突时保留现场，不重复已成功的操作。

### Authorization and Closeout

开工前核对现状设计、已确认决定、授权与真实代码。普通项目与本体目标完全落在既定设计内可按明确授权实施；新增、调整或推翻设计决定需 Proposal，按用户确认的安排处理评审并获批，交付后同步现状 DESIGN。不能证实时先调查。跨项目提案明确独立交付边界、无环依赖与集成验证归属，关键验收须有可行执行路径；默认由下游基于已交付依赖验证完整链路，必要的候选联调须明确实际加载与运行方式。

通过获批 Proposal 或明确授权的普通项目 Issue 启动的正式交付（`direct` 或 `plan`），必须登记、独立实施评审和验证。普通项目与本体无 Proposal 或 Issue 来源且在既定设计内明确授权的小修，按现有授权实施和验证，不强制评审，也不创建 Proposal、Plan 或 Flow Graph 节点。修改几条技能说明仍可能是同一个 Proposal 或 Plan 的交付，不能据此免除评审。用户另外安排的协作或评审按其安排执行。无论是否评审，受治理文档都遵守格式与同步门禁。

交付记录具备如实完成的条件、全范围交付及验证通过、用户明确授权收尾后，才迁入 `implemented/`，清楚标明替代和保留关系。用户明确确认对象及保留内容后才可吸收到现行记录；保全有效决定、理由、剩余代价和风险、入链以及含批准/验收证据和 Git 版本的交付追溯。冻结历史不改，删除须获授权。单节点退出不否决整项提案。

正式交付的默认顺序是独立实施评审、用户验收、经授权合入、在实际合入提交上跑完整本地验证。普通项目合入目标主干；本体合入注册空间分支。用户明确要求先合入时，先通过实施评审，再经授权合入并跑主干验证，最后用户验收。未合入的 PR 不算交付，不放行依赖。主干验证失败时保留合入结果，报告失败，由用户决定返工或回退，不重复合入。

Flow Graph 的实施评审阶段结果仅支持 `passed` 或 `failed`。已登记的正式交付进入 `done` 须完成独立评审、处置发现并记录通过。无 Proposal 或 Issue 来源的既定设计内小修不登记此类节点。

主控在收尾前核对已评版本到最终交付的差异、决定、证据和链接，跑适用门禁。评审后的小范围调整核验受影响合同、证据与直接影响，无需自动复审。实质改变关键合同、安全边界或使评审证据失效时，由用户确认必要的针对性复审。版本或工作身份变化时按 Graph 规则清空不再对应的结论，检查后记录仍适用的实际结论。完成文档收尾并将含 `delivery`、`done` 的完整 Graph 快照提交后，再安全清理工作区和分支，最后移除节点并提交更新；清理失败保留 `done` 节点和现场。Graph 写失败时先核对 Git、文档和记录，只补记、不重复合入。

### Authorized Adjustments Before Acceptance

已批准但未验收的 Proposal 是当前交付目标、设计决定、范围和验收要求的唯一来源。自动化实施不自行改目标；用户参与测试、验证时明确授权的新增、扩围或方向调整，优先在代码变更前融入原提案，已经实施的在交付前补齐。提案以用户偏好语言、正向肯定的措辞写作，原地替换失效内容并同步范围、验收、重要决策理由及剩余风险，保持状态、路径、基线与既有 `Review: PASS` 不变，不重复审批。共享成果由主控协调。

### Changing an Implemented Decision

已 `implemented/` 的记录是历史决定：**改事实可以，改决定不行**。

| 变更性质 | 处置 |
|---|---|
| 纯事实漂移（路径、名称、局部实现细节变化，决定未变） | 同交付原地更新 `implemented/` 的事实描述；不新建提案、不加变更日志 |
| 设计调整 / 优化 / 局部推翻 | 新建 `proposed/` 提案，确认评审安排并取得用户批准 |
| 彻底推翻 / 功能下线 | 新建提案；全范围交付时吸收删除或迁入 `archived/` 冻结 |

局部推翻的硬约束：

- 严禁把 `implemented/` 记录退回 `proposed/` 重新审批；
- 严禁原地改写成另一项决定；
- 新提案全范围交付前不得修改老记录；
- 全交付时同交付**双向互链**：新提案声明替代了哪些决策、哪些继续有效；老提案把被替代段落改成现状并链向新提案。

`archived/` 永久只读冻结：不解冻、不改写、不翻译、不重排、不删除，也不校验其出链。

## Implementation Gates

每个环节都有确定性脚本把关，语义质量另由评审负责。

### `verify-proposals.py`

纯 Python 标准库，单快照静态检查，只读。用法：

```bash
python3 skills/df-proposal/scripts/verify-proposals.py <proposals-root> [--require-review-fields <提案路径>] [--link-scope <docs-dir>]...
```

`<proposals-root>` 可以是 `proposals/` 本身，也可以是包含它的目录（自动下探一级）。

校验问题分六组；另有一个用法错误码 `ROOT_MISSING`（退出码 2，不进入问题列表）：

| 组 | 问题码 | 检查内容 |
|---|---|---|
| 布局 | `LAYOUT_SINGULAR_DIR`、`LAYOUT_SINGULAR_SIBLING`、`LAYOUT_INDEX_FILE`、`LAYOUT_UNKNOWN_CLASS`、`LAYOUT_UNKNOWN_LIFECYCLE`、`LAYOUT_ARCHIVED_NESTED`、`LAYOUT_BAD_FILENAME`、`LAYOUT_UNEXPECTED_PATH` | 目录树形状与命名 |
| 状态 | `STATUS_MISSING`、`STATUS_DUPLICATE`、`STATUS_UNKNOWN_VALUE`、`STATUS_REJECTED_NO_REASON`、`STATUS_PATH_MISMATCH` | 状态行唯一性与取值是否匹配所在目录 |
| 字段 | `CLASS_MISSING`、`CLASS_UNKNOWN_VALUE`、`CLASS_FIELD_MISMATCH`、`CREATED_MISSING`、`CREATED_BAD_DATE`、`APPROVAL_MISSING`、`APPROVAL_BAD_DATE`、`APPROVAL_BAD_DELIVERY`、`ARCHIVE_MISSING_DATE`、`ARCHIVE_DATE_MISPLACED` | 身份字段完整性、批准二字段（`Approved`、`Delivery`）与归档日期位置 |
| 骨架 | `SKELETON_MISSING_SECTION`、`SKELETON_FORBIDDEN_SECTION` | 各生命周期必填与禁用章节 |
| 评审记录 | `REVIEW_SECTION_WRONG_STAGE`、`REVIEW_VERDICT_MISSING`、`REVIEW_FIELD_MISSING`、`REVIEW_FIELD_DUPLICATE`、`REVIEW_FIELD_INVALID`、`REVIEW_FIELD_MISMATCH` | 评审详情的阶段、顺序和裁决，`Verification` 与可选 `Review` 的唯一与合法值，以及详情与头部的对应关系 |
| 链接 | `LINK_BROKEN_OUTBOUND`、`LINK_ABSOLUTE_PATH`、`LINK_SCOPE_MISSING`、`LINK_UNANCHORED_CROSS_PROJECT`、`LINK_OUTSIDE_REPOSITORY` | 相对出链可达、无本地绝对路径（HTTP(S) URL 不参与判定）、`--link-scope` 目录存在、跨仓链接锚定在空间根；本体目标按受检版本验证，其他已锚定但不可见的目标记为 warning |

三条边界：

- **只做单快照**。不建历史数据库、不做冻结内容哈希清单、不做 Git 历史回退比对、不做跨仓库全量扫描。跨提交状态回退与归档正文篡改靠 Agent 规则与正常评审。
- **归档不查出链**。`archived/` 只校验位置、`Status: implemented` 与 `Archived: YYYY-MM-DD`；历史快照允许指向已不存在的路径。
- **统一当前格式**。所有非归档提案按当前骨架校验，`Design Basis` 必填；位置错误、根目录游离 Markdown、缺少头部元数据均失败，不跳过。归档正文保持冻结，不要求重写骨架。

用 `--require-review-fields <提案路径>` 指定一份非归档提案按新格式核对（路径从当前命令目录解析，目标不可用或归档返回退出码 2；显式指名的 `rejected/` 文件同样检查）：要求 `Verification` 必填，保持 `Review` 可选（未评审省略；若写则只接受 `PASS / REVISE / BLOCK — YYYY-MM-DD`，且有 `## Review` 详情时须有对应头部 `Review`）。默认树扫描兼容既有提案缺 `Verification` 或携带既有 `Review: PENDING` / `Review: SKIPPED — YYYY-MM-DD`，同时校验所有已出现的字段。完成态禁止 `BLOCK` / `REVISE`；详情首行只允许一个明确裁决；`proposed` / `approved` 上未处置的 `BLOCK` / `REVISE` 须保留对应详情，`Review: PASS` 在无 `## Review` 详情时同样合法。批准后的提案可临时保留一轮 `## Review`，且须排在 `## Review and Verification` 之前；分批交付保留局部 `## Review and Verification` 时，在 `- **Verdict**: …` 行紧接下一行写 `- **Scope**: partial — <覆盖范围>`，只允许一条规范行，整份头部 `Verification` 保持 `PENDING`。

`--link-scope <docs-dir>`（可重复）把引用 Proposal 的外部文档一并纳入扫描，使移动或删除造成的断链在调用方被发现。退出码 0 通过、1 有问题、2 用法错误。

回归套件 `test_verify_proposals.py`（随 `df-proposal` 技能分发）包含隔离用例，每条在临时目录自建树，不触碰真实仓库；每个可输出的问题码都有能独立失败的用例。

### `verify-plan.py`

只读的 `wopal-plan/v1` Plan 文档校验入口，与 CLI `wopal space plan list/view` 共用同一套解析契约，不写文件、不查 Graph、不做生命周期转换。两侧分别用确定的输入和预期结果验证解析契约；Python 校验器的常规模块测试直接加载解析或校验函数，只有命令行参数解析、退出码和输出约定由本校验器的 CLI 子进程测试覆盖，不依赖宿主安装的 Wopal CLI、Git 仓库或空间注册：

```bash
python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan 路径> [--project <id>] [--require-review-fields]
```

读取前核对实际文件路径是否越界。路径若可能是父项目的归档目录，也可能属于以 `done` 结尾的项目，调用方须用 `--project` 提供已核实的项目 ID；校验器不凭正文决定项目归属，也不查询项目注册信息。检查 Plan 文件名与 `.wopal-space/plans/<project>/`（含 `done/`）布局、`wopal-plan/v1` 头部与元数据唯一性、`Project ID` 与独立确定的项目一致、`Source` 合法性（本体禁止 Issue 来源、禁止跨项目 Proposal 与 `proposal:product:`/`request:` 来源）、Task ID 唯一性、每个 Task 单一 Done 标记与作者模板残留（HTML 注释、模板占位符）；围栏代码块中的伪标记被跳过。错误码 `PLAN_FORMAT_INVALID`、`PLAN_LEGACY_FORMAT_UNSUPPORTED`、`PLAN_FORMAT_UNSUPPORTED`、`PLAN_SCOPE_INVALID`、`PLAN_PATH_ESCAPE`、`PLAN_NOT_FOUND` 与 CLI 查询一致，文本残留报 `PLAN_DOCUMENT_INVALID`。退出码 0 通过、1 文档失败、2 用法错误。`--require-review-fields` 用于新写或按当前格式更新的 Plan，要求 `Status`（`proposed / approved / done`）与 `Verification` 必填、`Review` 可选（未评审省略；若写只接受 `PASS / REVISE / BLOCK — YYYY-MM-DD`，且有 `## Review` 详情须带对应头部），错误均归入 `PLAN_DOCUMENT_INVALID`；完成态不接受 `BLOCK` / `REVISE`，详情首行只允许一个明确裁决，`proposed` / `approved` 上未处置的 `BLOCK` / `REVISE` 须保留对应详情，Plan 不套用提案的局部 `Scope` 规则。默认扫描兼容既有稿件，同时校验已有字段和阶段详情。校验器只做机械格式检查，不判断设计依据、TDD 选择或 Task 质量，后者在用户确认安排评审时由 `df-proposal-review` 的 Plan 模式负责。

### `verify-flow.py`

统一交付检查入口，从空间根目录调用，检查一项正式交付（[统一开发工作流检查与 Issue 交付登记](./proposals/implemented/process/2026-12-19-unify-flow-verification.md)）：

```bash
python3 .wopal/skills/dev-flow/scripts/verify-flow.py <target> [--project <projectId>] [--authorized-direct] [--deferred] [--requires <nodeId>]...
```

`target` 是 Proposal/Plan 路径、规范 Issue 定位串或节点 UUID。Issue 对应多个项目时显式传 `--project`；`--authorized-direct` 和 `--deferred` 分别传递已确认的 Issue Direct 实施授权和延期决定，不产生授权。`--requires` 可重复指定已约定的依赖节点。多条交付匹配时用节点 UUID 消歧。普通项目的归档 Plan 路径存在归属歧义时，复用 Plan 校验器的路径候选与 `wopal space projects list --json` 确定唯一注册项目，不依据文档自身声明猜测归属。

检查器复用 Proposal 和 Plan 校验器的结构化文档事实及现有 `wopal space proposal/plan/issue` 查询和 `df status --json`。核对来源、项目、模式、Plan 关联与任务进度、依赖是否已真实交付、批准记录及 Graph 是否进入所属仓库 Git、工作区归属/分支/基线和送审候选及实际评审与验收记录。已挂载工作树读取实际文档；未挂载的分支用 Git ref 核对提交中的文档事实并提示恢复工作区。所有正式来源均查询关联 Plan，包括 Direct。当前在办 Plan 优先于历史 done 节点，确定当前交付后再检查其授权、暂缓和提案快照；已批准但未登记的 Plan 优先于同来源草稿报告缺项。已移除的节点按实际来源和 Git 证据核对；未合入 PR 不放行依赖。Issue Direct 以独立评审报告和 Graph 的评审结论及证据为准。候选变化提示重新确认旧证据的适用性，不自动判定复审通过或失效。

结果首行为 `<target> | <state> | <result>`，其余为缺项与下一步提示：

| 结果 | 退出码 | 含义 |
|---|---|---|
| `OK` | 0 | 当前可核对记录无遗漏，按提示继续 |
| `WAIT` | 0 | 正常等待授权、依赖、评审、验收或下一阶段安排 |
| `INCOMPLETE` | 1 | 确定有缺失记录或事实冲突，补齐后重查 |
| `UNKNOWN` | 2 | 身份、查询、格式、版本或所需事实不能可靠确定，先核实 |

每次读取一次完整 Graph 快照，结束前复核相关文件和 Git ref；发现变化要求重读。缺失 Graph 可表示尚未首次登记，损坏或查询失败不能当作空 Graph。检查只读、不新增持久状态、不执行建议、不替代用户授权、技术验证或独立评审。主控在报告批准/授权、交付记录变更、实施交接和阶段完成前执行，修正本次遗漏并重查；移除节点前核对已保存的 `done` 快照，移除后核对实际来源及 Graph。无来源临时小修无需调用。

### `verify-docset.py`

文档集的确定性门禁；`--check-sync` 在显式开启时执行代码同步检查。可选 GLOSSARY 纳入通用结构与链接检查，存在时须在所属主 DESIGN 或 PRD 的 Companion Documents 头部登记真实目标。覆盖子文档 `Parent` 链接、孤立子文档、绝对路径、相对链接可达、末尾节重复、模板占位符、非空章节、过程态词汇、`Updated` 日期、头部字段闭集、`Status` 取值，以及可选的代码到 DESIGN 同步映射。

主 DESIGN **不要求**头部枚举 `Sub-DESIGNs`：子文档靠 `DESIGN-*.md` 文件名与 `Parent` 链接自我标识，主文档在正文（通常是 `## Module Architecture`）链接下来。脚本把"只被头部提到"的子文档报为孤立子文档。

## Data and State Model

本模块不持有运行态数据。它约束的持久状态是**文档与代码里的元信息**：

| 状态 | 位置 | 所有者 | 规则 |
|---|---|---|---|
| Proposal 生命周期 | 文件头 `Status` 行 | `df-proposal` 契约 | 只能取四个生命周期值，须与所在目录匹配 |
| 批准与交付方式 | 文件头 `Approved` / `Delivery` | 用户 | 只有用户批准后由 Agent 录入；格式通过不等于授权；范围与排除项归 `## Proposal` |
| 评审与验证记录 | 提案、Plan 的头部 `Verification`（必填）、可选 `Review` 及阶段详情 | 评审者写本轮裁决，主控在批准与收尾时定稿并清理详情 | 未做开工前评审省略 `Review`；已通过的 `Review` 不因后续修订降级；每阶段只留最新详情 |
| 决定归属 | `proposals/{lifecycle}/{class}/` 路径 | 目录布局 | 一项决定只有一个归属，主文档不另建索引 |
| Plan 文档与 Task 勾选 | `.wopal-space/plans/<project>/`（含 `done/`）+ `wopal-plan/v1` | `dev-flow` 契约 | Task 定义、稳定 ID 与 `- [ ] Done` / `- [x] Done` 进度只来自 Plan 文档自身；Agent 直接编辑并按批准、已验证任务批次及收尾里程碑提交空间根仓库，CLI 只读 |
| Flow Graph 交付节点 | `.wopal-space/flow-graph.json` | `dev-flow` 公共交付 SOP + `wopal space df` | 空间根仓库按关键里程碑提交；记录交付状态、目标分支、工作区、依赖、适用的实施评审结论、用户验收与落地事实 |
| 设计现状 | `docs/**/DESIGN*.md` | `dev-doc-master` 契约 | 只写已交付、经核实的现实；未落地方案不预写 |
| 归档冻结 | `archived/<class>/` 路径 + `Archived` 行 | 归档流程 | 冻结后字节稳定，不再接受任何内容改动 |
| 能力装配 | `assembly/archetypes/*.yaml` | 装配单 | 引用的每个技能、命令、规则、插件都必须在同一棵树里存在 |

## Business Rules and Failure Boundaries

生效规则：

1. **未落地不预写**：未交付的方案不进现状 DESIGN；目标规格写入 `proposals/proposed/`，设计尚不成熟时可用临时讨论决议。
2. **已实施决定不可原地改写**：任何改变默认值、边界或决策的调整都必须新建提案；事实漂移才允许原地同步。
3. **`archived/` 永久冻结**：任何内容改动（含"顺手修正路径"）都是违规。
4. **批准不可伪造**：Agent 不得代填 `Approved`、`Delivery`；没有用户明确同意就只能停在 `proposed`。
5. **部分不冒充全部**：批准范围未全部交付时不得迁入 `implemented/`，也不得在正文声称已完成。
6. **装配引用必须解析**：装配单引用的能力缺失会让空间装配 fail closed。
7. **评审不做二次审批**：审阅已批准 Proposal 派生的 Plan 只核查实施方案与范围忠实度，不重开设计决策。
8. **按需评审、不降级既有结论**：走 Proposal 或 Plan 时，开工前是否评审及由谁评审完全由用户决定，未做开工前评审省略 `Review` 行，后续按用户意愿修订不覆盖已通过的 `Review`。正式交付的独立实施评审（`Verification`）必做，Issue Direct 使用独立报告和 Graph 记录；无 Proposal 或 Issue 来源的小修不另造评审安排，批准、合入和验收仍由用户决定。

失败与恢复：

| 失败 | 表现 | 恢复 |
|---|---|---|
| 路径与 `Status` 不匹配 | 校验器报 `STATUS_PATH_MISMATCH`，退出码 1 | 按所在目录改 `Status`，或把文件移回对应目录 |
| 已实施记录被原地改写决策 | 校验器不报（单快照看不到"曾经是什么"）；由评审报 Blocker | 回退改动，改为新建 `proposed/` 提案并在全交付时双向互链 |
| 部分交付被迁入 `implemented/` | 骨架可能合法，校验器通过 | 移回 `proposed/` 并恢复 `Status: approved`，或经用户确认收窄范围 |
| 评审段残留在错误阶段 | 校验器报 `REVIEW_SECTION_WRONG_STAGE` 或 `REVIEW_VERDICT_MISSING` | 批准时删除 `## Review`，迁入 `implemented/` 时删除 `## Review and Verification`；结论行置顶且只写一个裁决 |
| 完成态仍留下失败裁决 | 校验器报 `REVIEW_FIELD_MISMATCH` 或 `PLAN_DOCUMENT_INVALID` | 完成或收尾前解决并验证 Blocker，修复或接受 Warning，记录实际通过；未处置的裁决保留详情 |
| 评审记录无法写回 | 实际缺少写权限、阶段或候选不匹配、并发冲突 | 评审者返回报告并说明记录未完成；主控解决阻碍，由评审者本人补写，旧结论不适用于变更后的候选 |
| 更名或删除留下断链 | 校验器报 `LINK_BROKEN_OUTBOUND` | 修好入链；外部引用靠 `--link-scope` 覆盖 |
| 归档记录缺日期 | 校验器报 `ARCHIVE_MISSING_DATE` | 补 `Archived: YYYY-MM-DD`；若已冻结则不得为补字段而解冻，需先确认归档是否真的已完成 |
| 装配引用悬空 | 空间装配 fail closed，进入不了 coding 空间 | 补齐资产或修正装配单；两者必须同批落地 |

已知边界：

- 文档格式校验器不做历史比对，因此跨提交的状态回退与归档篡改在格式校验层面不可见。统一交付检查只核对当前交付相关 Git 事实，不进行历史审计。
- 是否值得写 Proposal 属语义判断，脚本不参与。
- Plan 创建与优化由 Agent 按 `dev-flow` 指南推理完成，CLI 只提供只读查询；`verify-plan.py` 只校验文档格式，不判断设计依据、TDD 选择或任务拆分质量。

本模块的六个技能、四个校验器入口与装配位置见上文的技能入口表与 `Source Carrier` 行；技能、命令、规则体系的整体形态见 [`./DESIGN-capabilities.md`](./DESIGN-capabilities.md)，本体能力进化状态机与代码开发流程的分流见 [`./DESIGN-evolution.md`](./DESIGN-evolution.md)。
