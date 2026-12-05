import type { ShowcaseEntry } from '../types';
import {
  ORDERED_SCALES,
  buildIframeUrl,
  filterEntries,
  getAllTags,
  getSeriesList,
  type AppState,
} from '../state';
import { SCALE_LABELS, escapeHtml } from '../dom';
import {
  CATALOG_CATEGORIES,
  findCategoryLabel,
  getVirtualTemplatesForCategory,
  type VirtualTemplate,
} from './catalog-categories';

function renderCardThumb(entry: ShowcaseEntry): string {
  if (entry.cover) {
    return `<img class="template-cover" src="${escapeHtml(entry.cover)}" alt="${escapeHtml(entry.title)}" loading="lazy" />`;
  }
  return `<iframe
    class="template-iframe"
    src="${escapeHtml(buildIframeUrl(entry, entry.defaultAppearance, 'thumb'))}"
    title="${escapeHtml(entry.title)} 미리보기"
    loading="lazy"
    sandbox="allow-scripts allow-same-origin"
  ></iframe>`;
}

function renderCard(entry: ShowcaseEntry): string {
  const subText = entry.series || entry.subtitle;
  return `
    <article class="template-card" data-slug="${escapeHtml(entry.slug)}" data-entry-scale="${entry.scale}">
      <div class="template-thumb" data-vw="${entry.viewportWidth}" data-vh="${entry.viewportHeight}">
        ${renderCardThumb(entry)}
      </div>
      <div class="template-meta">
        <div class="template-text">
          <h2 class="template-title">${escapeHtml(entry.title)}</h2>
          <p class="template-sub" title="${escapeHtml(entry.subtitle)}">${escapeHtml(subText)}</p>
        </div>
        <span class="template-pill">${SCALE_LABELS[entry.scale]}</span>
      </div>
      <button
        type="button"
        class="template-hit"
        data-open-slug="${escapeHtml(entry.slug)}"
        aria-label="${escapeHtml(entry.title)} 상세 열기"
      ></button>
      ${
        entry.supportsMotionControl && entry.sourceType === 'local' && !entry.cover
          ? `<button type="button" class="bar-btn thumb-motion" data-play-slug="${escapeHtml(entry.slug)}"
                aria-label="${escapeHtml(entry.title)} 모션 재생" aria-pressed="false" title="모션 재생">
                <span aria-hidden="true">▶</span>
              </button>`
          : ''
      }
    </article>
  `;
}

function renderVirtualCard(item: VirtualTemplate): string {
  return `
    <article class="virtual-card" data-virtual-id="${escapeHtml(item.id)}">
      <div class="template-thumb virtual-thumb" style="background:${escapeHtml(item.bg)};color:${escapeHtml(item.fg)};">
        <div class="virtual-poster">
          <span class="virtual-kicker" style="color:${escapeHtml(item.accent)};">${escapeHtml(item.kicker)}</span>
          <strong class="virtual-headline">${escapeHtml(item.headline)}</strong>
          <span class="virtual-bars" aria-hidden="true">
            <i style="background:${escapeHtml(item.fg)};opacity:0.22;width:58%;"></i>
            <i style="background:${escapeHtml(item.fg)};opacity:0.14;width:38%;"></i>
          </span>
        </div>
      </div>
      <div class="template-meta">
        <div class="template-text">
          <h2 class="template-title">${escapeHtml(item.title)}</h2>
          <p class="template-sub">${escapeHtml(item.author)}</p>
        </div>
        <span class="template-pill virtual-pill">${escapeHtml(item.badge)}</span>
      </div>
    </article>
  `;
}

function renderCategoryDirectory(activeCategory: string): string {
  const columns = CATALOG_CATEGORIES.map(
    (group) => `
      <div class="cat-col" role="group" aria-label="${escapeHtml(group.label)}">
        <button
          type="button"
          class="cat-parent"
          data-category="${escapeHtml(group.id)}"
          aria-pressed="${activeCategory === group.id}"
        >${escapeHtml(group.label)}</button>
        <div class="cat-children">
          ${group.children
            .map(
              (child) => `
              <button
                type="button"
                class="cat-child"
                data-category="${escapeHtml(child.id)}"
                aria-pressed="${activeCategory === child.id}"
              >${escapeHtml(child.label)}</button>
            `
            )
            .join('')}
        </div>
      </div>
    `
  ).join('');

  return `<nav class="category-directory" aria-label="템플릿 분류">${columns}</nav>`;
}

