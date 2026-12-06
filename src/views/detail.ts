import type { ShowcaseEntry } from '../types';
import { buildIframeUrl, getThemeSyncBadge, type AppState } from '../state';
import { SCALE_LABELS, escapeHtml, renderTokenList } from '../dom';

export function renderDetailOverlay(
  entry: ShowcaseEntry,
  navList: ShowcaseEntry[],
  state: AppState,
  motionPlaying: boolean,
  catalogView = false,
): string {
  const list = navList.some((e) => e.slug === entry.slug) ? navList : [entry];
  const idx = list.findIndex((e) => e.slug === entry.slug);
  const prev = list[(idx - 1 + list.length) % list.length];
  const next = list[(idx + 1) % list.length];
  const liveUrl = buildIframeUrl(entry, state.stageAppearance, 'stage', motionPlaying);
  const lockBadge = getThemeSyncBadge(entry);

  return `
    <div class="detail-overlay" role="dialog" aria-modal="true" aria-label="${escapeHtml(entry.title)} 상세 프리뷰">
      <header class="detail-bar">
        <div class="detail-bar-left">
          <button type="button" class="bar-btn" id="close-detail">← 돌아가기</button>
          ${
            list.length > 1
              ? `<div class="segmented" role="group" aria-label="이전/다음 시안">
                  <button type="button" class="seg-btn" data-jump-slug="${escapeHtml(prev.slug)}" title="이전 (←)">‹</button>
                  <span class="detail-counter">${idx + 1}/${list.length}</span>
                  <button type="button" class="seg-btn" data-jump-slug="${escapeHtml(next.slug)}" title="다음 (→)">›</button>
                </div>`
              : ''
          }
        </div>

        <div class="detail-bar-center">
          <div class="segmented desktop-only" role="group" aria-label="뷰포트 전환">
            <button type="button" class="seg-btn" data-viewport="desktop" aria-pressed="${state.viewport === 'desktop'}">Desktop</button>
            <button type="button" class="seg-btn" data-viewport="tablet" aria-pressed="${state.viewport === 'tablet'}">Tablet</button>
            <button type="button" class="seg-btn" data-viewport="mobile" aria-pressed="${state.viewport === 'mobile'}">Mobile</button>
          </div>

          <div class="segmented" role="group" aria-label="테마 전환">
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
            lockBadge
              ? `<span class="detail-lock-badge desktop-only" title="${escapeHtml(lockBadge.title)}">${escapeHtml(lockBadge.label)}</span>`
              : ''
          }
        </div>

        <div class="detail-bar-right">
          ${entry.supportsMotionControl && entry.sourceType === 'local'
            ? `<button type="button" class="bar-btn" id="stage-motion" ${catalogView ? 'disabled' : ''}
                 aria-label="모션 ${motionPlaying ? '일시정지' : '재생'}">${motionPlaying ? '정지' : '재생'}</button>`
            : ''}
          <a class="bar-btn" id="stage-new-tab" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer">새 탭 ↗</a>
        </div>
      </header>

      <div class="detail-body">
        <div class="detail-stage">
          ${
            entry.sourceType === 'external'
              ? `<div class="external-note">
                  <span>외부 URL 시안은 사이트 보안 정책에 따라 임베드가 제한될 수 있습니다.</span>
                  <a class="bar-btn" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer">새 탭에서 열기 ↗</a>
                </div>`
              : ''
          }
          <div class="stage-frame ${state.viewport}">
            <span class="stage-loading" role="status">라이브 프리뷰를 불러오는 중</span>
            <iframe
              class="stage-iframe"
              src="${escapeHtml(liveUrl)}"
              title="${escapeHtml(entry.title)} 라이브 프리뷰"
              sandbox="allow-scripts allow-same-origin allow-forms"
              ${catalogView ? 'inert' : ''}
            ></iframe>
          </div>
        </div>

        <aside class="detail-panel" aria-label="스펙 및 핸드오프">
          <div class="detail-head">
            <div class="detail-badges">
              <span class="template-pill">${SCALE_LABELS[entry.scale]}</span>
              ${entry.series ? `<span class="template-pill">${escapeHtml(entry.series)}</span>` : ''}
            </div>
            <h2 class="detail-title">${escapeHtml(entry.title)}</h2>
            <p class="detail-notes">${escapeHtml(entry.notes || entry.subtitle)}</p>
          </div>

          <div class="detail-cta-group">
            ${catalogView ? `<button type="button" class="primary-cta" id="stage-live-toggle" aria-pressed="false">
              라이브 프리뷰
            </button>` : ''}
            ${
              entry.prompt
                ? `<button type="button" class="${catalogView ? 'secondary-cta' : 'primary-cta'}" id="copy-prompt">프롬프트 복사</button>`
                : ''
            }
            ${
              entry.tokens.length
                ? `<button type="button" class="secondary-cta" id="copy-css-vars">CSS 변수 전체 복사</button>`
                : ''
            }
          </div>

          ${
            entry.tokens.length
              ? `<section>
                  <h3 class="panel-section-title">디자인 토큰 (클릭해 복사)</h3>
                  <div class="token-list">${renderTokenList(entry.tokens)}</div>
                </section>`
              : ''
          }

          ${
            entry.prompt
              ? `<section>
                  <h3 class="panel-section-title">착수 프롬프트</h3>
                  <div class="prompt-preview">${escapeHtml(entry.prompt)}</div>
                </section>`
              : ''
          }

          <div class="detail-foot">
            <div>소스: ${entry.sourceType === 'external' ? escapeHtml(entry.previewUrl) : `entries/${escapeHtml(entry.slug)}`}</div>
            <div>기준 뷰포트: ${entry.viewportWidth} × ${entry.viewportHeight}</div>
            ${entry.updatedAt ? `<div>업데이트: ${escapeHtml(entry.updatedAt)}</div>` : ''}
          </div>
        </aside>
      </div>
    </div>
  `;
}
