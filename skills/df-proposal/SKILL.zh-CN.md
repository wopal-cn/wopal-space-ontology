---
name: df-proposal
description: >
  讨论、编写、修订或维护产品及项目提案（Proposal）：设计契约、验收标准、批准记录、收尾迁移、归档与替代旧提案。
---

# df-proposal — 提案规范

提案（Proposal）只写一件事：**这次改动打算做成什么样**（规则、重要决定、怎么验收）。Agent 负责查代码、理取舍、分批落稿；设计取舍由用户拍板。

## 文档边界（别混写）

- **PRD / 产品 DESIGN**：产品方向、上层架构、能力边界。
- **项目/模块 DESIGN**：已经做完并验证的真实行为。
- **GLOSSARY**：术语定义。
- **Proposal（提案）**：还没做完的目标方案；批准后作为本次改动的依据。没做完的规则和新术语**只写在这里**，绝不提前写进现状 DESIGN，也别从现状 DESIGN 链回未实施或被否决的提案。
- **Issue / Plan / Task**：问题记录、执行分工与进度。提案不记执行进度。

获批提案只管本次授权的改动，未改动的架构、契约和守则照旧有效。公共接口、模块边界、数据模型和业务规则属于设计，必须写清；内部怎么写代码自由决定。

## 什么时候写提案

只有一个标准：**能不能完全照着现有设计做？** 跟改几个文件、工作量大小或叫“优化/修复”无关。

- **不用写**：完全符合既有设计且已获授权的修复/优化/维护，直接做并验证；只是路径或名字变了、设计没变，同交付原地改文档。
- **必须写**：要新增、修改或推翻设计决定。本体（`.wopal/`）另循 `ontology-evolution`，不开 Issue；同步和装配单独授权。
- **拿不准**：先查清楚问用户，别先写代码。

## 1. 调查与讨论

新提案或大改先读 `references/discussion.md` 和适用的 `references/practices.md`。用户只要求批准、迁移或改事实时，直接做那一步，不用重聊方案。

- **先查事实**：分清用户真实痛点和随口提的方案；读相关 `AGENTS.md`、PRD/DESIGN、配套契约和术语表；核实关键技术可行性（有未验证前提别说就绪）；跨项目改动按 `references/specification.zh-CN.md` 划清各自交付与联调边界。
- **查旧提案**：搜同一主题的已有提案并对照代码和测试。有效的 `implemented/` 算依据，`archived/` 只算历史。涉及替代时，在新提案 `## Design Basis` 逐份链出旧提案并写清**替换哪些、保留哪些**；全部交付验收前先别动旧提案。
- **分轮问决定**：先问上游、再问下游，每轮只问互不依赖的独立问题（**最好 1 个，最多 3 个**）。每题编号，写清要定什么、取舍、推荐与理由（尽量让用户回“是”就能定；自己能查的不问）。等回答再算下一轮；没答或含混的算未决。确认一批就立刻写进草稿（或临时笔记）。
- **定稿标准**：重要决定、契约、关键场景、可行性和风险都落实，且与用户对齐；有未决项就继续问，不准瞎编。

## 2. 编写规格

动笔前读 `references/specification.md` 和 `references/lifecycle.md`，用 `templates/proposal-proposed.md`。

- **固定英文标题、用户语言正文**：`## Problem`（痛点与目标）、`## Design Basis`（依据与变更）、`## Proposal`（方案、范围、排除项、具体规则）、按需专属小节、`## Design Decisions`（可选：仅记难改、没背景看不懂、且真做过取舍的理由）、`## Acceptance criteria`（第三方可判过没过的验收标准）。
- **写实别凑数**：按业务场景组织，别拿文件清单或任务冒充方案。重要能力按 `dev-doc-master/references/design-project-guide.md` 写全五要素（触发、顺序/协作、权限/不变量、状态/副作用、失败与恢复）。风险尽量在设计里消掉，缓解措施写成可验收规则，重要的剩余风险和代价交用户接受。被放弃的方案不算可选实现。
- **链接规范**：
  - 跨仓库链接从空间根目录起写（沿 `projects/`、`docs/`、`.wopal/`、`labs/`、`scripts/`），别一步跳兄弟仓库名。
  - 可选 `## References` **只放外部来源**（外部规范/API 文档、外部项目、本空间其他仓库的资料，简述参考了什么）——别放本项目 DESIGN/提案（放 `## Design Basis`），绝不放本项目代码、测试、符号、提交、Issue、Plan 或文件清单；没有就删掉这节。

