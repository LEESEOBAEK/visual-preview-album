import type { ShowcaseEntry } from './types';
import { handleCardVisibilityChange, type AppState } from './state';
import { spineGradient } from './dom';

const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

const previewObservers: ResizeObserver[] = [];
let previewVisibilityObserver: IntersectionObserver | null = null;
const visiblePreviewSlugs = new Set<string>();

type ViewTransitionStarter = (update: () => void) => { finished: Promise<void> };

export function syncIframeMotion(iframe: HTMLIFrameElement | null, playing: boolean) {
  iframe?.contentWindow?.postMessage({ type: 'vpa:set-motion', playing }, '*');
}

export function syncStageIframeTheme(appearance: 'light' | 'dark') {
  const iframe = document.querySelector<HTMLIFrameElement>('.stage-iframe');
  iframe?.contentWindow?.postMessage({ type: 'vpa:set-theme', theme: appearance }, '*');
}

export function syncAllCardMotionUI(state: AppState) {
  document.querySelectorAll<HTMLButtonElement>('[data-motion-slug]').forEach((btn) => {
    const slug = btn.dataset.motionSlug;
    if (!slug) return;
    const playing = state.playingCardSlug === slug;
    const title = btn.dataset.motionTitle || slug;
    btn.setAttribute('aria-pressed', String(playing));
    btn.setAttribute('aria-label', `${title} 라이브 모션 ${playing ? '일시정지' : '재생'}`);
    btn.title = playing ? '모션 일시정지' : '이 엔트리만 재생';
    const icon = btn.querySelector('.motion-icon');
    if (icon) icon.textContent = playing ? '⏸' : '▶';

    const card = btn.closest<HTMLElement>('.entry-card');
    card?.classList.toggle('is-live', playing);
    const iframe = card?.querySelector<HTMLIFrameElement>('.entry-preview-iframe') ?? null;
    syncIframeMotion(iframe, playing);
  });
}

function cleanupPreviewObservers() {
  while (previewObservers.length) {
    previewObservers.pop()?.disconnect();
  }
  previewVisibilityObserver?.disconnect();
  previewVisibilityObserver = null;
  visiblePreviewSlugs.clear();
}

export function attachPreviewScaling(state: AppState) {
  cleanupPreviewObservers();
  const wraps = document.querySelectorAll<HTMLElement>('.entry-preview-wrap[data-vw]');

  previewVisibilityObserver = new IntersectionObserver(
    (entriesList) => {
      for (const item of entriesList) {
        const wrap = item.target as HTMLElement;
        const slug = wrap.dataset.previewSlug;
        const iframe = wrap.querySelector<HTMLIFrameElement>('.entry-preview-iframe');
        if (!slug || !iframe) continue;
        if (item.isIntersecting) {
          visiblePreviewSlugs.add(slug);
        } else {
          visiblePreviewSlugs.delete(slug);
        }
        const vis = handleCardVisibilityChange(state, slug, item.isIntersecting);
        if (vis.clearedActiveCard) {
          syncAllCardMotionUI(state);
        } else {
          syncIframeMotion(iframe, vis.shouldPlay);
        }
      }
    },
    { rootMargin: '120px 0px' }
  );

  wraps.forEach((wrap) => {
    const iframe = wrap.querySelector<HTMLIFrameElement>('.entry-preview-iframe');
    if (!iframe) return;
    const vw = Number(wrap.dataset.vw || 1280);
    const vh = Number(wrap.dataset.vh || 800);
    iframe.style.width = `${vw}px`;
    iframe.style.height = `${vh}px`;

    const update = () => {
      const rect = wrap.getBoundingClientRect();
      if (!rect.width) return;
      const scale = rect.width / vw;
      iframe.style.transform = `scale(${scale})`;
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    previewObservers.push(ro);

    const slug = wrap.dataset.previewSlug;
    if (slug) {
      previewVisibilityObserver?.observe(wrap);
      iframe.addEventListener('load', () => {
        const shouldPlay = visiblePreviewSlugs.has(slug) ? state.playingCardSlug === slug : false;
        syncIframeMotion(iframe, shouldPlay);
      });
    }
  });
}

export function findCard(slug: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`.album-main .entry-card[data-slug="${CSS.escape(slug)}"]`);
}

