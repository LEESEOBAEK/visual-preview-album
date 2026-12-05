import type { EntryScale, GroupBy, ShowcaseEntry, ViewportPreset } from './types';

export const MAX_PINS = 3;

export const SCALE_RANK: Record<EntryScale, number> = {
  theme: 1,
  section: 2,
  product: 3,
};

export const ORDERED_SCALES: readonly EntryScale[] = (Object.keys(SCALE_RANK) as EntryScale[]).sort(
  (a, b) => SCALE_RANK[a] - SCALE_RANK[b]
);

export interface AppState {
  shellTheme: 'light' | 'dark';
  activeScale: 'all' | EntryScale;
  /** 계열 filter set from the direction map; 'all' shows every series. */
  activeSeries: string;
  activeTags: Set<string>;
  searchQuery: string;
  groupBy: GroupBy;
  tagsOpen: boolean;
  onlyPinned: boolean;
  /** Direction map disclosure (collapsed by default on mobile). */
  mapOpen: boolean;
  pinnedSlugs: string[];
  selectedSlug: string | null;
  compareOpen: boolean;
  viewport: ViewportPreset;
  stageAppearance: 'light' | 'dark';
  specOpen: boolean;
  playingCardSlug: string | null;
  /** Entry currently played by pointer/focus loupe; null when idle or toggled via explicit ▶ button. */
  loupeSlug: string | null;
  stageMotion: boolean;
}

export interface StageOpenContext {
  prefersReducedMotion: boolean;
  isMobile: boolean;
}

export interface ThemeSyncBadge {
  label: string;
  title: string;
}

export function buildIframeUrl(
  entry: ShowcaseEntry,
  appearance: 'light' | 'dark',
  previewMode: 'thumb' | 'stage' = 'stage',
  motionPlaying = true
): string {
  if (!entry.previewUrl) return 'about:blank';
  if (entry.sourceType === 'external') return entry.previewUrl;
  const sep = entry.previewUrl.includes('?') ? '&' : '?';
  return `${entry.previewUrl}${sep}theme=${appearance}&preview=${previewMode}&motion=${motionPlaying ? 'play' : 'pause'}`;
}

export function getThemeSyncBadge(entry: Pick<ShowcaseEntry, 'sourceType' | 'supportsThemeSync'>): ThemeSyncBadge | null {
  if (entry.sourceType === 'external') {
    return {
      label: '외부 URL · 테마 동기화 미지원',
      title: '외부 URL 엔트리는 postMessage 테마 동기화를 지원하지 않습니다',
    };
  }
  if (!entry.supportsThemeSync) {
    return {
      label: '테마 동기화 미지원',
      title: '이 엔트리는 테마 동기화를 지원하지 않습니다',
    };
  }
  return null;
}

export function openLiveStageState(
  state: AppState,
  entries: ShowcaseEntry[],
  slug: string,
  ctx: StageOpenContext
): boolean {
  const entry = entries.find((e) => e.slug === slug);
  if (!entry) return false;
  state.selectedSlug = slug;
  state.compareOpen = false;
  state.stageAppearance = entry.defaultAppearance;
  state.viewport = 'desktop';
  state.playingCardSlug = null;
  state.loupeSlug = null;
  state.stageMotion = !ctx.prefersReducedMotion;
  state.specOpen = !ctx.isMobile;
  return true;
}

export function closeLiveStageState(state: AppState): void {
  state.selectedSlug = null;
}

export function openCompareState(state: AppState): boolean {
  if (state.pinnedSlugs.length < 2) return false;
  state.playingCardSlug = null;
  state.loupeSlug = null;
  state.compareOpen = true;
  return true;
}

export function setLoupeState(state: AppState, slug: string): boolean {
  if (state.playingCardSlug === slug) return false;
  state.playingCardSlug = slug;
  state.loupeSlug = slug;
  return true;
}

export function clearLoupeState(state: AppState, slug: string): boolean {
  if (state.loupeSlug !== slug || state.playingCardSlug !== slug) return false;
  state.playingCardSlug = null;
  state.loupeSlug = null;
  return true;
}

export function toggleCardMotionState(state: AppState, slug: string): void {
  state.playingCardSlug = state.playingCardSlug === slug ? null : slug;
  state.loupeSlug = null;
}

export function toggleDirectionMapFilter(
  state: AppState,
  filter: { scale?: EntryScale; series?: string }
): void {
  const { scale, series } = filter;
  if (scale && series !== undefined) {
    const same = state.activeScale === scale && state.activeSeries === series;
    state.activeScale = same ? 'all' : scale;
    state.activeSeries = same ? 'all' : series;
  } else if (scale) {
    state.activeScale = state.activeScale === scale ? 'all' : scale;
  } else if (series !== undefined) {
    state.activeSeries = state.activeSeries === series ? 'all' : series;
  }
}

export function handleCardVisibilityChange(
  state: AppState,
  slug: string,
  isIntersecting: boolean
): { clearedActiveCard: boolean; shouldPlay: boolean } {
  if (isIntersecting) {
    return { clearedActiveCard: false, shouldPlay: state.playingCardSlug === slug };
  }
  if (state.playingCardSlug === slug) {
    state.playingCardSlug = null;
    if (state.loupeSlug === slug) state.loupeSlug = null;
    return { clearedActiveCard: true, shouldPlay: false };
  }
  return { clearedActiveCard: false, shouldPlay: false };
}

export function togglePinState(
  state: AppState,
  slug: string,
  maxPins: number = MAX_PINS
): 'removed' | 'added' | 'limit' {
  const idx = state.pinnedSlugs.indexOf(slug);
  if (idx >= 0) {
    state.pinnedSlugs.splice(idx, 1);
    if (state.pinnedSlugs.length < 2 && state.compareOpen) {
      state.compareOpen = false;
    }
    return 'removed';
  }
  if (state.pinnedSlugs.length >= maxPins) {
    return 'limit';
  }
  state.pinnedSlugs.push(slug);
  return 'added';
}

