import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const showcaseRoot = path.resolve(__dirname, '..');
const entriesDir = path.join(showcaseRoot, 'entries');

const VALID_SCALES = new Set(['theme', 'section', 'product']);
const VALID_APPEARANCES = new Set(['light', 'dark']);
const VALID_TOKEN_KINDS = new Set(['color', 'font', 'metric']);

const errors = [];
/** series name (lower-cased) → first spelling seen, to catch case/spacing drift that would split one 계열 into two groups */
const seriesSpellings = new Map();

function fail(slug, message) {
  errors.push(`[${slug}] ${message}`);
}

if (!fs.existsSync(entriesDir)) {
  console.error(`Missing entries directory: ${entriesDir}`);
  process.exit(1);
}

const dirs = fs
  .readdirSync(entriesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

if (dirs.length === 0) {
  console.error('No entry directories found under showcase/entries.');
  process.exit(1);
}

for (const slug of dirs) {
  const dirPath = path.join(entriesDir, slug);
  const metaPath = path.join(dirPath, 'meta.json');

  if (!fs.existsSync(metaPath)) {
    fail(slug, 'Missing meta.json');
    continue;
  }

  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
  } catch (err) {
    fail(slug, `Invalid JSON in meta.json: ${err.message}`);
    continue;
  }

  if (typeof meta.title !== 'string' || !meta.title.trim()) {
    fail(slug, 'meta.json: "title" must be a non-empty string');
  }
  if (typeof meta.subtitle !== 'string' || !meta.subtitle.trim()) {
    fail(slug, 'meta.json: "subtitle" must be a non-empty string');
  }
  if (!VALID_SCALES.has(meta.scale)) {
    fail(slug, `meta.json: "scale" must be one of theme|section|product (got ${JSON.stringify(meta.scale)})`);
  }
  if (typeof meta.series !== 'string' || !meta.series.trim()) {
    fail(slug, 'meta.json: "series" must be a non-empty string naming the entry 계열 (e.g. "HUD")');
  } else {
    const seriesKey = meta.series.trim().toLowerCase();
    const seen = seriesSpellings.get(seriesKey);
    if (seen === undefined) {
      seriesSpellings.set(seriesKey, meta.series.trim());
    } else if (seen !== meta.series.trim()) {
      fail(slug, `meta.json: "series" ${JSON.stringify(meta.series)} must match existing spelling ${JSON.stringify(seen)}`);
    }
  }
  if (!Array.isArray(meta.tags) || meta.tags.length === 0 || meta.tags.some((t) => typeof t !== 'string' || !t.trim())) {
    fail(slug, 'meta.json: "tags" must be a non-empty array of non-empty strings');
  }
  if (!VALID_APPEARANCES.has(meta.defaultAppearance)) {
    fail(slug, `meta.json: "defaultAppearance" must be light|dark (got ${JSON.stringify(meta.defaultAppearance)})`);
  }
  if (meta.sample !== undefined && typeof meta.sample !== 'boolean') {
    fail(slug, 'meta.json: "sample" must be a boolean');
  }
  if (meta.category !== undefined && (typeof meta.category !== 'string' || !meta.category.trim())) {
    fail(slug, 'meta.json: "category" must be a non-empty string');
  }
  if (meta.subcategory !== undefined && (typeof meta.subcategory !== 'string' || !meta.subcategory.trim())) {
    fail(slug, 'meta.json: "subcategory" must be a non-empty string');
  }
  if (meta.featured !== undefined && typeof meta.featured !== 'boolean') {
    fail(slug, 'meta.json: "featured" must be a boolean');
  }
  if (meta.order !== undefined && typeof meta.order !== 'number') {
    fail(slug, 'meta.json: "order" must be a number');
  }
  if (typeof meta.cover === 'string' && meta.cover.trim() && !meta.cover.startsWith('http') && !meta.cover.startsWith('/')) {
    const coverPath = path.join(dirPath, meta.cover.trim());
    if (!fs.existsSync(coverPath)) {
      fail(slug, `meta.json: "cover" file not found (${meta.cover})`);
    }
  }
  if (meta.viewportWidth !== undefined && (typeof meta.viewportWidth !== 'number' || meta.viewportWidth <= 0)) {
    fail(slug, 'meta.json: "viewportWidth" must be a positive number');
  }
  if (meta.viewportHeight !== undefined && (typeof meta.viewportHeight !== 'number' || meta.viewportHeight <= 0)) {
    fail(slug, 'meta.json: "viewportHeight" must be a positive number');
  }
  if (meta.tokens !== undefined) {
    if (!Array.isArray(meta.tokens)) {
      fail(slug, 'meta.json: "tokens" must be an array');
    } else {
      meta.tokens.forEach((tok, idx) => {
        if (!tok || typeof tok.name !== 'string' || typeof tok.value !== 'string' || !VALID_TOKEN_KINDS.has(tok.kind)) {
          fail(slug, `meta.json: tokens[${idx}] must have string name, string value, and kind in color|font|metric`);
        }
      });
    }
  }

  const externalUrl = typeof meta.externalUrl === 'string' ? meta.externalUrl.trim() : '';
  const indexPath = path.join(dirPath, 'index.html');

  if (externalUrl) {
    if (!/^https?:\/\//.test(externalUrl)) {
      fail(slug, `meta.json: "externalUrl" must start with http:// or https:// (got ${externalUrl})`);
    }
    continue;
  }

  if (!fs.existsSync(indexPath)) {
    fail(slug, 'Local entry is missing index.html');
    continue;
  }

  const html = fs.readFileSync(indexPath, 'utf-8');

  // 1. Syntax-check inline <script> blocks
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let scriptIndex = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    scriptIndex += 1;
    const code = match[1];
    try {
      new vm.Script(code, { filename: `entries/${slug}/index.html#script-${scriptIndex}` });
    } catch (err) {
      fail(slug, `Inline <script> #${scriptIndex} syntax error: ${err.message}`);
    }
  }

  // 2. Theme sync contract
  if (meta.supportsThemeSync !== false && !html.includes('vpa:set-theme')) {
    fail(slug, 'Local entry with supportsThemeSync enabled must handle "vpa:set-theme" postMessage');
  }

  // 3. Motion contract for animated entries
  const hasKeyframes = /@keyframes\s+/i.test(html);
  if (hasKeyframes) {
    if (!html.includes('vpa:set-motion')) {
      fail(slug, 'Animated entry (@keyframes) must handle "vpa:set-motion" postMessage');
    }
    if (!html.includes("data-paused='true'") && !html.includes('data-paused="true"')) {
      fail(slug, 'Animated entry (@keyframes) must pause CSS animations via [data-paused="true"]');
    }
    if (/\[data-preview=['"]thumb['"]\][^{]*\{[^}]*animation-play-state\s*:\s*paused/is.test(html)) {
      fail(slug, 'Remove [data-preview="thumb"] animation-play-state: paused so single-card playback can run');
    }
    if (!html.includes('prefers-reduced-motion')) {
      fail(slug, 'Animated entry (@keyframes) must respect prefers-reduced-motion');
    }
  }

  // 4. Disallow transition: all in entry styles
  if (/\btransition\s*:\s*all\b/i.test(html)) {
    fail(slug, 'Avoid "transition: all"; transition explicit properties only');
  }
}

// 5. Check showcase shell styles & UI strings against mechanical rules
const shellCssPath = path.join(showcaseRoot, 'src', 'styles.css');
if (fs.existsSync(shellCssPath)) {
  const shellCss = fs.readFileSync(shellCssPath, 'utf-8');
  if (/\btransition\s*:\s*all\b/i.test(shellCss)) {
    fail('src/styles.css', 'Avoid "transition: all"; transition explicit properties only');
  }
}

const shellMainPath = path.join(showcaseRoot, 'src', 'main.ts');
if (fs.existsSync(shellMainPath)) {
  const shellMain = fs.readFileSync(shellMainPath, 'utf-8');
  // Avoid terms from showcase/GLOSSARY.md that must not appear in user-facing Korean UI copy
  const bannedUiTerms = ['테마 계열', '카테고리', '갤러리 앱', '포트폴리오 사이트', '이 카드만', '상세 페이지', '모달 뷰', '샌드박스 창'];
  for (const term of bannedUiTerms) {
    if (shellMain.includes(term)) {
      fail('src/main.ts', `UI copy uses GLOSSARY.md avoided term "${term}"`);
    }
  }
}

if (errors.length > 0) {
  console.error(`Showcase entry validation failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`Showcase entry validation passed (${dirs.length} entries checked).`);
