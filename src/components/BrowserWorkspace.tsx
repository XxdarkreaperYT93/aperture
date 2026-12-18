import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Globe,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {buildProxyFrameUrl, DEFAULT_BOOKMARKS, SEARCH_ENGINES} from '../data/presets';
import type {BookmarkItem, ProxyMode, ProxyTab, SearchEngineId} from '../types/proxy';

interface BrowserWorkspaceProps {
  tabs: ProxyTab[];
  activeTabId: string;
  searchEngine: SearchEngineId;
  bookmarks: BookmarkItem[];
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: () => void;
  onNavigateTab: (tabId: string, rawInput: string) => void;
  onGoBack: (tabId: string) => void;
  onGoForward: (tabId: string) => void;
  onReload: (tabId: string) => void;
  onUpdateTabInput: (tabId: string, value: string) => void;
  onChangeTabMode: (tabId: string, mode: ProxyMode) => void;
  onToggleTabScripts: (tabId: string) => void;
  onSelectSearchEngine: (engine: SearchEngineId) => void;
  onToggleBookmark: (url: string, title: string) => void;
  onInspectUrl: (url: string) => void;
  onProxyFrameLoaded: (tabId: string, finalUrl: string, title: string) => void;
  onProxyFrameNavigating: (tabId: string, nextUrl: string) => void;
}

