# 野良搜搜V2

独立 DSH 插件项目。保留原「野良搜搜」的检索取证人设、工程铁律、完整 preset 工作方式和 Liangshen 运行时模块，新增项目资料的只读浏览工具。

- DSH 插件包：`@local/dsh-yeliang-sousou-v2`
- 预设显示名：`野良搜搜V2`
- 预设 ID：`yeliang-sousou-v2`
- 来源快照：`zmjde/yeliang-sousou` 的 `main` 分支（见 `assets/manifest.json`；V2 按原项目 `presets/generic/PERSONA.md` 同步通用行为，逆向任务通过项目浏览工具按需读取清单中的 `presets/generic/REVERSE-ENGINEERING.md`；跨 Agent 凭证库脚本同步在 `assets/project/tools/credentialVault.mjs`）
- 安装方式：DSH profile 依赖链接或 `plugin_manager` 安装本地包目录

## 项目资料只读浏览

`assets/project/` 是对来源仓库已跟踪公开文本文件的完整快照，`assets/manifest.json` 保存来源 commit、相对路径、字节数和 SHA-256 哈希。提供三个工具：

- `yeliang_project_list`：列出打包文件（可按路径过滤）；
- `yeliang_project_search`：只在打包文件中搜索文本；
- `yeliang_project_read`：按清单中的仓库相对路径分段读取。

工具仅使用 bundle 自带的 manifest 与白名单路径，不接受宿主绝对路径或目录遍历。不包含 `LOCAL.md`、`CREDENTIALS.md`、`RULES.md`、`HANDOFF.md`、`SESSION-MEMORY.md`、凭证库、凭据、Git 忽略文件、备份或 profile 运行配置。

## DSH 运行方式

插件包声明 `dsh.bundle.patch: ./cordis.patch.yml`。预设内的 `fact-ledger` 与项目浏览工具均通过 `@local/dsh-yeliang-sousou-v2/...` 包内子路径加载。当前环境的 DSH 不接受工具输出 schema 中的 `minimum`/`maximum`/`minLength` 等额外约束关键词，因此 schema 只保留受支持的类型、属性、required、additionalProperties 与 items 字段。

## 验证

- `agentPresets.list()` 中 `yeliang-sousou-v2` 的 `broken` 为 `null`；
- 预设菜单显示并可选「野良搜搜V2」；
- 实际会话调用 `yeliang_project_list` 得到 38 个公开文件（含按需逆向规范与跨 Agent 凭证库脚本），调用 `yeliang_project_search` 与 `yeliang_project_read` 成功；
- 对 `LOCAL.md`、`../LOCAL.md`、Windows 绝对路径等输入均拒绝。
- 通用规则变更后，V2 的 `assets/project/` 与 `assets/manifest.json` 随源仓库提交同步更新；逆向任务由工具描述引导按需读取 `presets/generic/REVERSE-ENGINEERING.md`。
- 本机四文件（`CREDENTIALS.md`、`RULES.md`、`HANDOFF.md`、`SESSION-MEMORY.md`）按已同步规则的默认位置与自动创建流程处理；全文见快照中的 `presets/generic/LOCAL-FILES.md`。
- 凭证不写入 V2 公开快照或打包；凭证值由跨 Agent 通用脚本 `tools/credentialVault.mjs` 使用 Windows DPAPI 加密到私密目录的 `local.credentials`，`CREDENTIALS.md` 仅存字段索引/说明。

## 许可与归属

- 原野良搜搜项目：MIT，版权声明见 `LICENSE`。
- Liangshen 运行时来自 `@linxin666/dsh-liangshen`（Apache-2.0），归属说明见 `liangshen/NOTICE`。
