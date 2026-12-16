# Codex CLI 接入

Codex CLI 从 `AGENTS.md` 读取项目级指令。仓库自带的 `AGENTS.md` 只是索引；下面的命令把 `presets/generic/PERSONA.md` 追加进去，才是自包含版本。

## 必需的本机启动配置

在用户级 `~/.codex/AGENTS.md` 中配置本机私密根目录（真实路径只存本机，不提交项目）：

```markdown
本机私密根目录：<PRIVATE_ROOT 的本机绝对路径>
每轮读取该目录 RULES.md 与 HANDOFF.md；先处理 HANDOFF 标出的待交接项，再读当天 SESSION-MEMORY.md 中所有未结束及当前相关条目（不覆盖同日其他会话）。仅当任务确需凭证时读 CREDENTIALS.md；需定位规则时才读 LOCAL.md。不得扫描或猜测路径；不可访问时报告未配置/不可访问。按仓库 presets/generic/LOCAL-FILES.md 操作。
```

真实绝对路径只填入本机 `~/.codex/AGENTS.md`，不要放进项目级 AGENTS.md 或公开仓库。仅复制 PERSONA.md 不会自动加载私密文件；用户级规则必须实际生效。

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

每轮读取顺序和日切状态以用户级启动规则配置的本机私密根目录为准，详见 [`presets/generic/LOCAL-FILES.md`](../presets/generic/LOCAL-FILES.md)。用户级 `~/.codex/AGENTS.md` 已配置必读步骤时，不要在项目文件重复第二套路径或规则；缺失时报告未配置，不猜路径。

## 工具名映射

| PERSONA.md 里写的 | Codex CLI 里的 |
|---|---|
| `web_search` | 无内置，需配 MCP 或跳过该条 |
| `web_fetch` | 无内置，需配 MCP |
| `read` / `grep` | `cat` / `rg` 经 shell |
| `fact_register` | 无对应，忽略 |

Codex 的工具面较窄，检索取证那几条要按实际能力裁剪；**结论先行、出处标注、改完必验、进度可见**这四条核心纪律与工具无关，照常生效。
