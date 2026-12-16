#!/usr/bin/env node
/**
 * progressCheck.mjs — 审计一次会话的进度汇报是否遵守「每 3 分钟带计数器」规矩。
 *
 * 为什么需要它：规矩写在 rules.md 里只是文字，模型可以整段读过去而不执行。
 * 这个脚本把「有没有按时报、有没有跳号、间隔有没有超 3 分钟」变成可算的东西，
 * 会话结束前跑一次就知道守没守规矩。
 *
 * 用法：
 *   node %DSH_CONFIG%\persona\progressCheck.mjs                 # 审计最新一次会话
 *   node %DSH_CONFIG%\persona\progressCheck.mjs <sessionId>     # 审计指定会话
 *   node %DSH_CONFIG%\persona\progressCheck.mjs --list          # 列出最近的会话
 *   node %DSH_CONFIG%\persona\progressCheck.mjs --stdin         # 从标准输入读文本审计
 *
 * 退出码：0 合规；1 发现违规（跳号、超时、或无汇报）。
 */

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, basename, dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = process.env.DSH_CONFIG
  || [resolve(HERE, '..'), resolve(HERE, '..', '..')].find((p) => existsSync(join(p, 'persona')))
  || resolve(HERE, '..');
const SESSION_ROOT = join(CONFIG, 'sessions');
const GAP_LIMIT_MS = 3 * 60 * 1000;
const GAP_TOLERANCE_MS = 30 * 1000; // 容差 30 秒

// 块首匹配：只在可见文本块的开头算汇报，避免正文里引用样例/规矩原文被误判
const PROGRESS_RE = /^\s*进度\s*[（(]\s*([^，,）)]+?)\s*[，,]\s*第\s*(\d+)\s*个\s*3\s*分钟\s*[）)]/;

const args = process.argv.slice(2);
const wantList = args.includes('--list');
const wantStdin = args.includes('--stdin');
const explicitId = args.find((a) => !a.startsWith('--'));

function findSessions() {
  if (!existsSync(SESSION_ROOT)) return [];
  const out = [];
  for (const dir of readdirSync(SESSION_ROOT)) {
    const full = join(SESSION_ROOT, dir);
    if (!existsSync(full) || !statSync(full).isDirectory()) continue;
    for (const sub of readdirSync(full)) {
      const sdir = join(full, sub);
      if (!existsSync(sdir) || !statSync(sdir).isDirectory()) continue;
      for (const f of readdirSync(sdir)) {
        if (/^session\.v\d+\.jsonl/.test(f) || f === 'session.jsonl') {
          const p = join(sdir, f);
          out.push({ id: sub, path: p, mtime: statSync(p).mtimeMs });
        }
      }
    }
  }
  out.sort((a, b) => b.mtime - a.mtime);
  return out;
}

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

/**
 * DSH 的 session.v4.jsonl.zstd 是**一行一帧**的多帧 zstd。
 * zlib.zstdDecompressSync 只解第一帧（实测 2.3 MB 的文件只解出 193 B 的 header），
 * zlib.createZstdDecompress() 遇到第二帧直接报 "Unknown frame descriptor"。
 * 唯一可靠做法：按魔数边界切帧，逐帧解压后拼接。
 */
function decompressMultiFrameZstd(buf) {
  if (typeof zlib.zstdDecompressSync !== 'function') {
    throw new Error('当前 Node 无 zstd 支持（需 >= 22.15）');
  }
  const marks = [];
  let pos = 0;
  for (;;) {
    const i = buf.indexOf(ZSTD_MAGIC, pos);
    if (i < 0) break;
    marks.push(i);
    pos = i + ZSTD_MAGIC.length;
  }
  if (marks.length === 0) throw new Error('未找到 zstd 帧魔数 28b52ffd');

  const parts = [];
  let broken = 0;
  for (let k = 0; k < marks.length; k++) {
    const start = marks[k];
    const end = k + 1 < marks.length ? marks[k + 1] : buf.length;
    try {
      parts.push(zlib.zstdDecompressSync(buf.subarray(start, end)));
    } catch {
      broken++; // 单帧损坏只丢这一帧，不放弃整份会话
    }
  }
  if (parts.length === 0) throw new Error(`全部 ${marks.length} 帧解压失败`);
  if (broken) parts.push(Buffer.from(`\n[progressCheck] 警告：${broken} 帧损坏已跳过\n`));
  return Buffer.concat(parts).toString('utf8');
}

function readSessionText(path) {
  const buf = readFileSync(path);
  const looksZstd = buf.length >= 4 && buf.subarray(0, 4).equals(ZSTD_MAGIC);
  if (looksZstd) {
    try {
      return decompressMultiFrameZstd(buf);
    } catch (e) {
      throw new Error(`zstd 解压失败：${e.message}`);
    }
  }
  return buf.toString('utf8');
}

