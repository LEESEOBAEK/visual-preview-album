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

/** Exact 10-column Framer Marketplace text category directory. */
export const CATALOG_CATEGORIES: CategoryGroup[] = [
  {
    id: 'portfolio',
    label: 'Portfolio',
    children: [
      { id: 'artists', label: 'Artists' },
      { id: 'designers', label: 'Designers' },
      { id: 'photography', label: 'Photography' },
      { id: 'resume', label: 'Resume' },
    ],
  },
  {
    id: 'software',
    label: 'Software',
    children: [
      { id: 'ai', label: 'AI' },
      { id: 'apps', label: 'Apps' },
      { id: 'fintech', label: 'Fintech' },
      { id: 'saas', label: 'SaaS' },
    ],
  },
  {
    id: 'agency',
    label: 'Agency',
    children: [
      { id: 'architecture', label: 'Architecture' },
      { id: 'design', label: 'Design' },
      { id: 'marketing', label: 'Marketing' },
      { id: 'web', label: 'Web' },
    ],
  },
  {
    id: 'ecommerce',
    label: 'Ecommerce',
    children: [
      { id: 'beauty', label: 'Beauty' },
      { id: 'digital', label: 'Digital' },
      { id: 'fashion', label: 'Fashion' },
      { id: 'furniture', label: 'Furniture' },
    ],
  },
  {
    id: 'services',
    label: 'Services',
    children: [
      { id: 'consulting', label: 'Consulting' },
      { id: 'education', label: 'Education' },
      { id: 'home', label: 'Home' },
      { id: 'legal', label: 'Legal' },
    ],
  },
  {
    id: 'health',
    label: 'Health',
    children: [
      { id: 'fitness', label: 'Fitness' },
      { id: 'medical', label: 'Medical' },
      { id: 'therapy', label: 'Therapy' },
      { id: 'wellness', label: 'Wellness' },
    ],
  },
  {
    id: 'publishing',
    label: 'Publishing',
    children: [
      { id: 'blogs', label: 'Blogs' },
      { id: 'entertainment', label: 'Entertainment' },
      { id: 'magazines', label: 'Magazines' },
      { id: 'news', label: 'News' },
    ],
  },
  {
    id: 'real-estate',
    label: 'Real Estate',
    children: [
      { id: 'agents', label: 'Agents' },
      { id: 'construction', label: 'Construction' },
      { id: 'listings', label: 'Listings' },
      { id: 'management', label: 'Management' },
    ],
  },
  {
    id: 'hospitality',
    label: 'Hospitality',
    children: [
      { id: 'food', label: 'Food' },
      { id: 'hotels', label: 'Hotels' },
      { id: 'restaurants', label: 'Restaurants' },
      { id: 'travel', label: 'Travel' },
    ],
  },
  {
    id: 'events',
    label: 'Events',
    children: [
      { id: 'conferences', label: 'Conferences' },
      { id: 'music', label: 'Music' },
      { id: 'sports', label: 'Sports' },
      { id: 'weddings', label: 'Weddings' },
    ],
  },
];

