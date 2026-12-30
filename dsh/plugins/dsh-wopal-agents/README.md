# `@wopal/dsh-wopal-agents`

WopalSpace 面向锁定版 **DSH `0.3.0-rc.1`** 的三角色协同插件，替代旧声明式包 `@wopal/dsh-presets`。

## 目录结构

- `cordis.patch.yml`：Profile 级覆盖（品牌净化、停用官方 `ui-agent-preset`）并插入稳定条目 `wopal-agents`
- `wopal/`、`fae/`、`rook/`：各自独立的角色声明源（`preset.patch.yml` + `README.md`），由 Host 插件动态读取并组合用户配置后调用 `ctx.agentPresets.register()`
- `src/shared/`：Host 与 Client 共享契约与默认值
- `src/host/`：配置服务、授权领域、工具/技能隔离、委派、模型路由、管理工具与 Remote RPC
- `src/client/`：接管官方预设 UI 入口（过滤 `fae`/`rook`、无重复导航项）并提供 `wopal-agents` 设置页
- `lib/`：已构建并提交进仓库的运行产物（供 `file:` 快照安装直接加载）
- `test/`：单元、集成与隔离 E2E 测试

## 常用命令

```bash
npm run build      # 构建 lib/{host,shared,client}
npm run typecheck  # Host + Client 类型检查
npm test           # 运行 Vitest 测试
npm run check:lib  # 重新构建并检查 lib/ 与 Git 一致
```

## 安装与更新纪律

- 空间分支是源码，不是运行态软链接；修改后须构建并提交 `lib/`，再通过 `ellamaka dsh plugin --profile web` 先卸载旧包、再以 `file:<绝对路径>` 快照安装。
- 停用或卸载本插件包后，官方 `ui-agent-preset` 入口会自动恢复。
- 不修改 DSH 或 Ellamaka 宿主源码，不向用户真实 Profile 写入测试状态。
