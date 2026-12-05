import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const mainSrc = readFileSync(resolve(__dirname, '../src/main.ts'), 'utf8');
const stylesSrc = readFileSync(resolve(__dirname, '../src/styles.css'), 'utf8');

test('syncAllCardMotionUI resolves iframe from .entry-card and syncs aria-pressed, aria-label, and postMessage', () => {
  const match = mainSrc.match(/function syncAllCardMotionUI\(\)\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'syncAllCardMotionUI() must exist in showcase/src/main.ts');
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

test('mobile breakpoint stays unified at 760px across main.ts and styles.css', () => {
  assert.match(mainSrc, /\(max-width:\s*760px\)/);
  assert.doesNotMatch(mainSrc, /\(max-width:\s*768px\)/);
  assert.match(stylesSrc, /@media\s*\(max-width:\s*760px\)/);
  assert.doesNotMatch(stylesSrc, /@media\s*\(max-width:\s*768px\)/);
});
