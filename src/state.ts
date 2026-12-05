import type { EntryScale, ShowcaseEntry, ViewportPreset } from './types';

export type PageMotionPreference = 'system' | 'full' | 'reduced';

export function parsePageMotionPreference(value: string | null): PageMotionPreference {
  return value === 'full' || value === 'reduced' ? value : 'system';
}

export function usesReducedPageMotion(preference: PageMotionPreference, systemReduced: boolean): boolean {
  return preference === 'reduced' || (preference === 'system' && systemReduced);
}

export interface AppState {
  activeScale: 'all' | EntryScale;
  activeCategory: string;
  activeSeries: string;
  activeTag: string;
  tagsOpen: boolean;
  searchQuery: string;
  playingThumbSlug: string | null;
  loupeThumbSlug: string | null;
  selectedSlug: string | null;
  viewport: ViewportPreset;
  stageAppearance: 'light' | 'dark';
  stageMotionOverride: boolean | null;
}

export const ORDERED_SCALES: EntryScale[] = ['theme', 'section', 'product'];

export function getStageMotionPlaying(state: AppState, prefersReducedMotion: boolean): boolean {
  return state.stageMotionOverride ?? !prefersReducedMotion;
}

export function createInitialState(initialEntry?: ShowcaseEntry): AppState {
  return {
    activeScale: 'all',
    activeCategory: 'all',
    activeSeries: 'all',
    activeTag: 'all',
    tagsOpen: false,
    searchQuery: '',
    playingThumbSlug: null,
    loupeThumbSlug: null,
    selectedSlug: initialEntry ? initialEntry.slug : null,
    viewport: 'desktop',
    stageAppearance: initialEntry ? initialEntry.defaultAppearance : 'light',
    stageMotionOverride: null,
  };
}

export function buildIframeUrl(
  entry: Pick<ShowcaseEntry, 'sourceType' | 'previewUrl'>,
  appearance: 'light' | 'dark',
  mode: 'thumb' | 'stage',
  motionPlaying = mode === 'stage'
): string {
  if (entry.sourceType === 'external') return entry.previewUrl;
  const sep = entry.previewUrl.includes('?') ? '&' : '?';
  const motionParam = motionPlaying ? '&motion=play' : '&motion=pause';
  return `${entry.previewUrl}${sep}theme=${appearance}&mode=${mode}${motionParam}`;
}

export function getThemeSyncBadge(
  entry: Pick<ShowcaseEntry, 'sourceType' | 'supportsThemeSync'>
): { label: string; title: string } | null {
  if (entry.supportsThemeSync) return null;
  if (entry.sourceType === 'external') {
    return {
      label: '외부 고정',
      title: '외부 사이트는 테마 제어를 지원하지 않습니다',
    };
  }
  return {
    label: '테마 고정',
    title: '단일 테마로 제작된 엔트리입니다',
  };
}

export function getSeriesList(entries: ShowcaseEntry[]): string[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!e.series) continue;
    counts.set(e.series, (counts.get(e.series) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([series]) => series);
}

export function getAllTags(entries: ShowcaseEntry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    for (const tag of e.tags) set.add(tag);
  }
  return Array.from(set).sort();
}

export function sortEntries(entries: ShowcaseEntry[]): ShowcaseEntry[] {
  return [...entries].sort((a, b) => {
    const orderA = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    const featA = a.featured ? 0 : 1;
    const featB = b.featured ? 0 : 1;
    if (featA !== featB) return featA - featB;
    return a.title.localeCompare(b.title);
  });
}

export function filterEntries(entries: ShowcaseEntry[], state: AppState): ShowcaseEntry[] {
  const q = state.searchQuery.trim().toLowerCase();
  return entries.filter((entry) => {
    if (state.activeScale !== 'all' && entry.scale !== state.activeScale) return false;
    if (state.activeCategory !== 'all') {
      const matchCat =
        entry.category === state.activeCategory || entry.subcategory === state.activeCategory;
      if (!matchCat) return false;
    }
    if (state.activeSeries !== 'all' && entry.series !== state.activeSeries) return false;
    if (state.activeTag !== 'all' && !entry.tags.includes(state.activeTag)) return false;
    if (q) {
      const hay = `${entry.title} ${entry.subtitle} ${entry.series} ${entry.category ?? ''} ${entry.subcategory ?? ''} ${entry.tags.join(' ')} ${entry.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function openDetailState(state: AppState, entries: ShowcaseEntry[], slug: string): ShowcaseEntry | null {
  const entry = entries.find((e) => e.slug === slug);
  if (!entry) return null;
  state.playingThumbSlug = null;
  state.loupeThumbSlug = null;
  state.selectedSlug = entry.slug;
  state.viewport = 'desktop';
  state.stageAppearance = entry.defaultAppearance;
  return entry;
}

export function closeDetailState(state: AppState) {
  state.selectedSlug = null;
  state.stageMotionOverride = null;
}
