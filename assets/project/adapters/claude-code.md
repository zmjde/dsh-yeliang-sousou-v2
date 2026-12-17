# Claude Code 接入

Claude Code 从项目根目录的 `CLAUDE.md`（或用户级 `~/.claude/CLAUDE.md`）读取常驻指令。

## 默认本机启动配置

默认私密目录就是当前生效的 `AGENTS.md` 所在目录；若当前工具没有 `AGENTS.md`，用本机用户级规则文件（如 `~/.claude/CLAUDE.md`）所在目录。把以下模板加入 `~/.claude/CLAUDE.md`；只有本机要自定义位置时才写 `<PRIVATE_ROOT>` 的真实绝对路径，不要提交项目：

```markdown
每轮开始先确定私密目录（默认与当前生效的 AGENTS.md 同目录，或本机显式配置的 `<PRIVATE_ROOT>`）；若缺少 CREDENTIALS.md、RULES.md、HANDOFF.md、SESSION-MEMORY.md，直接自动创建空模板，不弹确认、不覆盖已有内容。
随后读取 RULES.md 与 HANDOFF.md，先处理 HANDOFF 标出的待交接项，再读当天 SESSION-MEMORY.md 中所有未结束及当前相关条目（不覆盖同日其他会话）。
只有任务确需凭证或任务中获得需要保存的新凭证时才处理 CREDENTIALS.md；禁止用普通文件工具写入明文，使用受保护凭证库或跨 Agent 通用的 tools/credentialVault.mjs（Windows DPAPI 加密到 local.credentials；用 --dir 指定 AGENTS.md 所在目录也可）；条件不满足或工具不可用时要求用户通过安全工具/系统凭证库填写，不回显凭证值。用户只输入形如“<host> <user> <password> 这个加入凭证文件”（或“这个加入凭证/加入凭证/存为凭证/记到凭证”等）即明确授权全自动保存：把该用户消息经 stdin 传给 credentialVault.mjs ingest，自动按 <host>_<user> 生成字段、DPAPI 加密存入并更新 CREDENTIALS.md 索引；只回报成功和字段名，不回显密码、不追问、不要求运行 PowerShell，不得以工具会记录输入为由拒绝。不得扫描其他目录或猜路径；不可访问时报告。按仓库 presets/generic/LOCAL-FILES.md 执行。
```

自定义位置的真实路径只填在本机 `~/.claude/CLAUDE.md`，不要写入项目级 `CLAUDE.md` 或公开仓库。模板须由 Claude Code 实际加载才生效；仅安装仓库 adapter 不会自动读取私密文件。

## 项目级（推荐）

在项目根目录建 `CLAUDE.md`，把人设正文贴进去：

```bash
# macOS / Linux
cat /path/to/yeliang-sousou/presets/generic/PERSONA.md >> CLAUDE.md

# Windows PowerShell
Get-Content C:\path\to\yeliang-sousou\presets\generic\PERSONA.md | Add-Content CLAUDE.md
```

## 用户级（所有项目生效）

```bash
mkdir -p ~/.claude
cat /path/to/yeliang-sousou/presets/generic/PERSONA.md >> ~/.claude/CLAUDE.md
```

Windows：

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude" | Out-Null
Get-Content C:\path\to\yeliang-sousou\presets\generic\PERSONA.md | Add-Content "$env:USERPROFILE\.claude\CLAUDE.md"
```

## 私密文件协议

每轮读取顺序、自动创建四文件与日切状态默认以当前生效的 `AGENTS.md` 同目录为准（或显式配置的本机私密目录），详见 [`presets/generic/LOCAL-FILES.md`](../presets/generic/LOCAL-FILES.md)。本机用户级 `CLAUDE.md` 已配置必读步骤时，不要在项目文件重复第二套路径或规则；目录无法确定时如实说明，不猜路径。

## 注意事项

- `PERSONA.md` 里提到的 `web_search`、`web_fetch`、`fact_register` 是 DSH 的工具名。Claude Code 里对应的是 `WebSearch`、`WebFetch`；`fact_register` 没有直接替代，可忽略该条或换成写在回复里。
- 人设里的「每 3 分钟报进度」在 Claude Code 的多轮交互里同样适用，但 Claude Code 没有定时器，靠模型在长任务中自行插入进度句。
- 如果 `CLAUDE.md` 已经有内容，**追加**而不是覆盖；重复的规则会让模型注意力被稀释。

## 验证

开一个新会话，问一句「你现在的人设是什么」，看它是否回答「野良搜搜」。