/** Mounts the Framer-style catalog shell ONCE so card elements stay persistent across filters. */
export function renderGalleryShell(entries: ShowcaseEntry[], state: AppState): string {
  const hasEntries = entries.length > 0;
  const seriesList = getSeriesList(entries);
  const allTags = getAllTags(entries);
  const featuredTheme = entries.find((e) => e.featured && e.scale === 'theme') ?? entries.find((e) => e.featured);

  const scaleLinks = (['all', ...ORDERED_SCALES] as const)
    .map(
      (scale) => `
      <button
        type="button"
        class="scale-link"
        data-scale="${scale}"
        aria-current="${state.activeScale === scale ? 'page' : 'false'}"
      >${SCALE_LABELS[scale]}</button>
    `
    )
    .join('');
  const scaleNav = hasEntries ? `<nav class="scale-nav" aria-label="스케일">${scaleLinks}</nav>` : '';

  const seriesTabs = [
    `<button type="button" class="series-tab" data-series="all" aria-pressed="true">전체</button>`,
    ...seriesList.map(
      (series) => `
      <button type="button" class="series-tab" data-series="${escapeHtml(series)}" aria-pressed="false">${escapeHtml(series)}</button>
    `
    ),
  ].join('');

  const tagChips = [
    `<button type="button" class="tag-chip" data-tag="all" aria-pressed="true">전체 태그</button>`,
    ...allTags.map(
      (tag) => `<button type="button" class="tag-chip" data-tag="${escapeHtml(tag)}" aria-pressed="false">#${escapeHtml(tag)}</button>`
    ),
  ].join('');

  return `
    <header class="top-nav">
      <div class="top-nav-inner">
        <button type="button" class="brand" id="brand-home" aria-label="홈으로 초기화">
          <span class="brand-mark" aria-hidden="true">VP</span>
          <span class="brand-name">Visual Preview</span>
        </button>

        ${scaleNav}

        <div class="nav-tools">
          ${hasEntries ? `<div class="nav-search">
            <span class="nav-search-icon" aria-hidden="true">⌕</span>
            <input
              id="search-input"
              class="nav-search-input"
              type="search"
              placeholder="템플릿 검색..."
              aria-label="시안 검색"
              value="${escapeHtml(state.searchQuery)}"
            />
            <span class="nav-search-kbd" aria-hidden="true">/</span>
          </div>` : ''}
          <select class="motion-select" id="page-motion" aria-label="페이지 모션">
            <option value="system">시스템 모션</option>
            <option value="full">전체 모션</option>
            <option value="reduced">모션 줄이기</option>
          </select>
        </div>
      </div>
    </header>

    <main class="page-container">
      <section class="page-hero catalog-hero">
        <div class="hero-copy">
          <h1 class="page-title">디자인 템플릿</h1>
          ${hasEntries ? `<p class="page-desc">실제 동작하는 테마, 섹션, 제품 UI 시안을 탐색하고 토큰과 프롬프트를 바로 가져가세요.</p>` : ''}
        </div>
        ${
          featuredTheme
            ? `<button type="button" class="spotlight-card" id="spotlight-live" data-open-slug="${escapeHtml(featuredTheme.slug)}">
                <span class="spotlight-thumb" aria-hidden="true">
                  <span class="spotlight-chip">Tokens</span>
                  <span class="spotlight-chip accent">Live UI</span>
                </span>
                <span class="spotlight-body">
                  <span class="spotlight-head">
                    <strong>${escapeHtml(featuredTheme.title)}</strong>
                    <span class="spotlight-new">Featured</span>
                  </span>
                  <span class="spotlight-text">라이트·다크 전환과 CSS 토큰 복사가 내장된 추천 시안을 바로 열어보세요.</span>
                </span>
              </button>`
            : ''
        }
      </section>

      ${hasEntries ? renderCategoryDirectory(state.activeCategory) : ''}

      ${hasEntries ? `<section class="filter-row" aria-label="계열 및 태그 필터">
        <div class="series-tabs" role="group" aria-label="계열">
          ${seriesTabs}
        </div>

        <div class="filter-meta">
          <span class="active-cat-pill" id="active-category-pill" hidden></span>
          <span class="filter-count" id="filter-count" aria-live="polite">${entries.length}개</span>
          <button
            type="button"
            class="filter-btn"
            id="toggle-tags"
            aria-expanded="false"
            aria-controls="tag-drawer"
          >태그 ▾</button>
          <button type="button" class="reset-link" id="reset-filters" hidden>초기화</button>
        </div>
      </section>

      <div class="tag-drawer" id="tag-drawer" role="group" aria-label="태그 필터" hidden>
        ${tagChips}
      </div>` : ''}

      <section class="template-grid" id="template-grid" aria-label="시안 갤러리">
        ${entries.map(renderCard).join('')}
      </section>

      <section class="template-grid virtual-grid" id="virtual-grid" aria-label="분류 가상 시안" hidden></section>

      <div class="empty-state" id="empty-state" hidden>
        ${hasEntries ? `
          <h2 class="empty-title">조건에 맞는 시안이 없습니다</h2>
          <p class="empty-desc">필터나 검색어를 초기화하면 전체 시안을 다시 볼 수 있습니다.</p>
          <button type="button" class="bar-btn" id="empty-reset">필터 초기화</button>
        ` : `
          <h2 class="empty-title">앨범이 비어 있습니다</h2>
          <p class="empty-desc">새 시안을 추가하면 여기에 표시됩니다.</p>
        `}
      </div>
    </main>

    <div id="detail-root"></div>
  `;
}

