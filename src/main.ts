import { entries } from 'virtual:entries-manifest';
import type { EntryScale, ShowcaseEntry, ViewportPreset } from './types';
import {
  MAX_PINS,
  clearLoupeState,
  closeLiveStageState,
  getOrderedEntries,
  openCompareState,
  openLiveStageState,
  setLoupeState,
  toggleCardMotionState,
  toggleDirectionMapFilter,
  togglePinState,
  type AppState,
} from './state';
import { copyText, showToast } from './dom';
import {
  attachPreviewScaling,
  captureCardRects,
  cardPreview,
  findCard,
  flyToShortlist,
  playLanding,
  playReflow,
  syncAllCardMotionUI,
  syncHeaderHeight,
  syncIframeMotion,
  syncStageIframeTheme,
  withViewTransition,
} from './motion';
import { renderAlbum } from './views/album';
import { renderCompareOverlay, renderLiveStage } from './views/stage';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobileMediaQuery = window.matchMedia('(max-width: 760px)');

function isMobileViewport(): boolean {
  return mobileMediaQuery.matches;
}

function readHashSlug(): string | null {
  const match = window.location.hash.match(/^#entry=([^&]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function setHashSlug(slug: string | null) {
  const next = slug ? `#entry=${encodeURIComponent(slug)}` : '';
  if (window.location.hash !== next) {
    history.replaceState(null, '', next || window.location.pathname + window.location.search);
  }
}

const initialSlug = readHashSlug();
const initialEntry = initialSlug ? entries.find((e) => e.slug === initialSlug) : undefined;

const state: AppState = {
  shellTheme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  activeScale: 'all',
  activeSeries: 'all',
  activeTags: new Set(),
  searchQuery: '',
  groupBy: 'scale',
  tagsOpen: false,
  onlyPinned: false,
  mapOpen: !isMobileViewport(),
  pinnedSlugs: [],
  selectedSlug: initialEntry ? initialEntry.slug : null,
  compareOpen: false,
  viewport: 'desktop',
  stageAppearance: initialEntry ? initialEntry.defaultAppearance : 'light',
  specOpen: !isMobileViewport(),
  playingCardSlug: null,
  loupeSlug: null,
  stageMotion: !prefersReducedMotion,
};

let lastPointerType = '';

/** Opens the live stage; from an album card the preview grows into the stage (View Transition). */
function openLiveStage(slug: string, animateFrom: HTMLElement | null = null) {
  if (!entries.some((e) => e.slug === slug)) return;
  const apply = () => {
    if (!openLiveStageState(state, entries, slug, { prefersReducedMotion, isMobile: isMobileViewport() })) return;
    setHashSlug(slug);
    render();
  };
  const focusClose = () => document.getElementById('close-stage')?.focus();
  if (!animateFrom) {
    apply();
    focusClose();
    return;
  }
  withViewTransition(prefersReducedMotion, apply, () => {
    animateFrom.style.viewTransitionName = 'stage-visual';
  }).then(focusClose);
}

/** Closes the live stage; the stage shrinks back into the entry it came from. */
function closeLiveStage() {
  const slug = state.selectedSlug;
  if (!slug) return;
  withViewTransition(prefersReducedMotion, () => {
    closeLiveStageState(state);
    setHashSlug(null);
    render();
    const target = cardPreview(slug);
    if (target) target.style.viewTransitionName = 'stage-visual';
  }).then(() => {
    cardPreview(slug)?.style.removeProperty('view-transition-name');
    findCard(slug)?.querySelector<HTMLButtonElement>('.entry-hit')?.focus({ preventScroll: true });
  });
}

function togglePin(slug: string) {
  const fromAlbum = !state.selectedSlug && !state.compareOpen;
  const from = fromAlbum ? cardPreview(slug)?.getBoundingClientRect() : undefined;
  const pinsBefore = state.pinnedSlugs.length;
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const focusSelector =
    focused?.dataset.pinSlug === slug && focused.classList[0] ? `.${focused.classList[0]}[data-pin-slug="${CSS.escape(slug)}"]` : null;

  const result = togglePinState(state, slug, MAX_PINS);
  if (result === 'removed') {
    showToast('후보 핀 해제됨');
  } else if (result === 'limit') {
    showToast(`후보는 최대 ${MAX_PINS}개까지 핀할 수 있습니다`);
    return;
  } else {
    showToast('후보에 추가됨');
  }
  render();
  if (focusSelector) document.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
  if (result === 'added') {
    flyToShortlist(entries, state, prefersReducedMotion, slug, from);
    if (pinsBefore < 2 && state.pinnedSlugs.length >= 2 && !prefersReducedMotion) {
      document.getElementById('open-compare')?.classList.add('is-ready');
    }
  }
}

function openCompare() {
  withViewTransition(prefersReducedMotion, () => {
    if (openCompareState(state)) render();
  }).then(() => document.getElementById('close-compare')?.focus());
}

function closeCompare() {
  withViewTransition(prefersReducedMotion, () => {
    state.compareOpen = false;
    render();
  }).then(() => document.getElementById('open-compare')?.focus());
}

/** Loupe: pointer or focus on an entry plays only that entry; leaving stops it again. */
function setLoupe(slug: string) {
  if (setLoupeState(state, slug)) syncAllCardMotionUI(state);
}

function clearLoupe(slug: string) {
  if (clearLoupeState(state, slug)) syncAllCardMotionUI(state);
}

function renderWithReflow(focusSelector?: string) {
  const first = captureCardRects();
  render();
  if (focusSelector) document.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
  playReflow(prefersReducedMotion, first);
}

function render() {
  document.documentElement.dataset.shellTheme = state.shellTheme;
  const app = document.getElementById('app');
  if (!app) return;

  const selected = state.selectedSlug ? entries.find((e) => e.slug === state.selectedSlug) ?? null : null;

  app.innerHTML =
    renderAlbum(entries, state) +
    (selected ? renderLiveStage(selected, entries, state) : '') +
    (state.compareOpen ? renderCompareOverlay(entries, state) : '');

  bindEvents(selected);
  attachPreviewScaling(state);
  syncHeaderHeight();
}

function bindEvents(selected: ShowcaseEntry | null) {
  const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
  searchEl?.addEventListener('input', (e) => {
    state.searchQuery = (e.target as HTMLInputElement).value;
    const pos = searchEl.selectionStart ?? state.searchQuery.length;
    render();
    const nextInput = document.getElementById('search-input') as HTMLInputElement | null;
    nextInput?.focus();
    nextInput?.setSelectionRange(pos, pos);
  });

  document.getElementById('toggle-shell-theme')?.addEventListener('click', () => {
    state.shellTheme = state.shellTheme === 'dark' ? 'light' : 'dark';
    render();
    document.getElementById('toggle-shell-theme')?.focus();
  });

  // Direction map: columns filter by scale, rows by series, cells by both (pressing again clears)
  document.querySelectorAll<HTMLButtonElement>('.direction-map button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scale = btn.dataset.mapScale as EntryScale | undefined;
      const series = btn.dataset.mapSeries;
      toggleDirectionMapFilter(state, { scale, series });
      const scaleSel = scale ? `[data-map-scale="${scale}"]` : ':not([data-map-scale])';
      const seriesSel = series !== undefined ? `[data-map-series="${CSS.escape(series)}"]` : ':not([data-map-series])';
      renderWithReflow(`.direction-map button${scaleSel}${seriesSel}`);
    });
  });

  // Hovering or focusing a map cell shows where those entries sit on the table
  const mapTable = document.querySelector<HTMLElement>('.direction-map');
  const dimFor = (cell: HTMLElement | null) => {
    document.querySelectorAll<HTMLElement>('.album-main .entry-card').forEach((card) => {
      const match = cell !== null && card.dataset.scale === cell.dataset.mapScale && card.dataset.series === cell.dataset.mapSeries;
      card.classList.toggle('is-dim', cell !== null && !match);
    });
  };
  const cellFrom = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('.map-cell[data-map-series]') : null;
  mapTable?.addEventListener('pointerover', (e) => dimFor(cellFrom(e.target)));
  mapTable?.addEventListener('pointerleave', () => dimFor(null));
  mapTable?.addEventListener('focusin', (e) => dimFor(cellFrom(e.target)));
  mapTable?.addEventListener('focusout', () => dimFor(null));

  document.getElementById('map-panel')?.addEventListener('toggle', (e) => {
    state.mapOpen = (e.currentTarget as HTMLDetailsElement).open;
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group-by]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.groupBy;
      state.groupBy = value === 'series' || value === 'none' ? value : 'scale';
      renderWithReflow(`[data-group-by="${state.groupBy}"]`);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-motion-slug]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const slug = btn.dataset.motionSlug;
      if (!slug) return;
      toggleCardMotionState(state, slug);
      syncAllCardMotionUI(state);
    });
  });

  // Loupe needs a pointer or keyboard focus; under touch or reduced motion only the explicit ▶ button plays
  if (!prefersReducedMotion) {
    document.querySelectorAll<HTMLElement>('.album-main .entry-card[data-slug]').forEach((card) => {
      const slug = card.dataset.slug;
      if (!slug || !card.querySelector('[data-motion-slug]')) return;
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'touch') setLoupe(slug);
      });
      card.addEventListener('pointerleave', () => clearLoupe(slug));
      card.addEventListener('focusin', (e) => {
        if (lastPointerType === 'touch') return;
        if (e.target instanceof Element && e.target.closest('[data-motion-slug]')) return;
        setLoupe(slug);
      });
      card.addEventListener('focusout', (e) => {
        if (!card.contains(e.relatedTarget as Node | null)) clearLoupe(slug);
      });
    });
  }

  document.getElementById('toggle-only-pinned')?.addEventListener('click', () => {
    state.onlyPinned = !state.onlyPinned;
    renderWithReflow('#toggle-only-pinned');
  });

  document.getElementById('toggle-tags')?.addEventListener('click', () => {
    state.tagsOpen = !state.tagsOpen;
    render();
    document.getElementById('toggle-tags')?.focus();
  });

  document.querySelectorAll<HTMLButtonElement>('.tag-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      if (!tag) return;
      if (state.activeTags.has(tag)) state.activeTags.delete(tag);
      else state.activeTags.add(tag);
      renderWithReflow(`#tag-row .tag-pill[data-tag="${CSS.escape(tag)}"]`);
    });
  });

  const resetFilters = () => {
    state.activeTags.clear();
    state.searchQuery = '';
    state.activeScale = 'all';
    state.activeSeries = 'all';
    state.onlyPinned = false;
    renderWithReflow('#search-input');
  };
  document.getElementById('clear-filters')?.addEventListener('click', resetFilters);
  document.getElementById('empty-reset-filters')?.addEventListener('click', resetFilters);

  document.querySelectorAll<HTMLButtonElement>('[data-pin-slug]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const slug = btn.dataset.pinSlug;
      if (slug) togglePin(slug);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-open-slug]').forEach((btn) => {
    const slug = btn.dataset.openSlug;
    if (!slug) return;
    btn.addEventListener('click', () => {
      const origin = btn.closest('.album-main') ? btn.closest('.entry-card')?.querySelector<HTMLElement>('.entry-preview-wrap') : null;
      openLiveStage(slug, origin ?? null);
    });
  });

  document.getElementById('open-compare')?.addEventListener('click', openCompare);

  document.getElementById('clear-pins')?.addEventListener('click', () => {
    state.pinnedSlugs = [];
    state.onlyPinned = false;
    state.compareOpen = false;
    render();
  });

  document.getElementById('close-compare')?.addEventListener('click', closeCompare);

  document.querySelectorAll<HTMLButtonElement>('[data-copy-prompt-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = entries.find((e) => e.slug === btn.dataset.copyPromptSlug);
      if (target?.prompt) copyText(target.prompt, `${target.title} 프롬프트`);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-copy-token]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.copyToken || '';
      const label = btn.dataset.copyLabel || '토큰';
      copyText(val, `${label} (${val})`);
    });
  });

  if (!selected) return;

  document.getElementById('close-stage')?.addEventListener('click', closeLiveStage);

  document.querySelectorAll<HTMLButtonElement>('[data-jump-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.jumpSlug;
      if (slug) openLiveStage(slug);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-viewport]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewport = (btn.dataset.viewport as ViewportPreset) || 'desktop';
      const shell = document.querySelector<HTMLElement>('.stage-frame-shell');
      if (shell) {
        shell.className = `stage-frame-shell ${state.viewport}`;
      }
      document.querySelectorAll<HTMLButtonElement>('[data-viewport]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.viewport === state.viewport));
      });
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-stage-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.stageTheme as 'light' | 'dark';
      state.stageAppearance = next;
      syncStageIframeTheme(next);
      document.querySelectorAll<HTMLButtonElement>('[data-stage-theme]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.stageTheme === next));
      });
    });
  });

  document.getElementById('toggle-stage-motion')?.addEventListener('click', (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    state.stageMotion = !state.stageMotion;
    btn.setAttribute('aria-pressed', String(state.stageMotion));
    const icon = btn.querySelector('.motion-icon');
    const label = btn.querySelector('.stage-motion-label');
    if (icon) icon.textContent = state.stageMotion ? '⏸' : '▶';
    if (label) label.textContent = state.stageMotion ? '일시정지' : '재생';
    const iframe = document.querySelector<HTMLIFrameElement>('.stage-iframe');
    syncIframeMotion(iframe, state.stageMotion);
  });

  const toggleSpec = () => {
    state.specOpen = !state.specOpen;
    document.querySelector('.spec-drawer')?.classList.toggle('hidden', !state.specOpen);
    const deskBtn = document.getElementById('toggle-spec');
    if (deskBtn) {
      deskBtn.textContent = state.specOpen ? '스펙 닫기' : '스펙 · 토큰';
      deskBtn.setAttribute('aria-pressed', String(state.specOpen));
    }
    const mobBtn = document.getElementById('mobile-toggle-spec');
    if (mobBtn) {
      mobBtn.textContent = state.specOpen ? '스펙 시트 닫기' : '▲ 스펙 · 토큰 · 프롬프트';
      mobBtn.setAttribute('aria-pressed', String(state.specOpen));
    }
  };
  document.getElementById('toggle-spec')?.addEventListener('click', toggleSpec);
  document.getElementById('close-spec')?.addEventListener('click', toggleSpec);
  document.getElementById('mobile-toggle-spec')?.addEventListener('click', toggleSpec);

  const copyPrompt = () => {
    if (selected.prompt) copyText(selected.prompt, '착수 프롬프트');
  };
  document.getElementById('quick-copy-prompt')?.addEventListener('click', copyPrompt);
  document.getElementById('copy-prompt')?.addEventListener('click', copyPrompt);
  document.getElementById('mobile-copy-prompt')?.addEventListener('click', copyPrompt);

  document.getElementById('copy-css-vars')?.addEventListener('click', () => {
    const css = `:root {\n${selected.tokens.map((t) => `  ${t.name}: ${t.value};`).join('\n')}\n}`;
    copyText(css, 'CSS 변수');
  });
}

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (e.key === 'Escape') {
    if (state.compareOpen) {
      closeCompare();
    } else if (state.selectedSlug) {
      closeLiveStage();
    }
  } else if (e.key === '/' && !state.selectedSlug && !state.compareOpen && !isTyping) {
    e.preventDefault();
    document.getElementById('search-input')?.focus();
  } else if (state.selectedSlug && !isTyping && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const filtered = getOrderedEntries(entries, state);
    const navList = filtered.some((x) => x.slug === state.selectedSlug) ? filtered : entries;
    const idx = navList.findIndex((x) => x.slug === state.selectedSlug);
    if (idx >= 0 && navList.length > 1) {
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      openLiveStage(navList[(idx + delta + navList.length) % navList.length].slug);
    }
  }
});

window.addEventListener('hashchange', () => {
  const nextSlug = readHashSlug();
  if (nextSlug && entries.some((e) => e.slug === nextSlug)) {
    openLiveStage(nextSlug);
  } else {
    closeLiveStage();
  }
});

document.addEventListener(
  'pointerdown',
  (e) => {
    lastPointerType = e.pointerType;
  },
  true
);

mobileMediaQuery.addEventListener('change', (e) => {
  state.mapOpen = !e.matches;
  const panel = document.getElementById('map-panel') as HTMLDetailsElement | null;
  if (panel) panel.open = state.mapOpen;
  syncHeaderHeight();
});

render();
if (!state.selectedSlug) playLanding(prefersReducedMotion);
