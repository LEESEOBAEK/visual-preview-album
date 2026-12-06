import { entries as registeredEntries } from 'virtual:entries-manifest';
import type { EntryScale, EntryToken, ViewportPreset } from './types';
import {
  buildIframeUrl,
  closeDetailState,
  createInitialState,
  filterEntries,
  getStageMotionPlaying,
  openDetailState,
  parsePageMotionPreference,
  sortEntries,
  usesReducedPageMotion,
  type PageMotionPreference,
} from './state';
import { copyText } from './dom';
import { animateGalleryUpdate, playGalleryEntrance, stopPageMotion, transitionStagePreview } from './page-motion';
import { renderGalleryShell, syncGalleryView } from './views/gallery';
import { renderDetailOverlay } from './views/detail';

const mobileMediaQuery = window.matchMedia('(max-width: 760px)');
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const pageMotionStorageKey = 'showcase.page-motion';
const pageParams = new URLSearchParams(location.search);
const entries = sortEntries(registeredEntries);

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
const initialEntry = initialSlug ? registeredEntries.find((e) => e.slug === initialSlug) : undefined;
const state = createInitialState(initialEntry);
let pendingStageOpen: AbortController | null = null;
const requestedPageMotion = pageParams.get('motion');
let pageMotionPreference: PageMotionPreference = 'full';
try {
  pageMotionPreference = parsePageMotionPreference(localStorage.getItem(pageMotionStorageKey));
} catch {
  // Default to full motion if storage is unavailable.
}
if (requestedPageMotion === 'full' || requestedPageMotion === 'reduced' || requestedPageMotion === 'system') {
  pageMotionPreference = requestedPageMotion;
}

function prefersReducedPageMotion() {
  return usesReducedPageMotion(pageMotionPreference, reducedMotionQuery.matches);
}

function applyPageMotionPreference() {
  document.documentElement.dataset.pageMotion = prefersReducedPageMotion() ? 'reduced' : 'full';
  if (prefersReducedPageMotion()) {
    stopPageMotion();
    setThumbPlayback(state.playingThumbSlug, null);
  }
  if (state.stageMotionOverride === null) syncStageMotion();
}

function sendMotion(iframe: HTMLIFrameElement | null, playing: boolean) {
  iframe?.contentWindow?.postMessage({ type: 'vpa:set-motion', playing }, window.location.origin);
}

function syncThumbMotion(slug: string | null) {
  if (!slug) return;
  const card = document.querySelector(`.template-card[data-slug="${CSS.escape(slug)}"]`);
  const button = card?.querySelector<HTMLButtonElement>('.thumb-motion');
  if (!button) return;
  const playing = activeThumbSlug() === slug;
  card?.classList.toggle('is-playing', playing);
  button.setAttribute('aria-pressed', String(playing));
  button.title = playing ? '모션 일시정지' : '모션 재생';
  const icon = button.querySelector('span');
  if (icon) icon.textContent = playing ? 'Ⅱ' : '▶';
  sendMotion(card?.querySelector<HTMLIFrameElement>('.template-iframe') ?? null, playing);
}

function activeThumbSlug() {
  return state.playingThumbSlug ?? state.loupeThumbSlug;
}

function setThumbPlayback(manual: string | null, loupe: string | null) {
  const previous = activeThumbSlug();
  state.playingThumbSlug = manual;
  state.loupeThumbSlug = loupe;
  const next = activeThumbSlug();
  if (previous === next) return;
  syncThumbMotion(previous);
  syncThumbMotion(next);
}

function syncGallery(animate = true) {
  const update = () => {
    const visible = syncGalleryView(entries, state);
    const keepVisible = (slug: string | null) => visible.some((entry) => entry.slug === slug) ? slug : null;
    setThumbPlayback(keepVisible(state.playingThumbSlug), keepVisible(state.loupeThumbSlug));
  };
  if (animate) animateGalleryUpdate(update, prefersReducedPageMotion());
  else update();
}

