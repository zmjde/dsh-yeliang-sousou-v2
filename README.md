# 野良搜搜V2

独立 DSH 插件。将上游「野良搜搜」通用规则集（GitHub `zmjde/yeliang-sousou`）作为内置公开资料镜像，随源仓库最新 `main` 同步；V2 自身提供 DSH 预设、按需项目资料浏览工具与 DSH 运行方式。

- DSH 插件包：`@local/dsh-yeliang-sousou-v2`
- 预设显示名：`野良搜搜V2`
- 预设 ID：`yeliang-sousou-v2`
- 来源快照：`zmjde/yeliang-sousou` 的 `main` 分支，当前为 `f03a14fbef9cd78afab60153b3ad6d3cfa0e303b`（见 `assets/manifest.json`）
- 安装方式：DSH profile 依赖链接或 `plugin_manager` 安装本地包目录

## 每条消息使用最新规则

V2 根预设 `cordis.patch.yml` 的 persona prefix 不再是静态人设快照，而是 `{{yeliang_persona}}` 模板。`lib/persona-rules.js` 注册名为 `yeliang_persona` 的 scoped prompt 变量，在每次提示词组装（即每条消息/每次模型步）时直接读取 `assets/project/presets/generic/PERSONA.md` 并返回内容。

- 新会话所有消息使用最新同步的 `PERSONA.md`；
- 恢复或重新挂载的旧会话新消息同样按最新 `PERSONA.md` 运行；
- 宿主读取的 `AGENTS.md` 由 DSH 的 agent-instructions 动态重载，旧存活会话的下一条消息也会收到更新后的通用入口规则；
- 若更新了上游，只需同步 `assets/project/` 与 `assets/manifest.json` 并让 DSH 重新加载 V2 插件；无需重新粘贴人设。

## 项目资料只读浏览

`assets/project/` 是来源仓库 Git 跟踪公开文本文件的完整快照，`assets/manifest.json` 保存来源 commit、相对路径、字节数和 SHA-256 哈希。当前快照共 13 个公开文件：`AGENTS.md`、`README.md`、`LICENSE`、`.gitignore`、`presets/generic/` 下的 8 个通用规则/知识文档，以及 `skills/ilinks-bookmarks/SKILL.md`。

Agent 调度/续聊规范通过 `yeliang_project_read` 按需读取 `presets/generic/AGENT-DISPATCH.md`，其工具与会话处理以当轮运行时实际可用能力为准；该通用规范不覆盖 `liangshen/` 独立协调器的路由与执行规则。

提供三个工具：

- `yeliang_project_list`：列出打包文件（可按路径过滤）；
- `yeliang_project_search`：只在打包文件中搜索文本；
- `yeliang_project_read`：按清单中的仓库相对路径分段读取。

工具只使用 bundle 自带的 manifest 与白名单路径，不接受宿主绝对路径或目录遍历。不包含 `LOCAL.md`、`CREDENTIALS.md`、`RULES.md`、`HANDOFF.md`、`SESSION-MEMORY.md`、凭证、被 Git 忽略/未跟踪的数据文件、备份或 profile 运行配置；作为来源仓库公开跟踪文件，`.gitignore` 本身包含在快照中。

## DSH 运行方式

插件包声明 `dsh.bundle.patch: ./cordis.patch.yml`。预设内的 `fact-ledger` 与项目浏览工具均通过 `@local/dsh-yeliang-sousou-v2/...` 包内子路径加载；`liangshen/` 为 V2 保留的 DSH 运行方式模块。当前环境的 DSH 不接受工具输出 schema 中的 `minimum`/`maximum`/`minLength` 等额外约束关键词，因此 schema 只保留受支持的类型、属性、required、additionalProperties 与 items 字段。

上游最新规则已改为跨 Agent 通用文本，新增计划门禁、上下文分层、停止证明与幂等边界，不包含平台专属脚本、适配器或凭证库；V2 不以公开快照形式打包这些内容。凭证值按当前运行宿主提供的安全凭证存储处理。

## 验证

- 对 V2 快照逐文件校验字节数、SHA-256 与上游 `f03a14f...` 的 Git 跟踪文件一致（13 个文件）；
- `lib/index.js` 语法检查通过；`node --check` 校验全部模块；模拟 `systemPrompt` 上下文验证 `yeliang_persona` 变量每次调用都读取最新 `PERSONA.md`；
- 预设 `cordis.patch.yml` 的 prefix 为 `{{yeliang_persona}}`，由独立挂载的 `yeliang-live-persona`（`lib/persona-rules.js`）提供该变量；
- 项目浏览工具对白名单外路径、`../LOCAL.md`、Windows 绝对路径均拒绝。

## 许可与归属

- 原野良搜搜项目：MIT，版权声明见 `LICENSE`。
- Liangshen 运行时来自 `@linxin666/dsh-liangshen`（Apache-2.0），归属说明见 `liangshen/NOTICE`。
