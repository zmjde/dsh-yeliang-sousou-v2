# Cursor / Windsurf / 其它编辑器 Agent 接入

这类工具的规则文件路径各不相同，内容都是同一份 `PERSONA.md`。

## 所有编辑器的用户级启动规则（必需）

仅在 Cursor 中，将以下模板加入 Cursor 用户级全局规则；Windsurf、Cline/Roo、Zed、Continue 等其它工具须把等价文本加入各自实际加载的用户级规则。只在本机把 `<PRIVATE_ROOT>` 替换为私密根目录绝对路径：

```markdown
本机私密根目录：<PRIVATE_ROOT 的本机绝对路径>
每轮读取该目录 RULES.md 与 HANDOFF.md；先处理 HANDOFF 标出的待交接项，再读当天 SESSION-MEMORY.md 中所有未结束及当前相关条目（不覆盖同日其他会话）。只有任务确需凭证时才读 CREDENTIALS.md；需定位规则时才读 LOCAL.md。不得扫描其他目录、猜测路径或越权读取；不可访问时报告未配置/不可访问。按仓库 presets/generic/LOCAL-FILES.md 执行日切与交接。
```

将真实路径仅填入对应工具的本机用户级全局规则，不写入项目 `.mdc`、`.windsurfrules` 或仓库。此用户级规则必须由对应工具实际加载；仅复制 PERSONA.md 不代表四文件协议已接通。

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
