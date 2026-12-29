# Plan 编写指南

Plan 是**一个项目内一份实施的组织指导**，读者是评审的人和实施者。它把已授权目标落成可执行的任务组织：目标、设计依据、上下文、接口、约束、验证、顺序/依赖与并行写集。

写清任务要做成什么、哪些边界不能改。具体实现留给实施者根据代码决定。

## 创建、可选评审与批准

1. **来源明确再写。** Plan 来自已批准且选择 `Delivery: plan` 的提案，或用户明确要求用 Plan 实施的既定设计内普通项目 Issue。本体 Plan 只从本体提案来。以提案目标和验证办法为准，Plan 补任务、顺序和分工，不重复写设计。新 Plan 带 `- **Status**: proposed` 与 `- **Verification**: PENDING`；没有开工前评审就不写 `- **Review**` 行。
2. **查格式；开工前评审可选。** 运行只读校验（`verify-plan.py <Plan 路径> [--project <id>] --require-review-fields`）。是否安排开工前 Plan 评审及由谁评审完全由用户决定（不自动送审）。安排时由 `df-proposal-review` 审任务覆盖、先后顺序和验证充分性，写入头部 `Review: PASS | REVISE | BLOCK — YYYY-MM-DD` 与 `## Review`（不替用户批准）；用户直接批准则不写 `Review` 行。
3. **用户批准后列入实施。** 用户批准 Plan 后：若做过开工前评审，处置发现后删除 `## Review`，保留 `Review: PASS — YYYY-MM-DD`。将 `Status` 改为 `approved` 并提交获批 Plan，再登记 Flow Graph 并提交。后续按用户意愿修订安排绝不降级已通过的 `Review`，也不自动退回 `proposed`；仅用户明确退回时才暂停依赖该批准的实施。
   批准与入队完成前按 [dev-flow 正式交付检查](../SKILL.zh-CN.md#正式交付检查)核对本次安排。
4. **做完后核查并收尾。** 完成任务证据后，由主控按[代码交付指南](delivery.zh-CN.md)报告候选版本、核对用户确认的独立评审及验证、处置发现并完成用户验收和合入。走 Proposal 或 Plan 的工作必须独立实施评审；评审者记录 `Verification` 与当前详情。无 Proposal 或 Issue 来源的既定设计内小修按原授权实施和验证，不要求 Plan 或独立评审；Issue Direct 不设 Plan，但按正式交付评审。即使本任务只改几条技能说明、文档或测试，只要通过 Proposal 或 Plan 发起，就仍须独立评审。一份 Plan 属于一次共享交付，分批 Proposal 的局部范围只在其详情中记录，不分头复验。全部条件满足且用户授权收尾后，Plan 记 `done` 并移入同项目 `done/`，最终 `Verification: PASS` 并保留最终 `## Review and Verification`，再按交付指南记录及清理。

Plan 只管自己的批准和任务，不复制实施中、验证中或 Git 字段。一个 Flow Graph 节点可关联同项目、同来源、同工作区的多个已批准 Plan，它们共用一次验收和交付。不同交付之间的依赖由 Graph 记录，节点内由任务顺序表达。

Plan 路径为 `.wopal-space/plans/<项目名>/`，本体用 `.wopal-space/plans/.wopal/`。移入 `done/` 不改文件名；旧历史不批量迁移。

## `wopal-plan/v1` 文档格式

CLI 查询与 Python 校验对共享字段采用相同约定；围栏代码块（```` ``` ```` / `~~~`）内的伪标记会被忽略。

```markdown
# <plan-name>

- **Format**: wopal-plan/v1
- **Project ID**: <projectId>
- **Source**: <locator>
- **Design Source**: <ref>
- **Status**: proposed
- **Verification**: PENDING

## Goal
...
```

头部规则：

- 首个一级标题 `# <title>` 作为 Plan `title`，缺失或为空非法。
- 元数据必须是紧跟在 `# <title>` 之后、第一个二级标题 `## ` 之前的顶层列表行 `- **<Key>**: <value>`。
- `Format`、`Project ID`、`Source`、`Design Source` 四个已知键各自最多出现一次；重复出现直接报 `PLAN_FORMAT_INVALID`，解析器不得择一取值。
- `- **Format**: wopal-plan/v1` 必填。缺少 `Format` 的历史旧版在 `plan list` 中静默跳过，在 `plan view` 点查时报 `PLAN_LEGACY_FORMAT_UNSUPPORTED`；未知 `Format` 值报 `PLAN_FORMAT_UNSUPPORTED`。
- `- **Project ID**: <projectId>` 必填，必须等于文件所在目录推导出的项目（普通项目 `projects/<name>`，本体 `.wopal`），不匹配报 `PLAN_FORMAT_INVALID`。
- `- **Source**: <locator>` 必填，只允许：
  - `proposal:<projectId>:<yyyy-mm-dd-slug>`，其中 `<projectId>` 必须等于本文件 `Project ID`，跨项目来源报 `PLAN_FORMAT_INVALID`；
  - `issue:<host>/<owner>/<repo>#<number>`，只允许普通项目；`Project ID` 为 `.wopal` 时禁止 Issue 来源。
  - 禁止 `proposal:product:...` 与 `request:...` 作为 Plan 来源。
- `- **Design Source**: <ref>` 可选；可省略或写设计依据说明，解析器不要求磁盘目标存在。

`verify-plan.py` 额外校验的头部字段：

- `Status`：新写 Plan 必填，值为 `proposed`、`approved` 或 `done`。
- `Review`：**可选**，没有开工前评审就不写这一行（不写 `PENDING` 或 `SKIPPED`）。安排评审时由评审者写 `PASS / REVISE / BLOCK — YYYY-MM-DD` 与 `## Review`；批准时删 `## Review` 并保留 `PASS — YYYY-MM-DD`。后续修订不覆盖或降级已通过的 `Review`。
- `Verification`：新写 Plan **必填**，初始为 `PENDING`，由评审者写入 `PASS / REVISE / BLOCK — YYYY-MM-DD` 与 `## Review and Verification`，收尾 `done` 时定为 `PASS — YYYY-MM-DD`，保留最终 `## Review and Verification` 一并归档。不可跳过，且不代替用户验收。
- 文末每阶段只留最新一轮详情，首行只写一个 `- **Verdict**: PASS|REVISE|BLOCK`。`proposed`/`approved` 上未处置的 `REVISE`/`BLOCK` 须保留详情，`done` 时禁止。一份 Plan 属于一次交付；分批局部范围（`- **Scope**: partial — <覆盖范围>`）记在分批 Proposal 的 `## Review and Verification` 中，不写进 Plan。
- 新写或更新 Plan 运行 `--require-review-fields` 检查 `Status`、`Verification`、可选 `Review` 及详情一致性（默认检查兼容旧文档，不批量补填）。脚本通过仅证明格式合规，不代表已批准或设计正确。

Task 与勾选规则：

- Task 标题精确匹配 `### Task <id>: <title>`；`<id>` 匹配 `^[A-Za-z0-9][A-Za-z0-9_-]*$`，大小写敏感，同一 Plan 内不得重复，重复报 `PLAN_FORMAT_INVALID`。
- 允许 0 个 Task（例如先建 Plan 骨架）。每个 Task 块从该标题到下一个同级或更高级标题之前。
- 进度标记必须精确匹配整行 `- [ ] Done` 或 `- [x] Done`（`x`/`X` 均视为已完成，缺省为未完成）；同一 Task 块内出现多条 Done 标记报 `PLAN_FORMAT_INVALID`。
- 解析结果输出 `tasks: [{id, title, completed}]` 与 `taskSummary: {total, completed}`；`wopal space plan list/view` 与 Plan 校验器对同一组合法/非法样本必须给出相同结果。
- planName 取文件 basename（不含 `.md`），须匹配 `^[a-z0-9][a-z0-9._-]*$`；移入 `done/` 时保留名称。名称必须精简、可理解，且提交后保持稳定，因为它同时是 Flow Node `planIds` 的关联键。

## 写作风格

从[中文 Plan 模板](../templates/plan.zh-CN.md)开始。

Plan 内容使用用户偏好语言；格式要求的标题、字段名与 `wopal-plan/v1` 语法保持不变。正文优先用清楚、直接的大白话，让不了解实现细节的人也能评审。只有需要精确表达时才用技术词，尤其是 `Design Source`、`Interface`、`Constraints`、命令、标识符、类型和协议名。同一件事不要在多处重复。

## 从已授权目标推导 Plan

为每份 Plan 选对依据：

- Proposal 派生 Plan：`Source` 指向当前获批 Proposal；`Design Source` 与 Task 引用提案的目标条款及未变更的既有 DESIGN/契约。
- Issue 派生 Plan：`Source` 指向既定设计内的 Issue；Task 引用已授权 Issue 范围与适用既定 DESIGN。
- 未批准提案与 Draft/Proposed DESIGN 只是研究参考，不作目标权威；PRD/Phase 提供背景与追溯，不直接授权实施。
- 已有设计决定不重开审批；需要改变设计时走 `df-proposal`。已在获批范围内的实施不再写一层 Plan 审批状态。

对照真实代码与入口推导 Task：每项重要变更契约有实施责任者和可证伪验证；受影响既有不变量也进入验证。文档门禁不证明运行时行为。

## 契约怎么定：Key Interfaces

`Interfaces` 是对外契约章，**入册即红线**。

- **什么能进**：跨模块、跨项目、对外的接口——CLI 命令、API 端点、事件、schema、导出类型。**什么不能进**：模块私有函数与内部辅助类型。
- **写到什么程度**：签名 + 错误码 + 关键语义（幂等、版本、失败行为）。用项目自己的语言写：TS interface、Python type、JSON Schema 都可直接放代码块。
- **判据**：下游只凭这一节能写出消费方代码与兼容测试。
- **约束力**：实施发现签名、错误码或关键语义必须改变时，停下交回主控；能在已授权目标、未变更设计约束和当前 Plan 内解决就继续，否则返回 Proposal 或用户授权。
- 顶层 `Interfaces` 放跨 Task 或跨模块契约；单个 Task 的局部契约写在该 Task 的 `Interface`，使用顶层接口时引用不复制。

## 验证怎么写

Plan 不负责用户验收生命周期；它负责把验证要求写清楚，让实施与独立评审能证明结果。

- 每个 Task 有可独立运行的 `Verify`：写真实命令或明确的通过标准。实现前可写行为判据 + 通过标准（“系统表现什么可观察行为、看到什么算过”），实施时确定真实命令并回传主控。
- 判据必须能抓住坏实现。怎么写都能过的条目（「功能正常」「构建通过」）是装饰品。
- 可自动化的测试、lint、typecheck、静态检查、脚本断言属于验证；需要用户人工观察的验收在交付节点由用户完成，不写成 Plan 的逐 Plan 验收关卡。
- 跨 Task 的整体门禁放 `## Verification`；Task 内验证放 `Verify`，不要让每个 Task 重复抄。
- Plan 保留任务进度、`Verification` 及可选 `Review`（仅做过开工前评审时存在）。用户验收及交付节点状态以 Flow Graph 为准。

## Task 怎么拆

一个 Task 是一组高内聚结果或行为，拥有独立 `Verify`。先找实施结果，不设「先写 DESIGN」这类前置 Task，也不把文档一致性检查拆成伪交付。

拆分看三件事：

1. 这是一个完整结果，而不是文件清单吗？
2. 一次实施上下文装得下吗？
3. 结果能独立验证吗？

`Pre-read` 传递 Plan 作者已经做过的调查：告诉实施者先读哪些关键文件/文档，不是预计修改清单。实际触碰文件由主控验收后回填 `Done`。

### Task 级 Interface 与 Constraints

- `Interface` 可选：只写当前 Task 新增、修改、删除或必须保持的局部契约。共享契约放顶层 `Interfaces`，Task 只引用。
- `Constraints` 可选：只写 `Design Source`、`Behavior`、`Interface` 没覆盖、但实施必须遵守的硬限制。

### TDD 判定原则

只有同时满足三点才写 `TDD: true`：

1. Task 新增、修复或有意改变可观察行为；
2. 行为能在实现前写成自动化断言；
3. 测试完成后仍有长期回归价值。

典型 `TDD: true`：业务规则、校验/解析/数据转换、状态机、API/CLI 行为、可复现 bug 修复。

`TDD: false` 用于纯行为保持重构、废弃代码删除、移动/重命名/import 清理、配置/构建/CI/元数据/依赖调整、UI 布局样式、探索性工作或更适合集成/smoke 验证的接线。`false` 仍要真实验证。

删除规则：删除废弃行为时同时删除只保护它的旧测试；仍保护存续契约的测试保留或更新。删除产生的新外部行为可以针对新行为做 TDD，不测试「源码被删了」。重构规则：纯重构保持行为和测试全绿；旧代码缺安全网时先补 characterization/regression tests，不制造假 RED。

### Task 示例

```markdown
### Task T1: Email validation

**Design Source**: `projects/example/docs/DESIGN.md#validation-contract`

**Behavior**:
- Valid email is accepted.
- Empty or malformed email is rejected without throwing.

**Pre-read**: `src/validators/pattern.py`

**Interface**: `valid_email(value: str) -> bool`

**Constraints**: Reuse the existing validation style; do not change caller error handling.

**TDD**: true

**Verify**: `python -m pytest tests/validators -v`

**Done**:
Actually touched files: <backfilled by the controller after acceptance>
- [ ] Done
```

## Task 字段速查

| 字段 | 要求 | 说明 |
|------|------|------|
| **Design Source** | 必填 | 当前 Task 实施的已获批 Proposal 条款、Issue 范围或适用既定 DESIGN 的 `path#heading`；简单无设计工作可写 N/A |
| **Behavior** | 必填 | 用大白话写可观察结果与重要失败边界 |
| **Pre-read** | 必填 | 作者确认值得先读的文件/文档；无则 N/A |
| **Interface** | 可选 | 当前 Task 自己新增/修改/删除/保持的局部契约 |
| **Constraints** | 可选 | 其他字段未覆盖的硬实施限制 |
| **TDD** | 必填 | 符合上面原则才 true；false 写一句简短理由 |
| **Verify** | 必填 | 真实验证本 Task 的命令或通过标准 |
| **Done** | 必填 | `Actually touched files` + 唯一的 `- [ ] Done` / `- [x] Done` 勾选行 |

## 顺序、依赖与并行写集

- 用 Task 的依赖与写集组织实施顺序：可并行的 Task 必须写集互不冲突；共享文档或共享接口由主控协调，不把冲突写集排进同一波。
- 需要委派时，在 `## Order and Parallel Write Sets` 表里为每个 Task 指定当前可用 Agent、前置依赖与写集；Agent 列只写具体 Agent 名称。
- 一个 Node 内多个 Plan 共享工作区、评审、验收与正式交付；跨 Node 依赖只写真实前置交付，不靠 Plan 文本编造。

## 实施交接

主控可以自行实施或委派；无论谁实施都先加载 `df-implement`，不要在交接 prompt 里复制实施技能。

委派 Task 时只传必要上下文：

```
## Plan
Read the Plan and execute Task <id>:
<absolute path to the Plan document>

## Context
- Working path: <project/worktree absolute path>
- Baseline: <Flow Node baseCommit or delivery base>
- Follow project/module AGENTS.md

## Report
Return: Goal / Accomplished / Files / Verified / Task Verification Commands / Status
```

Task 已承载 `Design Source`、Behavior、Pre-read、需要时的 Interface/Constraints 和 Verify。被委派的实施者只回传实施证据：实际触碰文件、Verify 命令与结果、相关验证命令；**不提交代码，不编辑 Plan，不勾选 Done**。主控检查实际 diff 并独立运行 Verify；失败退回修复，通过后才由主控更新 Plan 证据、把 `- [ ] Done` 改为 `- [x] Done` 并创建实施提交。若实施者同时是主控，仍按「实施 → 主控检查 → 更新 Plan/提交」顺序。

## 机械校验与质量评审

- 只读 Plan 文档校验入口：`python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan 路径> [--project <id>] [--require-review-fields]`。路径既可能属于以 `done` 结尾的项目、又可能是父项目归档目录时，用 `--project` 传入调用方已核实的实际项目 ID。`--require-review-fields` 检查 `Status`、`Verification`、可选 `Review`（若存在）及详情一致性，同时校验 `wopal-plan/v1` 格式、元数据唯一性、Project ID 与 Source 合法性、Task ID 唯一性与 Done 勾选语法，与 `wopal space plan list/view` 的解析结果一致。
- 校验器只做机械检查，不判断 Design Source 质量、TDD 选择、Behavior 文案、Interface/Constraints 或并行写集合理性。用户确认安排开工前 Plan 评审时，评审者按 `df-proposal-review` 的 Plan 模式审查；它不重复审批已获批 Proposal 的设计决定。没有用户确认就不送审，也不自动交接。
