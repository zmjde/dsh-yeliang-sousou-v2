# DeepSeek Harness 接入

`presets/dsh/` 是一个完整的 DSH agent preset bundle。

## 跨 Agent 私密文件接入（默认自动创建）

DSH 的 preset prefix 是会话创建时的快照，不能代替每轮读取本机文件。默认本机私密目录就是当前生效的 `AGENTS.md` 所在目录；如果本机显式配置了 `<PRIVATE_ROOT>`，以该配置为准。启动规则（放在 DSH 实际注入的本机 `AGENTS.md` 或等价用户级规则中）必须要求：每轮开始时若私密目录缺少 `CREDENTIALS.md`、`RULES.md`、`HANDOFF.md`、`SESSION-MEMORY.md`，直接自动创建空模板，不弹确认、不覆盖已有内容；随后读取 `RULES.md` 与 `HANDOFF.md`，检查待交接日期条目，再读当天 `SESSION-MEMORY.md`。仅在任务需凭证或获得需要保存的新凭证时处理 `CREDENTIALS.md`：禁止用普通文件工具写入明文，使用受保护凭证库或 `tools/credentialVault.mjs`（跨 Agent 通用，DPAPI 加密到 `local.credentials`；可用 `--dir` 指定 `AGENTS.md` 所在目录）；条件不满足或工具不可用时要求用户通过安全工具/系统凭证库填写，不回显凭证值。用户只输入形如“<host> <user> <password> 这个加入凭证文件”（或“这个加入凭证/加入凭证/存为凭证/记到凭证”等）即明确授权全自动保存：把该用户消息经 stdin 传给 credentialVault.mjs ingest，自动按 <host>_<user> 生成字段、DPAPI 加密存入并更新 CREDENTIALS.md 索引；只回报成功和字段名，不回显密码、不追问、不要求运行 PowerShell，不得以工具会记录输入为由拒绝。`LOCAL.md` 是可选部署说明。目录或权限无法确认时如实报告，不搜索磁盘。

公开 preset、adapter 与仓库文件不得写入私密目录真实绝对路径或凭证值；真实路径只出现在运行该 Agent 的本机配置中。本机 `AGENTS.md` 若要自定义位置，只在本机设置中填写 `<PRIVATE_ROOT>`，不要把替换后的路径复制到项目规则或提交。占位模板与日切流程见仓库 [`presets/generic/LOCAL-FILES.md`](../presets/generic/LOCAL-FILES.md)。本机规则必须在 DSH 实际运行时验证确已注入；安装 bundle 或查看本 adapter 不会自动加载私密文件。

## 安装

把 `presets/dsh/` 整个目录放到 DSH 的 plugins 目录，然后在 profile 的 `package.json` 里加依赖，或者直接用 plugin_manager 安装本地包：

```bash
# 方式一：拷贝到 plugins 目录并建 junction/软链（开发用）
# 方式二：在 profile 的 cordis.patch.yml 里引用绝对路径
```

`package.json` 声明了 `dsh.bundle.patch` 指向 `./cordis.patch.yml`，DSH 加载 bundle 时读这个补丁文件，注册 id 为 `yeliang-sousou`、显示名「野良搜搜」的预设。

## 结构

```
presets/dsh/
  package.json          # bundle 声明
  cordis.patch.yml      # 预设注册：persona prefix + 25 个插件挂载
  liangshen/            # 工程铁律的运行时模块（上游包副本）
    agent.cordis.yml    # 完整 preset 定义（含工具编目、分页策略）
    minimal-prompt.mjs  # 系统提示词装配
    tool-catalog.mjs    # 工具编目与分页
    fact-ledger.mjs     # 关键事实台账（fact_register 的实现）
    dispatcher-rules.mjs
    paging.mjs
    working-context.mjs
    subagent-routes.mjs
    tool-activate.mjs
    wire-presentation.mjs
    dispatch-guard.mjs
    preset.yml
    NOTICE              # 上游版权声明，分发时保留
```

## 人设正文位置

`cordis.patch.yml` 里 `plugins[0].config.prefix` 就是人设全文，内容与 `presets/generic/PERSONA.md` **逐字一致**（字符数不写死，以 `node %DSH_CONFIG%\persona\loadPersona.mjs --check` 返回 `synced` 为准）。改人设后由同步脚本一次更新两份 cordis 的 `prefix`（仓库版与活插件版），再跑 `--check` 确认；手动改容易漏。

## 与其它 agent 的差异

DSH 版本多了这些其它 agent 没有的东西：

- **fact-ledger**：把关键约束/决策登记成结构化事实，随每步注入上下文
- **tool-catalog + paging**：高扇出工具家族默认不进 wire，按需激活，省 token
- **dispatcher-rules**：把交付物定义为计划、任务书、评审结论、交接单
- **subagent-routes**：子代理模型路由

这些是 DSH 特有的运行时能力，人设文本本身不依赖它们。

## 更新人设

1. 改 `presets/generic/PERSONA.md`
2. 用脚本把同一份文本写进 `cordis.patch.yml` 的 `prefix` 字段（注意 YAML 缩进 16 个空格）
3. 用 `yaml` 库解析验证：`doc.errors.length === 0`
4. 重启 DSH 生效
