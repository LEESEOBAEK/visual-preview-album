/// <reference types="vite/client" />

declare module 'virtual:entries-manifest' {
  import type { ShowcaseEntry } from './types';
  export const entries: ShowcaseEntry[];
}
