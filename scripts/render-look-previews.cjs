// Renders a small preview of every starting look into src/assets/looks/<id>.webp,
// shown beside each name in the Starting looks list. Rerun after adding or
// retuning a look:
//
//   npx vite --port 5173 &            (the dev server)
//   node scripts/render-look-previews.cjs [http://localhost:5173/] [id,id,...]
//
// Uses the Playwright that ships with the environment (not a project
// dependency). Motion is paused so each preview is the loop's first frame.
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const url = process.argv[2] || 'http://localhost:5173/';
const only = process.argv[3] ? process.argv[3].split(',') : null;
const outDir = join(__dirname, '..', 'src', 'assets', 'looks');
const W = 192;
const H = 108;

(async () => {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 }, colorScheme: 'dark' });
  page.setDefaultTimeout(240000);
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(3000);
  const ids = await page.evaluate(() => window.__formscape.looks.map((l) => l.id));
  for (const id of ids) {
    if (only && !only.includes(id)) continue;
    await page.evaluate((id) => {
      const s = window.__formscape;
      const d = s.lookDoc(id);
      s.useStore.setState((st) => ({ doc: { ...d, view: { ...d.view, aspect: '16:9' }, motion: { ...d.motion, enabled: false } }, cameraRequest: st.cameraRequest + 1 }));
    }, id);
    await page.waitForTimeout(7000);
    const box = await page.locator('canvas').first().boundingBox();
    const png = await page.screenshot({ clip: box });
    // Downscale and encode in the page, so no image library is needed here.
    const webp = await page.evaluate(
      async ({ b64, W, H }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        // Cover-fit the 16:9 frame.
        const s = Math.max(W / img.width, H / img.height);
        const w = img.width * s;
        const h = img.height * s;
        ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
        return c.toDataURL('image/webp', 0.82).split(',')[1];
      },
      { b64: png.toString('base64'), W, H },
    );
    writeFileSync(join(outDir, `${id}.webp`), Buffer.from(webp, 'base64'));
    console.log(id);
  }
  await browser.close();
})();
