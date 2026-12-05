import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PINS,
  buildIframeUrl,
  closeLiveStageState,
  filterAndSortEntries,
  getThemeSyncBadge,
  handleCardVisibilityChange,
  openCompareState,
  openLiveStageState,
  togglePinState,
} from '../src/state.ts';

function makeEntry(overrides = {}) {
  return {
    slug: 'sample-entry',
    title: 'Sample Entry',
    subtitle: 'Sample subtitle',
    scale: 'theme',
    tags: ['hud', 'dark'],
    defaultAppearance: 'dark',
    viewportWidth: 1280,
    viewportHeight: 800,
    sourceType: 'local',
    previewUrl: '/entries/sample-entry/index.html',
    supportsThemeSync: true,
    supportsMotionControl: true,
    tokens: [],
    updatedAt: '2026-12-04',
    ...overrides,
  };
}

function makeState(overrides = {}) {
  return {
    shellTheme: 'dark',
    activeScale: 'all',
    activeTags: new Set(),
    searchQuery: '',
    sortBy: 'recent',
    onlyPinned: false,
    gridCols: 3,
    pinnedSlugs: [],
    selectedSlug: null,
    compareOpen: false,
    viewport: 'desktop',
    stageAppearance: 'light',
    specOpen: true,
    playingCardSlug: null,
    stageMotion: true,
    ...overrides,
  };
}

test('openLiveStageState resets compare, viewport, active card motion, and applies entry defaults', () => {
  const entry = makeEntry({ slug: 'hud-radar', defaultAppearance: 'dark' });
  const state = makeState({
    compareOpen: true,
    viewport: 'mobile',
    playingCardSlug: 'hud-radar',
    stageAppearance: 'light',
  });

  const opened = openLiveStageState(state, [entry], 'hud-radar', {
    prefersReducedMotion: true,
    isMobile: true,
  });

  assert.equal(opened, true);
  assert.equal(state.selectedSlug, 'hud-radar');
  assert.equal(state.compareOpen, false);
  assert.equal(state.viewport, 'desktop');
  assert.equal(state.playingCardSlug, null);
  assert.equal(state.stageAppearance, 'dark');
  assert.equal(state.stageMotion, false);
  assert.equal(state.specOpen, false);

  closeLiveStageState(state);
  assert.equal(state.selectedSlug, null);
});

test('openCompareState stops active card playback and requires at least 2 pins', () => {
  const state = makeState({ pinnedSlugs: ['a'], playingCardSlug: 'a' });
  assert.equal(openCompareState(state), false);
  assert.equal(state.compareOpen, false);
  assert.equal(state.playingCardSlug, 'a');

  state.pinnedSlugs.push('b');
  assert.equal(openCompareState(state), true);
  assert.equal(state.compareOpen, true);
  assert.equal(state.playingCardSlug, null);
});

test('handleCardVisibilityChange clears playingCardSlug when the active card leaves viewport', () => {
  const state = makeState({ playingCardSlug: 'hud-radar' });

  const leaveOther = handleCardVisibilityChange(state, 'other-entry', false);
  assert.deepEqual(leaveOther, { clearedActiveCard: false, shouldPlay: false });
  assert.equal(state.playingCardSlug, 'hud-radar');

  const leaveActive = handleCardVisibilityChange(state, 'hud-radar', false);
  assert.deepEqual(leaveActive, { clearedActiveCard: true, shouldPlay: false });
  assert.equal(state.playingCardSlug, null);

  state.playingCardSlug = 'hud-radar';
  const enterActive = handleCardVisibilityChange(state, 'hud-radar', true);
  assert.deepEqual(enterActive, { clearedActiveCard: false, shouldPlay: true });
});

test('getThemeSyncBadge distinguishes external entries from local entries without theme sync', () => {
  const ext = getThemeSyncBadge({ sourceType: 'external', supportsThemeSync: false });
  assert.ok(ext && ext.label.includes('외부 URL'));

  const localNoSync = getThemeSyncBadge({ sourceType: 'local', supportsThemeSync: false });
  assert.ok(localNoSync && !localNoSync.label.includes('외부 URL'));
  assert.equal(localNoSync.label, '테마 동기화 미지원');

  const localSync = getThemeSyncBadge({ sourceType: 'local', supportsThemeSync: true });
  assert.equal(localSync, null);
});

test('buildIframeUrl keeps external URLs untouched and appends query params for local entries', () => {
  const ext = makeEntry({ sourceType: 'external', previewUrl: 'https://example.com/demo' });
  assert.equal(buildIframeUrl(ext, 'dark', 'thumb', false), 'https://example.com/demo');

  const local = makeEntry({ sourceType: 'local', previewUrl: '/entries/a/index.html' });
  assert.equal(
    buildIframeUrl(local, 'dark', 'thumb', false),
    '/entries/a/index.html?theme=dark&preview=thumb&motion=pause'
  );
});

test('togglePinState enforces MAX_PINS and closes compare overlay when pins drop below 2', () => {
  const state = makeState();
  assert.equal(togglePinState(state, 'a'), 'added');
  assert.equal(togglePinState(state, 'b'), 'added');
  assert.equal(togglePinState(state, 'c'), 'added');
  assert.equal(togglePinState(state, 'd', MAX_PINS), 'limit');

  state.compareOpen = true;
  assert.equal(togglePinState(state, 'c'), 'removed');
  assert.equal(state.compareOpen, true);
  assert.equal(togglePinState(state, 'b'), 'removed');
  assert.equal(state.compareOpen, false);
});

test('filterAndSortEntries filters by scale, tags, query, and sorts by scale then title', () => {
  const entries = [
    makeEntry({ slug: 'p1', title: 'Zeta Product', scale: 'product', tags: ['hud'] }),
    makeEntry({ slug: 't1', title: 'Alpha Theme', scale: 'theme', tags: ['hud', 'light'] }),
    makeEntry({ slug: 's1', title: 'Beta Section', scale: 'section', tags: ['hud'] }),
  ];

  const state = makeState({ sortBy: 'scale', activeTags: new Set(['hud']) });
  const sorted = filterAndSortEntries(entries, state);
  assert.deepEqual(
    sorted.map((e) => e.slug),
    ['t1', 's1', 'p1']
  );

  state.searchQuery = 'beta';
  assert.deepEqual(
    filterAndSortEntries(entries, state).map((e) => e.slug),
    ['s1']
  );
});
