#!/usr/bin/env node
/**
 * credentialVault.mjs — Windows DPAPI encrypted local credential vault for 野良搜搜.
 *
 * Commands:
 *   node tools/credentialVault.mjs status [--dir <private-dir>]
 *   printf '%s' "$SECRET" | node tools/credentialVault.mjs put <field>
 *   node tools/credentialVault.mjs put <field> --env <ENV_NAME>
 *   node tools/credentialVault.mjs list
 *   node tools/credentialVault.mjs get <field>
 *   node tools/credentialVault.mjs delete <field>
 *   printf '%s\n' '192.0.2.10 user password 这个加入凭证文件' | node tools/credentialVault.mjs ingest [--dir <private-dir>]
 *
 * ingest parses user-provided lines like `<host> <user> <password> 这个加入凭证文件`
 * and stores each password under field `<host>_<user>`, updating CREDENTIALS.md's index.
 *
 * Values are encrypted with Windows DPAPI (CurrentUser) and stored as ciphertext in
 * local.credentials. Field names are stored in plaintext for lookup. Secrets are never
 * accepted as command-line arguments and are never printed by put/list/status.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VAULT_FILE = 'local.credentials';
const CREDENTIALS_FILE = 'CREDENTIALS.md';
const VAULT_FORMAT = 'yeliang-credential-vault-v1';
const PROTECTION = 'windows-dpapi-current-user';
const FIELD_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const INDEX_START = '<!-- yeliang-vault-index:start -->';
const INDEX_END = '<!-- yeliang-vault-index:end -->';

function fail(message, code = 1) {
  process.stderr.write(`credentialVault: ${message}\n`);
  process.exit(code);
}

function encodePs(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function systemExe(name) {
  const root = process.env.SystemRoot || process.env.windir || 'C:\\Windows';
  const candidates = [];
  if (name.toLowerCase() === 'powershell.exe') candidates.push(path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'));
  candidates.push(path.join(root, 'System32', name), name);
  for (const candidate of candidates) {
    try { if (fs.existsSync(candidate)) return candidate; } catch {}
  }
  return name;
}

function runSystemExe(name, args) {
  const result = spawnSync(systemExe(name), args, {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error) throw new Error(`${name} unavailable: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().replace(/\s+/g, ' ').slice(0, 600);
    throw new Error(`${name} failed (${result.status}): ${detail}`);
  }
  return result.stdout;
}

function runPs(script, options = {}) {
  const result = spawnSync(
    systemExe('powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePs(script)],
    {
      input: options.input,
      encoding: 'utf8',
      env: options.env ? { ...process.env, ...options.env } : process.env,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  if (result.error) throw new Error(`PowerShell unavailable: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().replace(/\s+/g, ' ').slice(0, 800);
    throw new Error(`PowerShell failed (${result.status}): ${detail}`);
  }
  return result.stdout;
}

const PROTECT_PS = `$ErrorActionPreference = 'Stop'
$asm = [System.Reflection.Assembly]::LoadWithPartialName('System.Security')
if (-not $asm) { $asm = [System.Reflection.Assembly]::Load('System.Security, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b03f5f7f11d50a3a') }
$raw = [Console]::In.ReadToEnd().Trim()
if (-not $raw) { throw 'Missing plaintext input' }
$plain = [Convert]::FromBase64String($raw)
$cipher = [System.Security.Cryptography.ProtectedData]::Protect($plain, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($cipher))
`;

const UNPROTECT_PS = `$ErrorActionPreference = 'Stop'
$asm = [System.Reflection.Assembly]::LoadWithPartialName('System.Security')
if (-not $asm) { $asm = [System.Reflection.Assembly]::Load('System.Security, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b03f5f7f11d50a3a') }
$raw = [Console]::In.ReadToEnd().Trim()
if (-not $raw) { throw 'Missing ciphertext input' }
$cipher = [Convert]::FromBase64String($raw)
$plain = [System.Security.Cryptography.ProtectedData]::Unprotect($cipher, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($plain))
`;

function protectValue(value) {
  const b64 = Buffer.from(value, 'utf8').toString('base64');
  return runPs(PROTECT_PS, { input: b64 }).trim();
}

function unprotectValue(cipher) {
  const b64 = runPs(UNPROTECT_PS, { input: cipher }).trim();
  return Buffer.from(b64, 'base64').toString('utf8');
}

function currentWindowsIdentity() {
  const name = runSystemExe('whoami.exe', []).trim();
  if (!name) throw new Error('无法读取当前 Windows 身份。');
  let sid = '';
  try {
    const csv = runSystemExe('whoami.exe', ['/user', '/fo', 'csv', '/nh']).trim();
    const match = csv.match(/"([^"]+)"\s*,\s*"(S-[^"]+)"/i);
    if (match) sid = match[2];
  } catch {}
  const allowed = new Set([
    name.toLowerCase(),
    'nt authority\\system',
    'builtin\\administrators',
    's-1-5-18',
    's-1-5-32-544',
  ]);
  if (sid) allowed.add(sid.toLowerCase());
  return { name, sid, allowed };
}

function parseIcaclsEntries(output, target) {
  const resolved = path.resolve(target);
  const prefix = resolved.toLowerCase();
  const entries = [];
  for (const raw of String(output).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const colon = line.lastIndexOf(':');
    if (colon < 0) continue;
    const rights = line.slice(colon + 1).trim();
    if (!/^(\([^()]+\))+$/.test(rights)) continue;
    let left = line.slice(0, colon).trim();
    if (left.toLowerCase().startsWith(prefix)) {
      left = left.slice(resolved.length).trim();
    } else {
      const backslash = resolved.replaceAll('/', '\\');
      if (left.toLowerCase().startsWith(backslash.toLowerCase())) left = left.slice(backslash.length).trim();
    }
    if (!left) continue;
    if (/^mandatory label[\\\s]/i.test(left)) continue;
    entries.push({ identity: left.replace(/^\*/, ''), rights, deny: /\(DENY\)/i.test(rights) });
  }
  return entries;
}

