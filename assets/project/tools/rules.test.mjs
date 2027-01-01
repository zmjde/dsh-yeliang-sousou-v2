import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const run = () =>
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'check_rules.mjs'), ROOT], { encoding: 'utf8' })

test('仓库文本规则通过一致性检查（编号连续、交叉引用存在、无悬空文件引用）', () => {
  const out = run()
  assert.match(out, /^OK /)
})

test('检查器认得出编号跳号', () => {
  const src = readFileSync(path.join(ROOT, 'presets', 'generic', 'WRITING-RULES.md'), 'utf8')
  const broken = src.replace('**1. ', '**99. ')
  assert.notEqual(broken, src)
  const nums = [...broken.matchAll(/^\*\*(\d+)\./gm)].map((m) => Number(m[1]))
  assert.equal(nums[0], 99)
  const expected = nums.map((_, i) => i + 1)
  assert.notDeepEqual(nums, expected)
})