function syncStageMotion() {
  const button = document.getElementById('stage-motion');
  const entry = registeredEntries.find((item) => item.slug === state.selectedSlug);
  if (!button || !entry) return;
  const frame = document.querySelector('.stage-frame');
  const canPlay = !frame || frame.hasAttribute('data-live') || !document.getElementById('stage-live-toggle');
  const playing = Boolean(canPlay) && getStageMotionPlaying(state, prefersReducedPageMotion());
  button.textContent = playing ? '정지' : '재생';
  button.setAttribute('aria-label', playing ? '모션 일시정지' : '모션 재생');
  const newTab = document.querySelector<HTMLAnchorElement>('#stage-new-tab');
  if (newTab) newTab.href = buildIframeUrl(entry, state.stageAppearance, 'stage', playing);
  sendMotion(document.querySelector<HTMLIFrameElement>('.stage-iframe'), playing);
}

function attachThumbScaling() {
  document.querySelectorAll<HTMLElement>('.template-thumb[data-vw]').forEach((wrap) => {
    const iframe = wrap.querySelector<HTMLIFrameElement>('.template-iframe');
    if (!iframe) return;
    const vw = Number(wrap.dataset.vw || 1280);
    const vh = Number(wrap.dataset.vh || 800);
    iframe.style.width = `${vw}px`;
    iframe.style.height = `${vh}px`;

    const update = () => {
      const rect = wrap.getBoundingClientRect();
      if (!rect.width) return;
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      const scale = Math.max(width / vw, height / vh);
      const entryScale = wrap.closest<HTMLElement>('[data-entry-scale]')?.dataset.entryScale;
      const focusX = entryScale === 'product' ? 0.28 : 0;
      const x = (width - vw * scale) * focusX;
      const y = (height - vh * scale) / 2;
      iframe.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
  });
}

function setGalleryBlocked(visible: boolean) {
  document.body.style.overflow = visible ? 'hidden' : '';
  document.querySelectorAll<HTMLElement>('.top-nav, .page-container').forEach((element) => {
    element.inert = visible;
  });
}

function setStageVisible(overlay: HTMLElement, visible: boolean) {
  overlay.classList.toggle('is-preparing', !visible);
  overlay.inert = !visible;
  setGalleryBlocked(visible);
}

function syncStageViewport() {
  const frame = document.querySelector('.stage-frame');
  if (frame) {
    frame.classList.remove('desktop', 'tablet', 'mobile');
    frame.classList.add(state.viewport);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-viewport]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.viewport === state.viewport));
  });
}

