// Syntax-checks every inline <script> in the given HTML files (default: index.html).
// The game has no build step or TypeScript, so this is the pre-commit stand-in for a typecheck.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['index.html'];
const dir = mkdtempSync(path.join(tmpdir(), 'inline-'));
let failed = 0;
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(html))) {
    n++;
    const line = html.slice(0, m.index).split('\n').length;
    const fail = msg => { failed++; console.error(`${file}: inline script #${n} (line ${line}): ${msg}`); };
    if (/importmap/.test(m[1])) { try { JSON.parse(m[2]); } catch (e) { fail(e.message); } continue; }
    // Pad with newlines so the reported line numbers match the HTML file.
    const tmp = path.join(dir, `s${n}.${/module/.test(m[1]) ? 'mjs' : 'cjs'}`);
    writeFileSync(tmp, '\n'.repeat(line - 1) + m[2]);
    const r = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' });
    if (r.status) fail(r.stderr.split('\n').slice(0, 5).join('\n'));
  }
  if (!failed) console.log(`${file}: ${n} inline script(s) parse cleanly`);
}
rmSync(dir, { recursive: true });
process.exit(failed ? 1 : 0);
