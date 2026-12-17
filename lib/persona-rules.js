import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'yeliang-live-persona'
export const inject = ['systemPrompt']

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PERSONA_PATH = path.resolve(HERE, '..', 'assets', 'project', 'presets', 'generic', 'PERSONA.md')

// Registers the scoped prompt variable referenced by cordis.patch.yml's
// persona prefix `{{yeliang_persona}}`. The provider is evaluated for every
// prompt assembly, so every message in new or resumed old sessions reads the
// latest synced rules from the bundled public snapshot.
export function apply(ctx) {
  ctx.effect(() => ctx.systemPrompt.variable('yeliang_persona', () => {
    const text = fs.readFileSync(PERSONA_PATH, 'utf8').replace(/\r\n/g, '\n').trim()
    if (!text) throw new Error('Bundled 野良搜搜 PERSONA.md is empty')
    return text
  }), 'yeliang.latestPersona')
}
