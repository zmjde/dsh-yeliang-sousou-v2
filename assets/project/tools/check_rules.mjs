#!/usr/bin/env node
/**
 * 规则仓一致性检查（零依赖，Node 18+ 或 Python 3.8+ 任选）。
 *
 * 检查三样能在文本层确定判断的事：
 *   1. 交叉引用：`PERSONA.md` 里的 §一.8 之类指向的章节必须真实存在。
 *   2. 编号连续：WRITING-RULES.md 的 `**N.` 编号必须从 1 连续。
 *   3. 悬空文件引用：提到的 `XXX.md` 必须在该文件的同目录或上一级目录存在。
 *
 * 只做检查，不改文件。任何一条不过 → 退出码 1。
 * 用法：node tools/check_rules.mjs [仓库根目录]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = process.argv[2] ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []

/** 只检查被 Git 跟踪的通用规则；`LOCAL-FILES.md` 的私密文件由别的层管。 */
const TRACKED = [
  'AGENTS.md',
  'README.md',
  'presets/generic/AGENT-DISPATCH.md',
  'presets/generic/ENGINEERING-PRINCIPLES.md',
  'presets/generic/LLM-WIKI.md',
  'presets/generic/LOCAL-FILES.md',
  'presets/generic/PERSONA.md',
  'presets/generic/REVERSE-ENGINEERING.md',
  'presets/generic/WORKFLOWS.md',
  'presets/generic/WRITING-RULES.md',
]

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

// ---- 1. 编号连续：WRITING-RULES.md ----
{
  const rel = 'presets/generic/WRITING-RULES.md'
  const nums = [...read(rel).matchAll(/^\*\*(\d+)\./gm)].map((m) => Number(m[1]))
  if (nums.length === 0) {
    failures.push(`${rel}: 找不到 **N. 编号条目`)
  } else {
    const expected = nums.map((_, i) => i + 1)
    const bad = nums.findIndex((n, i) => n !== expected[i])
    if (bad !== -1) {
      failures.push(`${rel}: 编号不连续，第 ${bad + 1} 条应为 ${expected[bad]}，实际 ${nums[bad]}`)
    }
  }
}

// ---- 2. 交叉引用：PERSONA 内部的 §X.Y 指向 ----
{
  const rel = 'presets/generic/PERSONA.md'
  const text = read(rel)
  const lines = text.split('\n')
  // 章节 -> 它名下所有 ### 序号；§一.8 这种披着 ### 号的条目要在「## 一、」的小节里找
  const chapterSections = new Map()
  let chapter = null
  for (const line of lines) {
    const h2 = line.match(/^## ([一二三四五六七八九十]+)、/)
    if (h2) {
      chapter = h2[1]
      chapterSections.set(chapter, new Set())
      continue
    }
    const h3 = line.match(/^### (\d+)\./)
    if (h3 && chapter) chapterSections.get(chapter).add(h3[1])
  }
  for (const m of text.matchAll(/§([一二三四五六七八九十]+)\.(\d+)/g)) {
    const ch = m[1], n = m[2]
    const set = chapterSections.get(ch)
    if (!set) failures.push(`${rel}: 交叉引用 §${ch}.${n} 指向的章不存在`)
    else if (!set.has(n)) {
      // `## 一` 节下是编号列表（1. … 9.），不是 ### 标题；按行首数字判
      const inChapter = (() => {
        const start = lines.findIndex((l) => l.startsWith(`## ${ch}、`))
        if (start < 0) return false
        const end = lines.findIndex((l, i) => i > start && /^## /.test(l))
        const seg = lines.slice(start, end < 0 ? lines.length : end).join('\n')
        const lonely = new RegExp(`^${n}\\. `, 'm')
        const sub = new Set([...seg.matchAll(/^### (\d+)\./gm)].map((x) => x[1]))
        return lonely.test(seg) || sub.has(n)
      })()
      if (!inChapter) failures.push(`${rel}: 交叉引用 §${ch}.${n} 指向的条目不存在`)
    }
  }
}

// ---- 3. 悬空 .md 引用 ----
{
  const PRIVATE = ['HANDOFF.md', 'CREDENTIALS.md', 'RULES.md', 'SESSION-MEMORY.md', 'LOCAL.md']
  for (const rel of TRACKED) {
    const text = read(rel)
    const from = path.dirname(path.join(ROOT, rel))
    // 检查顺序：同目录 → 上一级 → 仓库根 → 同目录的 presets/generic（规则文档按名字互指）
    const dirs = [from, path.dirname(from), ROOT, path.join(ROOT, 'presets', 'generic')]
    for (const m of text.matchAll(/`([A-Za-z0-9_-]+\.md)`/g)) {
      const name = m[1]
      if (PRIVATE.includes(name)) continue
      if (['index.md', 'log.md', 'raw', 'wiki'].includes(name)) continue // LLM-WIKI 里的示例文件名，不是仓库文件
      if (dirs.some((d) => fs.existsSync(path.join(d, name)))) continue
      failures.push(`${rel}: 引用了不存在的文件 \`${name}\``)
    }
  }
}

// ---- 4. 重复自述：按需文件不该再写「不常驻系统提示词」 ----
{
  const ON_DEMAND = ['ENGINEERING-PRINCIPLES.md', 'WORKFLOWS.md', 'WRITING-RULES.md', 'LLM-WIKI.md', 'AGENT-DISPATCH.md', 'REVERSE-ENGINEERING.md']
  for (const name of ON_DEMAND) {
    const rel = `presets/generic/${name}`
    const text = read(rel)
    if (/不常驻系统提示词/.test(text)) {
      failures.push(`${rel}: 又写了一遍「不常驻系统提示词」，该说明只留在 PERSONA.md`)
    }
  }
}

if (failures.length) {
  for (const f of failures) console.error('FAIL ' + f)
  process.exit(1)
}
console.log(`OK 检查了 ${TRACKED.length} 个文件：编号连续、交叉引用存在、无悬空文件引用`)