export function filterEntries(entries: ShowcaseEntry[], state: AppState): ShowcaseEntry[] {
  const q = state.searchQuery.trim().toLowerCase();
  return entries.filter((entry) => {
    if (state.activeScale !== 'all' && entry.scale !== state.activeScale) return false;
    if (state.activeSeries !== 'all' && entry.series.trim() !== state.activeSeries) return false;
    if (state.onlyPinned && !state.pinnedSlugs.includes(entry.slug)) return false;
    if (state.activeTags.size > 0) {
      for (const tag of state.activeTags) {
        if (!entry.tags.includes(tag)) return false;
      }
    }
    if (q) {
      const hay = `${entry.title} ${entry.subtitle} ${entry.series} ${entry.tags.join(' ')} ${entry.slug}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** Consecutive entries of one series inside an album group. */
export interface SeriesRun {
  series: string;
  entries: ShowcaseEntry[];
}

export interface EntryGroup {
  key: string;
  kind: GroupBy;
  scale?: EntryScale;
  series?: string;
  count: number;
  /** Series clusters in display order; the album renders them as one continuous grid. */
  runs: SeriesRun[];
  /** Series view only: the trailing chapter that gathers every single-entry series. */
  mergedSingles?: boolean;
}

export const SINGLES_GROUP_KEY = 'series:*singles';

const byTitle = (a: ShowcaseEntry, b: ShowcaseEntry) => a.title.localeCompare(b.title);

const byScaleThenTitle = (a: ShowcaseEntry, b: ShowcaseEntry) =>
  SCALE_RANK[a.scale] - SCALE_RANK[b.scale] || byTitle(a, b);

/** Bucket entries by series: larger series first, then by name; unassigned ('') always last. */
function bucketBySeries(entries: ShowcaseEntry[]): SeriesRun[] {
  const map = new Map<string, ShowcaseEntry[]>();
  for (const entry of entries) {
    const key = entry.series.trim();
    const list = map.get(key);
    if (list) list.push(entry);
    else map.set(key, [entry]);
  }
  return Array.from(map, ([series, list]) => ({ series, entries: list })).sort((a, b) => {
    if (!a.series !== !b.series) return a.series ? -1 : 1;
    return b.entries.length - a.entries.length || a.series.localeCompare(b.series);
  });
}

function makeGroup(key: string, kind: GroupBy, runs: SeriesRun[], extra: Partial<EntryGroup> = {}): EntryGroup {
  return {
    key,
    kind,
    count: runs.reduce((n, r) => n + r.entries.length, 0),
    runs,
    ...extra,
  };
}

export function groupEntries(entries: ShowcaseEntry[], groupBy: GroupBy): EntryGroup[] {
  if (groupBy === 'none') {
    if (entries.length === 0) return [];
    return [makeGroup('all', 'none', [{ series: '', entries: [...entries].sort(byTitle) }])];
  }

  if (groupBy === 'series') {
    const buckets = bucketBySeries(entries);
    const multi = buckets.filter((run) => run.entries.length > 1);
    // Single-entry series share one chapter so the table does not stack one-tile chapters
    const singles = buckets
      .filter((run) => run.entries.length === 1)
      .sort((a, b) => byScaleThenTitle(a.entries[0], b.entries[0]) || a.series.localeCompare(b.series));
    const groups = multi.map((run) =>
      makeGroup(`series:${run.series}`, 'series', [{ series: run.series, entries: [...run.entries].sort(byScaleThenTitle) }], {
        series: run.series,
      })
    );
    if (singles.length) groups.push(makeGroup(SINGLES_GROUP_KEY, 'series', singles, { mergedSingles: true }));
    return groups;
  }

  return ORDERED_SCALES
    .map((scale) => {
      const runs = bucketBySeries(entries.filter((e) => e.scale === scale)).map((run) => ({
        series: run.series,
        entries: [...run.entries].sort(byTitle),
      }));
      return makeGroup(`scale:${scale}`, 'scale', runs, { scale });
    })
    .filter((group) => group.count > 0);
}

export function flattenGroups(groups: EntryGroup[]): ShowcaseEntry[] {
  return groups.flatMap((g) => g.runs.flatMap((r) => r.entries));
}

/** Filtered entries in album display order; also drives live stage prev/next. */
export function getOrderedEntries(entries: ShowcaseEntry[], state: AppState): ShowcaseEntry[] {
  return flattenGroups(groupEntries(filterEntries(entries, state), state.groupBy));
}

/** Color token values that identify an entry at a glance (album spine). */
export function getSpineColors(entry: Pick<ShowcaseEntry, 'tokens'>, max = 5): string[] {
  return entry.tokens.filter((t) => t.kind === 'color').slice(0, max).map((t) => t.value);
}

export interface DirectionMapCell {
  scale: EntryScale;
  entries: ShowcaseEntry[];
}

export interface DirectionMapRow {
  series: string;
  total: number;
  cells: DirectionMapCell[];
}

export interface DirectionMap {
  scales: EntryScale[];
  rows: DirectionMapRow[];
}

/** Series × scale matrix for the rail: what the showcase holds, and where it is empty. */
export function buildDirectionMap(entries: ShowcaseEntry[]): DirectionMap {
  const scales = [...ORDERED_SCALES];
  const rows = bucketBySeries(entries).map((run) => ({
    series: run.series,
    total: run.entries.length,
    cells: scales.map((scale) => ({
      scale,
      entries: run.entries.filter((e) => e.scale === scale).sort(byTitle),
    })),
  }));
  return { scales, rows };
}
