import type {BookmarkItem, CloakPreset, SearchEngineId} from '../types/proxy';

export const SEARCH_ENGINES: Record<
  SearchEngineId,
  {label: string; description: string; buildUrl: (query: string) => string}
> = {
  duckduckgo: {
    label: 'DuckDuckGo Lite',
    description: 'Fast, lightweight HTML search without heavy client scripts.',
    buildUrl: (query: string) => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
  },
  wikipedia: {
    label: 'Wikipedia',
    description: 'Direct encyclopedia search for reference and research.',
    buildUrl: (query: string) =>
      `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(query)}`,
  },
  bing: {
    label: 'Bing Web',
    description: 'Broad web index for general queries and news.',
    buildUrl: (query: string) => `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
  },
};

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-ddg',
    title: 'DuckDuckGo HTML',
    url: 'https://html.duckduckgo.com/html/',
    category: 'Search',
    description: 'Zero-tracking lightweight web search built for proxied browsing.',
  },
  {
    id: 'bm-wiki',
    title: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    category: 'Reference',
    description: 'Free collaborative encyclopedia across millions of topics.',
  },
  {
    id: 'bm-hn',
    title: 'Hacker News',
    url: 'https://news.ycombinator.com/',
    category: 'Technology',
    description: 'Minimalist technology, engineering, and startup discussions.',
  },
  {
    id: 'bm-npr',
    title: 'NPR Text Edition',
    url: 'https://text.npr.org/',
    category: 'News',
    description: 'Clean text-only news reporting that loads in milliseconds.',
  },
  {
    id: 'bm-mdn',
    title: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/',
    category: 'Documentation',
    description: 'Web standards, JavaScript, CSS, and HTML documentation.',
  },
  {
    id: 'bm-archive',
    title: 'Internet Archive',
    url: 'https://archive.org/',
    category: 'Archive',
    description: 'Digital library of books, papers, software, and snapshots.',
  },
  {
    id: 'bm-lite-cnn',
    title: 'CNN Lite',
    url: 'https://lite.cnn.com/',
    category: 'News',
    description: 'Stripped-down headlines and breaking stories without scripts.',
  },
  {
    id: 'bm-wiktionary',
    title: 'Wiktionary',
    url: 'https://en.wiktionary.org/wiki/Wiktionary:Main_Page',
    category: 'Reference',
    description: 'Multilingual dictionary, etymology, and usage guide.',
  },
];

export const CLOAK_PRESETS: CloakPreset[] = [
  {
    id: 'none',
    label: 'Aperture Default',
    pageTitle: 'Aperture Web Proxy',
    iconSvg:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/></svg>',
  },
  {
    id: 'docs',
    label: 'Google Docs',
    pageTitle: 'Untitled document - Google Docs',
    iconSvg:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#2563eb"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 8h8M8 12h8M8 16h5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/></svg>',
  },
  {
    id: 'wikipedia',
    label: 'Wikipedia Research',
    pageTitle: 'Internet routing - Wikipedia',
    iconSvg:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#0f172a"><rect width="24" height="24" rx="4" fill="#f8fafc"/><text x="12" y="17" text-anchor="middle" font-family="serif" font-size="16" font-weight="bold" fill="#0f172a">W</text></svg>',
  },
  {
    id: 'desmos',
    label: 'Desmos Calculator',
    pageTitle: 'Desmos | Graphing Calculator',
    iconSvg:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#16a34a"><rect width="24" height="24" rx="4"/><path d="M4 17c4-8 8-8 16-10" stroke="#ffffff" stroke-width="2" fill="none"/></svg>',
  },
  {
    id: 'khan',
    label: 'Khan Academy',
    pageTitle: 'Dashboard | Khan Academy',
    iconSvg:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#15803d"><circle cx="12" cy="12" r="10"/><path d="M8 13l4-5 4 5-4 4z" fill="#ffffff"/></svg>',
  },
];

export function normalizeInputToUrl(rawInput: string, engine: SearchEngineId): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // Looks like a domain or host:port (no spaces, contains a dot and valid TLD-like suffix)
  const looksLikeDomain =
    !trimmed.includes(' ') &&
    /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?(\/.*)?$/.test(trimmed);

  if (looksLikeDomain) {
    return `https://${trimmed}`;
  }

  return SEARCH_ENGINES[engine].buildUrl(trimmed);
}

export function buildProxyFrameUrl(
  targetUrl: string,
  mode: 'full' | 'reader',
  blockScripts: boolean,
): string {
  const params = new URLSearchParams();
  params.set('url', targetUrl);
  if (mode === 'reader') {
    params.set('mode', 'reader');
  }
  if (blockScripts) {
    params.set('blockScripts', '1');
  }
  return `/api/proxy?${params.toString()}`;
}
