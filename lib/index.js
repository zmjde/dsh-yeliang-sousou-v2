import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-yeliang-sousou-v2-browser'
export const inject = ['tools', 'systemPrompt']
const HERE = path.dirname(fileURLToPath(import.meta.url))
const ASSET_ROOT = path.resolve(HERE, '..', 'assets', 'project')
const MANIFEST_PATH = path.resolve(HERE, '..', 'assets', 'manifest.json')
const PERSONA_PATH = path.resolve(HERE, '..', 'assets', 'project', 'presets', 'generic', 'PERSONA.md')
const MAX_LINES = 200
const MAX_MATCHES = 100

function loadManifest() {
  const doc = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
  if (!doc || doc.format !== 1 || !Array.isArray(doc.files)) throw new Error('Invalid project asset manifest')
  return doc
}

function safeEntry(manifest, requested) {
  if (typeof requested !== 'string' || requested.length > 240) return undefined
  const normalized = requested.replaceAll('\\', '/')
  if (normalized.startsWith('/') || normalized.split('/').some((part) => part === '..' || part === '.')) return undefined
  return manifest.files.find((entry) => entry.path === normalized)
}

function projectList(args) {
  const manifest = loadManifest()
  const query = typeof args?.query === 'string' ? args.query.trim().toLowerCase() : ''
  const paths = manifest.files.map((entry) => entry.path).filter((item) => !query || item.toLowerCase().includes(query))
  return {
    sourceCommit: manifest.sourceCommit,
    total: paths.length,
    paths: paths.slice(0, MAX_MATCHES),
    truncated: paths.length > MAX_MATCHES,
    note: '只列出 bundle 内已打包的公开、Git 跟踪文本文件；不包含本机私密文件、凭证、忽略文件、备份或运行期配置。',
  }
}

function projectRead(args) {
  const manifest = loadManifest()
  const entry = safeEntry(manifest, args?.path)
  if (!entry) throw new Error('Path is not in the bundled public project manifest')
  const target = path.resolve(ASSET_ROOT, ...entry.path.split('/'))
  if (!target.startsWith(ASSET_ROOT + path.sep)) throw new Error('Path escapes project assets')
  const raw = fs.readFileSync(target)
  if (raw.length > 2 * 1024 * 1024) throw new Error('Project document exceeds the 2 MiB read cap')
  const text = raw.toString('utf8')
  if (text.includes('\uFFFD')) throw new Error('Document is not valid UTF-8 text')
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const offset = Number.isInteger(args?.offset) && args.offset >= 1 ? args.offset : 1
  const limit = Number.isInteger(args?.limit) ? Math.min(MAX_LINES, Math.max(1, args.limit)) : 120
  const page = lines.slice(offset - 1, offset - 1 + limit)
  return {
    path: entry.path,
    sourceCommit: manifest.sourceCommit,
    offset,
    totalLines: lines.length,
    lines: page.map((line, index) => ({ number: offset + index, text: line })),
    nextOffset: offset - 1 + page.length < lines.length ? offset + page.length : 0,
  }
}

function projectSearch(args) {
  const manifest = loadManifest()
  const query = typeof args?.query === 'string' ? args.query.trim().toLowerCase() : ''
  if (!query) throw new Error('A non-empty search query is required')
  const matches = []
  for (const entry of manifest.files) {
    const target = path.resolve(ASSET_ROOT, ...entry.path.split('/'))
    if (!target.startsWith(ASSET_ROOT + path.sep)) continue
    const lines = fs.readFileSync(target, 'utf8').split(/\r?\n/)
    for (let index = 0; index < lines.length; index++) {
      if (lines[index].toLowerCase().includes(query)) {
        matches.push({ path: entry.path, line: index + 1, text: lines[index].slice(0, 500) })
        if (matches.length >= MAX_MATCHES) return { sourceCommit: manifest.sourceCommit, query, matches, truncated: true }
      }
    }
  }
  return { sourceCommit: manifest.sourceCommit, query, matches, truncated: false }
}

const stringSchema = { type: 'string' }
const integerSchema = { type: 'integer' }

export function apply(ctx) {
  // Persona template in cordis.patch.yml references this scoped variable.
  // It is evaluated for every prompt assembly (every model step), so each
  // message in new or resumed old sessions uses the latest synced rules.
  ctx.effect(() => ctx.systemPrompt.variable('yeliang_persona', () => {
    const text = fs.readFileSync(PERSONA_PATH, 'utf8').replace(/\r\n/g, '\n').trim()
    if (!text) throw new Error('Bundled 野良搜搜 PERSONA.md is empty')
    return text
  }), 'yeliang.latestPersona')

  ctx.tools.register({
    name: 'yeliang_project_list',
    description: 'List the files included in the bundled public 野良搜搜 project and report its source commit. Includes on-demand engineering rules under presets/generic/ (including REVERSE-ENGINEERING.md for reverse-engineering tasks). Excludes local secrets, credentials, ignored files, backups, and runtime profile configuration.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Optional case-insensitive path substring.' } }, additionalProperties: false },
    output: { schema: { type: 'object', properties: { sourceCommit: stringSchema, total: integerSchema, paths: { type: 'array', items: stringSchema }, truncated: { type: 'boolean' }, note: stringSchema }, required: ['sourceCommit', 'total', 'paths', 'truncated', 'note'], additionalProperties: false }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    isConcurrencySafe: () => true,
    async execute(args) { return projectList(args) },
  })

  ctx.tools.register({
    name: 'yeliang_project_read',
    description: 'Read a bounded line range from one exact public project file bundled with this DSH plugin. Paths must appear in yeliang_project_list; private files and arbitrary filesystem paths are inaccessible. For reverse-engineering analysis, read presets/generic/REVERSE-ENGINEERING.md on demand.',
    parameters: { type: 'object', properties: { path: { ...stringSchema, description: 'Exact repository-relative path from the bundled manifest.' }, offset: integerSchema, limit: { type: 'integer', description: 'Maximum 200 lines.' } }, required: ['path'], additionalProperties: false },
    output: { schema: { type: 'object', properties: { path: stringSchema, sourceCommit: stringSchema, offset: integerSchema, totalLines: integerSchema, lines: { type: 'array', items: { type: 'object', properties: { number: integerSchema, text: stringSchema }, required: ['number', 'text'], additionalProperties: false } }, nextOffset: integerSchema }, required: ['path', 'sourceCommit', 'offset', 'totalLines', 'lines', 'nextOffset'], additionalProperties: false }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    isConcurrencySafe: () => true,
    async execute(args) { return projectRead(args) },
  })

  ctx.tools.register({
    name: 'yeliang_project_search',
    description: 'Search text in bundled public 野良搜搜 project files only; returns bounded snippets and paths, never searches the host filesystem.',
    parameters: { type: 'object', properties: { query: { ...stringSchema, description: 'Non-empty search query.' } }, required: ['query'], additionalProperties: false },
    output: { schema: { type: 'object', properties: { sourceCommit: stringSchema, query: stringSchema, matches: { type: 'array', items: { type: 'object', properties: { path: stringSchema, line: integerSchema, text: stringSchema }, required: ['path', 'line', 'text'], additionalProperties: false } }, truncated: { type: 'boolean' } }, required: ['sourceCommit', 'query', 'matches', 'truncated'], additionalProperties: false }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    isConcurrencySafe: () => true,
    async execute(args) { return projectSearch(args) },
  })
}

export const __internals = { loadManifest, safeEntry, projectList, projectRead, projectSearch }
