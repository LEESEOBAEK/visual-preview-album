import type { ShowcaseEntry } from '../types';
import { buildIframeUrl, getOrderedEntries, getThemeSyncBadge, type AppState } from '../state';
import { SCALE_LABELS, escapeHtml, renderEntryPreviewMarkup, renderTokenList } from '../dom';

export function renderCompareOverlay(entries: ShowcaseEntry[], state: AppState): string {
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
                  ${renderEntryPreviewMarkup(entry, state.playingCardSlug, false)}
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

export function renderLiveStage(entry: ShowcaseEntry, entries: ShowcaseEntry[], state: AppState): string {
  const filtered = getOrderedEntries(entries, state);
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
