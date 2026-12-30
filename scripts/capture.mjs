import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distAppDir = path.join(rootDir, 'dist', 'app');
const outDir = path.join(rootDir, 'tmp', 'renders');

const SHOWCASE_PRESETS = [
  'Sedan_Midsize',
  'Boxy_SUV_4x4',
  'Pickup_CrewCab_ShortBed',
  'Cargo_Van_HighRoof',
  'Transit_Bus_40ft',
  'Semi_Tractor_DayCab',
];

const VIEWS = ['front_3q', 'side', 'rear_3q', 'front', 'rear', 'wheel_closeup'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

function findChromePath() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(distAppDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(distAppDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distAppDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function main() {
  if (!fs.existsSync(path.join(distAppDir, 'index.html'))) {
    throw new Error(`dist/app not found at ${distAppDir}. Run "npm.cmd run build:app" first.`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const { server, port } = await startStaticServer();
  const executablePath = findChromePath();
  console.log(`Serving dist/app at http://127.0.0.1:${port}/ (Chrome: ${executablePath})`);

  const consoleErrors = [];
  const pageErrors = [];

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--disable-dev-shm-usage',
      ],
    });

    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__ezCarStudio && window.__ezCarStudio.ready), {
      timeout: 20000,
    });

    // Wait a couple of animation frames for initial environment + shader compile
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

    for (const preset of SHOWCASE_PRESETS) {
      const presetDir = path.join(outDir, preset);
      fs.mkdirSync(presetDir, { recursive: true });

      await page.evaluate((id) => {
        window.__ezCarStudio.setPreset(id);
      }, preset);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

      const stats = await page.evaluate(() => window.__ezCarStudio.getStats());
      console.log(
        `[${preset}] tris=${stats.triangles} gen=${stats.genMs}ms size=${stats.size.join('x')}m minY=${stats.minY}`,
      );

      for (const view of VIEWS) {
        await page.evaluate((v) => {
          window.__ezCarStudio.setCameraView(v);
        }, view);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const pngPath = path.join(presetDir, `${view}.png`);
        await page.screenshot({ path: pngPath });
      }
    }

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      console.error('Page errors:', pageErrors);
      process.exitCode = 1;
    } else {
      console.log(`Captured ${SHOWCASE_PRESETS.length * VIEWS.length} PNGs to ${outDir}`);
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
