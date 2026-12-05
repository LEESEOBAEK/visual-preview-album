import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const mainSrc = readFileSync(resolve(__dirname, '../src/main.ts'), 'utf8');
const motionSrc = readFileSync(resolve(__dirname, '../src/motion.ts'), 'utf8');
const stylesDir = resolve(__dirname, '../src/styles');
const allStylesSrc = [
  readFileSync(resolve(__dirname, '../src/styles.css'), 'utf8'),
  ...readdirSync(stylesDir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(resolve(stylesDir, f), 'utf8')),
].join('\n');

test('syncAllCardMotionUI resolves iframe from .entry-card and syncs aria-pressed, aria-label, and postMessage', () => {
  const match = motionSrc.match(/export function syncAllCardMotionUI\([^)]*\)\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'syncAllCardMotionUI() must exist in showcase/src/motion.ts');
  const body = match[0];

  assert.match(body, /btn\.closest<HTMLElement>\('\.entry-card'\)|btn\.closest\('\.entry-card'\)/);
  assert.doesNotMatch(
    body,
    /btn\.closest(?:<[^>]+>)?\('\.entry-preview-wrap'\)/,
    'card-motion-btn is a sibling of .entry-preview-wrap under .entry-card'
  );
  assert.match(body, /querySelector<HTMLIFrameElement>\('\.entry-preview-iframe'\)/);
  assert.match(body, /setAttribute\('aria-pressed'/);
  assert.match(body, /setAttribute\('aria-label'/);
  assert.match(body, /syncIframeMotion\(iframe,\s*playing\)/);
});

test('mobile breakpoint stays unified at 760px across main.ts and styles', () => {
  assert.match(mainSrc, /\(max-width:\s*760px\)/);
  assert.doesNotMatch(mainSrc, /\(max-width:\s*768px\)/);
  assert.match(allStylesSrc, /@media\s*\(max-width:\s*760px\)/);
  assert.doesNotMatch(allStylesSrc, /@media\s*\(max-width:\s*768px\)/);
});
