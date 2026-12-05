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
  tags: string[];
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