function renderDetail(preparing = false) {
  const root = document.getElementById('detail-root');
  if (!root) return null;

  const entry = registeredEntries.find((item) => item.slug === state.selectedSlug);
  if (!entry) {
    root.innerHTML = '';
    setGalleryBlocked(false);
    return null;
  }

  const navList = filterEntries(entries, state);
  root.innerHTML = renderDetailOverlay(
    entry,
    navList,
    state,
    getStageMotionPlaying(state, prefersReducedPageMotion()),
    false,
  );
  const overlay = root.querySelector<HTMLElement>('.detail-overlay');
  if (!overlay) return null;
  setStageVisible(overlay, !preparing);

  document.getElementById('close-detail')?.addEventListener('click', () => { void closeDetail(); });
  document.getElementById('stage-motion')?.addEventListener('click', () => {
    state.stageMotionOverride = !getStageMotionPlaying(state, prefersReducedPageMotion());
    syncStageMotion();
  });
  const iframe = root.querySelector<HTMLIFrameElement>('.stage-iframe');
  const liveToggle = root.querySelector<HTMLButtonElement>('#stage-live-toggle');
  liveToggle?.addEventListener('click', () => {
    const frame = iframe?.closest('.stage-frame');
    if (!iframe || !frame) return;
    const live = frame.toggleAttribute('data-live');
    iframe.inert = !live;
    liveToggle.setAttribute('aria-pressed', String(live));
    const motionToggle = root.querySelector<HTMLButtonElement>('#stage-motion');
    if (motionToggle) motionToggle.disabled = !live;
    syncStageMotion();
  });
  iframe?.addEventListener('load', () => {
    const previewDocument = iframe.contentDocument;
    if (previewDocument?.URL === 'about:blank') return;
    const frame = iframe.closest('.stage-frame');
    if (entry.sourceType === 'local' && !previewDocument) {
      frame?.classList.add('is-unavailable');
      const status = frame?.querySelector('.stage-loading');
      if (status) status.textContent = '라이브 프리뷰를 불러오지 못했습니다';
      return;
    }
    frame?.classList.remove('is-unavailable');
    frame?.classList.add('is-ready');
    syncStageMotion();
  });

  root.querySelectorAll<HTMLButtonElement>('[data-jump-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.jumpSlug;
      if (slug) openDetail(slug);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-viewport]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewport = (btn.dataset.viewport as ViewportPreset) || 'desktop';
      syncStageViewport();
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-stage-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.stageTheme as 'light' | 'dark';
      state.stageAppearance = next;
      const iframe = root.querySelector<HTMLIFrameElement>('.stage-iframe');
      iframe?.contentWindow?.postMessage({ type: 'vpa:set-theme', theme: next }, '*');
      root.querySelectorAll<HTMLButtonElement>('[data-stage-theme]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.stageTheme === next));
      });
    });
  });

  document.getElementById('copy-prompt')?.addEventListener('click', () => {
    if (entry.prompt) copyText(entry.prompt, '프롬프트');
  });

  document.getElementById('copy-css-vars')?.addEventListener('click', () => {
    const css = `:root {\n${entry.tokens.map((t: EntryToken) => `  ${t.name}: ${t.value};`).join('\n')}\n}`;
    copyText(css, 'CSS 변수');
  });

  root.querySelectorAll<HTMLButtonElement>('[data-copy-token]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.copyToken || '';
      const label = btn.dataset.copyLabel || '토큰';
      copyText(val, `${label} (${val})`);
    });
  });
  return overlay;
}

function findThumb(slug: string) {
  return document.querySelector<HTMLElement>(`.template-card[data-slug="${CSS.escape(slug)}"] .template-thumb`);
}

function waitForStageFrame(frame: HTMLElement, signal: AbortSignal): Promise<boolean> {
  const iframe = frame.querySelector('iframe');
  if (!iframe || frame.classList.contains('is-ready')) return Promise.resolve(Boolean(iframe));
  return new Promise((resolve) => {
    const finish = (ready: boolean) => {
      clearTimeout(timeout);
      iframe.removeEventListener('load', loaded);
      signal.removeEventListener('abort', cancelled);
      resolve(ready);
    };
    const loaded = () => {
      if (frame.classList.contains('is-ready')) finish(true);
      else if (frame.classList.contains('is-unavailable')) finish(false);
    };
    const cancelled = () => finish(false);
    const timeout = window.setTimeout(cancelled, 1800);
    iframe.addEventListener('load', loaded);
    signal.addEventListener('abort', cancelled, { once: true });
  });
}

async function openDetail(slug: string, fromCard = false) {
  const thumb = fromCard && (!state.selectedSlug || pendingStageOpen) ? findThumb(slug) : null;
  const previousThumb = activeThumbSlug();
  const entry = openDetailState(state, registeredEntries, slug);
  if (!entry) return;
  pendingStageOpen?.abort();
  pendingStageOpen = null;
  syncThumbMotion(previousThumb);
  setHashSlug(entry.slug);

  const prepare = Boolean(thumb) && entry.sourceType === 'local' && !prefersReducedPageMotion() &&
    typeof document.startViewTransition === 'function';
  const overlay = renderDetail(prepare);
  if (!overlay) return;
  const frame = overlay.querySelector<HTMLElement>('.stage-frame');
  const show = (shared = false) => {
    if (!overlay.isConnected || state.selectedSlug !== slug) return null;
    overlay.classList.toggle('is-shared-open', shared);
    setStageVisible(overlay, true);
    document.getElementById('close-detail')?.focus({ preventScroll: true });
    return frame;
  };
  if (prepare && frame) {
    const pending = new AbortController();
    pendingStageOpen = pending;
    const trigger = thumb?.parentElement?.querySelector('.template-hit');
    trigger?.setAttribute('aria-busy', 'true');
    pending.signal.addEventListener('abort', () => trigger?.removeAttribute('aria-busy'), { once: true });
    const ready = await waitForStageFrame(frame, pending.signal);
    if (pending.signal.aborted || pendingStageOpen !== pending) return;
    pendingStageOpen = null;
    trigger?.removeAttribute('aria-busy');
    if (ready && !prefersReducedPageMotion() && transitionStagePreview(thumb, () => show(true))) return;
    if (!ready && !frame.classList.contains('is-unavailable')) {
      const status = frame.querySelector('.stage-loading');
      if (status) status.textContent = '라이브 프리뷰 연결이 지연되고 있습니다';
    }
  }
  show();
}

