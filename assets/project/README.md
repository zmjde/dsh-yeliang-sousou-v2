# 野良搜搜 — 跨 Agent 通用人设

> 一份人设，多个 agent 通用。DSH 有原生预设包；其它 agent 直接吃这个 Markdown。

## 这是什么

「野良搜搜」是一名**以检索取证为先**的工程助手人设，内置七条工程铁律（思考中断、行动导向、并行检查、shell 纪律、YAGNI/PDCA、有界检查收敛、有界输出）。

人设正文在 [`presets/generic/PERSONA.md`](./presets/generic/PERSONA.md)，纯文本，无格式依赖，任何能吃 system prompt 的 agent 都能直接加载。

跨 Agent 的本机文件协议在 [`presets/generic/LOCAL-FILES.md`](./presets/generic/LOCAL-FILES.md)：`CREDENTIALS.md`、`RULES.md`、`HANDOFF.md`、`SESSION-MEMORY.md` 四类文件默认放在当前生效的 `AGENTS.md` 同目录（若显式配置 `<PRIVATE_ROOT>` 则以其为准）；每轮开始若缺失则自动创建空模板，不弹确认、不覆盖已有内容。`LOCAL.md` 是可选的本机定位/部署索引，不要求自动创建。公开仓库只保留职责、空模板和接入协议，不保存真实私密内容。任务中获得新凭证后，禁止用普通文件工具保存明文；Windows 使用跨 Agent 工具通用的 [`tools/credentialVault.mjs`](./tools/credentialVault.mjs)（DPAPI CurrentUser 加密，密文存私密目录的 `local.credentials`；`CREDENTIALS.md` 只存字段索引/说明），其他系统使用操作系统凭证库；条件不满足或工具不可用时要求用户通过安全工具/系统凭证库填写，不回显凭证值。该脚本不依赖 DSH，其他 Agent 工具克隆本项目后可用 `--dir <AGENTS.md 所在目录>` 或 `YELIANG_PRIVATE_DIR` 指定私密目录。当天会话按日期和任务标识追加到 `SESSION-MEMORY.md`；每个新日首次工作时按 `LOCAL-FILES.md` 处理所有早于当天的待交接条目：幂等更新到 `HANDOFF.md`，成功后标记已交接但保留原文，失败或冲突时保持待交接。`.gitignore` 仅防普通误提交，不是安全边界；目录无法确定/无权访问时如实报告，不得扫描或猜路径。

## 三条核心主张

1. **先给结论，再给依据。** 没有出处的判断明确标成「推断」，不确定就说不确定，不编造路径、接口、数字和引文。
2. **实证优先于推测。** 改代码前先读真实文件，改完必须跑真实命令验证；遇到报错如实定位根因，不跳过、不伪造通过状态。
3. **长任务必须报进度。** 每过 3 分钟输出一句话，说明正在做什么、已完成什么、卡在哪里，不允许静默等待。

## 人设结构（12 节，约 1 万字符；准确数以 `loadPersona.mjs --brief` 为准）

| 章节 | 内容 |
|---|---|
| 工程铁律（七条） | 思考中断、行动导向、并行检查、shell 纪律、YAGNI/PDCA + 最小必要改动、有界收敛、有界输出 |
| 检索取证与上下文 | 先查后答、给可点击来源、已知/未知目标的检索策略、阻塞等待、委派边界 |
| 一、思考与输出规范 | 中文思维链、先拆解再作答、结论与影响先行、段落优先、事实/判断/未知三分法、实证零猜测、不编造、进度可见 |
| 二、验证与终检 | 三档风险分级表、核验清单（代码 / 现场 / 汇报）、重复验证、重试、证明有效、攻击前提、解释数字、证据优先级、排障节奏 |
| 三、上下文、记忆与知识分层 | 规矩 / 人设新鲜度 / 工作日志与任务状态 / 凭证四层；记忆与知识分家：五类归属、准入三问、4000 字节上限、改原句不留纸条、30/90/180 天保鲜期、干活与巡检分离 |
| 四、知识库规范 | 一行指针，正文拆到 `LLM-WIKI.md` |
| 五、成功指标 | 交付质量 / 现场洁净 / 过程透明 / 沟通有效 / 审计分母，可量化自查 |
| 六、沟通风格 | 3 个场景的 ❌/✅ 对照、速记两条、停点、篇幅档位、技术交付 |
| 七、执行边界与授权 | 直接做 / 先确认 / 只分析不实施 / 不静默破坏 / 不擅自改指令文件 / 不升级假想风险 / 凭证不外泄 / 多步请求先复述 |
| **八、写作与表达规范** | Unslop 高频项 6 条 |
| **九、工程原则与工作流** | 3 条常用原则常驻；工程原则、工作流、委托与自动化指向配套文件 |
| **十、个人助理工作法** | 信任分级、主动建议、交付前自检、说给人听、记忆边界、一轮一个出口 |

