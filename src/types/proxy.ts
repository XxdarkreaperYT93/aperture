export type ProxyMode = 'full' | 'reader';

export type SearchEngineId = 'duckduckgo' | 'wikipedia' | 'bing';

export type AppView = 'browser' | 'directory' | 'inspector' | 'settings';

export interface ProxyTab {
  id: string;
  title: string;
  url: string;
  frameUrl: string;
  frameNonce: number;
  inputUrl: string;
  history: string[];
  historyIndex: number;
  isLoading: boolean;
  mode: ProxyMode;
  blockScripts: boolean;
  lastStatus?: number;
  lastLatencyMs?: number;
  error?: string | null;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  category: string;
  description: string;
  isCustom?: boolean;
}

export interface HistoryEntry {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
}

export interface CloakPreset {
  id: string;
  label: string;
  pageTitle: string;
  iconSvg: string;
}

export interface RedirectHop {
  url: string;
  status: number;
}

export interface HeaderEntry {
  name: string;
  value: string;
  stripped: boolean;
}

export interface InspectResult {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  statusText: string;
  contentType: string;
  latencyMs: number;
  sizeBytes: number;
  redirectChain: RedirectHop[];
  strippedHeaders: string[];
  responseHeaders: HeaderEntry[];
}