async function closeDetail() {
  const slug = state.selectedSlug;
  if (!slug) return;
  const overlay = document.querySelector<HTMLElement>('.detail-overlay');
  const frame = overlay?.querySelector<HTMLElement>('.stage-frame') ?? null;
  pendingStageOpen?.abort();
  pendingStageOpen = null;
  closeDetailState(state);
  setHashSlug(null);
  const hide = () => {
    if (state.selectedSlug || (overlay && !overlay.isConnected)) return null;
    renderDetail();
    playGalleryEntrance(prefersReducedPageMotion);
    const cardButton = document.querySelector<HTMLButtonElement>(
      `.template-hit[data-open-slug="${CSS.escape(slug)}"]`,
    );
    const returnFocus = cardButton?.getClientRects().length
      ? cardButton
      : document.getElementById('search-input') ?? document.getElementById('brand-home');
    returnFocus?.focus({ preventScroll: true });
    return findThumb(slug);
  };
  if (overlay?.classList.contains('is-preparing')) {
    hide();
    return;
  }
  if (frame?.classList.contains('is-ready') && !prefersReducedPageMotion() && transitionStagePreview(frame, hide)) return;
  if (overlay) {
    overlay.inert = true;
    const opacity = getComputedStyle(overlay).opacity;
    overlay.style.animation = 'none';
    await overlay.animate([{ opacity }, { opacity: 0 }], {
      duration: prefersReducedPageMotion() ? 125 : 180,
      easing: 'ease-out',
      fill: 'forwards',
    }).finished.catch(() => {});
  }
  hide();
}

function resetAllFilters() {
  state.activeScale = 'all';
  state.activeCategory = 'all';
  state.activeSeries = 'all';
  state.activeTag = 'all';
  state.tagsOpen = false;
  state.searchQuery = '';
  const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
  if (searchEl) searchEl.value = '';
  syncGallery();
}

