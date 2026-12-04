import { entries } from 'virtual:entries-manifest';
import type { EntryScale, EntryToken, GridDensity, ShowcaseEntry, SortOption, ViewportPreset } from './types';

const SCALE_LABELS: Record<'all' | EntryScale, string> = {
  all: '전체',
  theme: '테마',
  section: '섹션',
  product: '제품',
};

const SCALE_HINTS: Record<'all' | EntryScale, string> = {
  all: '모든 스케일(테마 · 섹션 · 제품)의 엔트리를 한눈에 탐색합니다. 타일을 클릭하면 라이브 스테이지가 열립니다.',
  theme: '테마(Theme): 프로젝트 전반에 적용할 컬러 · 타이포그래피 · 서피스 · 여백 규칙을 검증합니다.',
  section: '섹션(Section): 랜딩 히어로, 벤토 그리드 등 단일 화면 블록의 레이아웃과 인터랙션을 검증합니다.',
  product: '제품(Product): 사이드바 · 메인 보드 · 인스펙터 등 앱 전체 골격과 작업 흐름을 검증합니다.',
};

const SCALE_RANK: Record<EntryScale, number> = {
  theme: 1,
  section: 2,
  product: 3,
};

const MAX_PINS = 3;

interface AppState {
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

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function isMobileViewport(): boolean {
  return window.matchMedia('(max-width: 768px)').matches;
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
  activeTags: new Set(),
  searchQuery: '',
  sortBy: 'recent',
  onlyPinned: false,
  gridCols: 3,
  pinnedSlugs: [],
  selectedSlug: initialEntry ? initialEntry.slug : null,
  compareOpen: false,
  viewport: 'desktop',
  stageAppearance: initialEntry ? initialEntry.defaultAppearance : 'light',
  specOpen: !isMobileViewport(),
  playingCardSlug: null,
  stageMotion: !prefersReducedMotion,
};

let toastTimer: number | undefined;
const previewObservers: ResizeObserver[] = [];
let previewVisibilityObserver: IntersectionObserver | null = null;
const visiblePreviewSlugs = new Set<string>();

function isCardMotionPlaying(slug: string): boolean {
  return state.playingCardSlug === slug;
}

function syncIframeMotion(iframe: HTMLIFrameElement | null, playing: boolean) {
  iframe?.contentWindow?.postMessage({ type: 'vpa:set-motion', playing }, '*');
}

function syncAllCardMotionUI() {
  document.querySelectorAll<HTMLButtonElement>('[data-motion-slug]').forEach((btn) => {
    const slug = btn.dataset.motionSlug;
    if (!slug) return;
    const playing = isCardMotionPlaying(slug);
    btn.setAttribute('aria-pressed', String(playing));
    btn.title = playing ? '모션 일시정지' : '이 엔트리만 재생';
    const icon = btn.querySelector('.motion-icon');
    const label = btn.querySelector('.motion-label');
    if (icon) icon.textContent = playing ? '⏸' : '▶';
    if (label) label.textContent = playing ? 'LIVE' : '재생';

    const wrap = btn.closest<HTMLElement>('.entry-preview-wrap');
    const iframe = wrap?.querySelector<HTMLIFrameElement>('.entry-preview-iframe') ?? null;
    syncIframeMotion(iframe, playing);
  });
}

function getAllTags(): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    for (const t of e.tags) set.add(t);
  }
  return Array.from(set).sort();
}