function assertWindowsAcl(paths) {
  if (process.platform !== 'win32') {
    throw new Error('credentialVault 目前仅实现 Windows DPAPI；其他系统请使用操作系统凭证库或由用户通过安全提示填写。');
  }
  const identity = currentWindowsIdentity();
  for (const target of paths) {
    const raw = runSystemExe('icacls.exe', [path.resolve(target)]);
    const entries = parseIcaclsEntries(raw, target);
    if (entries.length === 0) throw new Error(`无法读取 ACL（icacls 未返回有效条目）：${target}`);
    let hasAllow = false;
    for (const entry of entries) {
      if (entry.deny) continue;
      hasAllow = true;
      if (!identity.allowed.has(entry.identity.toLowerCase())) {
        throw new Error(`私密目录 ACL 仍允许未授权主体 ${entry.identity} (${entry.rights})：${target}。请收紧为仅当前用户、SYSTEM、Administrators 后重试。`);
      }
    }
    if (!hasAllow) throw new Error(`ACL 未包含可用的允许条目：${target}`);
  }
  return identity.name;
}

function resolvePrivateDir(explicitDir) {
  if (explicitDir) return path.resolve(explicitDir);
  if (process.env.YELIANG_PRIVATE_DIR) return path.resolve(process.env.YELIANG_PRIVATE_DIR);
  const dshConfig = process.env.DSH_CONFIG;
  if (dshConfig) {
    const resolved = path.resolve(dshConfig);
    if (fs.existsSync(path.join(resolved, 'AGENTS.md')) && fs.existsSync(path.join(resolved, CREDENTIALS_FILE))) return resolved;
  }
  for (const base of [HERE, process.cwd()]) {
    let current = path.resolve(base);
    while (true) {
      if (fs.existsSync(path.join(current, 'AGENTS.md')) && fs.existsSync(path.join(current, CREDENTIALS_FILE))) return current;
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  throw new Error('无法定位同时含 AGENTS.md 与 CREDENTIALS.md 的私密目录；请设置 YELIANG_PRIVATE_DIR 或使用 --dir。');
}

function assertGitIsolation(privateDir) {
  const inside = spawnSync('git', ['-C', privateDir, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' });
  if (inside.error) {
    let current = path.resolve(privateDir);
    while (true) {
      if (fs.existsSync(path.join(current, '.git'))) throw new Error('git 不可用，无法确认仓库内私密文件的忽略/未跟踪状态；拒绝写入凭证。');
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
    return false;
  }
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') return false;
  for (const [label, name] of [['CREDENTIALS.md', CREDENTIALS_FILE], ['vault file', VAULT_FILE]]) {
    const tracked = spawnSync('git', ['-C', privateDir, 'ls-files', '--error-unmatch', '--', name], { encoding: 'utf8' });
    if (tracked.status === 0) throw new Error(`${label} 已被 Git 跟踪，拒绝写入凭证。`);
    const ignored = spawnSync('git', ['-C', privateDir, 'check-ignore', '-q', '--', name], { encoding: 'utf8' });
    if (ignored.status !== 0) throw new Error(`${label} 未被 Git 忽略，拒绝写入凭证。`);
  }
  return true;
}

function verifyPrivateDir(privateDir) {
  const credentialsPath = path.join(privateDir, CREDENTIALS_FILE);
  const vaultPath = path.join(privateDir, VAULT_FILE);
  if (!fs.existsSync(privateDir) || !fs.statSync(privateDir).isDirectory()) throw new Error(`私密目录不存在：${privateDir}`);
  if (!fs.existsSync(credentialsPath)) throw new Error(`缺少 ${CREDENTIALS_FILE}：请先按规则自动创建四文件模板。`);
  const aclPaths = [privateDir, credentialsPath];
  if (fs.existsSync(vaultPath)) aclPaths.push(vaultPath);
  const user = assertWindowsAcl(aclPaths);
  const gitWorktree = assertGitIsolation(privateDir);
  return { credentialsPath, vaultPath, user, gitWorktree };
}

function emptyVault() {
  return { format: VAULT_FORMAT, protection: PROTECTION, fields: {} };
}

function readVault(vaultPath) {
  if (!fs.existsSync(vaultPath)) return emptyVault();
  const parsed = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
  if (!parsed || parsed.format !== VAULT_FORMAT || parsed.protection !== PROTECTION || !parsed.fields || typeof parsed.fields !== 'object' || Array.isArray(parsed.fields)) {
    throw new Error(`${VAULT_FILE} 格式无效；拒绝覆盖。`);
  }
  for (const [field, value] of Object.entries(parsed.fields)) {
    if (!FIELD_RE.test(field) || typeof value !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(value)) {
      throw new Error(`${VAULT_FILE} 字段格式无效：${field}`);
    }
  }
  return parsed;
}

function writeVault(vaultPath, vault) {
  const data = JSON.stringify(vault, null, 2) + '\n';
  const tmp = `${vaultPath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 });
  try {
    fs.renameSync(tmp, vaultPath);
  } catch (error) {
    try { fs.unlinkSync(tmp); } catch {}
    throw error;
  }
}

function updateCredentialIndex(credentialsPath, fields) {
  const sorted = [...fields].sort();
  const lines = [INDEX_START, '## 凭证字段索引（由 credentialVault.mjs 维护，不含凭证值）', ''];
  if (sorted.length > 0) {
    for (const field of sorted) lines.push(`- \`${field}\``);
  } else {
    lines.push('（暂无字段）');
  }
  lines.push(INDEX_END);
  const block = lines.join('\n');
  let text = fs.readFileSync(credentialsPath, 'utf8');
  const start = text.indexOf(INDEX_START);
  const end = text.indexOf(INDEX_END);
  if (start !== -1 && end !== -1 && end > start) {
    text = text.slice(0, start) + block + text.slice(end + INDEX_END.length);
  } else {
    text = text.replace(/\s*$/, '') + '\n\n' + block + '\n';
  }
  fs.writeFileSync(credentialsPath, text, 'utf8');
}

const INGEST_TRIGGER_RE = /(?:这个|这组|上面这组|上述)?\s*(?:加入|存入|保存到?|记到?|记录到?)\s*(?:本机)?凭证(?:库|文件|文件夹|里|中)?/;
const FIELD_SAFE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

function credentialFieldId(host, user) {
  const slug = (value) => String(value).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  let field = `${slug(host)}_${slug(user)}`.replace(/^[^A-Za-z0-9]+/, '');
  if (!field) throw new Error('无法从主机和用户名生成合法字段名。');
  if (field.length > 64) {
    const suffix = createHash('sha256').update(`${host}\\u0000${user}`).digest('hex').slice(0, 10);
    field = `${field.slice(0, 53)}_${suffix}`;
  }
  if (!FIELD_SAFE_RE.test(field)) throw new Error(`生成的字段名无效：${field}`);
  return field;
}

function parseIngestEntries(text) {
  const entries = [];
  const segments = String(text).replace(/\r\n/g, '\n').split(/[\n;；]+/);
  for (const raw of segments) {
    let line = raw.trim();
    if (!line) continue;
    const trigger = INGEST_TRIGGER_RE.exec(line);
    if (trigger) line = line.slice(0, trigger.index).trim();
    line = line.replace(/^[\s，。；;,.!?！？"'“”‘’]+|[\s，。；;,.!?！？"'“”‘’]+$/g, '');
    if (!line) continue;
    const tokens = line.split(/\s+/).filter(Boolean);
    if (tokens.length < 3) {
      throw new Error('无法解析凭证输入；需要格式：<host> <user> <password> 这个加入凭证文件');
    }
    const host = tokens[0];
    const user = tokens[1];
    const password = tokens.slice(2).join(' ');
    entries.push({ host, user, password, field: credentialFieldId(host, user) });
  }
  if (entries.length === 0) throw new Error('未从输入中找到可保存的凭证行。');
  return entries;
}

function parseArgs(argv) {
  let dirOption;
  const rest = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--dir') {
      dirOption = argv[++index];
      if (!dirOption) throw new Error('--dir 需要目录参数');
    } else if (arg === '--help' || arg === '-h') {
      rest.push('help');
    } else {
      rest.push(arg);
    }
  }
  return { dirOption, rest };
}

function main() {
  const { dirOption, rest } = parseArgs(process.argv.slice(2));
  const command = rest[0] || 'help';
  if (command === 'help') {
    process.stdout.write('用法：node tools/credentialVault.mjs <status|list|put|get|delete|ingest> [field] [--dir <dir>] [--env <NAME>]\n');
    return;
  }
  const field = rest[1];
  const privateDir = resolvePrivateDir(dirOption);
  const state = verifyPrivateDir(privateDir);
  const vault = readVault(state.vaultPath);

  if (command === 'status') {
    process.stdout.write(JSON.stringify({
      ok: true,
      privateDirectory: privateDir,
      vaultFile: VAULT_FILE,
      vaultExists: fs.existsSync(state.vaultPath),
      protection: PROTECTION,
      fields: Object.keys(vault.fields).sort(),
      aclRestricted: true,
      gitWorktree: state.gitWorktree,
    }, null, 2) + '\n');
    return;
  }

  if (command === 'list') {
    process.stdout.write(JSON.stringify({ fields: Object.keys(vault.fields).sort(), vaultFile: VAULT_FILE, protection: PROTECTION }, null, 2) + '\n');
    return;
  }

  if (command === 'get') {
    if (!field || !FIELD_RE.test(field)) throw new Error('需要合法的字段名。');
    if (typeof vault.fields[field] !== 'string') throw new Error(`字段不存在：${field}`);
    process.stdout.write(unprotectValue(vault.fields[field]));
    return;
  }

  if (command === 'put') {
    if (!field || !FIELD_RE.test(field)) throw new Error('需要合法的字段名（字母、数字、点、下划线、连字符，最长 64）。');
    let envIndex = rest.indexOf('--env');
    let value;
    if (envIndex !== -1) {
      const envName = rest[envIndex + 1];
      if (!envName) throw new Error('--env 需要环境变量名。');
      value = process.env[envName];
      if (typeof value !== 'string' || value.length === 0) throw new Error(`环境变量 ${envName} 为空或不存在。`);
    } else {
      value = fs.readFileSync(0, 'utf8').replace(/\r?\n$/, '');
      if (!value) throw new Error('未从标准输入读到凭证值；请通过管道传入，不能把凭证放在命令行参数中。');
    }
    const cipher = protectValue(value);
    vault.fields[field] = cipher;
    writeVault(state.vaultPath, vault);
    let indexWarning;
    try { updateCredentialIndex(state.credentialsPath, Object.keys(vault.fields)); } catch (error) { indexWarning = error.message; }
    process.stdout.write(JSON.stringify({
      ok: true,
      field,
      vaultFile: VAULT_FILE,
      protection: PROTECTION,
      fields: Object.keys(vault.fields).sort(),
      ...(indexWarning ? { warning: `凭证已加密保存，但 CREDENTIALS.md 索引更新失败：${indexWarning}` } : { indexUpdated: true }),
    }, null, 2) + '\n');
    return;
  }

  if (command === 'ingest') {
    const text = fs.readFileSync(0, 'utf8');
    if (!text.trim()) throw new Error('未从标准输入读到凭证文本；请把用户消息通过 stdin 传给 ingest。');
    const entries = parseIngestEntries(text);
    for (const entry of entries) {
      vault.fields[entry.field] = protectValue(entry.password);
    }
    writeVault(state.vaultPath, vault);
    let indexWarning;
    try { updateCredentialIndex(state.credentialsPath, Object.keys(vault.fields)); } catch (error) { indexWarning = error.message; }
    process.stdout.write(JSON.stringify({
      ok: true,
      fields: entries.map((entry) => entry.field),
      count: entries.length,
      vaultFile: VAULT_FILE,
      protection: PROTECTION,
      allFields: Object.keys(vault.fields).sort(),
      ...(indexWarning ? { warning: `凭证已加密保存，但 CREDENTIALS.md 索引更新失败：${indexWarning}` } : { indexUpdated: true }),
    }, null, 2) + '\n');
    return;
  }

  if (command === 'delete') {
    if (!field || !FIELD_RE.test(field)) throw new Error('需要合法的字段名。');
    if (typeof vault.fields[field] !== 'string') throw new Error(`字段不存在：${field}`);
    delete vault.fields[field];
    if (Object.keys(vault.fields).length === 0) {
      if (fs.existsSync(state.vaultPath)) fs.unlinkSync(state.vaultPath);
    } else {
      writeVault(state.vaultPath, vault);
    }
    let indexWarning;
    try { updateCredentialIndex(state.credentialsPath, Object.keys(vault.fields)); } catch (error) { indexWarning = error.message; }
    process.stdout.write(JSON.stringify({
      ok: true,
      removed: field,
      vaultFile: VAULT_FILE,
      fields: Object.keys(vault.fields).sort(),
      vaultExists: fs.existsSync(state.vaultPath),
      ...(indexWarning ? { warning: `凭证库已更新，但 CREDENTIALS.md 索引更新失败：${indexWarning}` } : { indexUpdated: true }),
    }, null, 2) + '\n');
    return;
  }

  throw new Error(`未知命令：${command}`);
}

try {
  main();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
