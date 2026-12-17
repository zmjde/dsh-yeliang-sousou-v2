#!/usr/bin/env node
/**
 * loadPersona.mjs — 打印最新版人设与配套文件索引。
 *
 * 为什么需要它：DSH 的 preset `prefix` 是会话建立时装配的快照，
 * 旧会话不会随文件改动自动更新。规矩要求「新旧会话的新消息都用最新人设」，
 * 所以每次都用一个确定性命令去读实际文件，而不是假设手上的版本是最新的。
 *
 * 用法：
 *   node %DSH_CONFIG%\persona\loadPersona.mjs            # 打印人设全文 + 配套文件索引
 *   node %DSH_CONFIG%\persona\loadPersona.mjs --brief    # 只打印指纹与索引（省上下文）
 *   node %DSH_CONFIG%\persona\loadPersona.mjs --check    # 只校验一致性，退出码非 0 表示不一致
 *
 * 退出码：0 正常；1 文件缺失或人设与 preset prefix 不一致。
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = process.env.DSH_CONFIG
  || [resolve(HERE, '..'), resolve(HERE, '..', '..')].find((p) => existsSync(join(p, 'persona')))
  || resolve(HERE, '..');
const ROOT = join(CONFIG, 'yeliang-sousou', 'presets', 'generic');
const PERSONA = join(ROOT, 'PERSONA.md');
// 活 preset 目录名随部署形态变化：V1 用 dsh-preset-yeliang-sousou，V2 用 dsh-yeliang-sousou-v2。
// 按顺序取第一个实际存在的，避免插件改名后 --check 直接报 missing。
const PRESET_CANDIDATES = ['dsh-preset-yeliang-sousou', 'dsh-yeliang-sousou-v2'];
const PRESET_DIR = PRESET_CANDIDATES.find((d) => existsSync(join(CONFIG, 'plugins', d, 'cordis.patch.yml')))
  || PRESET_CANDIDATES[0];
const PRESET = join(CONFIG, 'plugins', PRESET_DIR, 'cordis.patch.yml');
const REPO_PRESET = join(CONFIG, 'yeliang-sousou', 'presets', 'dsh', 'cordis.patch.yml');
const REPO_AGENTS = join(CONFIG, 'yeliang-sousou', 'AGENTS.md');
const LIVE_AGENTS = join(CONFIG, 'AGENTS.md');
const COMPANIONS = [
  ['ENGINEERING-PRINCIPLES.md', '工程原则（写代码、评审、调试、设计时读）'],
  ['WRITING-RULES.md', '写作规范 Unslop（写文档、PR、commit、报告时读）'],
  ['WORKFLOWS.md', '工作流（任务匹配到具体流程时读）'],
  ['LLM-WIKI.md', '知识库规范（搭建或维护个人知识库时读）'],
  ['REVERSE-ENGINEERING.md', '逆向分析规则（iOS / 跨平台样本分析时读）'],
];

const mode = process.argv.includes('--check') ? 'check'
  : process.argv.includes('--brief') ? 'brief'
  : 'full';

function fail(msg) {
  console.error(`[loadPersona] 失败：${msg}`);
  process.exit(1);
}

if (!existsSync(PERSONA)) fail(`人设文件不存在：${PERSONA}`);

const personaRaw = readFileSync(PERSONA, 'utf8').replace(/\r\n/g, '\n');
const persona = personaRaw.trim();
const sha = createHash('sha256').update(persona).digest('hex').slice(0, 16);
const mtime = statSync(PERSONA).mtime.toISOString();
const lineCount = persona.split('\n').length;
const sections = persona.split('\n').filter((l) => /^## /.test(l)).map((l) => l.replace(/^## /, '').trim());

// 与 preset prefix 比对，确认两处没漂移
function readPresetPrefix(file) {
  if (!existsSync(file)) return { state: 'missing', chars: 0 };
  // 活插件里的 cordis.patch.yml 可能是 CRLF（Windows 工具写出），先归一，否则匹配不到 prefix 块
  const yml = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  // 粗略提取 prefix 块：从 "prefix: |" 到下一个同级 "- id:" 行，去掉缩进
  const m = yml.match(/^(\s+)prefix: \|\n([\s\S]*?)(?=^\s+- id: )/m);
  if (!m) return { state: 'unparsed', chars: 0 };
  const indent = m[1].length + 2;
  const body = m[2].split('\n')
    .map((l) => (l.trim() === '' ? '' : l.slice(indent)))
    .join('\n')
    .trim();
  return { state: body === persona ? 'synced' : 'DRIFTED', chars: body.length };
}

const preset = readPresetPrefix(PRESET);
const repoPreset = readPresetPrefix(REPO_PRESET);

let agentsState = 'unknown';
if (existsSync(REPO_AGENTS) && existsSync(LIVE_AGENTS)) {
  agentsState = readFileSync(REPO_AGENTS).equals(readFileSync(LIVE_AGENTS)) ? 'same' : 'DRIFTED';
} else if (existsSync(REPO_AGENTS)) {
  agentsState = 'no-live-copy';
}

const report = [];
report.push('════════ 最新人设 ════════');
report.push(`文件    ${PERSONA}`);
report.push(`大小    ${persona.length} 字符 / ${lineCount} 行`);
report.push(`指纹    sha256:${sha}`);
report.push(`修改    ${mtime}`);
report.push(`章节    ${sections.length} 个：${sections.join(' / ')}`);
report.push(`同步    ${preset.state}（插件 ${PRESET_DIR}${preset.chars ? `，prefix ${preset.chars} 字符` : ''}）`);
report.push(`仓库版  ${repoPreset.state}（presets/dsh/cordis.patch.yml）`);
report.push(`契约    AGENTS.md ${agentsState}`);
report.push('');
report.push('════════ 配套文件（按需读取，不常驻）════════');
for (const [name, desc] of COMPANIONS) {
  const p = join(ROOT, name);
  if (existsSync(p)) {
    const s = statSync(p);
    report.push(`  ${name}  ${s.size} B  ${desc}`);
  } else {
    report.push(`  ${name}  【缺失】  ${desc}`);
  }
}

if (mode === 'check') {
  console.log(report.join('\n'));
  const problems = [];
  if (preset.state !== 'synced') problems.push(`人设与活 preset prefix 不一致（${preset.state}）`);
  if (repoPreset.state !== 'synced') problems.push(`仓库版 cordis prefix 不一致（${repoPreset.state}）`);
  if (agentsState === 'DRIFTED') problems.push('仓库 AGENTS.md 与活文件不一致');
  if (problems.length) fail(`${problems.join('；')}，需要重新同步`);
  console.log('\n[loadPersona] 一致性校验通过。');
  process.exit(0);
}

if (mode === 'brief') {
  console.log(report.join('\n'));
  console.log('\n（--brief 模式，未打印正文。需要正文时去掉该参数。）');
  process.exit(0);
}

console.log(report.join('\n'));
console.log('');
console.log('════════ 人设正文（本次以此为准）════════');
console.log(persona);
