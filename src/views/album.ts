import type { EntryScale, GroupBy, ShowcaseEntry } from '../types';
import {
  MAX_PINS,
  ORDERED_SCALES,
  buildDirectionMap,
  getOrderedEntries,
  groupEntries,
  type AppState,
  type EntryGroup,
  type SeriesRun,
} from '../state';
import {
  GROUP_BY_LABELS,
  SCALE_HINTS,
  SCALE_LABELS,
  escapeHtml,
  renderEntryPreviewMarkup,
  renderSpine,
  seriesLabel,
  spineGradient,
} from '../dom';

function getAllTags(entries: ShowcaseEntry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    for (const t of e.tags) set.add(t);
  }
  return Array.from(set).sort();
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

function renderEntryCard(entry: ShowcaseEntry, meta: string, state: AppState): string {
  const isPinned = state.pinnedSlugs.includes(entry.slug);
  const playing = state.playingCardSlug === entry.slug;
  const metaParts = [meta, entry.sourceType === 'external' ? '외부 URL' : ''].filter(Boolean);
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

function renderEntryGroup(group: EntryGroup, idx: number, state: AppState): string {
  const items = group.runs
    .map((run) => {
      const divider = group.kind === 'scale' && group.scale && run.entries.length > 1 ? renderIndexCard(run, group.scale) : '';
      return divider + run.entries.map((e) => renderEntryCard(e, cardMeta(e, group, run), state)).join('');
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
function renderDirectionMap(entries: ShowcaseEntry[], filtered: ShowcaseEntry[], state: AppState): string {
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

function renderShortlist(entries: ShowcaseEntry[], state: AppState): string {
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

export function renderAlbum(entries: ShowcaseEntry[], state: AppState): string {
  const filtered = getOrderedEntries(entries, state);
  const allTags = getAllTags(entries);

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
      .map((group, idx) => renderEntryGroup(group, idx, state))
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
        ${renderDirectionMap(entries, filtered, state)}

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

      ${renderShortlist(entries, state)}
    </div>
  `;
}
