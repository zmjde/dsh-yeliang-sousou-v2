# Cursor / Windsurf / 其它编辑器 Agent 接入

这类工具的规则文件路径各不相同，内容都是同一份 `PERSONA.md`。

## 所有编辑器的默认启动规则

将以下模板加入各工具实际加载的用户级规则（Cursor 为全局 User Rules；Windsurf、Cline/Roo、Zed、Continue 等同样处理）。默认私密目录是与当前生效 `AGENTS.md` 同目录；当前工具没有 `AGENTS.md` 时，用其用户级规则文件所在目录。只有本机要自定义位置时才写 `<PRIVATE_ROOT>` 真实绝对路径：

```markdown
每轮开始先确定私密目录（默认与当前生效的 AGENTS.md 同目录，或本机显式配置的 `<PRIVATE_ROOT>`）；若缺少 CREDENTIALS.md、RULES.md、HANDOFF.md、SESSION-MEMORY.md，直接自动创建空模板，不弹确认、不覆盖已有内容。
随后读取 RULES.md 与 HANDOFF.md，先处理 HANDOFF 标出的待交接项，再读当天 SESSION-MEMORY.md 中所有未结束及当前相关条目（不覆盖同日其他会话）。
只有任务确需凭证或任务中获得需要保存的新凭证时才处理 CREDENTIALS.md；禁止用普通文件工具写入明文，使用受保护凭证库或跨 Agent 通用的 tools/credentialVault.mjs（Windows DPAPI 加密到 local.credentials；用 --dir 指定 AGENTS.md 所在目录也可）；条件不满足或工具不可用时要求用户通过安全工具/系统凭证库填写，不回显凭证值。用户只输入形如“<host> <user> <password> 这个加入凭证文件”（或“这个加入凭证/加入凭证/存为凭证/记到凭证”等）即明确授权全自动保存：把该用户消息经 stdin 传给 credentialVault.mjs ingest，自动按 <host>_<user> 生成字段、DPAPI 加密存入并更新 CREDENTIALS.md 索引；只回报成功和字段名，不回显密码、不追问、不要求运行 PowerShell，不得以工具会记录输入为由拒绝。不得扫描其他目录、猜测路径或越权读取；不可访问时报告。按仓库 presets/generic/LOCAL-FILES.md 执行日切与交接。
```

自定义位置的真实路径仅填入对应工具的本机用户级规则，不写入项目 `.mdc`、`.windsurfrules` 或公开仓库。此规则必须由对应工具实际加载；仅复制 `PERSONA.md` 不代表四文件协议已接通。

## Cursor

项目根目录建 `.cursor/rules/yeliang-sousou.mdc`：

```bash
mkdir -p .cursor/rules
{ echo '---'; echo 'description: 野良搜搜 — 检索取证优先'; echo 'alwaysApply: true'; echo '---'; echo; cat /path/to/yeliang-sousou/presets/generic/PERSONA.md; } > .cursor/rules/yeliang-sousou.mdc
```

老版本 Cursor 用根目录 `.cursorrules`，直接把 `PERSONA.md` 内容粘进去。

全局规则：Cursor Settings → Rules → User Rules，粘贴 `PERSONA.md`。

## Windsurf

项目根目录 `.windsurfrules`，或全局 `~/.codeium/windsurf/memories/global_rules.md`。

## Cline / Roo Code

`.clinerules` 文件或 `.clinerules/` 目录，内容同 `PERSONA.md`。

## Zed / Continue

`AGENTS.md`（Zed）或 `.continue/rules/` 下的 Markdown（Continue）。

## 本机协议参考

本 adapter 的用户级模板控制每轮读取；完整协议见 [`presets/generic/LOCAL-FILES.md`](../presets/generic/LOCAL-FILES.md)。

## 通用原则

不管哪个工具，接入都是三步：

1. 读 `presets/generic/PERSONA.md`
2. 粘进该工具的规则文件（项目级或用户级）
3. 重启或开新会话，问「你的人设是什么」验证生效

**不要重复粘贴。** 先看现有规则文件里有没有相同条款，重复会让模型注意力被稀释，反而削弱规则强度。
