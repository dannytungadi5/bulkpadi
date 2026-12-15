// Privacy check for a public repo. Scans every file that would be committed for
// contact details, location, local machine paths, vendor names and credentials, plus
// any extra terms listed in a denylist file outside the repo (PRIVACY_DENYLIST=/path).
// Exits non-zero when anything is found.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'shots', 'coverage']);
const SKIP_FILES = new Set(['package-lock.json', 'privacy-audit.mjs']); // the scanner names the patterns it looks for

const RULES = [
  { name: 'email address', re: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i },
  { name: 'phone number', re: /(\+?62|0)8\d{2}[- ]?\d{3,4}[- ]?\d{3,5}/ },
  { name: 'messaging id', re: /wamid\./i },
  { name: 'local machine path', re: /\/home\/[a-z]+|\/downloads\/|\/Users\/[a-z]+/i },
  { name: 'credential pattern', re: /\b(ghp_|github_pat_|sk-[a-z0-9]{8,}|AKIA[0-9A-Z]{12}|xox[baprs]-)/ },
  { name: 'secret assignment', re: /(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{6,}/i },
];

const denylistPath = process.env.PRIVACY_DENYLIST;
const extra = [];
if (denylistPath && fs.existsSync(denylistPath)) {
  for (const term of fs.readFileSync(denylistPath, 'utf8').split('\n')) {
    const t = term.trim();
    if (t && !t.startsWith('#')) extra.push({ name: `denylist term #${extra.length + 1}`, re: new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') });
  }
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), out);
    } else {
      if (SKIP_FILES.has(entry.name)) continue;
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const files = walk(root);
const findings = [];
let binary = 0;

for (const file of files) {
  const rel = path.relative(root, file);
  if (/^\.env/.test(rel)) findings.push({ file: rel, rule: 'env file present', line: 1, excerpt: '(file)' });
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    binary += 1;
    continue;
  }
  if (text.includes('\u0000')) {
    binary += 1;
    continue;
  }
  text.split('\n').forEach((line, i) => {
    for (const rule of [...RULES, ...extra]) {
      if (rule.re.test(line)) {
        const excerpt = line.trim().slice(0, 80).replace(/[^\x20-\x7e]/g, '?');
        findings.push({ file: rel, rule: rule.name, line: i + 1, excerpt });
      }
    }
  });
}

console.log(`scanned ${files.length} files (${binary} binary), ${extra.length} denylist terms`);
if (findings.length === 0) {
  console.log('clean: no contact, location, path, vendor or credential hits');
} else {
  for (const f of findings) console.log(`HIT ${f.file}:${f.line} [${f.rule}] ${f.excerpt}`);
  console.log(`\n${findings.length} finding(s)`);
  process.exitCode = 1;
}