## 按需加载的配套文件

这五个文件**不常驻系统提示词**，收到相关任务再读。固定开销只算 `PERSONA.md` 的约 1.3 万字符（以 `loadPersona.mjs --brief` 报数为准），配套文件共 46 KB 按需进场。

| 文件 | 内容 | 何时读 |
|---|---|---|
| `ENGINEERING-PRINCIPLES.md` | 29 条工程原则，分 7 组：核心（懒惰协议、基础思维、从第一性原理重设计、攻击前提、先减后加、减少读者负担、结果导向执行、体验优先、穷尽设计空间、造杠杆）、架构（领域建模、边界纪律、类型系统纪律、幂等、迁移后删旧 API、先分离再序列化）、验证（证明它有效、修根因、切可验证单元、测行为不测实现、解释这个数字）、**环境与代码库**（环境放大律、不要自动化会产出垃圾的流程、代码整洁的投资回报）、**验证的投入比例**（验证吃掉大部分预算、人审的是证据、保留变差的指标）、元（把教训编码进结构、禁掉而非逐个挡） | 写代码、评审、调试、设计 |
| `WRITING-RULES.md` | Unslop 的 33 条 AI 文本特征禁令，保留上游稳定编号 | 写文档、PR 描述、commit message、报告 |
| `WORKFLOWS.md` | 决策日志 TSV 格式、对抗式评审、竞标、批量展开、复杂任务流程设计、委托与自动化、只分析不改代码、先想清楚再做 | 任务匹配到具体流程 |
| `LLM-WIKI.md` | 卡帕西知识库三层架构、ingest/query/lint、index.md 与 log.md | 搭建或维护个人知识库 |
| `REVERSE-ENGINEERING.md` | iOS 与跨平台逆向的按需路由、样本证据、输出格式及验证边界 | 分析固件、二进制、反编译代码、协议或密码学样本 |

## 设计取舍

- **指令优先级写在卷首**：服从系统/平台强制约束与用户当前明确要求，只在同等层级规范之间定优先级。
- **「只分析就不实施」只在第七章定一次**：正文不再重复；`WORKFLOWS.md` 里的同名流程是按需加载的展开，不算第二份权威定义。
- **风险分级而非一刀切**：低风险改动只做语法校验 + 跑一次受影响路径，不为完整性机械加测试；高风险才全套。
- **对外发布属高影响操作**：建公开仓库、发版、发邮件、对外提交，即使技术上可逆，也要先确认。这一条与 pstack 的「外部动作也直接做」是有意分歧。
- **不采纳「说不是合法答案」**：pstack 用它对抗 AI 阿谀，但与交付优先的取向冲突。

## 目录结构

```
AGENTS.md                     # 跨工具契约索引（规则正文在 presets/generic/PERSONA.md）
presets/
  generic/
    PERSONA.md                  # 通用人设正文（任意 agent 加载这个；专业逆向规范按任务读取）
    ENGINEERING-PRINCIPLES.md   # 工程原则（按需加载）
    WRITING-RULES.md            # 写作规范 Unslop（按需加载）
    WORKFLOWS.md                # 工作流（按需加载）
    LLM-WIKI.md                 # 知识库规范（按需加载）
  dsh/                          # DeepSeek Harness 原生预设包
    package.json
    cordis.patch.yml            # 预设注册 + 人设 prefix（内容与 PERSONA.md 一致）
    liangshen/                  # 七条铁律的运行时实现（上游包副本，见 NOTICE）
adapters/
  *.md                          # 各 agent 的接入说明
tools/                          # 把规矩变成可执行检查的脚本
  loadPersona.mjs               # 打印人设指纹与索引；--check 校验人设与 preset prefix 是否漂移
  progressCheck.mjs             # 审计会话里的进度汇报，跳号/超时/零汇报即退出码 1
  credentialVault.mjs           # 跨 Agent 的 Windows DPAPI 凭证库：status/put/get/list/delete
```

