export type EntryScale = 'theme' | 'section' | 'product';

export interface EntryToken {
  name: string;
  value: string;
  kind?: 'color' | 'font' | 'metric';
}

export interface ShowcaseEntry {
  slug: string;
  title: string;
  subtitle: string;
  scale: EntryScale;
  /** 계열(Series): entries sharing one visual language, e.g. "HUD". Empty when unassigned. */
  series: string;
  /** 상위 디렉토리 분류 ID (e.g. "software", "publishing", "agency"). */
  category?: string;
  /** 하위 디렉토리 분류 ID (e.g. "saas", "magazines", "web"). */
  subcategory?: string;
  /** 추천/스포트라이트 우선 노출 여부 */
  featured?: boolean;
  /** 카탈로그 기본 정렬 우선순위 (낮을수록 앞에 배치) */
  order?: number;
  tags: string[];
  sample?: boolean;
  sourceType: 'local' | 'external';
  previewUrl: string;
  cover?: string;
  defaultAppearance: 'light' | 'dark';
  supportsThemeSync: boolean;
  supportsMotionControl: boolean;
  viewportWidth: number;
  viewportHeight: number;
  tokens: EntryToken[];
  prompt: string;
  notes: string;
  updatedAt: string;
}

export type ViewportPreset = 'desktop' | 'tablet' | 'mobile';
export type GroupBy = 'scale' | 'series' | 'none';
