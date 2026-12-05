import type { EntryScale, EntryToken, GroupBy, ShowcaseEntry } from './types';
import { buildIframeUrl, getSpineColors } from './state';

export const SCALE_LABELS: Record<'all' | EntryScale, string> = {
  all: '전체',
  theme: '테마',
  section: '섹션',
  product: '제품',
};

export const SCALE_HINTS: Record<EntryScale, string> = {
  theme: '프로젝트 전반에 적용할 컬러 · 타이포그래피 · 서피스 · 여백 규칙',
  section: '랜딩 히어로, 계측 팩처럼 단일 화면 블록의 레이아웃과 인터랙션',
  product: '사이드바 · 메인 보드 · 인스펙터까지 앱 전체 골격과 작업 흐름',
};

export const GROUP_BY_LABELS: Record<GroupBy, string> = {
  scale: '스케일 순',
  series: '계열 순',
  none: '이름순',
};

let toastTimer: number | undefined;

export function seriesLabel(series: string): string {
  return series ? `${series} 계열` : '계열 미지정';
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function showToast(message: string) {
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

export async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} 복사됨`);
  } catch {
    showToast('클립보드 복사에 실패했습니다');
  }
}

export function renderTokenList(tokens: EntryToken[], limit?: number): string {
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

export function renderEntryPreviewMarkup(
  entry: ShowcaseEntry,
  playingCardSlug: string | null,
  allowMotion = true
): string {
  if (entry.cover) {
    return `<img class="entry-preview-cover" src="${escapeHtml(entry.cover)}" alt="${escapeHtml(entry.title)}" loading="lazy" />`;
  }
  const playing = allowMotion && entry.supportsMotionControl && playingCardSlug === entry.slug;
  return `<iframe
    class="entry-preview-iframe"
    src="${escapeHtml(buildIframeUrl(entry, entry.defaultAppearance, 'thumb', playing))}"
    title="${escapeHtml(entry.title)} 미리보기"
    loading="lazy"
    sandbox="allow-scripts allow-same-origin"
  ></iframe>`;
}

/** Hard-stop gradient of an entry's color tokens: its spine on the map, index cards and shortlist. */
export function spineGradient(entry: ShowcaseEntry, direction = '180deg'): string {
  const colors = getSpineColors(entry);
  if (colors.length === 0) return 'var(--border-strong)';
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  const stops = colors.map((c, i) => `${c} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`);
  return `linear-gradient(${direction}, ${stops.join(', ')})`;
}

export function renderSpine(entry: ShowcaseEntry, className: string): string {
  const colors = getSpineColors(entry);
  if (!colors.length) return '';
  return `<span class="${className}" aria-hidden="true">${colors
    .map((c) => `<i style="background:${escapeHtml(c)}"></i>`)
    .join('')}</span>`;
}
