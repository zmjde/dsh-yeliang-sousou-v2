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
 *
 * Values are encrypted with Windows DPAPI (CurrentUser) and stored as ciphertext in
 * local.credentials. Field names are stored in plaintext for lookup. Secrets are never
 * accepted as command-line arguments and are never printed by put/list/status.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VAULT_FILE = 'local.credentials';
const CREDENTIALS_FILE = 'CREDENTIALS.md';
const VAULT_FORMAT = 'yeliang-credential-vault-v1';
const PROTECTION = 'windows-dpapi-current-user';
const FIELD_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

function fail(message, code = 1) {
  process.stderr.write(`credentialVault: ${message}\n`);
  process.exit(code);
}

function encodePs(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function runPs(script, options = {}) {
  const result = spawnSync(
    'powershell.exe',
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

const PROTECT_PS = `Add-Type -AssemblyName System.Security
$raw = [Console]::In.ReadToEnd().Trim()
if (-not $raw) { throw 'Missing plaintext input' }
$plain = [Convert]::FromBase64String($raw)
$cipher = [System.Security.Cryptography.ProtectedData]::Protect($plain, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($cipher))
`;

const UNPROTECT_PS = `Add-Type -AssemblyName System.Security
$raw = [Console]::In.ReadToEnd().Trim()
if (-not $raw) { throw 'Missing ciphertext input' }
$cipher = [Convert]::FromBase64String($raw)
$plain = [System.Security.Cryptography.ProtectedData]::Unprotect($cipher, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($plain))
`;

const IDENTITY_PS = `[System.Security.Principal.WindowsIdentity]::GetCurrent().Name`;

const ACL_PS = `$ErrorActionPreference = 'Stop'
$paths = @($env:YELIANG_ACL_PATHS | ConvertFrom-Json)
$out = @()
foreach ($p in $paths) {
  if (Test-Path -LiteralPath $p) {
    $acl = Get-Acl -LiteralPath $p
    $rules = @($acl.Access | ForEach-Object {
      [pscustomobject]@{
        identity = $_.IdentityReference.Value
        allow = ($_.AccessControlType.ToString() -eq 'Allow')
        rights = $_.FileSystemRights.ToString()
      }
    })
    $out += [pscustomobject]@{ path = $p; rules = $rules }
  }
}
ConvertTo-Json -InputObject $out -Depth 6 -Compress
`;

function protectValue(value) {
  const b64 = Buffer.from(value, 'utf8').toString('base64');
  return runPs(PROTECT_PS, { input: b64 }).trim();
}

function unprotectValue(cipher) {
  const b64 = runPs(UNPROTECT_PS, { input: cipher }).trim();
  return Buffer.from(b64, 'base64').toString('utf8');
}

function currentWindowsUser() {
  return runPs(IDENTITY_PS).trim();
}

function assertWindowsAcl(paths) {
  if (process.platform !== 'win32') {
    throw new Error('credentialVault 目前仅实现 Windows DPAPI；其他系统请使用操作系统凭证库或由用户通过安全提示填写。');
  }
  const user = currentWindowsUser();
  const allowed = new Set([user.toLowerCase(), 'nt authority\\system', 'builtin\\administrators']);
  const raw = runPs(ACL_PS, { env: { YELIANG_ACL_PATHS: JSON.stringify(paths) } }).trim();
  const parsed = raw ? JSON.parse(raw) : [];
  const flatten = (value) => {
    if (Array.isArray(value)) return value.flatMap(flatten);
    if (value && typeof value === 'object' && 'rules' in value) return [value];
    return [];
  };
  const entries = flatten(parsed);
  if (entries.length === 0) throw new Error('无法读取私密目录 ACL；拒绝写入凭证。');
  for (const entry of entries) {
    const rules = Array.isArray(entry.rules) ? entry.rules : entry.rules ? [entry.rules] : [];
    for (const rule of rules) {
      if (!rule.allow) continue;
      const identity = String(rule.identity || '').toLowerCase();
      if (!allowed.has(identity)) {
        const where = typeof entry.path === 'string' ? entry.path : '私密目录';
        throw new Error(`私密目录 ACL 仍允许未授权主体 ${rule.identity} (${rule.rights})：${where}`);
      }
    }
  }
  return user;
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
    process.stdout.write('用法：node tools/credentialVault.mjs <status|list|put|get|delete> [field] [--dir <dir>] [--env <NAME>]\n');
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
    process.stdout.write(JSON.stringify({
      ok: true,
      field,
      vaultFile: VAULT_FILE,
      protection: PROTECTION,
      fields: Object.keys(vault.fields).sort(),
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
    process.stdout.write(JSON.stringify({ ok: true, removed: field, vaultFile: VAULT_FILE, fields: Object.keys(vault.fields).sort(), vaultExists: fs.existsSync(state.vaultPath) }, null, 2) + '\n');
    return;
  }

  throw new Error(`未知命令：${command}`);
}

try {
  main();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
