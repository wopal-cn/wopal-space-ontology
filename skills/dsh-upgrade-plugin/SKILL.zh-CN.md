---
name: dsh-upgrade-plugin
description: 当已安装的 DSH 插件在 DSH 升级后无法加载，或需要安装、重装、排查、修复、重新启用、升级或检查 Profile 插件与当前运行 DSH 版本的兼容性时使用。
---

# 升级已安装插件（中文审阅版）

> 与英文运行时真相源 `SKILL.md` 保持语义一致；上游基线 `dsh-v0.3.0-rc.1`（`bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`）。

加载本技能不代表获得修改授权；除非用户要求安装、升级或修复，否则只输出报告。

## 0. 确认目标安装与可用工具

执行任何改动前，先确认唯一目标实例（官方独立版 DSH 或 Ellamaka 内置 DSH）、运行版本、Home、Profile 与控制入口。维护 Ellamaka 内置版、两实例并存或 DSH 无法启动而在 Native 引擎操作时，先读 `../dsh-doc/references/ellamaka.md`；在线 `plugin_manager` 不可用时，遵循其中的官方界面或停机 CLI 路径。目标不明时仅做只读诊断。

## 普通安装与升级（默认路径）

用户只要求安装、重装或更新已知插件，且没有兼容性拒绝或接口破坏的证据时，直接准备、安装、验证：

- Ellamaka：执行 `../dsh-doc/references/ellamaka.md` 中的三步安装流程。它优先于通用本地目录安装说明。
- 官方独立版：按 `../dsh-doc/references/host-plugin.md` 中的官方插件管理方式操作，遵循实际工具返回的结果。

完成安装验证及适用的旧包备份后结束；Ellamaka 只在报告备份时询问是否删除，不等待删除决定才算升级完成。无需研究 DSH 升级指南、宿主项目源码或内部 SOP，不重复仍然有效的构建和验证。普通安装失败只排查实际错误；只有出现兼容性拒绝、DSH 升级后的接口破坏或明确的兼容性调查任务，才进入下述官方流程。

## 官方兼容性排障流程

DSH 会拒绝声明不兼容运行版本的插件（跳过整个 Bundle 或禁用单个插件行）。

## 1. 定位被拦截项

结合 `list_bundles`、`list_plugins` 与启动日志（`disabling profile plugin` / `skipping profile bundle`）确认被拒包名、解析版本、`source` 及兼容范围。注意 `enabled` 只代表保存的选择状态，不代表兼容性通过。

## 2. 分类

阅读 `../dsh-doc/references/upgrading.md`，区分：
- **声明过时**：兼容范围排除了实际可运行版本，且升级指南无相关破坏项；
- **接口破坏**：插件使用了已被重命名、移除或变更的接口。

## 3. 执行修复

- **`link:` / `file:` 源**：按升级指南修复可维护源码并重新构建；Ellamaka 本地包须在同一次授权任务中按 `../dsh-doc/references/ellamaka.md` 执行升版、构建、目标 `$WOPAL_HOME/dsh/plugins/` 稳定 `file:` 制品安装、验证与安全旧包清理；禁止以源码 checkout 作为安装依赖。修改版本声明前先读 `../dsh-doc/references/dsh-version.md`。
- **注册表包**：安装满足兼容校验的发行版，严禁直接修改 Profile `node_modules` 中的副本。
- **DSH 宿主/闭包本身**：如实上报，不编辑宿主或产品闭包文件。

## 4. 重新启用与验证

恢复被拦截行并按 `application`/`nextStep` 验证生效，重新查询 `list_bundles` 与 `list_plugins` 并执行一次实际操作。Ellamaka 本地包更新验收成功后，按 `../dsh-doc/references/ellamaka.md` 完成旧制品清理，不遗留不需要的旧包。报告前后版本、兼容声明变化与剩余风险；版本豁免只是风险接受，不是修复。
