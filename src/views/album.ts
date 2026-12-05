import type { EntryScale, ShowcaseEntry } from '../types';
import {
  MAX_PINS,
  ORDERED_SCALES,
  buildDirectionMap,
  getOrderedEntries,
  groupEntries,
  type AppState,
  type EntryGroup,
} from '../state';
import {
  SCALE_HINTS,
  SCALE_LABELS,
  escapeHtml,
  renderEntryPreviewMarkup,
  seriesLabel,
} from '../dom';

function getAllTags(entries: ShowcaseEntry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    for (const t of e.tags) set.add(t);
  }
  return Array.from(set).sort();
}

function renderEntryCard(entry: ShowcaseEntry, state: AppState): string {
  const isPinned = state.pinnedSlugs.includes(entry.slug);
  const playing = state.playingCardSlug === entry.slug;
  const metaParts = [
    entry.series || '',
    entry.sourceType === 'external' ? '외부 URL' : '',
  ].filter(Boolean);

  return `
    <article
      class="entry-card${playing ? ' is-live' : ''}"
      data-slug="${escapeHtml(entry.slug)}"
      data-scale="${entry.scale}"
      data-series="${escapeHtml(entry.series)}"
    >
      <div class="entry-preview-wrap" data-vw="${entry.viewportWidth}" data-vh="${entry.viewportHeight}" data-preview-slug="${escapeHtml(entry.slug)}">
        ${renderEntryPreviewMarkup(entry, state.playingCardSlug)}
        ${entry.supportsMotionControl ? '<span class="loupe-label" aria-hidden="true">LIVE</span>' : ''}
      </div>
      <div class="entry-body">
        <div class="entry-head-line">
          <h3 class="entry-title">${escapeHtml(entry.title)}</h3>
          ${metaParts.length ? `<span class="entry-meta">${metaParts.map(escapeHtml).join(' · ')}</span>` : ''}
        </div>
        <p class="entry-subtitle" title="${escapeHtml(entry.subtitle)}">${escapeHtml(entry.subtitle)}</p>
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

function renderScaleGroup(group: EntryGroup, idx: number, state: AppState): string {
  const scale = group.scale;
  const title = scale ? SCALE_LABELS[scale] : '전체 엔트리';
  const desc = scale ? SCALE_HINTS[scale] : '';
  const cards = group.runs
    .flatMap((run) => run.entries)
    .map((entry) => renderEntryCard(entry, state))
    .join('');

  return `
    <section class="album-group" id="album-group-${idx}" aria-labelledby="album-group-${idx}-title">
      <header class="group-head">
        <div class="group-head-main">
          <h2 class="group-title" id="album-group-${idx}-title">
            ${escapeHtml(title)}
            <span class="group-count">${group.count}</span>
          </h2>
          ${desc ? `<p class="group-desc">${escapeHtml(desc)}</p>` : ''}
        </div>
      </header>
      <div class="album-grid">${cards}</div>
    </section>
  `;
}

function renderShortlistDock(entries: ShowcaseEntry[], state: AppState): string {
  const count = state.pinnedSlugs.length;
  if (count === 0) return '';

  const chips = state.pinnedSlugs
    .map((slug, i) => {
      const entry = entries.find((e) => e.slug === slug);
      if (!entry) return '';
      return `
        <span class="dock-chip" data-slot="${i}">
          <span class="dock-chip-title">${escapeHtml(entry.title)}</span>
          <button type="button" class="dock-chip-remove" data-pin-slug="${escapeHtml(entry.slug)}" aria-label="${escapeHtml(entry.title)} 후보 제거">×</button>
        </span>
      `;
    })
    .join('');

  return `
    <aside class="shortlist-dock" aria-label="선택된 후보 비교 바">
      <span class="dock-label">후보 <strong>${count}/${MAX_PINS}</strong></span>
      <div class="dock-chips">${chips}</div>
      <div class="dock-actions">
        <button type="button" class="primary-btn" id="open-compare" ${count < 2 ? 'disabled' : ''}>나란히 비교</button>
        <button type="button" class="icon-btn" id="clear-pins">비우기</button>
      </div>
    </aside>
  `;
}

export function renderAlbum(entries: ShowcaseEntry[], state: AppState): string {
  const filtered = getOrderedEntries(entries, state);
  const allTags = getAllTags(entries);
  const seriesRows = buildDirectionMap(entries).rows;

  const scaleCounts: Record<'all' | EntryScale, number> = {
    all: entries.length,
    theme: entries.filter((e) => e.scale === 'theme').length,
    section: entries.filter((e) => e.scale === 'section').length,
    product: entries.filter((e) => e.scale === 'product').length,
  };

  const hasFilters =
    state.activeScale !== 'all' ||
    state.activeSeries !== 'all' ||
    state.activeTags.size > 0 ||
    state.searchQuery.trim() !== '' ||
    state.onlyPinned;

  const scaleTabsHtml = (['all', ...ORDERED_SCALES] as const)
    .map(
      (scale) => `
      <button
        type="button"
        class="scale-tab"
        data-scale-tab="${scale}"
        aria-pressed="${state.activeScale === scale}"
      >
        <span>${SCALE_LABELS[scale]}</span>
        <span class="scale-tab-count">${scaleCounts[scale]}</span>
      </button>
    `
    )
    .join('');

  const seriesChipsHtml = [
    `<button type="button" class="filter-chip" data-series-chip="all" aria-pressed="${state.activeSeries === 'all'}">전체 계열</button>`,
    ...seriesRows.map(
      (row) => `
        <button
          type="button"
          class="filter-chip"
          data-series-chip="${escapeHtml(row.series)}"
          aria-pressed="${state.activeSeries === row.series}"
          title="${escapeHtml(seriesLabel(row.series))}"
        >
          <span>${escapeHtml(row.series || '미지정')}</span>
          <span class="filter-chip-count">${row.total}</span>
        </button>
      `
    ),
  ].join('');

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
  } else if (state.activeScale === 'all') {
    mainContentHtml = groupEntries(filtered, 'scale')
      .map((group, idx) => renderScaleGroup(group, idx, state))
      .join('');
  } else {
    mainContentHtml = `<div class="album-grid">${filtered.map((entry) => renderEntryCard(entry, state)).join('')}</div>`;
  }

  return `
    <header class="shell-header">
      <div class="shell-header-inner">
        <div class="brand">
          <div class="brand-mark">VP</div>
          <h1 class="brand-title">Visual Preview Album</h1>
        </div>

        <nav class="scale-tabs" aria-label="스케일 분류">
          ${scaleTabsHtml}
        </nav>

        <div class="header-controls">
          <div class="search-box">
            <span class="search-icon" aria-hidden="true">⌕</span>
            <input
              id="search-input"
              class="search-input"
              type="search"
              placeholder="검색..."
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

    <div class="gallery-shell">
      <section class="filter-bar" aria-label="계열 및 태그 필터">
        <div class="filter-bar-row">
          <div class="series-chips" role="group" aria-label="계열 필터">
            ${seriesChipsHtml}
          </div>

          <div class="filter-bar-right">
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
              #태그${state.activeTags.size > 0 ? ` <strong>${state.activeTags.size}</strong>` : ''}
              <span class="tag-toggle-caret" aria-hidden="true">${state.tagsOpen ? '▴' : '▾'}</span>
            </button>
            <span class="result-summary" aria-live="polite">
              <span><strong>${filtered.length}</strong> / ${entries.length}</span>
              ${hasFilters ? '<button type="button" class="tag-clear" id="clear-filters">초기화</button>' : ''}
            </span>
          </div>
        </div>
        ${
          !state.tagsOpen && state.activeTags.size > 0
            ? `<div class="tag-row" role="group" aria-label="선택된 태그">${activeTagsHtml}</div>`
            : ''
        }
        <div class="tag-row" id="tag-row" role="group" aria-label="태그 필터" ${state.tagsOpen ? '' : 'hidden'}>${tagsHtml}</div>
      </section>

      <main class="album-main" aria-label="비주얼 프리뷰 갤러리">
        ${mainContentHtml}
      </main>
    </div>

    ${renderShortlistDock(entries, state)}
  `;
}
