// Packs the `vite build --mode artifact` output into one self-contained HTML
// page (inline CSS + JS) in the shape claude.ai artifacts expect: no
// doctype/html/head/body wrapper, <title> first.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist-artifact';
const files = readdirSync(dir);
const js = readFileSync(join(dir, 'app.js'), 'utf8');
const cssFile = files.find((f) => f.endsWith('.css'));
const css = cssFile ? readFileSync(join(dir, cssFile), 'utf8') : '';

// A literal "</script" or "</style" inside inlined code would end the tag early.
const safeJs = js.replace(/<\/script/gi, '<\\/script');
const safeCss = css.replace(/<\/style/gi, '<\\/style');

const page = `<title>Seedform</title>
<meta name="description" content="Seeded abstract 3D scenes: generate, restyle, light, grade, and export to PNG or GLB, OBJ, STL and USDZ.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap">
<style>${safeCss}</style>
<div id="root"></div>
<script type="module">${safeJs}</script>
`;

writeFileSync(join(dir, 'seedform.html'), page);
console.log(`Wrote ${join(dir, 'seedform.html')} (${(page.length / 1024 / 1024).toFixed(2)} MB)`);
