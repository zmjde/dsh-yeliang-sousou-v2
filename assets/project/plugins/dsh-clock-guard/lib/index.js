// dsh-clock-guard — 把「每 3 分钟报进度」从自觉变成拦截。
//
// 为什么需要它：规矩里写了要报，我也反复承认违规，但「承认」不改变下一次行为。
// 系统已经用 `Elapsed since the preceding step context: 10m 17s` 提醒过我，
// 我看到了仍然继续连跑工具——缺的不是提醒，是**每次工具返回时都摆在眼前的证据**。
//
// 做法两条：
//   1. 检测（session/event）：认已提交的 assistant/message 里以
//      「进度（代号，第 N 个 3 分钟）」开头的 text 块，记下时间与计数。
//      判据与 tools/progressCheck.mjs 完全一致（块首锚定、只认 text 块）。
//   2. 拦截（tools/post-execute）：每次工具返回时算距上次汇报的秒数，
//      超阈值就往结果 content 末尾追加一条警告块。它会真的进入下一步的上下文，
//      直到我写出汇报为止。

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export const name = 'dsh-clock-guard'

const HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const LOG_DIR = path.join(HOME, 'clock-guard')
const LOG_FILE = path.join(LOG_DIR, 'events.jsonl')

const DEFAULT_CONFIG = {
  enabled: true,
  thresholdSeconds: 180,
  escalateSeconds: 600,
  log: true,
}

// 块首锚定：与 tools/progressCheck.mjs 的 PROGRESS_RE 同一判据（无 g 标志）。
const PROGRESS_RE = /^\s*进度\s*[（(]\s*([^，,）)]+?)\s*[，,]\s*第\s*(\d+)\s*个\s*3\s*分钟\s*[）)]/

const state = {
  /** 上一次「合法进度汇报」被提交的时刻（ms）。 */
  lastReportAt: 0,
  /** 最近一次汇报里的任务代号与计数，用于把警告写具体。 */
  lastTask: '',
  lastCount: 0,
  /** 是否已经用某个时刻做过基准（避免刚启动就误报）。 */
  armed: false,
  /** 连续警告次数，用来升级措辞。 */
  warnings: 0,
}

function logEvent(entry, cfg) {
  if (!cfg.log) return
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true })
    fs.appendFileSync(LOG_FILE, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n', 'utf8')
  } catch {
    // 日志失败不能影响拦截本身。
  }
}

/** 从 assistant/message 的 content 里找块首匹配的进度汇报。 */
function findProgress(content) {
  if (!Array.isArray(content)) return undefined
  for (const block of content) {
    if (!block || block.type !== 'text' || typeof block.text !== 'string') continue
    const m = PROGRESS_RE.exec(block.text)
    if (m) return { task: m[1].trim(), count: Number(m[2]) }
  }
  return undefined
}

function arm(now, cfg, reason) {
  if (state.armed) return
  state.armed = true
  state.lastReportAt = now
  logEvent({ kind: 'arm', reason }, cfg)
}

function buildWarning(elapsedMs, cfg) {
  const secs = Math.max(0, Math.round(elapsedMs / 1000))
  const mins = Math.floor(secs / 60)
  const rest = secs % 60
  const escalated = elapsedMs >= cfg.escalateSeconds * 1000
  const nextCount = state.lastCount > 0 ? state.lastCount + 1 : 1
  const taskHint = state.lastTask
    ? `任务代号仍用「${state.lastTask}」，下一条是第 ${nextCount} 个 3 分钟`
    : `先写下任务代号，下一条是第 ${nextCount} 个 3 分钟`

  const head = escalated
    ? `⏰ [CLOCK] 已静默 ${mins} 分 ${rest} 秒（连续第 ${state.warnings + 1} 次警告，已超 ${Math.round(cfg.escalateSeconds / 60)} 分钟红线）。`
    : `⏰ [CLOCK] 距上次进度汇报 ${mins} 分 ${rest} 秒，超过 ${Math.round(cfg.thresholdSeconds / 60)} 分钟上限。`

  return [
    head,
    `这条工具结果之后，必须立刻输出一条进度汇报再调下一个工具。`,
    `格式：进度（任务代号，第 N 个 3 分钟）：<一句话，必须带数字或可验证事实>。`,
    `${taskHint}。状态有变化时紧跟：结论：<判断>。出处：<命令输出 / 文件时间 / 日志行>。`,
  ].join('\n')
}

/** 把警告追加到 content 末尾；已有 block/value 决策时不覆盖。 */
function withWarning(decision, result, line) {
  if (decision.kind !== 'accept') return decision
  // accept 的 value 变体与 content 互斥，硬加会抛 TypeError。
  if (Object.hasOwn(decision, 'value')) return decision
  const base = Array.isArray(decision.content)
    ? decision.content
    : Array.isArray(result?.content)
      ? result.content
      : []
  return { ...decision, content: [...base, { type: 'text', text: line }] }
}

export function apply(ctx, config = {}) {
  const cfg = { ...DEFAULT_CONFIG }
  if (config && typeof config === 'object') {
    if (typeof config.enabled === 'boolean') cfg.enabled = config.enabled
    if (Number.isFinite(config.thresholdSeconds) && config.thresholdSeconds > 0) cfg.thresholdSeconds = config.thresholdSeconds
    if (Number.isFinite(config.escalateSeconds) && config.escalateSeconds > 0) cfg.escalateSeconds = config.escalateSeconds
    if (typeof config.log === 'boolean') cfg.log = config.log
  }

  // 新会话起算：把基准重置到现在，避免上一个会话的空闲时间算进这个会话。
  ctx.on('session/created', () => {
    state.lastReportAt = Date.now()
    state.armed = true
    state.warnings = 0
  })

  // 检测：已提交的助手消息里出现合法汇报 → 重置时钟。
  ctx.on('session/event', (session, event) => {
    if (!cfg.enabled) return
    if (!event || event.type !== 'assistant/message') return
    const data = event.data
    const message = data && data.message
    const found = findProgress(message && message.content)
    if (!found) return
    state.lastReportAt = Date.now()
    state.armed = true
    state.lastTask = found.task
    state.lastCount = found.count
    state.warnings = 0
    logEvent({ kind: 'report', task: found.task, count: found.count, seq: event.seq }, cfg)
  })

  // 拦截：每次工具返回都检查一次。
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    if (!cfg.enabled) return decision

    const now = Date.now()
    arm(now, cfg, 'first-tool-call')
    const elapsed = now - state.lastReportAt
    if (elapsed < cfg.thresholdSeconds * 1000) return decision

    const line = buildWarning(elapsed, cfg)
    const nextDecision = withWarning(decision, result, line)
    if (nextDecision === decision) return decision

    state.warnings += 1
    logEvent({
      kind: 'warn',
      tool: exec && exec.name,
      elapsedSeconds: Math.round(elapsed / 1000),
      warnings: state.warnings,
    }, cfg)
    return nextDecision
  })
}

export const __internals = { PROGRESS_RE, findProgress, buildWarning, withWarning, state, DEFAULT_CONFIG }
