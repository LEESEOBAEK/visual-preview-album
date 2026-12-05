import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { defineConfig } from 'vite';

const VIRTUAL_ID = 'virtual:entries-manifest';
const RESOLVED_VIRTUAL_ID = '\0' + VIRTUAL_ID;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function scanEntries(rootDir: string) {
  const entriesDir = path.join(rootDir, 'entries');
  if (!fs.existsSync(entriesDir)) return [];

  const slugs = fs
    .readdirSync(entriesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const items: Record<string, unknown>[] = [];
  for (const slug of slugs) {
    const metaPath = path.join(entriesDir, slug, 'meta.json');
    if (!fs.existsSync(metaPath)) continue;
    try {
      const raw = fs.readFileSync(metaPath, 'utf-8');
      const meta = JSON.parse(raw) as Record<string, unknown>;
      const indexPath = path.join(entriesDir, slug, 'index.html');
      const hasLocalIndex = fs.existsSync(indexPath);
      const localHtml = hasLocalIndex ? fs.readFileSync(indexPath, 'utf-8') : '';
      const externalUrl = typeof meta.externalUrl === 'string' ? meta.externalUrl.trim() : '';
      const cover = typeof meta.cover === 'string' && meta.cover.trim()
        ? (meta.cover.startsWith('http') || meta.cover.startsWith('/')
            ? meta.cover
            : `./entries/${slug}/${meta.cover}`)
        : undefined;

      items.push({
        slug,
        title: String(meta.title ?? slug),
        subtitle: String(meta.subtitle ?? ''),
        scale: meta.scale === 'theme' || meta.scale === 'section' || meta.scale === 'product'
          ? meta.scale
          : 'theme',
        series: typeof meta.series === 'string' ? meta.series.trim() : '',
        category: typeof meta.category === 'string' ? meta.category.trim() : undefined,
        subcategory: typeof meta.subcategory === 'string' ? meta.subcategory.trim() : undefined,
        featured: meta.featured === true,
        order: typeof meta.order === 'number' ? meta.order : undefined,
        tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
        sample: meta.sample === true,
        sourceType: externalUrl ? 'external' : 'local',
        previewUrl: externalUrl || (hasLocalIndex ? `./entries/${slug}/index.html` : ''),
        cover,
        defaultAppearance: meta.defaultAppearance === 'dark' ? 'dark' : 'light',
        supportsThemeSync: meta.supportsThemeSync !== false && !externalUrl,
        supportsMotionControl:
          !externalUrl &&
          (typeof meta.supportsMotionControl === 'boolean'
            ? meta.supportsMotionControl
            : localHtml.includes('vpa:set-motion')),
        viewportWidth: typeof meta.viewportWidth === 'number' ? meta.viewportWidth : 1280,
        viewportHeight: typeof meta.viewportHeight === 'number' ? meta.viewportHeight : 800,
        tokens: Array.isArray(meta.tokens) ? meta.tokens : [],
        prompt: typeof meta.prompt === 'string' ? meta.prompt : '',
        notes: typeof meta.notes === 'string' ? meta.notes : '',
        updatedAt: typeof meta.updatedAt === 'string' ? meta.updatedAt : '',
      });
    } catch (err) {
      console.warn(`[entries-plugin] Failed to parse ${metaPath}:`, err);
    }
  }
  return items;
}

function copyDirRecursive(src: string, dest: string) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function entriesRegistryPlugin(): Plugin {
  let rootDir = process.cwd();
  let outDir = 'dist';

  return {
    name: 'visual-preview-entries-registry',
    configResolved(config) {
      rootDir = config.root;
      outDir = config.build.outDir;
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_VIRTUAL_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_ID) {
        const manifest = scanEntries(rootDir);
        return `export const entries = ${JSON.stringify(manifest, null, 2)};`;
      }
      return null;
    },
    configureServer(server: ViteDevServer) {
      const entriesDir = path.join(rootDir, 'entries');
      if (fs.existsSync(entriesDir)) {
        server.watcher.add(entriesDir);
      }

      const invalidate = (file: string) => {
        if (!file.startsWith(entriesDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };

      server.watcher.on('add', invalidate);
      server.watcher.on('change', invalidate);
      server.watcher.on('unlink', invalidate);

      server.middlewares.use('/entries', (req, res, next) => {
        const cleanUrl = (req.url || '/').split('?')[0];
        let relPath = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
        const fullPath = path.resolve(entriesDir, relPath);
        if (!fullPath.startsWith(entriesDir)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        let target = fullPath;
        if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
          target = path.join(target, 'index.html');
        }
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
          next();
          return;
        }
        const ext = path.extname(target).toLowerCase();
        res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        fs.createReadStream(target).pipe(res);
      });
    },
    closeBundle() {
      const src = path.join(rootDir, 'entries');
      const dest = path.resolve(rootDir, outDir, 'entries');
      copyDirRecursive(src, dest);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [entriesRegistryPlugin()],
});
