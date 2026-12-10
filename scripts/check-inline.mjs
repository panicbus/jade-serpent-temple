// Syntax-checks every inline <script> in the given HTML files (default: index.html).
// The game has no build step or TypeScript, so this is the pre-commit stand-in for a typecheck.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['index.html'];
let failed = 0;
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(html))) {
    n++;
    const line = html.slice(0, m.index).split('\n').length;
    try { new vm.Script(m[1], { filename: `${file}:<script #${n} at line ${line}>` }); }
    catch (e) { failed++; console.error(`${file}: inline script #${n} (line ${line}): ${e.message}`); }
  }
  if (!failed) console.log(`${file}: ${n} inline script(s) parse cleanly`);
}
process.exit(failed ? 1 : 0);
