---
name: dev-flow AGENT RULES
description: 组织开发和校验 Plan 的模块守则
maintenance: 只保留本目录独有的长期约束。维护本文件必须遵循 space-master 的守则维护规范。 Maintaining this file must follow the agent-rules maintenance specification in space-master.
---

# Agent Rules — dev-flow

继承 [本体守则](../../AGENTS.md)。

## Scope and Owning Design

- 本目录维护开发流程、操作参考、Plan 模板、文档校验和正式交付检查。[所属设计](../../docs/DESIGN-coding-workflow.md)。

## Local Constraints and Traps

- `verify-plan.py` 只读单个 Plan。不查 Graph、不调用 CLI、不改文件、不推进状态。文档格式合格不是批准或任务完成证据。
- `verify-flow.py` 复用文档校验和只读 CLI/Git；不得写入 Graph、文档、Git index 或其他状态，不得用自造解析规则替代文档校验。
- Python 校验与 SDK 查询对共享字段的解释一致。仅用于文档门禁的检查留在技能内，不为查询另造质量门禁。

## Local Verification

- 新增或修改本模块测试时，每个用例必须围绕一个明确的契约断言可观察的结果或错误；期望值由独立确定的输入和结果推导，不得由另一套被测实现生成或用作标准答案。按契约选择最低成本的充分边界，优先直接调用函数；只有 CLI 参数、退出码和输出契约才启动子进程。常规单元测试不得依赖宿主安装的 Wopal CLI、Git 仓库、空间注册或其他真实环境，确需验证真实边界时使用可控的测试夹具和隔离环境。
- 修改 Plan 或流程检查时，必须在本体仓库根目录运行 `python3 -m pytest skills/dev-flow/tests/python/ -v`（或在外部调用时显式传 `--rootdir=<ontology-root>`），避免从空间根目录扫描无关目录或软链；默认 `python3` 缺少 `pytest` 时，使用已装 `pytest` 的虚拟环境或 `uv run --with pytest python3 -m pytest`。检查通过和拒绝样本；校验边界变化同时核对所属设计。真实 CLI 兼容检查须显式提供 `WOPAL_FLOW_TEST_CLI`（可执行文件的绝对路径），测试只注册隔离空间。

## User-Supplied Rules

(None)
