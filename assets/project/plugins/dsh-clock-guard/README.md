# dsh-clock-guard

把「每 3 分钟报一次进度」从**自觉**变成**拦截**。

## 它解决什么

规矩里写了要报，我也反复承认违规，但承认不改变下一次行为。系统已经会用
`Elapsed since the preceding step context: 10m 17s` 提醒我，我看到了仍然继续连跑工具。

缺的不是提醒，是**每次工具返回时都摆在眼前的证据**。这个插件把证据塞进工具结果本身：
不写汇报，下一次工具返回就继续带警告，一直到写出来为止。

## 两条链路

**检测** —— 订阅 `session/event`，在已提交的 `assistant/message` 里找以
`进度（代号，第 N 个 3 分钟）` 开头的 `text` 块，记下时间、任务代号、计数。
判据与 `tools/progressCheck.mjs` 完全一致：只认 `assistant/message`、只认 `type: "text"` 块、
必须块首匹配（`reasoning` 是草稿、`tool-call.arguments` 是我写的脚本，都不算）。

**拦截** —— 订阅 `tools/post-execute`，每次工具返回时算距上次汇报的秒数。
超过 `thresholdSeconds` 就往结果 `content` 末尾追加一条 `text` 块。
它会真的进入下一步的上下文，所以无法被忽略。

警告文案带三件事：已静默多久、这条之后必须立刻汇报、下一条的计数器应该是第几次。

## 配置

`cordis.patch.yml`：

| 键 | 默认 | 含义 |
|---|---|---|
| `enabled` | `true` | 总开关 |
| `thresholdSeconds` | `180` | 超过这么久没报就警告 |
| `escalateSeconds` | `600` | 超过这么久，措辞升级为「红线」 |
| `log` | `true` | 把 `arm` / `report` / `warn` 记进 `<DSH_HOME>/clock-guard/events.jsonl` |

## 已知边界

- 时钟是**进程级单例**，不按会话隔离。同一进程里并行的子代理共用同一个基准，
  子代理的工具结果也会带警告——对子代理是噪音，对主会话是正确信号。
- `session/created` 会重置基准，所以新会话的第一个工具不会立刻报警。
- 只在 `accept` 决策上追加；已有 `block` 决策或 `value` 变体时不动，避免和别的插件抢结果。
- 它不检查汇报**内容**是否带数字，只检查格式与时间。内容质量仍要靠 `progressCheck.mjs` 事后审计。

## 验证

```powershell
node --check %DSH_CONFIG%\plugins\dsh-clock-guard\lib\index.js
```

装好后跑一次工具，然后看 `<DSH_HOME>\clock-guard\events.jsonl` 是否有 `arm` 记录。