/** Updates filter states & visible cards in-place without destroying/reloading elements. */
export function syncGalleryView(entries: ShowcaseEntry[], state: AppState): ShowcaseEntry[] {
  const visible = filterEntries(entries, state);
  const visibleSet = new Set(visible.map((e) => e.slug));

  document.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach((btn) => {
    btn.setAttribute('aria-current', btn.dataset.scale === state.activeScale ? 'page' : 'false');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.category === state.activeCategory));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-series]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.series === state.activeSeries));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-tag]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.tag === state.activeTag));
  });

  const tagBtn = document.getElementById('toggle-tags');
  const tagDrawer = document.getElementById('tag-drawer');
  if (tagBtn) {
    tagBtn.setAttribute('aria-expanded', String(state.tagsOpen));
    tagBtn.textContent = state.activeTag !== 'all' ? `#${state.activeTag} ${state.tagsOpen ? '▴' : '▾'}` : `태그 ${state.tagsOpen ? '▴' : '▾'}`;
  }
  if (tagDrawer) {
    tagDrawer.hidden = !state.tagsOpen;
  }

  const virtualGrid = document.getElementById('virtual-grid');
  const virtualItems =
    virtualGrid && state.activeCategory !== 'all' && state.activeScale === 'all' && state.activeSeries === 'all' && state.activeTag === 'all'
      ? getVirtualTemplatesForCategory(state.activeCategory, state.searchQuery)
      : [];

  if (virtualGrid) {
    if (virtualItems.length > 0) {
      virtualGrid.innerHTML = virtualItems.map(renderVirtualCard).join('');
      virtualGrid.hidden = false;
    } else {
      virtualGrid.innerHTML = '';
      virtualGrid.hidden = true;
    }
  }

  const totalCount = visible.length + virtualItems.length;
  const countEl = document.getElementById('filter-count');
  if (countEl) {
    countEl.textContent = `${totalCount}개`;
  }

  const activeCatPill = document.getElementById('active-category-pill');
  if (activeCatPill) {
    if (state.activeCategory !== 'all') {
      activeCatPill.textContent = findCategoryLabel(state.activeCategory);
      activeCatPill.hidden = false;
    } else {
      activeCatPill.textContent = '';
      activeCatPill.hidden = true;
    }
  }

  const hasFilters =
    state.activeScale !== 'all' ||
    state.activeCategory !== 'all' ||
    state.activeSeries !== 'all' ||
    state.activeTag !== 'all' ||
    state.searchQuery.trim() !== '';

  const resetBtn = document.getElementById('reset-filters');
  if (resetBtn) resetBtn.hidden = !hasFilters;

  document.querySelectorAll<HTMLElement>('.template-card[data-slug]').forEach((card) => {
    const slug = card.dataset.slug ?? '';
    card.classList.toggle('is-hidden', !visibleSet.has(slug));
  });

  const emptyEl = document.getElementById('empty-state');
  const gridEl = document.getElementById('template-grid');
  if (emptyEl && gridEl) {
    gridEl.hidden = visible.length === 0;
    emptyEl.hidden = totalCount > 0;
  }

  return visible;
}
