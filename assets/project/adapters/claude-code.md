# Claude Code 接入

Claude Code 从项目根目录的 `CLAUDE.md`（或用户级 `~/.claude/CLAUDE.md`）读取常驻指令。

## 必需的本机启动配置

每台机器在用户级 `~/.claude/CLAUDE.md` 中配置一次私密根目录（绝对路径只留在本机，不提交项目）：

```markdown
本机私密根目录：<PRIVATE_ROOT 的本机绝对路径>
每轮读取该目录 RULES.md 与 HANDOFF.md；先处理 HANDOFF 标出的待交接项，再读当天 SESSION-MEMORY.md 中所有未结束及当前相关条目（不覆盖同日其他会话）。只有任务确需凭证时才读 CREDENTIALS.md；需定位规则时才读 LOCAL.md。不得扫描其他目录或猜路径；不可访问时报告未配置/不可访问。按仓库 presets/generic/LOCAL-FILES.md 执行。
```

将真实路径只填入本机 `~/.claude/CLAUDE.md`，不要填入项目级 `CLAUDE.md` 或提交公开仓库。

将 `<PRIVATE_ROOT>` 替换为本机私密目录，勿把含真实路径的用户级文件复制到项目仓库或公开分享。用户级指令加载后才算启用；仅安装仓库 adapter 不会自动读取私密文件。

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

每轮读取顺序和日切状态以用户级启动规则中配置的本机私密根目录为准，详见 [`presets/generic/LOCAL-FILES.md`](../presets/generic/LOCAL-FILES.md)。本机用户级 `CLAUDE.md` 已配置必读步骤时，不要在项目文件重复第二套路径或规则；缺失时报告未配置，不猜路径。

## 注意事项

- `PERSONA.md` 里提到的 `web_search`、`web_fetch`、`fact_register` 是 DSH 的工具名。Claude Code 里对应的是 `WebSearch`、`WebFetch`；`fact_register` 没有直接替代，可忽略该条或换成写在回复里。
- 人设里的「每 3 分钟报进度」在 Claude Code 的多轮交互里同样适用，但 Claude Code 没有定时器，靠模型在长任务中自行插入进度句。
- 如果 `CLAUDE.md` 已经有内容，**追加**而不是覆盖；重复的规则会让模型注意力被稀释。

## 验证

开一个新会话，问一句「你现在的人设是什么」，看它是否回答「野良搜搜」。
