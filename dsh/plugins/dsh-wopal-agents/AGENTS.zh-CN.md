---
name: dsh-wopal-agents
description: WopalSpace 多角色 DSH 插件（@wopal/dsh-wopal-agents）——锁定 DSH 0.3.0-rc.1 兼容约束、lib 产物提交纪律、file: 快照安装、受保护的 Web Profile 配置写入与隔离验证规范
maintenance: 仅在出现代码、测试与 DESIGN 无法承载的长期约束时维护。只记录会改变未来 Agent 决策的规则，不写一次性任务、实现事实或可从代码推导的内容。每次修改须同步更新 AGENTS.md 并保持标题与规则完全一致。
---

# Agent Rules — dsh-wopal-agents

## Canonical References

- 上级守则：`.wopal/AGENTS.md`
- 分发设计：`.wopal/docs/DESIGN-distribution.md`
- 模块设计：`.wopal/docs/DESIGN-dsh-wopal-agents.md`

## Build and Committed Artifacts

- `lib/` 是随 `file:` 安装分发的运行产物，只要修改了 `src/`，就必须重新构建并将 `lib/` 提交进 Git。
- 严禁提交 `node_modules/` 或 `pnpm-lock.yaml`。
- 严禁将 `@deepseek-ai/*` 放入 `dependencies`；必须放在 `peerDependencies`，由宿主闭包提供唯一运行时实例。
- `engines.dsh` 与 `@deepseek-ai/dsh*` peer 须精确锁定到 Ellamaka 支持的目标 DSH 版本（`0.3.0-rc.1`）。由于 `engines.dsh` 启用了预发布 semver 校验，写成 `^0.3.0` 会拒绝 `0.3.0-rc.1`。

## Development Commands

| 场景 | 命令 |
|---|---|
| 构建 Host 与 Client 产物 | `npm run build` |
| Host 与 Client 类型检查 | `npm run typecheck` |
| 运行单元与集成测试 | `npm test` |
| 校验已提交 `lib/` 与 `src/` 一致 | `npm run check:lib` |

## Quality Gates

| 门禁 | 命令 | 阻塞条件 |
|---|---|---|
| 类型检查 | `npm run typecheck` | 存在任意类型错误 |
| 构建产物一致性 | `npm run check:lib` | `lib/` 与重新构建结果不一致 |
| 测试 | `npm test` | 存在任意失败用例 |

测试遵循 `.wopal/rules/testing.md`（**Testing Best Practices**）。所有运行时、安装与 PTC 验证一律使用 `.wopal-space/.tmp/` 下的隔离 `WOPAL_HOME` / `DSH_HOME`，严禁向用户真实 `~/.wopal` 或 Web Profile 写入测试状态。

## Role and Config Discipline

- `wopal/`、`fae/`、`rook/` 下的 `preset.patch.yml` 由 `wopal-agents` Host 插件动态读取并通过 `ctx.agentPresets.register()` 注册。严禁将其同时列入 `package.json` 的 `dsh.bundle.patch`（重复注册会导致 Preset 挂载失败）。
- 所有 `wopal-agents` 用户偏好的写入与重置都必须经过受保护的 `ctx.configEditor.edit(...)` 回调，并在锁内重新校验 Home/overlay 层覆盖。严禁手写 YAML 或调用 ConfigEditor 私有实现。
## Release and Compatibility Discipline

- 发布或安装前必须通过上述质量门禁及 `npm pack --dry-run`，按 [分发设计](../../../docs/DESIGN-distribution.md#dsh-bundles-and-profile-boundary) 核对制品、版本、源码提交与目标 DSH 版本；不得以开发目录作为运行态依赖。
- 只允许经用户授权，通过已核实的目标 Web Profile 在线官方插件管理器或离线产品 CLI 进行显式 `file:` 快照安装。运行中不得从引擎外改写 Profile，不得直接运行 pnpm 或创建 `link:` / 跨目录软链接。正式或验收安装均先将已验证源码打包为版本化 `.tgz`，保存到目标 `$WOPAL_HOME/dsh/plugins/`，同一次授权任务内从该稳定位置进行 `file:` 安装。禁止直接从源码 checkout 安装或覆盖制品。每次发布变化后的包须递增并提交 `package.json` 的 SemVer（兼容修复升 Patch、兼容功能升 Minor、不兼容契约升 Major），先核对已发布/已安装版本。仅使用 `<package name>/<version>/` 目录，有 scope 时按完整 scope/name；DSH 兼容性及源码提交放元数据。完全相同的制品可复用，无需升版或重装；同版本不同内容必须拒绝。
- 更新前确认无活动任务及可恢复的 Git 来源。配置、会话、凭据与授权记录均是用户资产，兼容更新不得覆盖或删除；破坏性变更必须提供迁移说明并遵循既有 DSH 升级 SOP 的只读核查、用户确认、备份、停用、迁移和验证纪律，不擅自升代；按照管理器结果优先热加载，实测新代码和配置生效。仅在官方返回 `restart-required` 或经诊断确认无法热加载时请求用户重启；失败不得假报成功。验证依赖声明、锁文件、实际解析目录及依赖修复不依赖源码 worktree。安装不得要求保留 worktree 或集成后重装。实际激活、功能及用户资产验证成功后，在已授权安装任务内按统一分发契约自动备份同包已取代、目标 Home 全部 Profile 依赖声明和锁文件均无引用且无恢复或在途操作需求的受管旧制品至 `$WOPAL_HOME/backups/dsh/plugins/`，报告备份路径及大小，询问是否删除；未经用户明确同意不删除；保留有引用、状态不明、用户自行保存或归属未知的制品，不重命名在用历史路径或仅为整理目录强制重装。
- 每次 Ellamaka 内置 DSH 升级都必须同步检查本插件及公共 DSH 维护技能，按目标版本真实依赖重新构建、测试并验证隔离 Profile 安装、热加载和核心会话能力；不得仅放宽兼容声明或豁免检查。未提供兼容制品及验证证据，不得将配套升级报为完成。