export function cardPreview(slug: string): HTMLElement | null {
  return findCard(slug)?.querySelector<HTMLElement>('.entry-preview-wrap') ?? null;
}

/** Runs a DOM update inside a View Transition when supported and motion is allowed. */
export function withViewTransition(
  prefersReducedMotion: boolean,
  update: () => void,
  before?: () => void
): Promise<void> {
  const start = (document as Document & { startViewTransition?: ViewTransitionStarter }).startViewTransition;
  if (prefersReducedMotion || typeof start !== 'function') {
    update();
    return Promise.resolve();
  }
  before?.();
  return start.call(document, update).finished.catch(() => undefined);
}

export function captureCardRects(): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  document.querySelectorAll<HTMLElement>('.album-main .entry-card[data-slug]').forEach((card) => {
    if (card.dataset.slug) rects.set(card.dataset.slug, card.getBoundingClientRect());
  });
  return rects;
}

/** Reflow: each entry glides from its previous place to the new one (FLIP); new arrivals fade in. */
export function playReflow(prefersReducedMotion: boolean, first: Map<string, DOMRect>) {
  if (prefersReducedMotion) return;
  document.querySelectorAll<HTMLElement>('.album-main .entry-card[data-slug]').forEach((card) => {
    const prev = first.get(card.dataset.slug ?? '');
    if (!prev) {
      card.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out' });
      return;
    }
    const last = card.getBoundingClientRect();
    const dx = prev.left - last.left;
    const dy = prev.top - last.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    card.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: EASE_OUT });
  });
  document.querySelectorAll<HTMLElement>('.album-main .group-head, .album-main .index-card').forEach((el) => {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
  });
}

/** First visit: chapters land in order (theme → section → product), entries staggered inside. */
export function playLanding(prefersReducedMotion: boolean) {
  if (prefersReducedMotion) return;
  document.querySelectorAll<HTMLElement>('.album-main .album-group').forEach((group, gi) => {
    group.querySelector('.group-head')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: gi * 120, fill: 'backwards' });
    group.querySelectorAll<HTMLElement>('.entry-card, .index-card').forEach((el, i) => {
      el.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], {
        duration: 360,
        delay: gi * 120 + i * 40,
        easing: EASE_OUT,
        fill: 'backwards',
      });
    });
  });
}

/** Pin: a token-colored miniature flies from the entry into its shortlist slot. */
export function flyToShortlist(
  entries: ShowcaseEntry[],
  state: AppState,
  prefersReducedMotion: boolean,
  slug: string,
  from: DOMRect | undefined
) {
  if (prefersReducedMotion || !from || from.width === 0) return;
  const entry = entries.find((e) => e.slug === slug);
  const slot = document.querySelector<HTMLElement>(`.shortlist-dock [data-slot="${state.pinnedSlugs.indexOf(slug)}"]`);
  if (!entry || !slot) return;
  const to = slot.getBoundingClientRect();
  if (to.width === 0 || to.height === 0) return;

  const fly = document.createElement('div');
  fly.className = 'pin-fly';
  Object.assign(fly.style, {
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    background: spineGradient(entry, '90deg'),
  });
  document.body.appendChild(fly);
  slot.style.opacity = '0';
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  const dx = to.left - from.left;
  const dy = to.top - from.top;
  const cleanup = () => {
    fly.remove();
    slot.style.opacity = '';
  };
  fly
    .animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 48}px) scale(${(1 + sx) / 2}, ${(1 + sy) / 2})`, opacity: 0.9, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.6 },
      ],
      { duration: 520, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }
    )
    .finished.then(cleanup, cleanup);
}

export function syncHeaderHeight() {
  const header = document.querySelector<HTMLElement>('.shell-header');
  if (header) document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
}
