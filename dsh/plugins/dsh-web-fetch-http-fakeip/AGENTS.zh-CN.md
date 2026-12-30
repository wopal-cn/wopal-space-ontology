---
name: dsh-web-fetch-http-fakeip
description: 官方 dsh-web-fetch-http 的 @wopal fork 插件——双运行时（ellamaka/官方 dsh）安装与依赖解析边界、fork 修改约束与验证要求
---

# dsh-web-fetch-http-fakeip — Agent Rules

官方 `@deepseek-ai/dsh-web-fetch-http` 的 fork：放行 Clash TUN fake-ip 段
（198.18.0.0/15）使 `ctx.web` / `web_fetch` 在用户代理环境下可用，其余 SSRF
防护全部保留。本包直接修改 `lib/index.js`，无独立构建链。

权威文档：

- 上游参考源码（记录的上游版本，与本地发行版本独立）：`labs/ref-repos/deepseek-harness/`（下称 REF）
- 替换契约：`cordis.patch.yml` 头部注释（禁改 `name`、先 disable 后 insert 新 id）

## Plugin dependency resolution (highest priority)

两个运行时共用同一个安装器：官方 pluginManager 的 pnpm，作用于 profile
自己的 `package.json`。`ellamaka dsh plugin add <dir>` 直接转发给它。本包是
标准 dsh bundle，不需要任何特殊打包；但 spec 形式决定装进 profile 的东西
（在 dsh 0.2.0-rc.2 实测）：

- **`file:<abs>`**：把包按 `files` 字段拷进 `<profile>/node_modules/`，
  并在那里安装它的 `dependencies`。`ellamaka dsh plugin add <dir>` 记录的就
  是这种；有 registry 依赖的包也只能用这种。
- **裸路径**：记为 `link:<abs>`，即指向源码目录的软链。它的
  `dependencies` **不会安装**，任何 `import` 都会 `ERR_MODULE_NOT_FOUND`。
  只适用于运行时 import 全部另有出处的包的边改边测。

由此得到的规则：

- **registry 依赖**（`dependencies`）只在 `file:` 安装时装进 profile，且只放
  真正的第三方包；把 `@deepseek-ai/*` 写在这里会让宿主已有的模块多出一份实
  例，且插件内部解析会命中 profile 那份。
- **peer**（`peerDependencies`）由 dsh loader 从安装作用域解析，与 spec 形式
  无关：`link:` 安装同样能解析。不存在也不需要任何逐插件链接步骤。
- **pnpm** 是宿主前置条件，与官方 `dsh` CLI 一致：双方都不随包分发、也不代
  为安装。缺失 `pnpm` 时安装入口直接给出明确报错。
- **源码目录保持 `file:` 会拷贝的内容干净**：安装只取 `files` 字段，因此
  `node_modules/`、`pnpm-lock.yaml` 属本地开发状态，不进版本控制。`lib/` 相反：
  本 fork 直接分发编译产物、没有源码构建链，`lib/index.js` 与
  `lib/types/**/*.d.ts` 就是运行时，必须提交。不要在此处做任何 peer 实体化
  （旧 `pnpm run link-peers` 那类）或 `npm install`，都不需要。

## Fork modification constraints

- fork 修改点必须携带 `// Fork (dsh-web-fetch-http-fakeip): ...` 注释锚点，
  说明修改意图与放行范围；与上游 diff 保持最小。
- 升级上游版本时：重新套用全部 Fork 锚点修改，不得引入锚点之外的改动。

## Verification requirements

本包无测试链，验证按目标运行时执行：

- Ellamaka：`.wopal/docs/DESIGN-distribution.md` 与 `dsh-doc/references/ellamaka.md` 的分发契约优先于上文历史目录 spec 示例。发布变化后的包须递增独立版本（上游兼容信息另行记录），通过官方管理器从 `$WOPAL_HOME/dsh/plugins/<package name>/<version>/` 安装稳定 `file:` 制品，验证激活与用户资产后按统一分发契约备份已取代且无引用的旧包至 `$WOPAL_HOME/backups/dsh/plugins/`，未经用户明确同意不删除备份。优先热加载；确需重启时只由用户执行。
- 官方 dsh：在**隔离副本**的 `$DSH_HOME` 下 `dsh web` 启动验证插件树
  零错误；禁止对着任何 live home 做启动实验。
- 每次修改后核对：`cordis.patch.yml` 的 disable/insert 对与上游 provider id
  的对应关系未被破坏。