function getFilteredEntries(): ShowcaseEntry[] {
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

function buildIframeUrl(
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

function showToast(message: string) {
  let el = document.querySelector<HTMLDivElement>('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el?.classList.remove('visible');
  }, 2000);
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} 복사됨`);
  } catch {
    showToast('클립보드 복사에 실패했습니다');
  }
}

function renderTokenList(tokens: EntryToken[], limit?: number): string {
  const list = typeof limit === 'number' ? tokens.slice(0, limit) : tokens;
  return list
    .map(
      (tok) => `
      <button type="button" class="token-item" data-copy-token="${escapeHtml(tok.value)}" data-copy-label="${escapeHtml(tok.name)}">
        <span class="token-left">
          ${tok.kind === 'color' ? `<span class="token-swatch" style="background:${escapeHtml(tok.value)}"></span>` : ''}
          <span class="token-name">${escapeHtml(tok.name)}</span>
        </span>
        <span class="token-val">${escapeHtml(tok.value)}</span>
      </button>
    `
    )
    .join('');
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function openLiveStage(slug: string) {
  const entry = entries.find((e) => e.slug === slug);
  if (!entry) return;
  state.selectedSlug = slug;
  state.compareOpen = false;
  state.stageAppearance = entry.defaultAppearance;
  state.viewport = 'desktop';
  state.playingCardSlug = null;
  state.stageMotion = !prefersReducedMotion;
  state.specOpen = !isMobileViewport();
  setHashSlug(slug);
  render();
}

function closeLiveStage() {
  state.selectedSlug = null;
  setHashSlug(null);
  render();
}

function togglePin(slug: string) {
  const idx = state.pinnedSlugs.indexOf(slug);
  if (idx >= 0) {
    state.pinnedSlugs.splice(idx, 1);
    if (state.pinnedSlugs.length < 2 && state.compareOpen) {
      state.compareOpen = false;
    }
    showToast('후보 핀 해제됨');
  } else {
    if (state.pinnedSlugs.length >= MAX_PINS) {
      showToast(`후보는 최대 ${MAX_PINS}개까지 핀할 수 있습니다`);
      return;
    }
    state.pinnedSlugs.push(slug);
    showToast('후보 트레이에 추가됨');
  }
  render();
}

function syncStageIframeTheme(appearance: 'light' | 'dark') {
  const iframe = document.querySelector<HTMLIFrameElement>('.stage-iframe');
  iframe?.contentWindow?.postMessage({ type: 'vpa:set-theme', theme: appearance }, '*');
}

function cleanupPreviewObservers() {
  while (previewObservers.length) {
    previewObservers.pop()?.disconnect();
  }
  previewVisibilityObserver?.disconnect();
  previewVisibilityObserver = null;
  visiblePreviewSlugs.clear();
}

function attachPreviewScaling() {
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
          syncIframeMotion(iframe, isCardMotionPlaying(slug));
        } else {
          visiblePreviewSlugs.delete(slug);
          if (state.playingCardSlug === slug) {
            state.playingCardSlug = null;
            syncAllCardMotionUI();
          } else {
            syncIframeMotion(iframe, false);
          }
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
        const shouldPlay = visiblePreviewSlugs.has(slug) ? isCardMotionPlaying(slug) : false;
        syncIframeMotion(iframe, shouldPlay);
      });
    }
  });
}

function renderEntryPreviewMarkup(entry: ShowcaseEntry, allowMotion = true): string {
  if (entry.cover) {
    return `<img class="entry-preview-cover" src="${escapeHtml(entry.cover)}" alt="${escapeHtml(entry.title)}" loading="lazy" />`;
  }
  const playing = allowMotion && entry.supportsMotionControl && isCardMotionPlaying(entry.slug);
  return `<iframe
    class="entry-preview-iframe"
    src="${escapeHtml(buildIframeUrl(entry, entry.defaultAppearance, 'thumb', playing))}"
    title="${escapeHtml(entry.title)} 미리보기"
    loading="lazy"
    sandbox="allow-scripts allow-same-origin"
  ></iframe>`;
}

function renderAlbum(): string {
  const filtered = getFilteredEntries();
  const allTags = getAllTags();
  const counts: Record<'all' | EntryScale, number> = {
    all: entries.length,
    theme: entries.filter((e) => e.scale === 'theme').length,
    section: entries.filter((e) => e.scale === 'section').length,
    product: entries.filter((e) => e.scale === 'product').length,
  };

  const hasFilters =
    state.activeScale !== 'all' ||
    state.activeTags.size > 0 ||
    state.searchQuery.trim() !== '' ||
    state.onlyPinned;

  const scaleTabsHtml = (['all', 'theme', 'section', 'product'] as const)
    .map(
      (scale) => `
      <button
        type="button"
        class="scale-tab"
        data-scale="${scale}"
        aria-pressed="${state.activeScale === scale}"
      >
        <span>${SCALE_LABELS[scale]}</span>
        <span class="tab-count">${counts[scale]}</span>
      </button>
    `
    )
    .join('');

  const tagsHtml = allTags
    .map(
      (tag) => `
      <button
        type="button"
        class="tag-pill"
        data-tag="${escapeHtml(tag)}"
        aria-pressed="${state.activeTags.has(tag)}"
      >#${escapeHtml(tag)}</button>
    `
    )
    .join('');

  let mainContentHtml = '';
  if (entries.length === 0) {
    mainContentHtml = `
      <div class="empty-state">
        <h2 class="empty-title">등록된 엔트리가 아직 없습니다</h2>
        <div class="empty-desc">
          <div>1. <code>entries/&lt;slug&gt;/</code> 폴더를 새로 만듭니다.</div>
          <div>2. <code>index.html</code>(시안 화면)과 <code>meta.json</code>(메타데이터)을 작성합니다.</div>
          <div>3. 저장하면 쇼케이스 앨범에 엔트리가 자동으로 등록됩니다.</div>
        </div>
      </div>
    `;
  } else if (filtered.length === 0) {
    const activeConditions: string[] = [];
    if (state.activeScale !== 'all') activeConditions.push(`스케일: ${SCALE_LABELS[state.activeScale]}`);
    if (state.activeTags.size > 0) {
      activeConditions.push(`태그: ${Array.from(state.activeTags).map((t) => `#${t}`).join(', ')}`);
    }
    if (state.searchQuery.trim()) activeConditions.push(`검색어: "${escapeHtml(state.searchQuery.trim())}"`);
    if (state.onlyPinned) activeConditions.push('후보만 보기');

    mainContentHtml = `
      <div class="empty-state">
        <h2 class="empty-title">조건에 맞는 엔트리가 없습니다</h2>
        <p class="empty-desc">${activeConditions.join(' · ')}</p>
        <button type="button" class="primary-btn empty-reset-btn" id="empty-reset-filters">모든 필터 초기화</button>
      </div>
    `;
  } else {
    mainContentHtml = `<div class="album-grid cols-${state.gridCols}">${filtered
      .map((entry) => {
        const isPinned = state.pinnedSlugs.includes(entry.slug);
        const cardPlaying = isCardMotionPlaying(entry.slug);
        const canControlMotion = entry.supportsMotionControl;
        const visibleTags = entry.tags.slice(0, 4);
        const extraTagCount = Math.max(0, entry.tags.length - visibleTags.length);
        return `
          <article
            class="entry-card"
            tabindex="0"
            role="button"
            data-open-slug="${escapeHtml(entry.slug)}"
            aria-label="${escapeHtml(entry.title)} 라이브 스테이지 열기"
          >
            <div class="entry-preview-wrap" data-vw="${entry.viewportWidth}" data-vh="${entry.viewportHeight}" data-preview-slug="${escapeHtml(entry.slug)}">
              ${renderEntryPreviewMarkup(entry)}
              ${
                canControlMotion
                  ? `<button
                      type="button"
                      class="card-motion-btn"
                      data-motion-slug="${escapeHtml(entry.slug)}"
                      aria-pressed="${cardPlaying}"
                      aria-label="${escapeHtml(entry.title)} 라이브 모션 ${cardPlaying ? '일시정지' : '재생'}"
                      title="${cardPlaying ? '모션 일시정지' : '모션 재생'}"
                    >
                      <span class="motion-icon" aria-hidden="true">${cardPlaying ? '⏸' : '▶'}</span>
                      <span class="motion-label">${cardPlaying ? 'LIVE' : '재생'}</span>
                    </button>`
                  : ''
              }
              <span class="entry-hover-pill">라이브 스테이지에서 체험 ↗</span>
            </div>
            <div class="entry-body">
              <div class="entry-meta-top">
                <div class="entry-meta-left">
                  <span class="scale-badge ${entry.scale}">${SCALE_LABELS[entry.scale]}</span>
                  <span class="source-chip">${entry.sourceType === 'external' ? 'external url' : `entries/${escapeHtml(entry.slug)}`}</span>
                </div>
                <button
                  type="button"
                  class="pin-btn"
                  data-pin-slug="${escapeHtml(entry.slug)}"
                  aria-pressed="${isPinned}"
                  aria-label="${escapeHtml(entry.title)} 후보 핀 ${isPinned ? '해제' : '추가'}"
                >${isPinned ? '핀됨' : '+ 후보'}</button>
              </div>
              <h2 class="entry-title">${escapeHtml(entry.title)}</h2>
              <p class="entry-subtitle">${escapeHtml(entry.subtitle)}</p>
              <div class="entry-tags">
                ${visibleTags.map((t) => `<span class="entry-tag">#${escapeHtml(t)}</span>`).join('')}
                ${extraTagCount > 0 ? `<span class="entry-tag">+${extraTagCount}</span>` : ''}
              </div>
            </div>
          </article>
        `;
      })
      .join('')}</div>`;
  }

  const shortlistTrayHtml =
    state.pinnedSlugs.length > 0 && !state.selectedSlug && !state.compareOpen
      ? `
        <div class="shortlist-tray" role="region" aria-label="후보 엔트리 트레이">
          <div class="tray-label">후보 <strong>${state.pinnedSlugs.length}</strong></div>
          <div class="tray-chips">
            ${state.pinnedSlugs
              .map((slug) => {
                const found = entries.find((e) => e.slug === slug);
                return `
                  <span class="tray-chip">
                    <span class="tray-chip-title">${escapeHtml(found ? found.title : slug)}</span>
                    <button type="button" class="tray-chip-remove" data-pin-slug="${escapeHtml(slug)}" aria-label="${escapeHtml(found ? found.title : slug)} 후보 제거">×</button>
                  </span>
                `;
              })
              .join('')}
          </div>
          <div class="tray-actions">
            <button
              type="button"
              class="primary-btn tray-compare-btn"
              id="open-compare"
              ${state.pinnedSlugs.length < 2 ? 'disabled' : ''}
            >나란히 비교 (${Math.min(state.pinnedSlugs.length, 2)})</button>
            <button type="button" class="icon-btn tray-clear-btn" id="clear-pins">비우기</button>
          </div>
        </div>
      `
      : '';

  return `
    <header class="shell-header">
      <div class="shell-header-inner">
        <div class="brand">
          <div class="brand-mark">VP</div>
          <div>
            <h1 class="brand-title">Visual Preview Album</h1>
            <p class="brand-sub">테마부터 제품까지, 착수 전에 미리 보고 체감하는 비주얼 쇼케이스</p>
          </div>
        </div>
        <div class="header-controls">
          <div class="search-box">
            <span class="search-icon" aria-hidden="true">⌕</span>
            <input
              id="search-input"
              class="search-input"
              type="search"
              placeholder="엔트리, 태그, 키워드 검색..."
              value="${escapeHtml(state.searchQuery)}"
            />
            <span class="search-kbd" aria-hidden="true">/</span>
          </div>
          <button type="button" class="icon-btn" id="toggle-shell-theme">
            ${state.shellTheme === 'dark' ? '☀ 라이트' : '☾ 다크'}
          </button>
        </div>
      </div>
    </header>

    <section class="filter-bar" aria-label="엔트리 필터 및 정렬">
      <div class="filter-row">
        <div class="scale-tabs" role="group" aria-label="스케일 필터">
          ${scaleTabsHtml}
        </div>
        <div class="filter-controls-right">
          <button
            type="button"
            class="icon-btn filter-compact-btn"
            id="toggle-only-pinned"
            aria-pressed="${state.onlyPinned}"
          >후보만 (${state.pinnedSlugs.length})</button>
          <select id="sort-select" class="filter-select" aria-label="정렬 기준">
            <option value="recent" ${state.sortBy === 'recent' ? 'selected' : ''}>최근 업데이트순</option>
            <option value="scale" ${state.sortBy === 'scale' ? 'selected' : ''}>스케일순</option>
            <option value="title" ${state.sortBy === 'title' ? 'selected' : ''}>이름순</option>
          </select>
          <div class="segmented desktop-only" role="group" aria-label="그리드 밀도">
            <button type="button" class="seg-btn" data-grid-cols="3" aria-pressed="${state.gridCols === 3}">3열</button>
            <button type="button" class="seg-btn" data-grid-cols="2" aria-pressed="${state.gridCols === 2}">2열</button>
          </div>
        </div>
      </div>

      <div class="scale-guide-bar">
        <span class="scale-guide-text">${escapeHtml(SCALE_HINTS[state.activeScale])}</span>
        <span class="result-summary">표시 <strong>${filtered.length}</strong> / ${entries.length}</span>
      </div>

      <div class="tag-row" role="group" aria-label="태그 필터">
        ${tagsHtml}
        ${hasFilters ? `<button type="button" class="tag-clear" id="clear-filters">필터 초기화</button>` : ''}
      </div>
    </section>

    <main class="album-main">
      ${mainContentHtml}
    </main>

    ${shortlistTrayHtml}
  `;
}

function renderCompareOverlay(): string {
  if (!state.compareOpen) return '';
  const pair = state.pinnedSlugs
    .slice(0, 2)
    .map((slug) => entries.find((e) => e.slug === slug))
    .filter((e): e is ShowcaseEntry => Boolean(e));

  if (pair.length < 2) return '';

  return `
    <div class="compare-overlay" role="dialog" aria-modal="true" aria-label="후보 엔트리 나란히 비교">
      <div class="stage-toolbar">
        <div class="stage-left">
          <button type="button" class="icon-btn" id="close-compare">← 앨범</button>
          <h2 class="stage-title">후보 엔트리 나란히 비교</h2>
        </div>
        <div class="stage-right">
          <span class="result-summary">선택된 후보 ${pair.length}개</span>
        </div>
      </div>

      <div class="compare-grid">
        ${pair
          .map((entry) => {
            const tokensHtml = renderTokenList(entry.tokens, 6);

            return `
              <section class="compare-card">
                <div class="compare-card-head">
                  <div class="stage-title-group">
                    <span class="scale-badge ${entry.scale}">${SCALE_LABELS[entry.scale]}</span>
                    <h3 class="compare-title">${escapeHtml(entry.title)}</h3>
                  </div>
                  <span class="source-chip">${entry.defaultAppearance.toUpperCase()}</span>
                </div>

                <div class="entry-preview-wrap compare-preview-wrap" data-vw="${entry.viewportWidth}" data-vh="${entry.viewportHeight}">
                  ${renderEntryPreviewMarkup(entry, false)}
                </div>

                <div>
                  <h4 class="spec-section-title">방향성 메모</h4>
                  <p class="spec-notes">${escapeHtml(entry.notes || entry.subtitle)}</p>
                </div>

                ${
                  entry.tokens.length
                    ? `<div>
                        <h4 class="spec-section-title">핵심 디자인 토큰</h4>
                        <div class="token-list">${tokensHtml}</div>
                      </div>`
                    : ''
                }

                <div class="compare-card-actions">
                  <button type="button" class="icon-btn" data-open-slug="${escapeHtml(entry.slug)}">라이브 스테이지 열기 ↗</button>
                  ${
                    entry.prompt
                      ? `<button type="button" class="primary-btn" data-copy-prompt-slug="${escapeHtml(entry.slug)}">이 방향 프롬프트 복사</button>`
                      : ''
                  }
                </div>
              </section>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderLiveStage(entry: ShowcaseEntry): string {
  const filtered = getFilteredEntries();
  const navList = filtered.some((e) => e.slug === entry.slug) ? filtered : entries;
  const currentIdx = navList.findIndex((e) => e.slug === entry.slug);
  const prevEntry = navList[(currentIdx - 1 + navList.length) % navList.length];
  const nextEntry = navList[(currentIdx + 1) % navList.length];
  const isPinned = state.pinnedSlugs.includes(entry.slug);

  const tokensHtml = renderTokenList(entry.tokens);

  const liveUrl = buildIframeUrl(entry, state.stageAppearance, 'stage', state.stageMotion);

  return `
    <div class="stage-overlay" role="dialog" aria-modal="true" aria-label="${escapeHtml(entry.title)} 라이브 스테이지">
      <div class="stage-toolbar">
        <div class="stage-left">
          <button type="button" class="icon-btn" id="close-stage">← 앨범</button>
          <div class="stage-title-group">
            <span class="scale-badge ${entry.scale}">${SCALE_LABELS[entry.scale]}</span>
            <h2 class="stage-title">${escapeHtml(entry.title)}</h2>
          </div>
          ${
            navList.length > 1
              ? `<div class="segmented stage-nav-group" role="group" aria-label="인접 엔트리 전환">
                  <button type="button" class="seg-btn" data-jump-slug="${escapeHtml(prevEntry.slug)}" title="이전 엔트리 (←)">‹ 이전</button>
                  <span class="seg-counter">${currentIdx + 1}/${navList.length}</span>
                  <button type="button" class="seg-btn" data-jump-slug="${escapeHtml(nextEntry.slug)}" title="다음 엔트리 (→)">다음 ›</button>
                </div>`
              : ''
          }
        </div>

        <div class="stage-center">
          <div class="segmented desktop-only" role="group" aria-label="뷰포트 크기">
            <button type="button" class="seg-btn" data-viewport="desktop" aria-pressed="${state.viewport === 'desktop'}">Desktop</button>
            <button type="button" class="seg-btn" data-viewport="tablet" aria-pressed="${state.viewport === 'tablet'}">Tablet 768</button>
            <button type="button" class="seg-btn" data-viewport="mobile" aria-pressed="${state.viewport === 'mobile'}">Mobile 390</button>
          </div>

          <div class="segmented" role="group" aria-label="엔트리 테마 모드">
            <button
              type="button"
              class="seg-btn"
              data-stage-theme="light"
              aria-pressed="${state.stageAppearance === 'light'}"
              ${entry.supportsThemeSync ? '' : 'disabled'}
            >Light</button>
            <button
              type="button"
              class="seg-btn"
              data-stage-theme="dark"
              aria-pressed="${state.stageAppearance === 'dark'}"
              ${entry.supportsThemeSync ? '' : 'disabled'}
            >Dark</button>
          </div>

          ${
            entry.supportsMotionControl
              ? `<button
                  type="button"
                  class="icon-btn stage-motion-btn"
                  id="toggle-stage-motion"
                  aria-pressed="${state.stageMotion}"
                  title="라이브 모션 재생/일시정지"
                >
                  <span class="motion-icon" aria-hidden="true">${state.stageMotion ? '⏸' : '▶'}</span>
                  <span class="stage-motion-label">${state.stageMotion ? '일시정지' : '재생'}</span>
                </button>`
              : ''
          }

          ${
            entry.sourceType === 'external'
              ? `<span class="external-lock-badge" title="외부 URL 엔트리는 postMessage 테마 동기화를 지원하지 않습니다">외부 URL · 테마 동기화 미지원</span>`
              : !entry.supportsThemeSync
                ? `<span class="external-lock-badge" title="이 엔트리는 테마 동기화를 지원하지 않습니다">테마 동기화 미지원</span>`
                : ''
          }
        </div>

        <div class="stage-right">
          <button
            type="button"
            class="icon-btn desktop-only"
            data-pin-slug="${escapeHtml(entry.slug)}"
            aria-pressed="${isPinned}"
          >${isPinned ? '핀됨' : '+ 후보'}</button>
          ${
            entry.prompt
              ? `<button type="button" class="primary-btn stage-quick-copy desktop-only" id="quick-copy-prompt">프롬프트 복사</button>`
              : ''
          }
          <a class="icon-btn desktop-only" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">
            새 탭 ↗
          </a>
          <button type="button" class="icon-btn desktop-only" id="toggle-spec" aria-pressed="${state.specOpen}">
            ${state.specOpen ? '스펙 닫기' : '스펙 · 토큰'}
          </button>
        </div>
      </div>

      <div class="stage-workspace">
        <div class="stage-canvas">
          ${
            entry.sourceType === 'external'
              ? `<div class="external-fallback-bar">
                  <span>외부 URL 엔트리는 사이트 보안 정책(X-Frame-Options)에 따라 임베드가 차단될 수 있습니다. 화면이 보이지 않으면 새 탭에서 열어 확인하세요.</span>
                  <a class="icon-btn" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;flex-shrink:0;">새 탭에서 열기 ↗</a>
                </div>`
              : ''
          }
          <div class="stage-frame-shell ${state.viewport}">
            <iframe
              class="stage-iframe"
              src="${escapeHtml(liveUrl)}"
              title="${escapeHtml(entry.title)} 라이브 프리뷰"
              sandbox="allow-scripts allow-same-origin allow-forms"
            ></iframe>
          </div>
        </div>

        <aside class="spec-drawer ${state.specOpen ? '' : 'hidden'}" aria-label="엔트리 스펙 및 핸드오프">
          <div class="spec-drawer-header">
            <span class="spec-drawer-title">스펙 · 핸드오프</span>
            <button type="button" class="icon-btn spec-close-btn" id="close-spec">닫기</button>
          </div>

          <div>
            <h3 class="spec-section-title">방향성 메모</h3>
            <p class="spec-notes">${escapeHtml(entry.notes || entry.subtitle)}</p>
          </div>

          ${
            entry.tokens.length
              ? `<div>
                  <h3 class="spec-section-title">핵심 디자인 토큰 (클릭해 복사)</h3>
                  <div class="token-list">${tokensHtml}</div>
                  <div class="action-row">
                    <button type="button" class="icon-btn" id="copy-css-vars" style="flex:1;justify-content:center">CSS 변수 전체 복사</button>
                  </div>
                </div>`
              : ''
          }

          ${
            entry.prompt
              ? `<div>
                  <h3 class="spec-section-title">디자인·개발 착수 프롬프트</h3>
                  <div class="prompt-box">${escapeHtml(entry.prompt)}</div>
                  <div class="action-row">
                    <button type="button" class="primary-btn" id="copy-prompt">착수 프롬프트 복사</button>
                  </div>
                </div>`
              : ''
          }

          <div class="spec-meta-foot">
            <div>소스: ${entry.sourceType === 'external' ? escapeHtml(entry.previewUrl) : `entries/${escapeHtml(entry.slug)}`}</div>
            <div>기준 뷰포트: ${entry.viewportWidth} × ${entry.viewportHeight}</div>
            ${entry.updatedAt ? `<div>업데이트: ${escapeHtml(entry.updatedAt)}</div>` : ''}
          </div>
        </aside>
      </div>

      <div class="mobile-stage-bar">
        <button type="button" class="icon-btn" id="mobile-toggle-spec" aria-pressed="${state.specOpen}" style="flex:1;justify-content:center;">
          ${state.specOpen ? '스펙 시트 닫기' : '▲ 스펙 · 토큰 · 프롬프트'}
        </button>
        ${
          entry.prompt
            ? `<button type="button" class="primary-btn" id="mobile-copy-prompt" style="flex:0 0 auto;padding:0 14px;">프롬프트 복사</button>`
            : ''
        }
      </div>
    </div>
  `;
}

function render() {
  document.documentElement.dataset.shellTheme = state.shellTheme;
  const app = document.getElementById('app');
  if (!app) return;

  const selected = state.selectedSlug ? entries.find((e) => e.slug === state.selectedSlug) ?? null : null;

  app.innerHTML =
    renderAlbum() +
    (selected ? renderLiveStage(selected) : '') +
    (state.compareOpen ? renderCompareOverlay() : '');

  bindEvents(selected);
  attachPreviewScaling();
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
  });

  document.querySelectorAll<HTMLButtonElement>('.scale-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeScale = (btn.dataset.scale as 'all' | EntryScale) || 'all';
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-motion-slug]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const slug = btn.dataset.motionSlug;
      if (!slug) return;
      state.playingCardSlug = state.playingCardSlug === slug ? null : slug;
      syncAllCardMotionUI();
    });
  });

  document.getElementById('toggle-only-pinned')?.addEventListener('click', () => {
    state.onlyPinned = !state.onlyPinned;
    render();
  });

  document.getElementById('sort-select')?.addEventListener('change', (e) => {
    state.sortBy = ((e.target as HTMLSelectElement).value as SortOption) || 'recent';
    render();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-grid-cols]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.gridCols = Number(btn.dataset.gridCols) === 2 ? 2 : 3;
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.tag-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      if (!tag) return;
      if (state.activeTags.has(tag)) state.activeTags.delete(tag);
      else state.activeTags.add(tag);
      render();
    });
  });

  const resetFilters = () => {
    state.activeTags.clear();
    state.searchQuery = '';
    state.activeScale = 'all';
    state.onlyPinned = false;
    render();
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

  document.querySelectorAll<HTMLElement>('[data-open-slug]').forEach((card) => {
    const slug = card.dataset.openSlug;
    if (!slug) return;
    card.addEventListener('click', () => openLiveStage(slug));
    card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openLiveStage(slug);
      }
    });
  });

  document.getElementById('open-compare')?.addEventListener('click', () => {
    if (state.pinnedSlugs.length < 2) return;
    state.playingCardSlug = null;
    state.compareOpen = true;
    render();
  });

  document.getElementById('clear-pins')?.addEventListener('click', () => {
    state.pinnedSlugs = [];
    state.onlyPinned = false;
    state.compareOpen = false;
    render();
  });

  document.getElementById('close-compare')?.addEventListener('click', () => {
    state.compareOpen = false;
    render();
  });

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
      state.compareOpen = false;
      render();
    } else if (state.selectedSlug) {
      closeLiveStage();
    }
  } else if (e.key === '/' && !state.selectedSlug && !state.compareOpen && !isTyping) {
    e.preventDefault();
    document.getElementById('search-input')?.focus();
  } else if (state.selectedSlug && !isTyping && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const filtered = getFilteredEntries();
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

render();
