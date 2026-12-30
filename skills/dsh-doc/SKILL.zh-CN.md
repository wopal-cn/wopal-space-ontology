---
name: dsh-doc
description: 当任务需要查询当前运行 DSH 安装的真实功能、配置、插件、预设、工具或 Cordis API 事实时使用；也用于设计、评审、构建、安装、启用或调试 DSH 插件、Bundle、MCP 连接、Agent 预设、图标/详情页、工具或技能，以及向新版本 DSH 升级插件或 Profile。加载本技能不授予任何修改文件或 Profile 的权限。
---

# DeepSeek Harness 文档（中文审阅版）

> 与英文运行时真相源 `SKILL.md` 保持语义一致；上游基线 `dsh-v0.3.0-rc.1`（`bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`）。

从目标安装版本的文档与源码核实事实，不靠记忆猜测；通过安装到目标 Profile 的 Bundle 扩展 DSH。

加载本技能不代表获得修改授权。仅当用户明确要求变更 DSH 或 Profile 时，才写入 Bundle 文件、执行 `plugin_manager` 变更或修改预设。提问、设计与评审场景仅执行只读查询并报告结果。

只要求安装、重装或升级已知插件时，直接走 `dsh-upgrade-plugin` 的普通安装路径。Ellamaka 本体本地包使用 `references/ellamaka.md` 的稳定安装包流程，而非通用本地目录安装方式。没有实际兼容性问题时，不进入 DSH 运行时升级排障。

## 先确认目标安装

Agent 所在引擎与待维护的 DSH 安装实例是两个独立维度。执行任何写操作前，先确认唯一目标实例、运行版本、安装锚点、Home 目录、Profile、包身份及当前可用工具：

- 维护 **Ellamaka 内置 DSH** 或两类实例并存时，先读取 `references/ellamaka.md`。禁止根据 `PATH`、`cwd` 或缺失环境变量猜测目标。
- 在线工具（`cordis_inspect`、`plugin_manager`）不可用时（例如在 Native 引擎中或 DSH 无法启动），改用 `references/ellamaka.md`（Ellamaka）或官方独立版 CLI 诊断。
- 无法唯一确认目标时，停在只读诊断并向用户说明缺失信息。

## 事实查询顺序

1. 若当前可用 `cordis_inspect`，优先实时检查 Service 方法、Event 模式、Config Schema、`packageDir`、可见工具与 Client Slot。
2. 按 `references/locate-docs.md` 定位目标安装版本的文档与源码。
3. 无法核实时如实标注未验证项，不得为获取工具而修改预设或 Profile。

## 按需阅读

完整引用表与模板清单以英文 `SKILL.md` 为准；Ellamaka 专属路径、CLI、配置契约、角色装配与离线恢复集中见 `references/ellamaka.md`。

遇到当前版本拒绝加载已安装插件时，请加载 `dsh-upgrade-plugin` 技能。
