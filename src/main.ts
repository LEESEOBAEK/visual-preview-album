import { entries } from 'virtual:entries-manifest';
import type { EntryScale, EntryToken, GroupBy, ShowcaseEntry, ViewportPreset } from './types';
import {
  MAX_PINS,
  ORDERED_SCALES,
  buildDirectionMap,
  buildIframeUrl,
  clearLoupeState,
  closeLiveStageState,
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
  type AppState,
  type EntryGroup,
  type SeriesRun,
} from './state';

const SCALE_LABELS: Record<'all' | EntryScale, string> = {
  all: '전체',
  theme: '테마',
  section: '섹션',
  product: '제품',
};

const SCALE_HINTS: Record<EntryScale, string> = {
  theme: '프로젝트 전반에 적용할 컬러 · 타이포그래피 · 서피스 · 여백 규칙',
  section: '랜딩 히어로, 계측 팩처럼 단일 화면 블록의 레이아웃과 인터랙션',
  product: '사이드바 · 메인 보드 · 인스펙터까지 앱 전체 골격과 작업 흐름',
};

const GROUP_BY_LABELS: Record<GroupBy, string> = {
  scale: '스케일 순',
  series: '계열 순',
  none: '이름순',
};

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

let toastTimer: number | undefined;
let lastPointerType = '';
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

function getAllTags(): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    for (const t of e.tags) set.add(t);
  }
  return Array.from(set).sort();
}

function getFilteredEntries(): ShowcaseEntry[] {
  return getOrderedEntries(entries, state);
}

function seriesLabel(series: string): string {
  return series ? `${series} 계열` : '계열 미지정';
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
  withViewTransition(apply, () => {
    animateFrom.style.viewTransitionName = 'stage-visual';
  }).then(focusClose);
}