const VIRTUAL_TEMPLATES_BY_GROUP: Record<string, VirtualTemplate[]> = {
  portfolio: [
    { id: 'v-kai', title: 'Mono Folio', author: 'Studio K', badge: '가상', category: 'portfolio', accent: '#ffffff', bg: '#f5f5f3', fg: '#111111', headline: 'Kai Marlow', kicker: 'Selected Works 2026' },
    { id: 'v-frame', title: 'Lens Archive', author: 'Atelier N', badge: '가상', category: 'portfolio', accent: '#f97316', bg: '#161618', fg: '#fafafa', headline: 'FRAME 09', kicker: 'Photography Index' },
    { id: 'v-cv', title: 'Minimal Resume', author: 'Grid Press', badge: '가상', category: 'portfolio', accent: '#2563eb', bg: '#ffffff', fg: '#0f172a', headline: 'Curriculum', kicker: 'Design Engineer' },
  ],
  agency: [
    { id: 'v-aldena', title: 'Aldena Studio', author: 'Lunis Design', badge: '가상', category: 'agency', accent: '#ef4444', bg: '#261416', fg: '#fff5f5', headline: 'Aldena', kicker: 'Creative Direction' },
    { id: 'v-forma', title: 'Forma Architecture', author: 'Nordic Lab', badge: '가상', category: 'agency', accent: '#a3a3a3', bg: '#1c1b1a', fg: '#f5f4f0', headline: 'FORMA', kicker: 'Spatial Practice' },
  ],
  ecommerce: [
    { id: 'v-velour', title: 'Velour Skin', author: 'Maison V', badge: '가상', category: 'ecommerce', accent: '#d97757', bg: '#f6f1eb', fg: '#1f1a17', headline: 'VELOUR', kicker: 'Botanical Skincare' },
    { id: 'v-krono', title: 'Krono Objects', author: 'Objekt Co', badge: '가상', category: 'ecommerce', accent: '#eab308', bg: '#141416', fg: '#fafafa', headline: 'KRONO', kicker: 'Modular Furniture' },
    { id: 'v-silq', title: 'Silq Storefront', author: 'Mode Studio', badge: '가상', category: 'ecommerce', accent: '#09090b', bg: '#ecebe8', fg: '#111111', headline: 'SILQ 26', kicker: 'Autumn Collection' },
    { id: 'v-pack', title: 'Asset Market', author: 'Digital Foundry', badge: '가상', category: 'ecommerce', accent: '#38bdf8', bg: '#0c1220', fg: '#f0f9ff', headline: 'PACKS', kicker: 'Digital Goods' },
  ],
  services: [
    { id: 'v-consult', title: 'ConsultPro', author: 'Advisory Lab', badge: '가상', category: 'services', accent: '#0ea5e9', bg: '#131922', fg: '#f8fafc', headline: 'Advisory', kicker: 'Business Strategy' },
    { id: 'v-lex', title: 'Lexis Partners', author: 'Civic Press', badge: '가상', category: 'services', accent: '#b45309', bg: '#f8f6f2', fg: '#1c1917', headline: 'LEXIS', kicker: 'Corporate Counsel' },
    { id: 'v-edu', title: 'Cohort Academy', author: 'Learn Lab', badge: '가상', category: 'services', accent: '#6366f1', bg: '#eef2ff', fg: '#1e1b4b', headline: 'COHORT', kicker: 'Interactive Courses' },
  ],
  health: [
    { id: 'v-pulse', title: 'Pulse Clinic', author: 'Care UI', badge: '가상', category: 'health', accent: '#10b981', bg: '#ecfdf5', fg: '#064e3b', headline: 'PULSE', kicker: 'Preventive Care' },
    { id: 'v-solace', title: 'Solace Therapy', author: 'Calm Studio', badge: '가상', category: 'health', accent: '#65a30d', bg: '#f4f5f0', fg: '#1f2937', headline: 'Solace', kicker: 'Mindful Practice' },
    { id: 'v-kinetix', title: 'Kinetix Gym', author: 'Motion Fit', badge: '가상', category: 'health', accent: '#f43f5e', bg: '#121215', fg: '#fafafa', headline: 'KINETIX', kicker: 'Performance Club' },
    { id: 'v-aura', title: 'Aura Wellness', author: 'Stillness', badge: '가상', category: 'health', accent: '#a78bfa', bg: '#1b1824', fg: '#f5f3ff', headline: 'AURA', kicker: 'Daily Rituals' },
  ],
  publishing: [
    { id: 'v-margin', title: 'Margin Notes', author: 'NS Studio', badge: '가상', category: 'publishing', accent: '#111111', bg: '#fafaf9', fg: '#18181b', headline: 'Margin', kicker: 'Independent Essays' },
    { id: 'v-dispatch', title: 'Daily Dispatch', author: 'Press Room', badge: '가상', category: 'publishing', accent: '#dc2626', bg: '#ffffff', fg: '#09090b', headline: 'DISPATCH', kicker: 'Global Edition' },
    { id: 'v-issue', title: 'Issue 14 Mag', author: 'Type Guild', badge: '가상', category: 'publishing', accent: '#f59e0b', bg: '#18181b', fg: '#fafafa', headline: 'ISSUE 14', kicker: 'Culture & Craft' },
  ],
  'real-estate': [
    { id: 'v-haven', title: 'Haven Estates', author: 'Arch Living', badge: '가상', category: 'real-estate', accent: '#a16207', bg: '#f5f3ef', fg: '#1c1917', headline: 'HAVEN', kicker: 'Curated Residences' },
    { id: 'v-gridbuild', title: 'Structura Build', author: 'Civil Co', badge: '가상', category: 'real-estate', accent: '#f97316', bg: '#141517', fg: '#f8fafc', headline: 'STRUCTURA', kicker: 'Commercial Dev' },
    { id: 'v-keys', title: 'Listing Hub', author: 'PropTech', badge: '가상', category: 'real-estate', accent: '#0284c7', bg: '#f8fafc', fg: '#0f172a', headline: 'LISTINGS', kicker: 'Map & Floorplans' },
    { id: 'v-estate', title: 'Vareno Realty', author: 'Topmade', badge: '가상', category: 'real-estate', accent: '#d4d4d8', bg: '#18181b', fg: '#ffffff', headline: 'VARENO', kicker: 'Private Properties' },
  ],
  hospitality: [
    { id: 'v-bistro', title: 'Osteria Vela', author: 'Table Co', badge: '가상', category: 'hospitality', accent: '#b91c1c', bg: '#faf6f0', fg: '#291c15', headline: 'VELA', kicker: 'Seasonal Kitchen' },
    { id: 'v-ryokan', title: 'Kiri Hotel', author: 'Stay Studio', badge: '가상', category: 'hospitality', accent: '#a8a29e', bg: '#171614', fg: '#f5f5f4', headline: 'KIRI', kicker: 'Boutique Stay' },
    { id: 'v-roam', title: 'Roam Journal', author: 'Wayfarer', badge: '가상', category: 'hospitality', accent: '#0d9488', bg: '#f0fdfa', fg: '#134e4a', headline: 'ROAM', kicker: 'Curated Routes' },
    { id: 'v-cafe', title: 'Roast & Pour', author: 'Bean Lab', badge: '가상', category: 'hospitality', accent: '#92400e', bg: '#fef3c7', fg: '#451a03', headline: 'ROAST', kicker: 'Specialty Coffee' },
  ],
  events: [
    { id: 'v-summit', title: 'Design Summit 26', author: 'Conf Team', badge: '가상', category: 'events', accent: '#3b82f6', bg: '#0b1120', fg: '#f8fafc', headline: 'SUMMIT 26', kicker: 'Oct 14–16 · Seoul' },
    { id: 'v-sonic', title: 'Sonic Festival', author: 'Wave Live', badge: '가상', category: 'events', accent: '#ec4899', bg: '#1a0b16', fg: '#fdf2f8', headline: 'SONIC', kicker: '3-Day Lineup' },
    { id: 'v-run', title: 'City Marathon', author: 'Track Club', badge: '가상', category: 'events', accent: '#84cc16', bg: '#111827', fg: '#f9fafb', headline: '42.195K', kicker: 'Registration Open' },
    { id: 'v-vow', title: 'Atelier Vow', author: 'Paper & Ink', badge: '가상', category: 'events', accent: '#78716c', bg: '#faf8f5', fg: '#292524', headline: 'Claire & Jun', kicker: 'Autumn Invitation' },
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
