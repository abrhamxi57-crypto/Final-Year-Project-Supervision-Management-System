import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseSync } from 'rolldown/experimental';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.vite']);

function walk(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, results);
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

function hasTsNode(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = hasTsNode(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node.type === 'string' && node.type.startsWith('TS')) {
    return node.type;
  }
  for (const key of Object.keys(node)) {
    if (key === 'type') continue;
    const found = hasTsNode(node[key]);
    if (found) return found;
  }
  return null;
}

const allFiles = walk(ROOT).sort();
const disallowedTs = allFiles.filter((f) => {
  const base = path.basename(f);
  return /\.(ts|tsx|cts|mts)$/.test(base) || /^tsconfig(\..+)?\.json$/.test(base);
});

if (disallowedTs.length > 0) {
  console.error('Disallowed TypeScript files found:');
  for (const f of disallowedTs) {
    console.error(` - ${path.relative(ROOT, f)}`);
  }
  process.exit(1);
}

const jsFiles = allFiles.filter((f) => f.endsWith('.js') || f.endsWith('.jsx'));
let checked = 0;

for (const file of jsFiles) {
  const rel = path.relative(ROOT, file);
  const code = fs.readFileSync(file, 'utf8');
  const isJsx = file.endsWith('.jsx');

  const { program, errors } = parseSync(file, code, {
    lang: isJsx ? 'jsx' : 'js',
    sourceType: 'module',
  });

  if (errors && errors.length > 0) {
    console.error(`Syntax error in ${rel}: ${errors[0].message}`);
    process.exit(1);
  }

  const tsNode = hasTsNode(program);
  if (tsNode) {
    console.error(`TypeScript AST node (${tsNode}) found in ${rel}`);
    process.exit(1);
  }

  if (!isJsx) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }

  checked++;
}

console.log(`Verified ${checked} plain JavaScript/JSX files cleanly.`);