/** Closes the live stage; the stage shrinks back into the entry it came from. */
function closeLiveStage() {
  const slug = state.selectedSlug;
  if (!slug) return;
  withViewTransition(() => {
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
    flyToShortlist(slug, from);
    if (pinsBefore < 2 && state.pinnedSlugs.length >= 2 && !prefersReducedMotion) {
      document.getElementById('open-compare')?.classList.add('is-ready');
    }
  }
}

function openCompare() {
  withViewTransition(() => {
    if (openCompareState(state)) render();
  }).then(() => document.getElementById('close-compare')?.focus());
}

function closeCompare() {
  withViewTransition(() => {
    state.compareOpen = false;
    render();
  }).then(() => document.getElementById('open-compare')?.focus());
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
        } else {
          visiblePreviewSlugs.delete(slug);
        }
        const vis = handleCardVisibilityChange(state, slug, item.isIntersecting);
        if (vis.clearedActiveCard) {
          syncAllCardMotionUI();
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

/** Hard-stop gradient of an entry's color tokens: its spine on the map, index cards and shortlist. */
function spineGradient(entry: ShowcaseEntry, direction = '180deg'): string {
  const colors = getSpineColors(entry);
  if (colors.length === 0) return 'var(--border-strong)';
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  const stops = colors.map((c, i) => `${c} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`);
  return `linear-gradient(${direction}, ${stops.join(', ')})`;
}

function renderSpine(entry: ShowcaseEntry, className: string): string {
  const colors = getSpineColors(entry);
  if (!colors.length) return '';
  return `<span class="${className}" aria-hidden="true">${colors
    .map((c) => `<i style="background:${escapeHtml(c)}"></i>`)
    .join('')}</span>`;
}

/** Theme entries show the actual palette and display font, since tokens are what a theme decides. */
function renderSpecimen(entry: ShowcaseEntry): string {
  const colors = entry.tokens.filter((t) => t.kind === 'color').slice(0, 5);
  const font = entry.tokens.find((t) => t.kind === 'font');
  if (!colors.length && !font) return '';
  return `
    <div class="entry-specimen" aria-hidden="true">
      ${
        font
          ? `<span class="specimen-type" style="font-family:${escapeHtml(font.value)}">Aa 가</span>`
          : ''
      }
      <span class="specimen-swatches">
        ${colors
          .map(
            (t) => `<span class="specimen-swatch">
              <i style="background:${escapeHtml(t.value)}"></i>
              <code>${escapeHtml(t.value.startsWith('#') ? t.value.toUpperCase() : t.name)}</code>
            </span>`
          )
          .join('')}
      </span>
    </div>
  `;
}

/** Card meta says only what the chapter and index card have not already said. */
function cardMeta(entry: ShowcaseEntry, group: EntryGroup, run: SeriesRun): string {
  if (group.kind === 'scale') return run.entries.length > 1 ? '' : seriesLabel(entry.series);
  if (group.kind === 'series' && !group.mergedSingles) return SCALE_LABELS[entry.scale];
  return `${SCALE_LABELS[entry.scale]} · ${seriesLabel(entry.series)}`;
}

function renderEntryCard(entry: ShowcaseEntry, meta: string): string {
  const isPinned = state.pinnedSlugs.includes(entry.slug);
  const playing = isCardMotionPlaying(entry.slug);
  const metaParts = [meta, entry.sourceType === 'external' ? '외부 URL' : ''].filter(Boolean);
  return `
    <article
      class="entry-card${playing ? ' is-live' : ''}"
      data-slug="${escapeHtml(entry.slug)}"
      data-scale="${entry.scale}"
      data-series="${escapeHtml(entry.series)}"
    >
      <div class="entry-preview-wrap" data-vw="${entry.viewportWidth}" data-vh="${entry.viewportHeight}" data-preview-slug="${escapeHtml(entry.slug)}">
        ${renderEntryPreviewMarkup(entry)}
        ${entry.supportsMotionControl ? '<span class="loupe-label" aria-hidden="true">LIVE</span>' : ''}
      </div>
      ${renderSpine(entry, 'entry-spine')}
      ${entry.scale === 'theme' ? renderSpecimen(entry) : ''}
      <div class="entry-body">
        <h3 class="entry-title">${escapeHtml(entry.title)}</h3>
        <p class="entry-subtitle">${escapeHtml(entry.subtitle)}</p>
        ${metaParts.length ? `<p class="entry-meta">${metaParts.map(escapeHtml).join(' · ')}</p>` : ''}
      </div>
      <button
        type="button"
        class="entry-hit"
        data-open-slug="${escapeHtml(entry.slug)}"
        aria-label="${escapeHtml(entry.title)} 라이브 스테이지 열기"
      ></button>
      ${
        entry.supportsMotionControl
          ? `<button
              type="button"
              class="card-motion-btn"
              data-motion-slug="${escapeHtml(entry.slug)}"
              data-motion-title="${escapeHtml(entry.title)}"
              aria-pressed="${playing}"
              aria-label="${escapeHtml(entry.title)} 라이브 모션 ${playing ? '일시정지' : '재생'}"
              title="${playing ? '모션 일시정지' : '이 엔트리만 재생'}"
            ><span class="motion-icon" aria-hidden="true">${playing ? '⏸' : '▶'}</span></button>`
          : ''
      }
      <button
        type="button"
        class="pin-btn"
        data-pin-slug="${escapeHtml(entry.slug)}"
        aria-pressed="${isPinned}"
        aria-label="${escapeHtml(entry.title)} 후보 ${isPinned ? '해제' : '추가'}"
        title="${isPinned ? '후보 해제' : '후보에 추가'}"
      >${isPinned ? '✓' : '+'}</button>
    </article>
  `;
}

function groupTitle(group: EntryGroup): string {
  if (group.kind === 'scale' && group.scale) return SCALE_LABELS[group.scale];
  if (group.mergedSingles) return '단일 엔트리 계열';
  if (group.kind === 'series') return seriesLabel(group.series ?? '');
  return '전체 엔트리';
}

function groupDescription(group: EntryGroup): string {
  if (group.kind === 'scale' && group.scale) return SCALE_HINTS[group.scale];
  if (group.mergedSingles) return group.runs.map((r) => r.series || '미지정').join(' · ');
  if (group.kind === 'series') {
    const entriesInGroup = group.runs.flatMap((r) => r.entries);
    return ORDERED_SCALES
      .map((scale) => [scale, entriesInGroup.filter((e) => e.scale === scale).length] as const)
      .filter(([, n]) => n > 0)
      .map(([scale, n]) => `${SCALE_LABELS[scale]} ${n}`)
      .join(' · ');
  }
  return '이름순으로 나열합니다';
}

function groupOrdinal(idx: number): string {
  return String(idx + 1).padStart(2, '0');
}

function groupAnchorId(idx: number): string {
  return `album-group-${idx}`;
}

function renderGroupHeader(group: EntryGroup, idx: number): string {
  return `
    <header class="group-head">
      <span class="group-ordinal" aria-hidden="true">${groupOrdinal(idx)}</span>
      <div class="group-head-main">
        <h2 class="group-title" id="${groupAnchorId(idx)}-title">
          ${escapeHtml(groupTitle(group))}
          <span class="group-count">${group.count}</span>
        </h2>
        <p class="group-desc">${escapeHtml(groupDescription(group))}</p>
      </div>
      ${
        group.kind === 'scale' && group.scale
          ? `<span class="group-zoom" aria-hidden="true">${ORDERED_SCALES
              .map((scale) => `<i class="${scale === group.scale ? 'is-on' : ''}"></i>`)
              .join('')}</span>`
          : ''
      }
    </header>
  `;
}

/** Divider card in front of a multi-entry 계열 inside a scale chapter. */
function renderIndexCard(run: SeriesRun, scale: EntryScale): string {
  return `
    <div class="index-card" data-scale="${scale}" data-series="${escapeHtml(run.series)}">
      <p class="index-card-kicker">계열</p>
      <p class="index-card-title">${escapeHtml(run.series || '미지정')}<span>${run.entries.length}</span></p>
      <span class="index-card-shelf" aria-hidden="true">${run.entries
        .map((e) => `<i style="background:${escapeHtml(spineGradient(e))}"></i>`)
        .join('')}</span>
      <p class="index-card-desc">같은 비주얼 언어를 ${SCALE_LABELS[scale]} 스케일에서 ${run.entries.length}가지로 전개</p>
    </div>
  `;
}

function renderEntryGroup(group: EntryGroup, idx: number): string {
  const items = group.runs
    .map((run) => {
      const divider = group.kind === 'scale' && group.scale && run.entries.length > 1 ? renderIndexCard(run, group.scale) : '';
      return divider + run.entries.map((e) => renderEntryCard(e, cardMeta(e, group, run))).join('');
    })
    .join('');
  return `
    <section class="album-group" id="${groupAnchorId(idx)}" data-group-index="${idx}" aria-labelledby="${groupAnchorId(idx)}-title">
      ${renderGroupHeader(group, idx)}
      <div class="album-grid${group.scale === 'theme' ? ' is-spread' : ''}">${items}</div>
    </section>
  `;
}

/** Rail: 계열 × 스케일 map. Columns filter by scale, rows by series, cells by both. */
function renderDirectionMap(filtered: ShowcaseEntry[]): string {
  const map = buildDirectionMap(entries);
  if (map.rows.length === 0) return '';
  const visible = new Set(filtered.map((e) => e.slug));
  const head = map.scales
    .map(
      (scale) =>
        `<th scope="col"><button type="button" class="map-col" data-map-scale="${scale}" aria-pressed="${state.activeScale === scale}">${SCALE_LABELS[scale]}</button></th>`
    )
    .join('');
  const body = map.rows
    .map((row) => {
      const cells = row.cells
        .map((cell) => {
          const label = `${seriesLabel(row.series)} ${SCALE_LABELS[cell.scale]}`;
          if (cell.entries.length === 0) {
            return `<td><span class="map-cell is-empty" role="img" aria-label="${escapeHtml(label)} 없음">—</span></td>`;
          }
          const pressed = state.activeScale === cell.scale && state.activeSeries === row.series;
          const muted = !cell.entries.some((e) => visible.has(e.slug));
          return `<td><button
              type="button"
              class="map-cell${muted ? ' is-muted' : ''}"
              data-map-scale="${cell.scale}"
              data-map-series="${escapeHtml(row.series)}"
              aria-pressed="${pressed}"
              aria-label="${escapeHtml(label)} ${cell.entries.length}개만 보기"
            >${cell.entries.map((e) => `<i style="background:${escapeHtml(spineGradient(e))}"></i>`).join('')}</button></td>`;
        })
        .join('');
      return `<tr>
        <th scope="row"><button type="button" class="map-row" data-map-series="${escapeHtml(row.series)}" aria-pressed="${state.activeSeries === row.series}" title="${escapeHtml(seriesLabel(row.series))}">${escapeHtml(row.series || '미지정')}</button></th>
        ${cells}
      </tr>`;
    })
    .join('');
  return `
    <details class="map-panel" id="map-panel"${state.mapOpen ? ' open' : ''}>
      <summary class="rail-heading map-summary">
        <span>방향 지도</span>
        <span class="map-summary-count">계열 ${map.rows.length} · 엔트리 ${entries.length}</span>
      </summary>
      <table class="direction-map">
        <caption class="visually-hidden">계열과 스케일로 본 엔트리 분포</caption>
        <colgroup><col class="map-rowhead" />${map.scales.map(() => '<col />').join('')}</colgroup>
        <thead><tr><td></td>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
      <p class="map-note">칸을 누르면 그 엔트리만 테이블에 남고, 다시 누르면 전체로 돌아옵니다.</p>
    </details>
  `;
}

function renderShortlist(): string {
  const count = state.pinnedSlugs.length;
  const slots = Array.from({ length: MAX_PINS }, (_, i) => {
    const entry: ShowcaseEntry | undefined = entries.find((e) => e.slug === state.pinnedSlugs[i]);
    if (!entry) {
      const hint = i === 0 ? '＋를 눌러 후보 추가' : i === 1 ? '2개부터 비교' : `최대 ${MAX_PINS}개`;
      return `<li class="slot" data-slot="${i}">${hint}</li>`;
    }
    return `<li class="slot is-filled" data-slot="${i}">
      <span class="slot-swatch" style="background:${escapeHtml(spineGradient(entry, '90deg'))}" aria-hidden="true"></span>
      <span class="slot-title">${escapeHtml(entry.title)}</span>
      <span class="slot-meta">${SCALE_LABELS[entry.scale]} · ${escapeHtml(seriesLabel(entry.series))}</span>
      <button type="button" class="slot-remove" data-pin-slug="${escapeHtml(entry.slug)}" aria-label="${escapeHtml(entry.title)} 후보 제거">×</button>
    </li>`;
  }).join('');
  return `
    <aside class="shortlist${count === 0 ? ' is-empty' : ''}" aria-labelledby="shortlist-title">
      <h2 class="rail-heading" id="shortlist-title">후보 <span class="shortlist-count">${count}/${MAX_PINS}</span></h2>
      <p class="shortlist-hint">엔트리의 ＋를 누르면 여기에 모입니다. 2개부터 나란히 비교할 수 있습니다.</p>
      <ol class="slots">${slots}</ol>
      <div class="shortlist-actions">
        <button type="button" class="primary-btn" id="open-compare" ${count < 2 ? 'disabled' : ''}>나란히 비교</button>
        ${count > 0 ? '<button type="button" class="icon-btn" id="clear-pins">비우기</button>' : ''}
      </div>
    </aside>
  `;
}

function renderAlbum(): string {
  const filtered = getFilteredEntries();
  const allTags = getAllTags();

  const hasFilters =
    state.activeScale !== 'all' ||
    state.activeSeries !== 'all' ||
    state.activeTags.size > 0 ||
    state.searchQuery.trim() !== '' ||
    state.onlyPinned;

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

  const activeTagsHtml = Array.from(state.activeTags)
    .sort()
    .map(
      (tag) =>
        `<button type="button" class="tag-pill" data-tag="${escapeHtml(tag)}" aria-pressed="true" aria-label="#${escapeHtml(tag)} 태그 해제">#${escapeHtml(tag)} ×</button>`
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
    if (state.activeSeries !== 'all') activeConditions.push(`계열: ${escapeHtml(state.activeSeries)}`);
    if (state.activeTags.size > 0) {
      activeConditions.push(`태그: ${Array.from(state.activeTags).map((t) => `#${escapeHtml(t)}`).join(', ')}`);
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
    mainContentHtml = groupEntries(filtered, state.groupBy)
      .map((group, idx) => renderEntryGroup(group, idx))
      .join('');
  }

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
              placeholder="엔트리, 계열, 태그 검색..."
              aria-label="엔트리 검색"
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

    <div class="light-table">
      <aside class="table-rail" aria-label="방향 지도와 필터">
        ${renderDirectionMap(filtered)}

        <section class="rail-section" aria-labelledby="arrange-title">
          <h2 class="rail-heading" id="arrange-title">테이블 배치</h2>
          <div class="segmented arrange-seg" role="group" aria-labelledby="arrange-title">
            ${(Object.keys(GROUP_BY_LABELS) as GroupBy[])
              .map(
                (g) =>
                  `<button type="button" class="seg-btn" data-group-by="${g}" aria-pressed="${state.groupBy === g}">${GROUP_BY_LABELS[g]}</button>`
              )
              .join('')}
          </div>
        </section>

        <section class="rail-section" aria-labelledby="filter-title">
          <h2 class="rail-heading" id="filter-title">거르기</h2>
          <div class="rail-filter-row">
            <button
              type="button"
              class="icon-btn"
              id="toggle-only-pinned"
              aria-pressed="${state.onlyPinned}"
            >후보만 (${state.pinnedSlugs.length})</button>
            <button
              type="button"
              class="tag-toggle"
              id="toggle-tags"
              aria-expanded="${state.tagsOpen}"
              aria-controls="tag-row"
            >
              태그 필터${state.activeTags.size > 0 ? ` <strong>${state.activeTags.size}</strong>` : ''}
              <span class="tag-toggle-caret" aria-hidden="true">${state.tagsOpen ? '▴' : '▾'}</span>
            </button>
          </div>
          ${
            !state.tagsOpen && state.activeTags.size > 0
              ? `<div class="tag-row tag-row-inline" role="group" aria-label="선택된 태그">${activeTagsHtml}</div>`
              : ''
          }
          <div class="tag-row" id="tag-row" role="group" aria-label="태그 필터" ${state.tagsOpen ? '' : 'hidden'}>${tagsHtml}</div>
          <p class="result-summary" aria-live="polite">
            <span>표시 <strong>${filtered.length}</strong> / ${entries.length}</span>
            ${hasFilters ? '<button type="button" class="tag-clear" id="clear-filters">필터 초기화</button>' : ''}
          </p>
        </section>
      </aside>

      <main class="album-main" aria-label="라이트 테이블">
        ${mainContentHtml}
      </main>

      ${renderShortlist()}
    </div>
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

          ${(() => {
            const badge = getThemeSyncBadge(entry);
            return badge
              ? `<span class="external-lock-badge" title="${escapeHtml(badge.title)}">${escapeHtml(badge.label)}</span>`
              : '';
          })()}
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

const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

function findCard(slug: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`.album-main .entry-card[data-slug="${CSS.escape(slug)}"]`);
}

function cardPreview(slug: string): HTMLElement | null {
  return findCard(slug)?.querySelector<HTMLElement>('.entry-preview-wrap') ?? null;
}

type ViewTransitionStarter = (update: () => void) => { finished: Promise<void> };

/** Runs a DOM update inside a View Transition when supported and motion is allowed. */
function withViewTransition(update: () => void, before?: () => void): Promise<void> {
  const start = (document as Document & { startViewTransition?: ViewTransitionStarter }).startViewTransition;
  if (prefersReducedMotion || typeof start !== 'function') {
    update();
    return Promise.resolve();
  }
  before?.();
  return start.call(document, update).finished.catch(() => undefined);
}

function captureCardRects(): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  document.querySelectorAll<HTMLElement>('.album-main .entry-card[data-slug]').forEach((card) => {
    if (card.dataset.slug) rects.set(card.dataset.slug, card.getBoundingClientRect());
  });
  return rects;
}

/** Reflow: each entry glides from its previous place to the new one (FLIP); new arrivals fade in. */
function playReflow(first: Map<string, DOMRect>) {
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

function renderWithReflow(focusSelector?: string) {
  const first = captureCardRects();
  render();
  if (focusSelector) document.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
  playReflow(first);
}

/** First visit: chapters land in order (theme → section → product), entries staggered inside. */
function playLanding() {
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
function flyToShortlist(slug: string, from: DOMRect | undefined) {
  if (prefersReducedMotion || !from || from.width === 0) return;
  const entry = entries.find((e) => e.slug === slug);
  const slot = document.querySelector<HTMLElement>(`.shortlist [data-slot="${state.pinnedSlugs.indexOf(slug)}"]`);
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

/** Loupe: pointer or focus on an entry plays only that entry; leaving stops it again. */
function setLoupe(slug: string) {
  if (setLoupeState(state, slug)) syncAllCardMotionUI();
}

function clearLoupe(slug: string) {
  if (clearLoupeState(state, slug)) syncAllCardMotionUI();
}

function syncHeaderHeight() {
  const header = document.querySelector<HTMLElement>('.shell-header');
  if (header) document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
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
      syncAllCardMotionUI();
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
if (!state.selectedSlug) playLanding();
