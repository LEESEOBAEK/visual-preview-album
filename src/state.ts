import type { EntryScale, GridDensity, ShowcaseEntry, SortOption, ViewportPreset } from './types';

export const MAX_PINS = 3;

export const SCALE_RANK: Record<EntryScale, number> = {
  theme: 1,
  section: 2,
  product: 3,
};

export interface AppState {
  shellTheme: 'light' | 'dark';
  activeScale: 'all' | EntryScale;
  activeTags: Set<string>;
  searchQuery: string;
  sortBy: SortOption;
  onlyPinned: boolean;
  gridCols: GridDensity;
  pinnedSlugs: string[];
  selectedSlug: string | null;
  compareOpen: boolean;
  viewport: ViewportPreset;
  stageAppearance: 'light' | 'dark';
  specOpen: boolean;
  playingCardSlug: string | null;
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
  state.compareOpen = true;
  return true;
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

export function filterAndSortEntries(entries: ShowcaseEntry[], state: AppState): ShowcaseEntry[] {
  const q = state.searchQuery.trim().toLowerCase();
  return entries
    .filter((entry) => {
      if (state.activeScale !== 'all' && entry.scale !== state.activeScale) return false;
      if (state.onlyPinned && !state.pinnedSlugs.includes(entry.slug)) return false;
      if (state.activeTags.size > 0) {
        for (const tag of state.activeTags) {
          if (!entry.tags.includes(tag)) return false;
        }
      }
      if (q) {
        const hay = `${entry.title} ${entry.subtitle} ${entry.tags.join(' ')} ${entry.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a: ShowcaseEntry, b: ShowcaseEntry) => {
      if (state.sortBy === 'title') return a.title.localeCompare(b.title);
      if (state.sortBy === 'scale') {
        const diff = SCALE_RANK[a.scale] - SCALE_RANK[b.scale];
        return diff !== 0 ? diff : a.title.localeCompare(b.title);
      }
      const dateDiff = (b.updatedAt || '').localeCompare(a.updatedAt || '');
      return dateDiff !== 0 ? dateDiff : a.title.localeCompare(b.title);
    });
}
