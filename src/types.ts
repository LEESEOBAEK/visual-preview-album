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
export type SortOption = 'recent' | 'scale' | 'title';
export type GridDensity = 2 | 3;
