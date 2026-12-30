# WopalSpace Ontology

WopalSpace 灵魂、规约与能力基因工具包 — Agent 开发规范、规则体系、技能与工作流。

## 项目定位

WopalSpace Ontology 是一个面向 AI Agent 软件开发的工作空间框架，提供了：

- **Agent 体系**: 核心角色 Agent（wopal 主控、fae 执行、rook 审查、maka 观察与提案）
- **技能体系**: 开发流程、提案、实施、评审、文档与空间治理等技能
- **命令体系**: 空间维护、文档、进化与上下文管理的斜杠命令
- **规则体系**: 开发路由、编码规范、记忆管理与业务规则
- **插件体系**: wopal-plugin 核心插件（记忆、任务、通知）
- **模板与装配**: 类型装配单、空间骨架与文档模板

## 核心工作流

### 统一开发流程（`dev-flow`）

`dev-flow` 是主 Agent 唯一的统一开发入口，按授权来源分流：

```
Proposal（df-proposal，确认评审安排 + 用户批准）
    └─ Delivery: direct ──▶ 直接实施（无 Plan/Task）
    └─ Delivery: plan   ──▶ Plan（Task 与 Done 勾选归 Plan 文档）

Issue（目标项目自身 GitHub 仓库，既定设计内）
    └─ 用户明确授权 ──────▶ 直接实施，或显式选择 Plan
```

交付节点由 Flow Graph 记录（`.wopal-space/flow-graph.json`，空间根仓库纳入 Git 的交付记录）：

```
pending → implementing → validating → done
```

- 实施前完成授权核对并登记节点与工作区；有交付变更时提交并记录 `reviewCommit`
- 按交付里程碑提交 Proposal、Plan 和 Graph；用户验收、正式合入并验证后，先提交完整交付记录再移除节点并提交更新
- 不默认 push，不自动 stash/reset 或覆盖脏区；默认先验收后合并、squash

主要命令（CLI 只读查询与 Flow Graph 记录，Plan/Proposal 由 Agent 直接编辑文档）：

- `wopal space df status|create|update|remove` - Flow Graph 交付节点记录
- `wopal space plan list|view` - 查询 Plan 文档
- `wopal space proposal list|view` - 查询 Proposal
- `wopal space issue list|view` - 查询项目 Issue（写入按 Issue 指南调用原生 `gh`）
- `python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path>` - Plan 机械校验

### 子 Agent 协作

通过 `wopal_task` 工具启动子任务：
- `wopal_task` - 启动任务
- `wopal_task_output` - 查看状态
- `wopal_task_reply` - 通信
- `wopal_task_abort` - 中止
- `wopal_task_finish` - 终结

## 目录结构

```
├── agents/              # Agent 灵魂定义
├── commands/            # 命令规范
├── rules/               # 规则定义
├── skills/              # 技能定义
│   ├── agents-collab/   # Agent 协作
│   ├── dev-flow/        # 统一开发流程入口
│   ├── ontology-evolution/  # 本体维护与能力进化
│   ├── space-master/    # 空间治理、AGENTS.md / README 维护
│   ├── df-proposal/     # Proposal 与生命周期
│   ├── df-proposal-review/
│   ├── df-implement/
│   ├── df-implement-review/
│   ├── dev-doc-master/
│   ├── git-worktrees/
│   ├── dsh-doc/         # 跨引擎 DSH 开发、配置与文档查询
│   ├── dsh-upgrade-plugin/ # 跨引擎 DSH 插件兼容升级与排障
│   └── ...
├── assembly/            # 类型装配单、空间骨架与模板
├── config/              # 空间级 ellamaka 配置
├── plugins/             # 插件（wopal-plugin 等）
├── dsh/                 # DSH 插件包（dsh/plugins/<dsh-xxx>/）
└── docs/                # 设计文档、提案与语言版本
```

## 快速开始

### 初始化空间

```bash
/init
```

### 查看交付节点

```bash
wopal space df status --json
```

### 校验 Plan 文档

```bash
python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path>
```

## 核心能力

### 记忆系统

- 自动蒸馏会话记忆
- 向量检索
- 记忆分类（Profile/Preference/Knowledge/Fact/Gotcha/Experience/Requirement）

### 任务管理

- 子会话生命周期
- 状态通知
- 上下文压缩
- 并发控制

### 规则注入

- 关键词匹配
- Agent 作用域
- 自动加载

## 开发规范

详见 [AGENTS.md](./AGENTS.md)

## 相关文档

- [SKILL.md](./skills/dev-flow/SKILL.md) - 统一开发流程入口
- [agents/wopal.md](./agents/wopal.md) - 主控 Agent 定义
- [plugins/wopal-plugin/AGENTS.md](./plugins/wopal-plugin/AGENTS.md) - 插件开发规范

## License

MIT
