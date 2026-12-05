import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PINS,
  ORDERED_SCALES,
  buildDirectionMap,
  buildIframeUrl,
  clearLoupeState,
  closeLiveStageState,
  filterEntries,
  getOrderedEntries,
  getSpineColors,
  getThemeSyncBadge,
  groupEntries,
  handleCardVisibilityChange,
  openCompareState,
  openLiveStageState,
  setLoupeState,
  toggleCardMotionState,
  toggleDirectionMapFilter,
  togglePinState,
} from '../src/state.ts';

function makeEntry(overrides = {}) {
  return {
    slug: 'sample-entry',
    title: 'Sample Entry',
    subtitle: 'Sample subtitle',
    scale: 'theme',
    series: 'HUD',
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
    groupBy: 'scale',
    activeSeries: 'all',
    onlyPinned: false,
    mapOpen: true,
    pinnedSlugs: [],
    selectedSlug: null,
    compareOpen: false,
    viewport: 'desktop',
    stageAppearance: 'light',
    specOpen: true,
    playingCardSlug: null,
    loupeSlug: null,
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

test('filterEntries filters by scale, tags, query, and pinned-only', () => {
  const entries = [
    makeEntry({ slug: 'p1', title: 'Zeta Product', scale: 'product', tags: ['hud'] }),
    makeEntry({ slug: 't1', title: 'Alpha Theme', scale: 'theme', tags: ['hud', 'light'] }),
    makeEntry({ slug: 's1', title: 'Beta Section', scale: 'section', tags: ['hud'] }),
  ];

  const state = makeState({ activeTags: new Set(['hud']) });
  assert.deepEqual(filterEntries(entries, state).map((e) => e.slug), ['p1', 't1', 's1']);

  state.searchQuery = 'beta';
  assert.deepEqual(filterEntries(entries, state).map((e) => e.slug), ['s1']);

  state.searchQuery = '';
  state.activeScale = 'product';
  assert.deepEqual(filterEntries(entries, state).map((e) => e.slug), ['p1']);

  state.activeScale = 'all';
  state.onlyPinned = true;
  state.pinnedSlugs = ['t1'];
  assert.deepEqual(filterEntries(entries, state).map((e) => e.slug), ['t1']);
});

test('filterEntries matches the series name in search', () => {
  const entries = [
    makeEntry({ slug: 'a', title: 'Alpha', series: 'Editorial Paper', tags: ['warm'] }),
    makeEntry({ slug: 'b', title: 'Beta', series: 'HUD', tags: ['dark'] }),
  ];
  const state = makeState({ searchQuery: 'editorial' });
  assert.deepEqual(filterEntries(entries, state).map((e) => e.slug), ['a']);
});

const albumFixture = () => [
  makeEntry({ slug: 'p-hud-b', title: 'Beta Console', scale: 'product', series: 'HUD' }),
  makeEntry({ slug: 'p-studio', title: 'Alpha Studio', scale: 'product', series: 'Looma Studio' }),
  makeEntry({ slug: 'p-hud-a', title: 'Alpha Console', scale: 'product', series: 'HUD' }),
  makeEntry({ slug: 's-kin', title: 'Kinetic Hero', scale: 'section', series: 'Kinetic' }),
  makeEntry({ slug: 's-hud', title: 'HUD Pack', scale: 'section', series: 'HUD' }),
  makeEntry({ slug: 't-obs', title: 'Obsidian', scale: 'theme', series: 'Obsidian Signal' }),
  makeEntry({ slug: 't-edi', title: 'Editorial', scale: 'theme', series: 'Editorial Paper' }),
];

test('groupEntries by scale orders theme → section → product and clusters series inside', () => {
  const groups = groupEntries(albumFixture(), 'scale');
  assert.deepEqual(groups.map((g) => g.key), ['scale:theme', 'scale:section', 'scale:product']);
  assert.deepEqual(groups.map((g) => g.count), [2, 2, 3]);

  const product = groups[2];
  assert.equal(product.scale, 'product');
  // Larger series first, then alphabetical; titles sorted inside a series
  assert.deepEqual(
    product.runs.map((r) => [r.series, r.entries.map((e) => e.slug)]),
    [
      ['HUD', ['p-hud-a', 'p-hud-b']],
      ['Looma Studio', ['p-studio']],
    ]
  );
});

test('groupEntries by series gives each multi-entry series a chapter and gathers single-entry series last', () => {
  const groups = groupEntries(albumFixture(), 'series');
  assert.deepEqual(groups.map((g) => g.key), ['series:HUD', 'series:*singles']);
  assert.equal(groups[0].series, 'HUD');
  assert.deepEqual(groups[0].runs[0].entries.map((e) => e.slug), ['s-hud', 'p-hud-a', 'p-hud-b']);

  const singles = groups[1];
  assert.equal(singles.mergedSingles, true);
  assert.equal(singles.count, 4);
  // one run per series, ordered by scale (theme → section → product) then series name
  assert.deepEqual(
    singles.runs.map((r) => [r.series, r.entries.map((e) => e.slug)]),
    [
      ['Editorial Paper', ['t-edi']],
      ['Obsidian Signal', ['t-obs']],
      ['Kinetic', ['s-kin']],
      ['Looma Studio', ['p-studio']],
    ]
  );
});

test('groupEntries by series keeps a lone series as its own chapter when nothing else is single', () => {
  const groups = groupEntries([makeEntry({ slug: 'a', series: 'Solo' })], 'series');
  assert.deepEqual(groups.map((g) => g.key), ['series:*singles']);
  assert.equal(groups[0].count, 1);
});

test('groupEntries with none returns a single title-sorted group', () => {
  const groups = groupEntries(albumFixture(), 'none');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'all');
  assert.deepEqual(
    groups[0].runs[0].entries.map((e) => e.title),
    ['Alpha Console', 'Alpha Studio', 'Beta Console', 'Editorial', 'HUD Pack', 'Kinetic Hero', 'Obsidian']
  );
});

test('groupEntries omits empty groups and treats a missing series as its own trailing run', () => {
  const entries = [
    makeEntry({ slug: 'p1', title: 'P1', scale: 'product', series: '' }),
    makeEntry({ slug: 'p2', title: 'P2', scale: 'product', series: 'HUD' }),
  ];
  const groups = groupEntries(entries, 'scale');
  assert.deepEqual(groups.map((g) => g.key), ['scale:product']);
  assert.deepEqual(groups[0].runs.map((r) => r.series), ['HUD', '']);
});

test('getOrderedEntries flattens filtered groups so live stage navigation follows the album order', () => {
  const state = makeState({ groupBy: 'scale' });
  assert.deepEqual(
    getOrderedEntries(albumFixture(), state).map((e) => e.slug),
    ['t-edi', 't-obs', 's-hud', 's-kin', 'p-hud-a', 'p-hud-b', 'p-studio']
  );
  state.activeScale = 'section';
  assert.deepEqual(getOrderedEntries(albumFixture(), state).map((e) => e.slug), ['s-hud', 's-kin']);
});

test('getSpineColors returns color token values in order, capped', () => {
  const entry = makeEntry({
    tokens: [
      { name: '--bg', value: '#000', kind: 'color' },
      { name: '--font', value: 'serif', kind: 'font' },
      { name: '--a', value: '#111', kind: 'color' },
      { name: '--b', value: 'rgba(1,2,3,0.5)', kind: 'color' },
      { name: '--w', value: '10px', kind: 'metric' },
    ],
  });
  assert.deepEqual(getSpineColors(entry), ['#000', '#111', 'rgba(1,2,3,0.5)']);
  assert.deepEqual(getSpineColors(entry, 2), ['#000', '#111']);
  assert.deepEqual(getSpineColors(makeEntry({ tokens: [] })), []);
});

test('filterEntries narrows to one series when activeSeries is set', () => {
  const state = makeState({ activeSeries: 'HUD' });
  assert.deepEqual(filterEntries(albumFixture(), state).map((e) => e.slug).sort(), ['p-hud-a', 'p-hud-b', 's-hud']);
  state.activeScale = 'product';
  assert.deepEqual(filterEntries(albumFixture(), state).map((e) => e.slug).sort(), ['p-hud-a', 'p-hud-b']);
});

test('buildDirectionMap lays every series × scale cell out in album order, including empty cells', () => {
  const map = buildDirectionMap(albumFixture());
  assert.deepEqual(map.scales, ['theme', 'section', 'product']);
  assert.deepEqual(map.rows.map((r) => r.series), ['HUD', 'Editorial Paper', 'Kinetic', 'Looma Studio', 'Obsidian Signal']);
  const hud = map.rows[0];
  assert.deepEqual(hud.cells.map((c) => [c.scale, c.entries.map((e) => e.slug)]), [
    ['theme', []],
    ['section', ['s-hud']],
    ['product', ['p-hud-a', 'p-hud-b']],
  ]);
  assert.equal(map.rows[0].total, 3);
  assert.deepEqual(buildDirectionMap([]).rows, []);
  assert.deepEqual(ORDERED_SCALES, ['theme', 'section', 'product']);
});

test('toggleDirectionMapFilter toggles scale column, series row, and cell filters', () => {
  const state = makeState();
  toggleDirectionMapFilter(state, { scale: 'product' });
  assert.equal(state.activeScale, 'product');
  assert.equal(state.activeSeries, 'all');

  toggleDirectionMapFilter(state, { scale: 'product' });
  assert.equal(state.activeScale, 'all');

  toggleDirectionMapFilter(state, { series: 'HUD' });
  assert.equal(state.activeSeries, 'HUD');
  toggleDirectionMapFilter(state, { series: 'HUD' });
  assert.equal(state.activeSeries, 'all');

  toggleDirectionMapFilter(state, { scale: 'section', series: 'HUD' });
  assert.equal(state.activeScale, 'section');
  assert.equal(state.activeSeries, 'HUD');

  toggleDirectionMapFilter(state, { scale: 'section', series: 'HUD' });
  assert.equal(state.activeScale, 'all');
  assert.equal(state.activeSeries, 'all');
});

test('loupe state enforces single-card playback and clears on stage, compare, visibility, or explicit toggle', () => {
  const entry = makeEntry({ slug: 'hud-radar' });
  const state = makeState({ pinnedSlugs: ['hud-radar', 'other'] });

  assert.equal(setLoupeState(state, 'hud-radar'), true);
  assert.equal(state.playingCardSlug, 'hud-radar');
  assert.equal(state.loupeSlug, 'hud-radar');
  assert.equal(setLoupeState(state, 'hud-radar'), false);

  assert.equal(clearLoupeState(state, 'other'), false);
  assert.equal(clearLoupeState(state, 'hud-radar'), true);
  assert.equal(state.playingCardSlug, null);
  assert.equal(state.loupeSlug, null);

  setLoupeState(state, 'hud-radar');
  toggleCardMotionState(state, 'hud-radar');
  assert.equal(state.playingCardSlug, null);
  assert.equal(state.loupeSlug, null);

  setLoupeState(state, 'hud-radar');
  assert.equal(openCompareState(state), true);
  assert.equal(state.playingCardSlug, null);
  assert.equal(state.loupeSlug, null);

  setLoupeState(state, 'hud-radar');
  handleCardVisibilityChange(state, 'hud-radar', false);
  assert.equal(state.playingCardSlug, null);
  assert.equal(state.loupeSlug, null);

  setLoupeState(state, 'hud-radar');
  openLiveStageState(state, [entry], 'hud-radar', { prefersReducedMotion: false, isMobile: false });
  assert.equal(state.playingCardSlug, null);
  assert.equal(state.loupeSlug, null);
});
