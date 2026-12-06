import type { EntryScale, EntryToken } from './types';

export const SCALE_LABELS: Record<'all' | EntryScale, string> = {
  all: '전체',
  theme: '테마',
  section: '섹션',
  product: '제품',
};

export const SCALE_HEADINGS: Record<'all' | EntryScale, { title: string; description: string }> = {
  all: {
    title: 'Visual Previews',
    description: '디자인 시스템 테마, 인터랙티브 섹션, 프로덕트 화면 시안을 라이브로 탐색하고 토큰과 프롬프트를 바로 복사하세요.',
  },
  theme: {
    title: '테마',
    description: '프로젝트 전반에 적용할 컬러 · 타이포그래피 · 서피스 · 여백 규칙을 담은 디자인 테마 시안입니다.',
  },
  section: {
    title: '섹션',
    description: '랜딩 히어로와 텔레메트리 계측 팩처럼 단일 화면 블록의 레이아웃과 인터랙션 시안입니다.',
  },
  product: {
    title: '제품',
    description: '사이드바 · 메인 보드 · 인스펙터까지 앱 전체 골격과 작업 흐름을 담은 프로덕트 시안입니다.',
  },
};

let toastTimer: number | undefined;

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
  }, 2200);
}

export async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} 복사됨`);
  } catch {
    showToast('클립보드 복사에 실패했습니다');
  }
}

export function renderTokenList(tokens: EntryToken[]): string {
  return tokens
    .map(
      (tok) => `
      <button type="button" class="token-row" data-copy-token="${escapeHtml(tok.value)}" data-copy-label="${escapeHtml(tok.name)}">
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
