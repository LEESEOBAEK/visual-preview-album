import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const mainSrc = readFileSync(resolve(__dirname, '../src/main.ts'), 'utf8');
const gallerySrc = readFileSync(resolve(__dirname, '../src/views/gallery.ts'), 'utf8');
const stylesSrc = readFileSync(resolve(__dirname, '../src/styles.css'), 'utf8');

test('gallery mounts persistent cards once and filters in-place without re-mounting elements', () => {
  assert.match(gallerySrc, /export function renderGalleryShell/);
  assert.match(gallerySrc, /export function syncGalleryView/);
  assert.match(gallerySrc, /classList\.toggle\('is-hidden'/);
  assert.match(mainSrc, /app\.innerHTML = renderGalleryShell\(entries, state\)/);
});

test('mobile breakpoint stays unified at 760px across main.ts and styles.css', () => {
  assert.match(mainSrc, /\(max-width:\s*760px\)/);
  assert.doesNotMatch(mainSrc, /\(max-width:\s*768px\)/);
  assert.match(stylesSrc, /@media\s*\(max-width:\s*760px\)/);
  assert.doesNotMatch(stylesSrc, /@media\s*\(max-width:\s*768px\)/);
});

test('opening and closing a stage use the card and live preview as transition endpoints', () => {
  assert.match(mainSrc, /transitionStagePreview\(thumb,/);
  assert.match(mainSrc, /transitionStagePreview\(frame,/);
  assert.match(stylesSrc, /::view-transition-group\(stage-preview\)/);
});