### 验证标准与评审字段

定稿前为每项重要改动写清**验什么、怎么验、谁来验、怎样算过**（按项目验证设计或 `rules/testing.md` 选最低成本且能证明结果的办法；能自动化的交给 Agent，只把需人判断的小范围体验留给用户）。按[验证设计](references/specification.zh-CN.md#验证设计)交代场景、层级、归属和复用/更新/新增用例，一次性核验说明理由；具体文件和命令可等实现时定，通过标准不行。

| 字段 | 要求 | 详情节 | 生命周期 |
|---|---|---|---|
| `Review` | 可选（开工前） | `## Review` | **没评就不写**（禁止 `PENDING`/`SKIPPED`）。评审时写 `PASS/REVISE/BLOCK — YYYY-MM-DD`；批准时删 `## Review` 留 `PASS`。 |
| `Verification` | 正式交付必填（实施后） | `## Review and Verification` | 初始 `PENDING`；收尾定 `PASS — YYYY-MM-DD` 并删详情。不可跳过。 |

- 开工前评审（`df-proposal-review`）完全可选，未经用户确认不自动送审，没做不影响批准。
- 已通过的 `Review: PASS` 绝不因后续修改被抹掉或降级；复审完全由用户决定。
- Blocker 必改必验，Warning 修复或经用户接受；别改 Git 历史里的原评审记录。
- 部分交付时在 `## Review and Verification` 的 `- **Verdict**:` 下一行加 `- **Scope**: partial — <范围>`，全范围完成前 `Verification` 保持 `PENDING`。
- **父提案**只记统管范围和依赖顺序，不抄子提案状态；只在总契约批准时改 `approved`、所有子提案都 `implemented` 时改 `implemented`。**每份子提案收尾时检查一次**。

## 3. 目录、命名与状态

详见 `references/lifecycle.md`。

- **根目录**：产品 `docs/products/{product}/proposals/`；项目 `projects/{project}/docs/proposals/`；本体 `.wopal/docs/proposals/`。项目级只授权本项目；跨项目用产品级协调，各项目分别写、分别批。
- **路径**：`<root>/{lifecycle}/{class}/yyyy-mm-dd-<slug>.md`（首次提出日期，小写 kebab-case 2–4 词，永不改名）。
- **分类（只限 6 种）**：`feature`、`bug-fix`、`simplification`、`architecture`、`process`、`testing`。
- **必填头部**：标题、独立 `Status: proposed` 行、`Class`、`Created`；不建中央索引或进度字段。

| 目录 | `Status` | 条件 |
|---|---|---|
| `proposed/` | `proposed` | 草稿或待批准 |
| `proposed/` | `approved` | 用户批准并补授权字段 |
| `implemented/` | `implemented` | 全部交付、验收并获准收尾 |
| `rejected/` | `rejected — 理由` | 用户放弃整份未交付提案（撤单节点不算） |
| `archived/` | `implemented` | 已被替代/失效且用户明确要求归档（加 `Archived: YYYY-MM-DD` 并永久冻结） |

归档不是新 `Status`；否决与删除分开授权；冻结档案不改、不更新事实、不查向外链接。

## 4. 批准、中途调整与收尾

### 批准（`proposed` → `approved`）
规格和验收未就绪不得批准。用户批准后：
1. 若做过开工前评审：确认问题已处理、详情已进 Git，删 `## Review` 留 `Review: PASS — YYYY-MM-DD`；没做就不写。
2. 补 `Approved: YYYY-MM-DD — <approver>` 和 `Delivery: direct | plan`（范围和排除项留在正文）。
3. 改 `Status: approved`，文件留在 `proposed/`，在所属集成分支单独提交作后续基线。

按 `dev-flow` 由用户选 `Delivery`（只决定拆不拆 Plan，不决定何时开工）：`direct` 不拆 Plan，批准后默认入队 `pending`，**未获明确开工指令绝不建 worktree 或写代码**（本体默认按 `ontology-evolution` 隔离）；`plan` 则按 `dev-flow` 拆任务（本体 Plan 只用 Proposal 来源）。完成批准和 `pending` 入队前跑 `dev-flow` 的[正式交付检查](../dev-flow/SKILL.zh-CN.md#正式交付检查)。关联 Plan、提交、评审和验收用链接记。

### 批准后调整
按用户指示调整设计、范围或验证时，保持 `Status: approved` 和已有 `Review: PASS`；只有用户明确撤回时才退回 `proposed`（撤 `Approved`/`Delivery` 并暂停受影响实施）。测试/验证中用户同意的新决定直接融入原章节替换旧内容（别追加并列方案或过程日志），无需重批。

### 验收后收尾（`approved` → `implemented`）
必须全部交付、用户验收并明确同意收尾（部分交付或未获准收尾留在 `proposed/`，单个 Plan 完成不能迁整份提案）：
1. 移到 `implemented/`，改 `Status: implemented`，按 `templates/proposal-implemented.zh-CN.md` 把 `Proposal` 改 `Decision`，保留 `Design Basis` 与重要理由。
2. `## Consequences` 只写仍约束未来的实质遗留风险与代价（不写验收记录、测试结果或复述交付）。
3. 删计划期标题/措辞和 `## Review and Verification`，`Verification` 改 `PASS — YYYY-MM-DD`（仅做过开工前评审时留 `Review: PASS`）。
4. 同步受影响的现状 DESIGN 与术语表（正文内联挂链接，不建决策清单章节），修好所有指向旧路径的链接。

**合并收尾与核对**：默认独立进 `implemented/`；想合并进现行 `implemented/` 记录，必须等全范围交付验收后由用户明确确认目标和保留内容，修链接并记下合并来源/批准/验收/Git 版本（删被合并旧记录另需授权）。合入或收尾前核对 `reviewCommit` 到收尾提交的 diff、决定/理由/风险完整性和文档门禁；纯文档收尾不重跑整轮评审。

## 5. 维护与替代旧提案

详见 `references/supersession.md`：
- **只变事实（设计/默认值/边界没变）**：原地改事实和链接。
- **改一部分**：新提案在 `## Design Basis` 链旧提案；全交付验收后双向互链，标清替换与保留。
- **全部替换**：全交付验收后建议归档，仅在用户明确同意后执行；未授权则留存并标明已被替代及新出处。合并后删除须另行授权。
- **禁止**：已实施提案不能退回 `proposed` 或原地改成相反决定；归档只加 `Archived` 日期并修外部指向它的链接，不自动归档或删除。

## 6. 校验与分工

每次写入或迁移后，在技能目录下运行：

```bash
python3 scripts/verify-proposals.py <proposals-root>
```

新写或新改加 `--require-review-fields <从当前目录解析的路径>`（旧文档不批量补填）；移动或删除时搜清引用并用可重复 `--link-scope <docs-dir>` 一并校验。退出码 `0` 只证明格式和链接合规，不证明设计正确、历史完整或有人批准。

分工：独立评审归 `df-proposal-review`（评审者亲自写，主控不代填、不擅自启动或换人）；交付推进归 `dev-flow`；代码质量归 `df-implement`。

## 参考文档

| 文件 | 用途 |
|---|---|
| `references/discussion.md` | 调查与分轮讨论细则 |
| `references/practices.md` | 按业务领域选契约要素 |
| `references/specification.md` | 规格、风险、验收与自检 |
| `references/lifecycle.md` | 创建、批准、迁移、否决、归档、修链接 |
| `references/supersession.md` | 事实同步与替代旧提案 |
| `templates/proposal-proposed.md` / `templates/proposal-implemented.md` | 新建与收尾模板 |
