export interface CategoryGroup {
  id: string;
  label: string;
  children: { id: string; label: string }[];
}

export interface VirtualTemplate {
  id: string;
  title: string;
  author: string;
  badge: string;
  category: string;
  accent: string;
  bg: string;
  fg: string;
  headline: string;
  kicker: string;
}

/** 10-column UX/UI Design Dictionary category directory (Framer Marketplace typographic structure). */
export const CATALOG_CATEGORIES: CategoryGroup[] = [
  {
    id: 'design-system',
    label: 'Design System',
    children: [
      { id: 'typography', label: 'Typography' },
      { id: 'color-tokens', label: 'Color Tokens' },
      { id: 'surface-grid', label: 'Surface & Grid' },
      { id: 'elevation', label: 'Elevation' },
    ],
  },
  {
    id: 'telemetry',
    label: 'Telemetry',
    children: [
      { id: 'gauges', label: 'Gauges' },
      { id: 'radar-map', label: 'Radar & Map' },
      { id: 'loaders', label: 'Loaders' },
      { id: 'controls', label: 'Controls' },
    ],
  },
  {
    id: 'landing',
    label: 'Landing',
    children: [
      { id: 'hero-bento', label: 'Hero Bento' },
      { id: 'feature-grid', label: 'Feature Grid' },
      { id: 'pricing', label: 'Pricing' },
      { id: 'waitlist', label: 'Waitlist' },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    children: [
      { id: 'task-board', label: 'Task Board' },
      { id: 'inspector', label: 'Inspector' },
      { id: 'analytics', label: 'Analytics' },
      { id: 'settings', label: 'Settings' },
    ],
  },
  {
    id: 'editorial',
    label: 'Editorial',
    children: [
      { id: 'magazine', label: 'Magazine' },
      { id: 'archive', label: 'Archive' },
      { id: 'docs', label: 'Docs' },
      { id: 'changelog', label: 'Changelog' },
    ],
  },
  {
    id: 'commerce',
    label: 'Commerce',
    children: [
      { id: 'storefront', label: 'Storefront' },
      { id: 'product-detail', label: 'Product Detail' },
      { id: 'checkout', label: 'Checkout' },
      { id: 'cart-drawer', label: 'Cart Drawer' },
    ],
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    children: [
      { id: 'index-grid', label: 'Index Grid' },
      { id: 'case-study', label: 'Case Study' },
      { id: 'studio', label: 'Studio' },
      { id: 'resume', label: 'Resume' },
    ],
  },
  {
    id: 'navigation',
    label: 'Navigation',
    children: [
      { id: 'top-bar', label: 'Top Bar' },
      { id: 'sidebar-rail', label: 'Sidebar Rail' },
      { id: 'command-menu', label: 'Command Menu' },
      { id: 'tabs-pills', label: 'Tabs & Pills' },
    ],
  },
  {
    id: 'forms',
    label: 'Forms & Auth',
    children: [
      { id: 'onboarding', label: 'Onboarding' },
      { id: 'sign-in', label: 'Sign In' },
      { id: 'multi-step', label: 'Multi-step' },
      { id: 'validation', label: 'Validation' },
    ],
  },
  {
    id: 'feedback',
    label: 'Feedback',
    children: [
      { id: 'micro-ui', label: 'Micro-UI' },
      { id: 'toast-modal', label: 'Toast & Modal' },
      { id: 'empty-state', label: 'Empty State' },
      { id: 'transitions', label: 'Transitions' },
    ],
  },
];

const VIRTUAL_TEMPLATES_BY_GROUP: Record<string, VirtualTemplate[]> = {
  navigation: [
    { id: 'v-cmdk', title: 'Command Palette ⌘K', author: 'Nav Pattern', badge: '예정', category: 'navigation', accent: '#38bdf8', bg: '#111318', fg: '#f8fafc', headline: '⌘K Search', kicker: 'Command Menu' },
    { id: 'v-rail', title: 'Collapsible App Rail', author: 'Nav Pattern', badge: '예정', category: 'navigation', accent: '#6366f1', bg: '#f8fafc', fg: '#0f172a', headline: 'Side Rail', kicker: 'Workspace Nav' },
    { id: 'v-topbar', title: 'Adaptive Top Bar', author: 'Nav Pattern', badge: '예정', category: 'navigation', accent: '#10b981', bg: '#141416', fg: '#fafafa', headline: '50px Bar', kicker: 'Sticky Header' },
    { id: 'v-tabs', title: 'Segmented Pill Tabs', author: 'Nav Pattern', badge: '예정', category: 'navigation', accent: '#f59e0b', bg: '#fafaf9', fg: '#18181b', headline: 'Pill Tabs', kicker: 'View Switcher' },
  ],
  forms: [
    { id: 'v-onboard', title: 'Step Onboarding Flow', author: 'Form Pattern', badge: '예정', category: 'forms', accent: '#2563eb', bg: '#f8fafc', fg: '#0f172a', headline: 'Step 01/03', kicker: 'Onboarding' },
    { id: 'v-signin', title: 'Split Sign-In Card', author: 'Form Pattern', badge: '예정', category: 'forms', accent: '#a78bfa', bg: '#121216', fg: '#fafafa', headline: 'Sign In', kicker: 'Passkey · OAuth' },
    { id: 'v-inline', title: 'Inline Validation Kit', author: 'Form Pattern', badge: '예정', category: 'forms', accent: '#10b981', bg: '#ffffff', fg: '#111111', headline: 'Valid ✓', kicker: 'Form States' },
    { id: 'v-wizard', title: 'Checkout Multi-Step', author: 'Form Pattern', badge: '예정', category: 'forms', accent: '#f97316', bg: '#18181b', fg: '#fafafa', headline: 'Checkout', kicker: 'Multi-step' },
  ],
  feedback: [
    { id: 'v-toast', title: 'Stacked Toast System', author: 'Motion Pattern', badge: '예정', category: 'feedback', accent: '#0099ff', bg: '#111113', fg: '#ffffff', headline: 'Copied ✓', kicker: 'Toast & Snackbar' },
    { id: 'v-empty', title: 'Actionable Empty State', author: 'UX Pattern', badge: '예정', category: 'feedback', accent: '#64748b', bg: '#f5f5f4', fg: '#1c1917', headline: 'Start Here', kicker: 'Empty State' },
    { id: 'v-sheet', title: 'Spring Bottom Sheet', author: 'Motion Pattern', badge: '예정', category: 'feedback', accent: '#ec4899', bg: '#17131a', fg: '#fdf2f8', headline: 'Sheet UI', kicker: 'Modal & Drawer' },
    { id: 'v-morph', title: 'Shared Element Morph', author: 'Motion Pattern', badge: '예정', category: 'feedback', accent: '#2dd4bf', bg: '#0b1416', fg: '#f0fdfa', headline: 'Magic Move', kicker: 'View Transition' },
  ],
};

export function findCategoryGroup(categoryId: string): CategoryGroup | null {
  if (categoryId === 'all') return null;
  for (const group of CATALOG_CATEGORIES) {
    if (group.id === categoryId) return group;
    if (group.children.some((child) => child.id === categoryId)) return group;
  }
  return null;
}

export function findCategoryLabel(categoryId: string): string {
  for (const group of CATALOG_CATEGORIES) {
    if (group.id === categoryId) return group.label;
    const child = group.children.find((c) => c.id === categoryId);
    if (child) return `${group.label} · ${child.label}`;
  }
  return categoryId;
}

export function getVirtualTemplatesForCategory(categoryId: string, searchQuery: string): VirtualTemplate[] {
  const group = findCategoryGroup(categoryId);
  if (!group) return [];
  const list = VIRTUAL_TEMPLATES_BY_GROUP[group.id] ?? [];
  const q = searchQuery.trim().toLowerCase();
  if (!q) return list;
  return list.filter((item) =>
    `${item.title} ${item.author} ${item.headline} ${item.kicker} ${group.label}`.toLowerCase().includes(q)
  );
}