function extractEvents(text) {
  // 真实会话结构（session.v4）：
  //   { type:"assistant/message", seq, time, data:{ turn, step, message:{ role, content:[
  //       {type:"reasoning", text}, {type:"text", text}, {type:"tool-call", arguments} ] } } }
  //
  // 判据（三次踩坑后定）：
  //   1. 只认 assistant/message；
  //   2. 只认 content 里 type:"text" 的块 —— reasoning 是内心草稿、tool-call 的
  //      arguments 是我写的脚本，里面贴的样例都不是「发出去的汇报」；
  //   3. 必须**块首**匹配 —— 正文中段引用格式说明不算；
  //   4. 同一 seq 只取一次。
  const events = [];
  const seenSeq = new Set();
  const lines = text.split('\n');
  let anyJson = false;

  for (const line of lines) {
    const s = line.trim();
    if (!s || !s.startsWith('{')) continue;
    anyJson = true;
    let o;
    try {
      o = JSON.parse(s);
    } catch {
      continue;
    }
    if (o.type !== 'assistant/message') continue;
    if (o.seq != null) {
      if (seenSeq.has(o.seq)) continue;
    }
    const content = o.data?.message?.content;
    if (!Array.isArray(content)) continue;

    for (const blk of content) {
      if (blk?.type !== 'text' || typeof blk.text !== 'string') continue;
      const m = PROGRESS_RE.exec(blk.text);
      if (!m) continue;
      if (o.seq != null) seenSeq.add(o.seq);
      events.push({
        ts: typeof o.time === 'number' ? o.time : NaN,
        code: m[1].trim(),
        n: Number(m[2]),
        seq: o.seq ?? null,
      });
      break; // 一条消息只算一次
    }
  }

  if (!anyJson) {
    for (const line of text.split('\n')) {
      const m = PROGRESS_RE.exec(line);
      if (m) events.push({ ts: NaN, code: m[1].trim(), n: Number(m[2]), seq: null });
    }
  }
  return events;
}

function audit(events, label) {
  const problems = [];
  if (events.length === 0) {
    problems.push(`未找到任何「进度（代号，第 N 个 3 分钟）」格式的汇报。`);
    return { problems, events };
  }

  // 按任务代号分组检查连续性与间隔
  const byCode = new Map();
  for (const e of events) {
    if (!byCode.has(e.code)) byCode.set(e.code, []);
    byCode.get(e.code).push(e);
  }

  for (const [code, list] of byCode) {
    let prev = null;
    for (const e of list) {
      if (prev) {
        if (e.n !== prev.n + 1) {
          problems.push(`任务 ${code}：计数器跳号，第 ${prev.n} 次之后直接是第 ${e.n} 次。`);
        }
        if (!isNaN(e.ts) && !isNaN(prev.ts)) {
          const gap = e.ts - prev.ts;
          if (gap > GAP_LIMIT_MS + GAP_TOLERANCE_MS) {
            problems.push(
              `任务 ${code}：第 ${prev.n} 次到第 ${e.n} 次间隔 ${(gap / 1000).toFixed(0)} 秒，超过 3 分钟上限。`
            );
          }
        }
      }
      prev = e;
    }
  }

  return { problems, events };
}

if (wantStdin) {
  const chunks = [];
  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) chunks.push(line);
  const events = extractEvents(chunks.join('\n'));
  const { problems } = audit(events, 'stdin');
  report(problems, events, '标准输入');
  process.exit(problems.length ? 1 : 0);
}

const sessions = findSessions();

if (wantList) {
  if (!sessions.length) {
    console.log(`未找到会话文件（${SESSION_ROOT}）。`);
    process.exit(0);
  }
  console.log(`最近 15 个会话（共 ${sessions.length} 个）：`);
  for (const s of sessions.slice(0, 15)) {
    console.log(`  ${s.id}  ${new Date(s.mtime).toISOString()}  ${basename(s.path)}`);
  }
  process.exit(0);
}

if (!sessions.length) {
  console.error(`[progressCheck] 未找到会话文件：${SESSION_ROOT}`);
  process.exit(1);
}

const target = explicitId
  ? sessions.find((s) => s.id === explicitId) || { id: explicitId, path: join(SESSION_ROOT, explicitId, 'session.v4.jsonl.zstd') }
  : sessions[0];

if (!existsSync(target.path)) {
  console.error(`[progressCheck] 会话文件不存在：${target.path}`);
  process.exit(1);
}

let text = '';
try {
  text = readSessionText(target.path);
} catch (e) {
  console.error(`[progressCheck] 读取会话失败：${target.path}`);
  console.error(`  原因：${e.message}`);
  process.exit(1);
}
if (!text) {
  console.error(`[progressCheck] 会话文件解出空内容：${target.path}`);
  process.exit(1);
}

const events = extractEvents(text);
const { problems } = audit(events, target.id);
report(problems, events, `${target.id}\n${target.path}`);
process.exit(problems.length ? 1 : 0);

function report(problems, events, label) {
  console.log('════════ 进度汇报审计 ════════');
  console.log(`目标：${label}`);
  console.log(`识别到 ${events.length} 条进度汇报。`);
  if (events.length) {
    const codes = [...new Set(events.map((e) => e.code))];
    console.log(`任务代号：${codes.join(' / ')}`);
    for (const c of codes) {
      const list = events.filter((e) => e.code === c);
      console.log(`  ${c}：${list.length} 次，计数 ${list[0].n} → ${list[list.length - 1].n}`);
    }
  }
  console.log('');
  if (problems.length === 0) {
    console.log('✅ 合规：无跳号、无超时、有汇报。');
  } else {
    console.log('❌ 违规：');
    for (const p of problems) console.log(`  - ${p}`);
  }
}
