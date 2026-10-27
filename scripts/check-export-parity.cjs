// Checks that exports show what the editor shows. For each scene it renders
// the editor's frame (the PNG export path, with the loop held on its first
// frame), builds the web embed exactly as Export → Save web embed does, opens
// that embed in a browser at the same size, and compares the two pixel by
// pixel. Film grain is random per frame, so identical scenes still differ by
// about 1–2 / 255 on average; anything well above that is a real mismatch.
//
//   npx vite --port 5173 &                 (the dev server; `npm run dev` also builds the player)
//   node scripts/check-export-parity.cjs [look,look+logo,...] [--out dir]
//
// A scene is a starting look's id, optionally with changes after a plus sign:
//   +logo   the logo on, centered          +free   the logo moved and turned
//   +916    a 9:16 frame                   +clear  backdrop left out (transparent)
//   +svg    the "Your file" generator with the sample SVG
// Uses the Playwright that ships with the environment (not a project dependency).
const { chromium } = require('playwright');
const { unzipSync } = require('fflate');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const out = path.resolve(outIdx >= 0 ? args[outIdx + 1] : path.join(require('node:os').tmpdir(), 'formscape-parity'));
const list = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
const scenes = (list ?? 'bloom-fold,noir-edge,dune-orb,plinth-study,coral-podium,agent-loop,threat-grid,glass-cell+free,silver-slats+916+logo,halo-glass+clear,bloom-fold+svg').split(',');
const APP = 'http://localhost:5173/';
const MAX_MEAN = 4; // of 255
const MAX_OFF = 1; // % of pixels more than 24 / 255 apart
fs.mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http
  .createServer((req, res) => {
    const file = path.join(out, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(out) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(0);
const port = () => server.address().port;

const b64 = (bytes) => Buffer.from(bytes).toString('base64');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const app = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  app.setDefaultTimeout(300000);
  await app.goto(APP);
  await app.evaluate(() => localStorage.clear());
  await app.reload();
  await app.waitForFunction(() => !!window.__formscape, null, { timeout: 60000 });
  await app.waitForTimeout(2000);
  const moduleUrl = (name) => app.evaluate((n) => performance.getEntriesByType('resource').map((e) => e.name).find((u) => u.includes(n)) || n, name);
  let failed = 0;

  for (const spec of scenes) {
    const [id, ...mods] = spec.split('+');
    const portrait = mods.includes('916');
    // Sizes that are exactly the frame's shape, so neither side has to round.
    const [W, H] = portrait ? [288, 512] : [960, 540];
    const clear = mods.includes('clear');
    await app.evaluate(
      ([id, mods]) => {
        const s = window.__formscape;
        let d = s.lookDoc(id);
        if (mods.includes('logo')) d = { ...d, logo: { ...d.logo, enabled: true } };
        if (mods.includes('free'))
          d = { ...d, logo: { ...d.logo, enabled: true, place: 'free', x: -0.22, y: 0.14, z: -0.2, angle: 25, tilt: -12, roll: 8, treatment: 'extruded' } };
        if (mods.includes('916')) d = { ...d, view: { ...d.view, aspect: '9:16' } };
        if (mods.includes('svg')) d = { ...d, generator: 'imported' };
        s.useStore.setState((st) => ({ doc: d, activeLook: id, cameraRequest: st.cameraRequest + 1 }));
      },
      [id, mods],
    );
    await app.waitForTimeout(6000);
    const [ri, mo, ho] = await Promise.all(['/src/scene/renderImage.ts', '/src/scene/motion.ts', '/src/scene/handoff.ts'].map(moduleUrl));
    const made = await app.evaluate(
      async ([ri, mo, ho, W, H, clear]) => {
        const toB64 = (buf) => {
          let s = '';
          for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          return btoa(s);
        };
        const { renderImage } = await import(ri);
        const { applyMotion, holdMotion } = await import(mo);
        holdMotion(true);
        applyMotion(0);
        const png = new Uint8Array(await (await renderImage(W, H, { transparent: clear })).arrayBuffer());
        holdMotion(false);
        const { webEmbed } = await import(ho);
        const { blob } = await webEmbed(window.__formscape.useStore.getState().doc, { parallax: 0, backdrop: !clear }, 'scene');
        return { png: toB64(png), zip: toB64(new Uint8Array(await blob.arrayBuffer())) };
      },
      [ri, mo, ho, W, H, clear],
    );
    const slug = spec.replace(/\+/g, '_');
    const dir = path.join(out, slug);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(out, `${slug}-scene.png`), Buffer.from(made.png, 'base64'));
    for (const [name, bytes] of Object.entries(unzipSync(new Uint8Array(Buffer.from(made.zip, 'base64'))))) fs.writeFileSync(path.join(dir, name), bytes);
    // No poster: a scene that fails to draw must not pass by showing its first-frame image.
    const index = path.join(dir, 'index.html');
    fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/ poster="[^"]*"/, ''));

    // The editor and the embed share one (software) GPU in this check: pause the editor while the embed draws.
    await app.evaluate(() => window.__formscape.bridge.pauseLoop(true));
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.setDefaultTimeout(300000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${port()}/${slug}/index.html`);
    await page.evaluate(() => {
      const el = document.querySelector('formscape-scene');
      el.setAttribute('paused', '');
      el.setAttribute('parallax', '0');
    });
    await page.waitForFunction(() => document.querySelector('formscape-scene')?.hasAttribute('data-ready'), null, { timeout: 180000 });
    await page.waitForTimeout(5000);
    const shot = await page.screenshot();
    fs.writeFileSync(path.join(out, `${slug}-embed.png`), shot);

    const diff = await page.evaluate(
      async ([a, b]) => {
        // Both over black: the embed's page is black, so a transparent PNG is judged as it would sit there.
        const load = async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = new OffscreenCanvas(img.width, img.height);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, img.width, img.height);
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, img.width, img.height).data;
        };
        const [pa, pb] = await Promise.all([load(a), load(b)]);
        let sum = 0;
        let off = 0;
        const n = Math.min(pa.length, pb.length) / 4;
        for (let i = 0; i < n * 4; i += 4) {
          const d = [0, 1, 2].map((k) => Math.abs(pa[i + k] - pb[i + k]));
          sum += d[0] + d[1] + d[2];
          if (Math.max(...d) > 24) off++;
        }
        return { mean: sum / (n * 3), off: (off / n) * 100 };
      },
      [`data:image/png;base64,${made.png}`, `data:image/png;base64,${b64(shot)}`],
    );
    await page.close();
    await app.evaluate(() => window.__formscape.bridge.pauseLoop(false));
    const ok = diff.mean <= MAX_MEAN && diff.off <= MAX_OFF && !errors.length;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${spec.padEnd(26)} mean ${diff.mean.toFixed(1)} / 255, ${diff.off.toFixed(1)}% of pixels off${errors.length ? `, errors: ${errors.join('; ')}` : ''}`);
  }
  console.log(`\n${scenes.length - failed} of ${scenes.length} scenes match. Renders and exports are in ${out}`);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
