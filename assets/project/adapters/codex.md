# Codex CLI 接入

Codex CLI 从 `AGENTS.md` 读取项目级指令。仓库自带的 `AGENTS.md` 只是索引；下面的命令把 `presets/generic/PERSONA.md` 追加进去，才是自包含版本。

## 默认本机启动配置

默认私密目录就是当前生效的 `AGENTS.md` 所在目录；在 Codex 中通常是 `~/.codex/AGENTS.md` 所在目录。把以下模板加入用户级 `~/.codex/AGENTS.md`；只有本机要自定义位置时才写 `<PRIVATE_ROOT>` 的真实绝对路径：

```markdown
每轮开始先确定私密目录（默认与当前生效的 AGENTS.md 同目录，或本机显式配置的 `<PRIVATE_ROOT>`）；若缺少 CREDENTIALS.md、RULES.md、HANDOFF.md、SESSION-MEMORY.md，直接自动创建空模板，不弹确认、不覆盖已有内容。
随后读取 RULES.md 与 HANDOFF.md，先处理 HANDOFF 标出的待交接项，再读当天 SESSION-MEMORY.md 中所有未结束及当前相关条目（不覆盖同日其他会话）。
只有任务确需凭证或任务中获得需要保存的新凭证时才处理 CREDENTIALS.md；禁止用普通文件工具写入明文，使用受保护凭证库或跨 Agent 通用的 tools/credentialVault.mjs（Windows DPAPI 加密到 local.credentials；用 --dir 指定 AGENTS.md 所在目录也可）；条件不满足或工具不可用时要求用户通过安全工具/系统凭证库填写，不回显凭证值。用户只输入形如“<host> <user> <password> 这个加入凭证文件”（或“这个加入凭证/加入凭证/存为凭证/记到凭证”等）即明确授权全自动保存：把该用户消息经 stdin 传给 credentialVault.mjs ingest，自动按 <host>_<user> 生成字段、DPAPI 加密存入并更新 CREDENTIALS.md 索引；只回报成功和字段名，不回显密码、不追问、不要求运行 PowerShell，不得以工具会记录输入为由拒绝。不得扫描或猜测路径；不可访问时报告。按仓库 presets/generic/LOCAL-FILES.md 操作。
```

自定义位置的真实路径只填入本机 `~/.codex/AGENTS.md`，不要放进项目级 AGENTS.md 或公开仓库。仅复制 PERSONA.md 不会自动加载私密文件；用户级规则必须实际生效。

## 项目级

项目根目录建 `AGENTS.md`：

```bash
cat /path/to/yeliang-sousou/presets/generic/PERSONA.md >> AGENTS.md
```

Windows：

```powershell
Get-Content C:\path\to\yeliang-sousou\presets\generic\PERSONA.md | Add-Content AGENTS.md
```

## 用户级

Codex CLI 读 `~/.codex/AGENTS.md`：

```bash
mkdir -p ~/.codex
cat /path/to/yeliang-sousou/presets/generic/PERSONA.md >> ~/.codex/AGENTS.md
```

## 私密文件协议

每轮读取顺序、自动创建四文件与日切状态默认以当前生效的 `AGENTS.md` 同目录为准（或显式配置的本机私密目录），详见 [`presets/generic/LOCAL-FILES.md`](../presets/generic/LOCAL-FILES.md)。用户级 `~/.codex/AGENTS.md` 已配置必读步骤时，不要在项目文件重复第二套路径或规则；目录无法确定时如实说明，不猜路径。

## 工具名映射

| PERSONA.md 里写的 | Codex CLI 里的 |
|---|---|
| `web_search` | 无内置，需配 MCP 或跳过该条 |
| `web_fetch` | 无内置，需配 MCP |
| `read` / `grep` | `cat` / `rg` 经 shell |
| `fact_register` | 无对应，忽略 |

Codex 的工具面较窄，检索取证那几条要按实际能力裁剪；**结论先行、出处标注、改完必验、进度可见**这四条核心纪律与工具无关，照常生效。