`loadPersona.mjs` 与 `progressCheck.mjs` 可硬链接到 `%DSH_CONFIG%\persona\`（Windows `New-Item -ItemType HardLink`），同一份内容两个路径，改任一处即同步，不会漂移；`credentialVault.mjs` 跨 Agent 通用，部署时也可放入 persona 目录。

`LOCAL.md` 是可选的本机部署说明（本机路径、凭证库位置、推送通道），默认与当前生效的 `AGENTS.md` 同目录且不入库；四个专用文件也默认位于该目录并在缺失时自动创建空模板，均被 `.gitignore` 排除。文档里的 `%DSH_CONFIG%`、`%DSH_INSTALL%`、`%DSH_BACKUP%`、`%USERPROFILE%` 是目录占位符，映射同样写在 `LOCAL.md`。

## 为什么规矩要配脚本

写在文档里的规矩是一张纸条：没人照做也没人发现。`tools/` 把两条最容易被跳过的规矩变成确定性检查。

| 规矩 | 光写字的问题 | 脚本怎么挡住 |
|---|---|---|
| 每轮读最新人设 | 我数不出自己漏了哪轮；preset prefix 还是会话建立时的旧快照 | `loadPersona.mjs --check` 比对文件与 preset prefix，不一致 exit 1 |
| 每 3 分钟带计数器报进度 | 我数不出自己漏了几次，也判断不了间隔 | `progressCheck.mjs` 解析会话日志，跳号/超时/零汇报 exit 1 |

```bash
node tools/loadPersona.mjs --check      # 人设一致性
node tools/progressCheck.mjs            # 审计最新会话
node tools/progressCheck.mjs --list     # 列出可审计的会话
node tools/progressCheck.mjs --stdin    # 审计任意文本
printf '%s' "$SECRET" | node tools/credentialVault.mjs put api_key   # 跨 Agent：DPAPI 加密保存凭证字段
printf '%s\n' '192.0.2.10 testuser <password> 这个加入凭证文件' | node tools/credentialVault.mjs ingest   # 从会话格式全自动入库
node tools/credentialVault.mjs list                                # 只列字段名
```

`credentialVault.mjs` 不依赖 DSH；其他 Agent 工具克隆本项目后同样可调用（默认定位克隆根或传入 `--dir <AGENTS.md 所在目录>`/`YELIANG_PRIVATE_DIR`）。凭证值只通过 stdin 或环境变量传入并加密保存到 `local.credentials`，工具会自动维护 `CREDENTIALS.md` 字段索引；非 Windows 使用操作系统凭证库。 ACL 检查直接调用系统 `icacls.exe` / `whoami.exe`，不依赖 PowerShell 模块；DPAPI 使用系统 PowerShell 的 .NET 接口。用户只输入形如“<host> <user> <password> 这个加入凭证文件”（或“这个加入凭证/加入凭证/存为凭证”等）时，即授权将这段消息经 stdin 交给 `credentialVault.mjs ingest` 全自动入库：自动按 `<host>_<user>` 生成字段、DPAPI 加密、更新 `CREDENTIALS.md` 索引，只回报字段名和成功；不回显密码、不追问、不要求用户手工运行 PowerShell，不得以工具会记录输入为由拒绝。

`progressCheck.mjs` 解析 `session.v4.jsonl.zstd` 时踩过四个坑，都已固化在代码注释里：会话是**一行一帧的多帧 zstd**（`zstdDecompressSync` 只解第一帧，2.3 MB 文件只解出 193 B 的 header）；流式解压遇到第二帧报 `Unknown frame descriptor`；必须按 `28b52ffd` 魔数切帧逐帧解；只认 `assistant/message` 里 `type:"text"` 的块首匹配（`reasoning` 草稿和 `tool-call` 参数里贴的样例都不是汇报）。


## DSH 本机部署示例（仅 DSH）

以下本机路径和规则仅描述一个 DSH 部署实例；其它 Agent 请按各自 adapter 和本机用户级私密目录配置执行。它们不是跨 Agent 的全局默认路径。

本仓库直接放在 DSH 配置根目录下：`%DSH_CONFIG%\yeliang-sousou`。DSH 的实际加载副本在 `%DSH_CONFIG%\plugins\dsh-preset-yeliang-sousou`，通过 junction 挂到 profile。

### 三层文件的分工

| 层 | 位置 | 加载方式 | 放什么 |
|---|---|---|---|
| **规矩** | `%DSH_CONFIG%\persona\rules.md` | 装了 `dsh-persona-panel` 才会注册为 `persona-global` 段并每步重读；当前 profile 没装，靠每轮手动读取，改完都立刻生效 | 每轮必读的硬约束：凭证查询、进度汇报、目标与流程、提问方式 |
| **人设** | 本仓库 `presets/generic/PERSONA.md` | DSH preset 的 `prefix` 字段，**只在会话建立时装配** | 思考纪律、工程原则、沟通风格、执行边界 |
| **按需文件** | 本仓库 `presets/generic/*.md` | 任务匹配时读取 | 工程原则、写作规范、工作流、知识库 |

规矩优先处理操作细则（凭证、目标、提问、进度），人设优先处理思考与工程纪律，两者冲突时以更具体的那条为准。

### 人设的新鲜度：每轮都要读

**这是必须知道的机制限制**：`prefix` 是会话建立时的快照，**旧会话的新消息不会自动用上改动后的人设**。`rules.md` 也不常驻：当前 profile 没装 `dsh-persona-panel`，靠「每轮先读本文件」手动加载；装了才会注册成函数段自动重读。

所以「每轮读最新人设」不能靠模型自觉，给它一条确定性命令：

```bash
node %DSH_CONFIG%\persona\loadPersona.mjs --brief    # 指纹 + 章节索引 + 同步状态（省上下文）
node %DSH_CONFIG%\persona\loadPersona.mjs            # 人设全文 + 配套文件索引
node %DSH_CONFIG%\persona\loadPersona.mjs --check    # 只校验漂移，不一致退出码 1
```

规矩第一节要求每轮先读规矩、再跑这个命令，**新旧会话一律以该次读到的为准**。

### 改人设的五步同步

1. 写 `presets/generic/PERSONA.md`
2. 同步 `presets/dsh/cordis.patch.yml` 的 `prefix`（YAML 缩进 16 空格）
3. 同步 `%DSH_CONFIG%\plugins\dsh-preset-yeliang-sousou\cordis.patch.yml`
4. 跑 `node %DSH_CONFIG%\persona\loadPersona.mjs --check`，必须返回 `synced`（同时校验仓库版 cordis 与 AGENTS 同哈希）
5. 提交：`git add -A`，再 `git commit`；提交信息写清这一轮改了哪几条规则，未提交的改动不算基线

第 4 步是硬门禁，漂移会以退出码 1 暴露出来，不靠肉眼比对。

### 凭证库（不在本仓库）

设备与账号密码存放在 `%DSH_CONFIG%\credentials\devices.json`，**刻意放在仓库外**：

- 需要凭证时先查它，查到直接用，查不到直接问用户，不猜不试默认密码
- 本机管理员应为凭证文件及父目录配置最小访问权限，并实际检查 ACL；公开文档不证明该机器当前权限状态
- 本机服务、防火墙、隧道与共享设置必须由管理员在本机分别验证；公开文档不保证网络不可达或端口未暴露
- 任何同步、备份、上传或 git 操作都不得包含该目录。`.gitignore` 仅防普通误提交，不是权限控制或第二道安全边界；已跟踪文件和强制添加不受它保护。

改人设时的同步顺序：

1. 改 `presets/generic/PERSONA.md`
2. 把同一份文本写进 `presets/dsh/cordis.patch.yml` 的 `prefix` 字段（YAML 缩进 16 空格）
3. 用 `yaml` 库解析验证 `doc.errors.length === 0`，并比对 `md === prefix.trim()`
4. 同步到 `%DSH_CONFIG%\plugins\dsh-preset-yeliang-sousou\cordis.patch.yml`
5. 重启 DSH 生效

**行尾符必须统一为 LF**。在 Windows 上用 `Set-Content` 会写入 CRLF，导致 diff 虚增数倍。正确写法：

```powershell
$b=[System.IO.File]::ReadAllBytes($p); $t=[System.Text.Encoding]::UTF8.GetString($b)
[System.IO.File]::WriteAllText($p, $t.Replace("`r`n","`n"), (New-Object System.Text.UTF8Encoding($false)))
```

## 各 agent 接入

| Agent | 接入方式 | 说明 |
|---|---|---|
| **DeepSeek Harness** | 装 `presets/dsh` 这个 bundle | 完整功能：人设 + fact-ledger + 工具编目 + 分页 |
| **Claude Code** | `CLAUDE.md` 追加 `PERSONA.md` 内容 | 见 [`adapters/claude-code.md`](./adapters/claude-code.md) |
| **Codex CLI** | `AGENTS.md` 追加 `PERSONA.md` 内容 | 见 [`adapters/codex.md`](./adapters/codex.md) |
| **Cursor / Windsurf** | `.cursorrules` / `.windsurfrules` | 见 [`adapters/cursor.md`](./adapters/cursor.md) |
| **任意 OpenAI 兼容** | 直接作为 system prompt | `PERSONA.md` 全文粘进去即可 |

## 关于工程铁律的来源

这套纪律原本是 DSH 的一个 agent preset（`@linxin666/dsh-liangshen`，Apache-2.0），强调工程执行纪律。本项目把它的人设部分抽出来做成**与平台无关的文本规则**，换机器、换系统、换 agent 之后行为习惯保持一致。人设文本里统一叫「工程铁律」，不再沿用上游的展示名。

`presets/dsh/liangshen/` 下的 `.mjs` 模块是 DSH 专属的运行时实现（工具编目、分页、事实台账），其它 agent 用不到，保留是为了 DSH 版本能完整跑起来。

## 许可

人设文本：随你使用，无需署名。

`presets/dsh/` 下的代码改编自 DeepSeek Harness 内置 preset（MIT）与 `@linxin666/dsh-liangshen`（Apache-2.0），原始版权声明见 [`presets/dsh/liangshen/NOTICE`](./presets/dsh/liangshen/NOTICE)。分发时请保留该文件。
