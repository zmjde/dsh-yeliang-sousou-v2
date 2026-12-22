# 野良搜搜 Agent 通用规则集

本仓库提供与具体运行环境无关的 Markdown 人设、工作规则和知识文档。权威通用内容位于 `AGENTS.md` 与 `presets/generic/`，无需额外安装专用组件。

## 核心文件

- `AGENTS.md`：仓库协作与安全规则入口。
- `presets/generic/PERSONA.md`：通用人设与执行规则。
- `presets/generic/ENGINEERING-PRINCIPLES.md`、`WORKFLOWS.md`、`AGENT-DISPATCH.md`、`WRITING-RULES.md`、`LLM-WIKI.md`、`REVERSE-ENGINEERING.md`、`LOCAL-FILES.md`：按任务需要读取的专业规则。
- `skills/ilinks-bookmarks/SKILL.md`：面向 iLinks / 炫猿导航的可选技能；仅在明确指向该服务时使用，实际工具须由运行环境提供并核实。

## 使用方式

1. 将仓库放入项目目录。
2. 在当前 Agent 支持的规则入口中引用或纳入 `AGENTS.md` 与 `presets/generic/PERSONA.md`。若不支持直接读取仓库文件，可按该 Agent 的公开规则机制导入 Markdown；本仓库不维护平台专属配置。
3. 每条新消息前读取当前规则。宿主不能动态重读时，应说明限制，不得声称会话快照已自动刷新。
4. 工具能力由运行环境决定。按能力说明搜索、文件访问、凭证管理等操作；不可用能力要说明限制，不得假定特定接口、目录或命令存在。

本仓库只定义通用规则文本，不提供额外的运行时代码、安装器或会话数据访问器。使用者按当前环境的常规方式读取规则；本仓库不绑定特定运行时设置格式。

## 本机私密文件

私密文件约定见 [`presets/generic/LOCAL-FILES.md`](./presets/generic/LOCAL-FILES.md)。默认优先使用经验证的操作系统凭证存储；用户明确同意“仅保存在本机”后，官方浏览器/CLI 认证工具可按其自身支持本机回退保存，具体授权条件与限制见本机文件协议。不得由助理将凭证明文写入普通文本、公开仓库、日志或代码。`.gitignore` 不是安全边界，不要把真实私密文件放入仓库。

## 目录结构

```text
AGENTS.md
presets/generic/       # 通用权威规则与知识文档
skills/                # 仅在明确匹配时加载的服务技能
  ilinks-bookmarks/SKILL.md
```

## 来源与许可

通用规则综合了项目自有内容及各文件标注的上游来源。遵守源文件中的版权和许可声明；派生内容再分发时保留必要归属。