export function BrowserWorkspace({
  tabs,
  activeTabId,
  searchEngine,
  bookmarks,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onNavigateTab,
  onGoBack,
  onGoForward,
  onReload,
  onUpdateTabInput,
  onChangeTabMode,
  onToggleTabScripts,
  onSelectSearchEngine,
  onToggleBookmark,
  onInspectUrl,
  onProxyFrameLoaded,
  onProxyFrameNavigating,
}: BrowserWorkspaceProps) {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [heroQuery, setHeroQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const canGoBack = activeTab ? activeTab.historyIndex > 0 : false;
  const canGoForward = activeTab ? activeTab.historyIndex < activeTab.history.length - 1 : false;

  const isBookmarked = Boolean(
    activeTab?.url && bookmarks.some((b) => b.url === activeTab.url),
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || !activeTab) return;

      if (data.type === 'aperture:loaded' && typeof data.url === 'string') {
        onProxyFrameLoaded(
          activeTab.id,
          data.url,
          typeof data.title === 'string' && data.title.trim() ? data.title.trim() : data.url,
        );
      } else if (data.type === 'aperture:navigating' && typeof data.url === 'string') {
        onProxyFrameNavigating(activeTab.id, data.url);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeTab, onProxyFrameLoaded, onProxyFrameNavigating]);

  const handleOmniboxSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    onNavigateTab(activeTab.id, activeTab.inputUrl);
  };

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeTab || !heroQuery.trim()) return;
    onNavigateTab(activeTab.id, heroQuery);
    setHeroQuery('');
  };

  const handleReloadClick = () => {
    if (!activeTab) return;
    onReload(activeTab.id);
  };

  if (!activeTab) return null;

  const proxySrc = activeTab.frameUrl
    ? `${buildProxyFrameUrl(activeTab.frameUrl, activeTab.mode, activeTab.blockScripts)}&_n=${activeTab.frameNonce}`
    : '';

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-zinc-950'
          : 'flex min-h-[calc(100vh-3.5rem)] flex-col bg-zinc-50 dark:bg-zinc-950'
      }
    >
      {/* Tab Strip */}
      <div className="border-b border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-3 pt-2 sm:px-6">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                className={`group flex h-9 max-w-[220px] min-w-[130px] items-center justify-between gap-2 rounded-t-lg border-x border-t px-3 text-xs transition-colors ${
                  isActive
                    ? 'border-zinc-200 bg-white font-semibold text-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white'
                    : 'border-transparent bg-transparent text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <Globe
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isActive ? 'text-red-600 dark:text-red-500' : 'text-zinc-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{tab.title || 'New Tab'}</span>
                </button>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    aria-label={`Close ${tab.title || 'tab'}`}
                    className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-900 cursor-pointer dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onNewTab}
            aria-label="Open new proxy tab"
            className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-950 cursor-pointer dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Omnibox & Controls Bar */}
      <div className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-2.5 px-3 py-2.5 sm:px-6">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={() => onGoBack(activeTab.id)}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={() => onGoForward(activeTab.id)}
              aria-label="Forward"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!activeTab.url}
              onClick={handleReloadClick}
              aria-label="Reload page"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <RotateCw className={`h-4 w-4 ${activeTab.isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <form onSubmit={handleOmniboxSubmit} className="flex min-w-[220px] flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Shield
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600 dark:text-red-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={activeTab.inputUrl}
                onChange={(e) => onUpdateTabInput(activeTab.id, e.target.value)}
                placeholder="Enter a URL (https://...) or search query"
                aria-label="Proxy address bar"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-9 pr-3 font-mono text-xs text-zinc-900 placeholder:font-sans placeholder:text-zinc-400 focus:border-red-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-red-500 dark:focus:bg-zinc-950"
              />
            </div>
            <button
              type="submit"
              className="h-9 rounded-lg bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer dark:bg-red-600 dark:text-white dark:hover:bg-red-500"
            >
              Go
            </button>
          </form>

          {/* Segmented Mode & Utility Controls */}
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => onChangeTabMode(activeTab.id, 'full')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab.mode === 'full'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => onChangeTabMode(activeTab.id, 'reader')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab.mode === 'reader'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400'
                }`}
              >
                Reader
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleTabScripts(activeTab.id)}
              title="Toggle upstream JavaScript execution"
              className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab.blockScripts || activeTab.mode === 'reader'
                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900'
              }`}
            >
              {activeTab.blockScripts || activeTab.mode === 'reader' ? 'Scripts Off' : 'Scripts On'}
            </button>

            {activeTab.url && (
              <>
                <button
                  type="button"
                  onClick={() => onToggleBookmark(activeTab.url, activeTab.title)}
                  aria-label={isBookmarked ? 'Remove bookmark' : 'Save bookmark'}
                  title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    isBookmarked
                      ? 'border-red-300 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950/60 dark:text-red-400'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900'
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onInspectUrl(activeTab.url)}
                  aria-label="Inspect headers"
                  title="Inspect response headers"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 cursor-pointer dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen viewport'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen viewport'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 cursor-pointer dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Loading indicator */}
        {activeTab.isLoading && (
          <div className="h-0.5 w-full overflow-hidden bg-zinc-200 dark:bg-zinc-900">
            <div className="h-full w-1/2 animate-pulse bg-red-600" />
          </div>
        )}
      </div>

      {/* Main Content Area: Either New Tab Home or Active Proxied Viewport */}
      {!activeTab.url ? (
        <main className="relative flex-1 overflow-hidden">
          {/* Subtle atmospheric crimson spotlight matching Bull-33 stealth dark aesthetic */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(220,38,38,0.14),transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(220,38,38,0.18),transparent_65%)]"
          />

          <div className="relative mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14">
            <div className="mx-auto max-w-3xl text-center">
              {/* Minimalist Geometric Bull Crest Emblem */}
              <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                <svg
                  viewBox="0 0 32 32"
                  className="h-6 w-6 text-red-600 dark:text-red-500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 7c0 4.5 3.2 7.2 6 8l-2 10h14l-2-10c2.8-.8 6-3.5 6-8" />
                  <path d="M11 15l5 3 5-3" />
                  <path d="M13 21h6" />
                </svg>
              </div>

              <h1
                className="font-display font-extrabold tracking-tight text-zinc-950 dark:text-white"
                style={{
                  fontSize: 'clamp(2.125rem, 4vw, 3.25rem)',
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                Unblocked access through a stealth crimson relay
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                Enter any destination URL or search phrase. Aperture routes requests server-side, rewrites page assets cleanly, and strips frame blocks.
              </p>

              {/* Primary Search / URL Form */}
              <form onSubmit={handleHeroSubmit} className="mt-8">
                <div className="flex flex-col gap-2.5 rounded-xl border border-zinc-200 bg-white p-2 shadow-xs focus-within:border-red-600 sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-red-500">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={heroQuery}
                      onChange={(e) => setHeroQuery(e.target.value)}
                      placeholder="Type a website (e.g. wikipedia.org) or search the web..."
                      aria-label="Enter website URL or search query"
                      className="h-11 w-full rounded-lg bg-transparent pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-11 rounded-lg bg-red-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Page
                  </button>
                </div>

                {/* Search Engine Selector */}
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Search relay:</span>
                  {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((engineId) => {
                    const active = searchEngine === engineId;
                    return (
                      <button
                        key={engineId}
                        type="button"
                        onClick={() => onSelectSearchEngine(engineId)}
                        className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-red-600 text-white'
                            : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                        }`}
                      >
                        {SEARCH_ENGINES[engineId].label}
                      </button>
                    );
                  })}
                </div>
              </form>
            </div>

            {/* Quick Access Grid */}
            <section className="mt-12">
              <div className="flex items-baseline justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                  Quick Access Mirrors
                </h2>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Fast-loading destinations
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {(bookmarks.length > 0 ? bookmarks : DEFAULT_BOOKMARKS).slice(0, 8).map((item) => {
                  let host = item.url;
                  try {
                    host = new URL(item.url).hostname;
                  } catch {
                    // fallback
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateTab(activeTab.id, item.url)}
                      className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-red-600 cursor-pointer dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-red-500"
                    >
                      <div>
                        <h3 className="font-display text-sm font-bold text-zinc-950 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-400">
                          {item.title}
                        </h3>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate font-mono">{host}</span>
                        </div>
                      </div>
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* How the Relay Works */}
            <section className="mt-12 border-t border-zinc-200 pt-8 dark:border-zinc-800">
              <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                    01. Server-Side URL Rewriting
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    Links, stylesheets, images, and search forms are rewritten on the server so every click stays routed through the relay.
                  </p>
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                    02. Tab Cloaking & Panic Wipe
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    Disguise the outer browser tab as Google Docs or Khan Academy, or press Alt + P to wipe tabs instantly.
                  </p>
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                    03. Script-Free Reader Mode
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    Switch any tab to Reader Mode or toggle Scripts Off to strip heavy overlays and load articles cleanly.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </main>
      ) : (
        <div className="flex flex-1 flex-col bg-white dark:bg-zinc-950">
          <iframe
            ref={iframeRef}
            key={`${activeTab.id}-${activeTab.mode}-${activeTab.blockScripts}-${activeTab.frameNonce}`}
            src={proxySrc}
            title={activeTab.title || 'Proxied Web Page'}
            sandbox="allow-forms allow-scripts allow-same-origin"
            referrerPolicy="no-referrer"
            onLoad={() => onProxyFrameLoaded(activeTab.id, activeTab.url, activeTab.title)}
            className="w-full flex-1 border-0 bg-white"
            style={{minHeight: isFullscreen ? 'calc(100vh - 9.5rem)' : 'calc(100vh - 11rem)'}}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-xs text-zinc-500 sm:px-6 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                {activeTab.mode === 'reader' ? 'Reader Mode' : 'Standard Proxy'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate font-mono">{activeTab.url}</span>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => onInspectUrl(activeTab.url)}
                className="font-medium text-zinc-700 hover:text-red-600 cursor-pointer dark:text-zinc-300 dark:hover:text-red-400"
              >
                Inspect Headers
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab(activeTab.id, '')}
                className="font-medium text-zinc-700 hover:text-red-600 cursor-pointer dark:text-zinc-300 dark:hover:text-red-400"
              >
                Close Page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