function mount() {
  const app = document.getElementById('app');
  if (!app) return;

  applyPageMotionPreference();
  app.innerHTML = renderGalleryShell(entries, state);
  syncGallery(false);
  attachThumbScaling();

  const motionSelect = document.querySelector<HTMLSelectElement>('#page-motion');
  if (motionSelect) {
    motionSelect.value = pageMotionPreference;
    motionSelect.addEventListener('change', () => {
      pageMotionPreference = parsePageMotionPreference(motionSelect.value);
      const url = new URL(location.href);
      if (url.searchParams.has('motion')) {
        url.searchParams.delete('motion');
        history.replaceState(null, '', url);
      }
      applyPageMotionPreference();
      try {
        localStorage.setItem(pageMotionStorageKey, pageMotionPreference);
      } catch {
        // Keep the choice for the current page if storage is unavailable.
      }
    });
  }

  document.getElementById('brand-home')?.addEventListener('click', () => {
    resetAllFilters();
    window.scrollTo({ top: 0, behavior: prefersReducedPageMotion() ? 'instant' : 'smooth' });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeScale = (btn.dataset.scale as 'all' | EntryScale) || 'all';
      state.activeCategory = 'all';
      syncGallery();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.category ?? 'all';
      state.activeCategory = state.activeCategory === next ? 'all' : next;
      state.activeScale = 'all';
      state.activeSeries = 'all';
      state.activeTag = 'all';
      syncGallery();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-series]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.series ?? 'all';
      state.activeSeries = state.activeSeries === next && next !== 'all' ? 'all' : next;
      syncGallery();
    });
  });

  document.getElementById('toggle-tags')?.addEventListener('click', () => {
    state.tagsOpen = !state.tagsOpen;
    syncGallery();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tag ?? 'all';
      state.activeTag = state.activeTag === next && next !== 'all' ? 'all' : next;
      state.tagsOpen = false;
      syncGallery();
    });
  });

  const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
  searchEl?.addEventListener('input', (e) => {
    state.searchQuery = (e.target as HTMLInputElement).value;
    syncGallery();
  });

  document.getElementById('reset-filters')?.addEventListener('click', resetAllFilters);
  document.getElementById('empty-reset')?.addEventListener('click', resetAllFilters);

  document.querySelectorAll<HTMLButtonElement>('[data-open-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.openSlug;
      if (slug) void openDetail(slug, true);
    });
  });

  const thumbObserver = new IntersectionObserver((observations) => {
    const keepOnScreen = (slug: string | null) => observations.some(({ target, isIntersecting }) =>
      !isIntersecting && (target as HTMLElement).dataset.slug === slug
    ) ? null : slug;
    setThumbPlayback(keepOnScreen(state.playingThumbSlug), keepOnScreen(state.loupeThumbSlug));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-play-slug]').forEach((button) => {
    const slug = button.dataset.playSlug;
    const card = button.closest<HTMLElement>('.template-card');
    if (!slug || !card) return;
    thumbObserver.observe(card);
    card.querySelector('.template-iframe')?.addEventListener('load', () => {
      if (activeThumbSlug() === slug) syncThumbMotion(slug);
    });
    button.addEventListener('click', () => {
      const playing = activeThumbSlug() === slug;
      setThumbPlayback(playing ? null : slug, playing ? null : state.loupeThumbSlug);
    });
    const startLoupe = () => {
      if (!state.selectedSlug && !prefersReducedPageMotion()) setThumbPlayback(state.playingThumbSlug, slug);
    };
    const stopLoupe = () => {
      if (state.loupeThumbSlug === slug) setThumbPlayback(state.playingThumbSlug, null);
    };
    card.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') startLoupe();
    });
    card.addEventListener('pointerleave', stopLoupe);
    card.addEventListener('focusin', (event) => {
      if (event.target instanceof Element && event.target.matches('.template-hit:focus-visible')) startLoupe();
    });
    card.addEventListener('focusout', (event) => {
      if (!card.contains(event.relatedTarget as Node | null)) stopLoupe();
    });
  });

  if (state.selectedSlug) {
    renderDetail();
    document.getElementById('close-detail')?.focus({ preventScroll: true });
  } else {
    playGalleryEntrance(prefersReducedPageMotion);
  }
}

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA';

  if (e.key === 'Escape' && state.selectedSlug) {
    void closeDetail();
  } else if (e.key === '/' && !state.selectedSlug && !isTyping) {
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  } else if (state.selectedSlug && !pendingStageOpen && !isTyping && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const navList = filterEntries(entries, state);
    const list = navList.some((x) => x.slug === state.selectedSlug) ? navList : entries;
    const idx = list.findIndex((x) => x.slug === state.selectedSlug);
    if (idx >= 0 && list.length > 1) {
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      openDetail(list[(idx + delta + list.length) % list.length].slug);
    }
  }
});

window.addEventListener('hashchange', () => {
  const nextSlug = readHashSlug();
  if (nextSlug && registeredEntries.some((e) => e.slug === nextSlug)) {
    openDetail(nextSlug);
  } else if (state.selectedSlug) {
    void closeDetail();
  }
});

mobileMediaQuery.addEventListener('change', () => {
  if (mobileMediaQuery.matches && state.selectedSlug && state.viewport !== 'desktop') {
    state.viewport = 'desktop';
    syncStageViewport();
  }
});

reducedMotionQuery.addEventListener('change', applyPageMotionPreference);

mount();
