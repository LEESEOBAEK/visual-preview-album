import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const showcaseRoot = path.resolve(__dirname, '..');
const entriesDir = path.join(showcaseRoot, 'entries');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = [
    'playwright',
    'C:/Users/dltjd/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright',
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Try next location.
    }
  }
  throw new Error('Playwright not found. Install playwright or ensure Chrome/Playwright is available.');
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
      const fullPath = path.resolve(entriesDir, rel);
      if (!fullPath.startsWith(entriesDir) || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function main() {
  const { chromium } = loadPlaywright();
  const { server, port } = await startStaticServer();
  const executablePath = fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : undefined;

  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const dirs = fs
      .readdirSync(entriesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    // 1200x900 (4:3) captures desktop UI cleanly without cramped reflow
    const page = await browser.newPage({
      viewport: { width: 1200, height: 900 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });

    for (const slug of dirs) {
      const dirPath = path.join(entriesDir, slug);
      const metaPath = path.join(dirPath, 'meta.json');
      const indexPath = path.join(dirPath, 'index.html');
      if (!fs.existsSync(metaPath) || !fs.existsSync(indexPath)) continue;

      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      const appearance = meta.defaultAppearance === 'dark' ? 'dark' : 'light';
      const url = `http://127.0.0.1:${port}/${encodeURIComponent(slug)}/index.html?theme=${appearance}&mode=thumb&motion=pause`;

      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(120);

      const outFile = path.join(dirPath, 'cover.png');
      await page.screenshot({ path: outFile, animations: 'disabled' });
      console.log(`Captured ${slug}/cover.png`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
