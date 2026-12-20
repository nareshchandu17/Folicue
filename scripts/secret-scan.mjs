import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['src', 'server.ts', 'scripts', 'firestore.rules', 'storage.rules'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.rules', '.json']);

const SECRET_PATTERNS = [
  { name: 'Private Key PEM', regex: /-----BEGIN (?:RSA |EC |DSA )?PRIVATE KEY-----/ },
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z_-]{35}/ },
  { name: 'Razorpay Live Key', regex: /rzp_live_[0-9A-Za-z]{14,}/ },
  { name: 'GitHub Token', regex: /gh[pousr]_[A-Za-z0-9_]{36,}/ },
  { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/ },
];

const findings = [];

function scanFile(filePath) {
  const ext = path.extname(filePath);
  if (ext && !EXTENSIONS.has(ext)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(lines[i])) {
        findings.push({ file: filePath, line: i + 1, type: pattern.name });
      }
    }
  }
}

function walk(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    scanFile(target);
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    walk(path.join(target, entry.name));
  }
}

for (const root of ROOTS) {
  walk(path.join(process.cwd(), root));
}

if (findings.length > 0) {
  console.error('Secret scan failed. Potential secrets found:', JSON.stringify(findings, null, 2));
  process.exit(1);
}

console.log('Secret scan passed: 0 hardcoded secret patterns detected.');
