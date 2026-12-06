import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIframeUrl,
  closeDetailState,
  createInitialState,
  filterEntries,
  getAllTags,
  getSeriesList,
  getStageMotionPlaying,
  getThemeSyncBadge,
  openDetailState,
  parsePageMotionPreference,
  sortEntries,
  usesReducedPageMotion,
} from '../src/state.ts';

const sampleEntries = [
  {
    slug: 'theme-paper',
    title: 'Editorial Paper System',
    subtitle: '따뜻한 지면 질감 테마',
    scale: 'theme',
    series: 'Editorial Paper',
    category: 'publishing',
    subcategory: 'magazines',
    featured: true,
    order: 2,
    tags: ['editorial', 'light'],
    sourceType: 'local',
    previewUrl: './entries/theme-paper/index.html',
    defaultAppearance: 'light',
    supportsThemeSync: true,
    supportsMotionControl: false,
    viewportWidth: 1280,
    viewportHeight: 800,
    tokens: [],
    prompt: 'prompt paper',
    notes: 'editorial notes',
    updatedAt: '2026-04-01',
  },
  {
    slug: 'section-hud-circular',
    title: 'HUD Circular Telemetry',
    subtitle: '원형 게이지 팩',
    scale: 'section',
    series: 'HUD',
    category: 'software',
    subcategory: 'fintech',
    order: 1,
    tags: ['hud', 'dark'],
    sourceType: 'local',
    previewUrl: './entries/section-hud-circular/index.html',
    defaultAppearance: 'dark',
    supportsThemeSync: false,
    supportsMotionControl: true,
    viewportWidth: 1280,
    viewportHeight: 800,
    tokens: [],
    prompt: 'prompt hud',
    notes: 'telemetry notes',
    updatedAt: '2026-04-02',
  },
  {
    slug: 'product-hud-radar',
    title: 'Vector Node Radar',
    subtitle: '실시간 트래픽 레이더',
    scale: 'product',
    series: 'HUD',
    category: 'software',
    subcategory: 'ai',
    tags: ['hud', 'radar'],
    sourceType: 'external',
    previewUrl: 'https://example.com/radar',
    defaultAppearance: 'dark',
    supportsThemeSync: false,
    supportsMotionControl: false,
    viewportWidth: 1280,
    viewportHeight: 800,
    tokens: [],
    prompt: '',
    notes: 'radar notes',
    updatedAt: '2026-04-03',
  },
];

test('buildIframeUrl keeps external URLs untouched and appends mode/theme/motion for local entries', () => {
  assert.equal(
    buildIframeUrl(sampleEntries[2], 'dark', 'stage'),
    'https://example.com/radar'
  );
  assert.equal(
    buildIframeUrl(sampleEntries[0], 'light', 'thumb'),
    './entries/theme-paper/index.html?theme=light&mode=thumb&motion=pause'
  );
  assert.equal(
    buildIframeUrl(sampleEntries[1], 'dark', 'stage'),
    './entries/section-hud-circular/index.html?theme=dark&mode=stage&motion=play'
  );
  assert.equal(
    buildIframeUrl(sampleEntries[1], 'dark', 'stage', false),
    './entries/section-hud-circular/index.html?theme=dark&mode=stage&motion=pause'
  );
});

test('stage playback follows reduced motion until explicitly played or paused', () => {
  const state = createInitialState(sampleEntries[1]);
  assert.equal(getStageMotionPlaying(state, false), true);
  assert.equal(getStageMotionPlaying(state, true), false);

  state.stageMotionOverride = true;
  assert.equal(getStageMotionPlaying(state, true), true);
  state.stageMotionOverride = false;
  assert.equal(getStageMotionPlaying(state, false), false);

  closeDetailState(state);
  assert.equal(getStageMotionPlaying(state, false), true);
});

test('page motion selection defaults to full and overrides the system preference in either direction', () => {
  assert.equal(parsePageMotionPreference(null), 'full');
  assert.equal(parsePageMotionPreference('unknown'), 'full');
  assert.equal(parsePageMotionPreference('system'), 'system');
  assert.equal(usesReducedPageMotion('system', true), true);
  assert.equal(usesReducedPageMotion('system', false), false);
  assert.equal(usesReducedPageMotion(parsePageMotionPreference('full'), true), false);
  assert.equal(usesReducedPageMotion(parsePageMotionPreference('reduced'), false), true);
});

test('getThemeSyncBadge distinguishes synced, local-locked, and external-locked entries', () => {
  assert.equal(getThemeSyncBadge(sampleEntries[0]), null);
  assert.equal(getThemeSyncBadge(sampleEntries[1])?.label, '테마 고정');
  assert.equal(getThemeSyncBadge(sampleEntries[2])?.label, '외부 고정');
});

test('getSeriesList sorts series by entry count descending then alphabetically', () => {
  assert.deepEqual(getSeriesList(sampleEntries), ['HUD', 'Editorial Paper']);
});

test('getAllTags returns unique sorted tags', () => {
  assert.deepEqual(getAllTags(sampleEntries), ['dark', 'editorial', 'hud', 'light', 'radar']);
});

test('filterEntries filters by scale, series, tag, and search query', () => {
  const state = createInitialState();
  assert.equal(filterEntries(sampleEntries, state).length, 3);

  state.activeScale = 'section';
  assert.deepEqual(filterEntries(sampleEntries, state).map((e) => e.slug), ['section-hud-circular']);

  state.activeScale = 'all';
  state.activeSeries = 'HUD';
  assert.deepEqual(filterEntries(sampleEntries, state).map((e) => e.slug), [
    'section-hud-circular',
    'product-hud-radar',
  ]);

  state.activeTag = 'radar';
  assert.deepEqual(filterEntries(sampleEntries, state).map((e) => e.slug), ['product-hud-radar']);

  state.activeSeries = 'all';
  state.activeTag = 'all';
  state.searchQuery = '지면';
  assert.deepEqual(filterEntries(sampleEntries, state).map((e) => e.slug), ['theme-paper']);
});

test('openDetailState and closeDetailState manage detail selection and defaults', () => {
  const state = createInitialState();
  state.viewport = 'mobile';
  state.playingThumbSlug = 'section-hud-circular';

  const opened = openDetailState(state, sampleEntries, 'section-hud-circular');
  assert.equal(opened?.slug, 'section-hud-circular');
  assert.equal(state.selectedSlug, 'section-hud-circular');
  assert.equal(state.viewport, 'desktop');
  assert.equal(state.playingThumbSlug, null);
  assert.equal(state.stageAppearance, 'dark');

  assert.equal(openDetailState(state, sampleEntries, 'missing-slug'), null);

  closeDetailState(state);
  assert.equal(state.selectedSlug, null);
});

test('sortEntries orders by explicit order, then featured, then title', () => {
  const sorted = sortEntries(sampleEntries);
  assert.deepEqual(sorted.map((e) => e.slug), [
    'section-hud-circular',
    'theme-paper',
    'product-hud-radar',
  ]);
});

test('filterEntries filters by category and subcategory', () => {
  const state = createInitialState();
  state.activeCategory = 'software';
  assert.deepEqual(filterEntries(sampleEntries, state).map((e) => e.slug), [
    'section-hud-circular',
    'product-hud-radar',
  ]);

  state.activeCategory = 'ai';
  assert.deepEqual(filterEntries(sampleEntries, state).map((e) => e.slug), ['product-hud-radar']);
});
