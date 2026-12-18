import {useCallback, useEffect, useState} from 'react';
import {BrowserWorkspace} from './components/BrowserWorkspace';
import {DirectoryView} from './components/DirectoryView';
import {InspectorView} from './components/InspectorView';
import {SettingsView} from './components/SettingsView';
import {TopBar} from './components/TopBar';
import {CLOAK_PRESETS, DEFAULT_BOOKMARKS, normalizeInputToUrl} from './data/presets';
import type {
  AppView,
  BookmarkItem,
  HistoryEntry,
  ProxyMode,
  ProxyTab,
  SearchEngineId,
} from './types/proxy';

const STORAGE_KEYS = {
  theme: 'aperture_theme',
  cloakId: 'aperture_cloak_id',
  searchEngine: 'aperture_search_engine',
  defaultMode: 'aperture_default_mode',
  defaultBlockScripts: 'aperture_default_block_scripts',
  bookmarks: 'aperture_bookmarks',
  history: 'aperture_history',
};

function createEmptyTab(mode: ProxyMode, blockScripts: boolean): ProxyTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New Tab',
    url: '',
    frameUrl: '',
    frameNonce: 0,
    inputUrl: '',
    history: [],
    historyIndex: -1,
    isLoading: false,
    mode,
    blockScripts,
  };
}

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('browser');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [cloakId, setCloakId] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.cloakId) || 'none',
  );
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.searchEngine);
    return saved === 'wikipedia' || saved === 'bing' ? saved : 'duckduckgo';
  });
  const [defaultMode, setDefaultMode] = useState<ProxyMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.defaultMode);
    return saved === 'reader' ? 'reader' : 'full';
  });
  const [defaultBlockScripts, setDefaultBlockScripts] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.defaultBlockScripts) === 'true',
  );

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readStorageJson<BookmarkItem[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS),
  );
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    readStorageJson<HistoryEntry[]>(STORAGE_KEYS.history, []),
  );

  const [tabs, setTabs] = useState<ProxyTab[]>(() => [
    createEmptyTab(defaultMode, defaultBlockScripts),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id || '');
  const [inspectTargetUrl, setInspectTargetUrl] = useState<string>('');

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }, [theme]);

  // Sync Tab Cloak title & favicon
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.cloakId, cloakId);
    const preset = CLOAK_PRESETS.find((c) => c.id === cloakId) || CLOAK_PRESETS[0];
    document.title = preset.pageTitle;

    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = `data:image/svg+xml,${encodeURIComponent(preset.iconSvg)}`;
  }, [cloakId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.searchEngine, searchEngine);
  }, [searchEngine]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.defaultMode, defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.defaultBlockScripts, String(defaultBlockScripts));
  }, [defaultBlockScripts]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks));
  }, [bookmarks]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
  }, [history]);

  const recordHistory = useCallback((url: string, title: string) => {
    if (!url) return;
    setHistory((prev) => {
      if (prev[0]?.url === url && prev[0]?.title === title) return prev;
      const filtered = prev.filter((item) => item.url !== url);
      return [
        {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url,
          title: title || url,
          visitedAt: Date.now(),
        },
        ...filtered,
      ].slice(0, 40);
    });
  }, []);

  const handleNewTab = useCallback(() => {
    const next = createEmptyTab(defaultMode, defaultBlockScripts);
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
    setActiveView('browser');
  }, [defaultMode, defaultBlockScripts]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === tabId);
        const remaining = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId && remaining.length > 0) {
          const nextIdx = Math.max(0, idx - 1);
          setActiveTabId(remaining[nextIdx].id);
        }
        return remaining;
      });
    },
    [activeTabId],
  );

  const handleNavigateTab = useCallback(
    (tabId: string, rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === tabId
              ? {
                  ...tab,
                  title: 'New Tab',
                  url: '',
                  frameUrl: '',
                  inputUrl: '',
                  isLoading: false,
                }
              : tab,
          ),
        );
        return;
      }

      const resolvedUrl = normalizeInputToUrl(trimmed, searchEngine);
      let label = resolvedUrl;
      try {
        label = new URL(resolvedUrl).hostname;
      } catch {
        // fallback
      }

      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== tabId) return tab;
          const slicedHistory = tab.history.slice(0, tab.historyIndex + 1);
          const nextHistory =
            slicedHistory[slicedHistory.length - 1] === resolvedUrl
              ? slicedHistory
              : [...slicedHistory, resolvedUrl];
          return {
            ...tab,
            title: label,
            url: resolvedUrl,
            frameUrl: resolvedUrl,
            frameNonce: tab.frameNonce + 1,
            inputUrl: resolvedUrl,
            history: nextHistory,
            historyIndex: nextHistory.length - 1,
            isLoading: true,
          };
        }),
      );
      recordHistory(resolvedUrl, label);
    },
    [searchEngine, recordHistory],
  );

  const handleGoBack = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId || tab.historyIndex <= 0) return tab;
        const nextIndex = tab.historyIndex - 1;
        const target = tab.history[nextIndex];
        return {
          ...tab,
          url: target,
          frameUrl: target,
          frameNonce: tab.frameNonce + 1,
          inputUrl: target,
          historyIndex: nextIndex,
          isLoading: true,
        };
      }),
    );
  }, []);

  const handleGoForward = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId || tab.historyIndex >= tab.history.length - 1) return tab;
        const nextIndex = tab.historyIndex + 1;
        const target = tab.history[nextIndex];
        return {
          ...tab,
          url: target,
          frameUrl: target,
          frameNonce: tab.frameNonce + 1,
          inputUrl: target,
          historyIndex: nextIndex,
          isLoading: true,
        };
      }),
    );
  }, []);

  const handleReload = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              frameUrl: tab.url,
              frameNonce: tab.frameNonce + 1,
              isLoading: Boolean(tab.url),
            }
          : tab,
      ),
    );
  }, []);

  const handleUpdateTabInput = useCallback((tabId: string, value: string) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? {...t, inputUrl: value} : t)));
  }, []);

  const handleChangeTabMode = useCallback((tabId: string, mode: ProxyMode) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              mode,
              frameUrl: t.url,
              frameNonce: t.frameNonce + 1,
              isLoading: Boolean(t.url),
            }
          : t,
      ),
    );
  }, []);

  const handleToggleTabScripts = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              blockScripts: !t.blockScripts,
              frameUrl: t.url,
              frameNonce: t.frameNonce + 1,
              isLoading: Boolean(t.url),
            }
          : t,
      ),
    );
  }, []);

  const handleProxyFrameNavigating = useCallback((tabId: string, nextUrl: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        return {
          ...t,
          url: nextUrl,
          inputUrl: nextUrl,
          isLoading: true,
        };
      }),
    );
  }, []);

  const handleProxyFrameLoaded = useCallback(
    (tabId: string, finalUrl: string, title: string) => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const cleanTitle = title || t.title;
          let nextHistory = t.history;
          let nextIndex = t.historyIndex;
          if (finalUrl && t.history[t.historyIndex] !== finalUrl) {
            const sliced = t.history.slice(0, t.historyIndex + 1);
            nextHistory = [...sliced, finalUrl];
            nextIndex = nextHistory.length - 1;
          }
          return {
            ...t,
            url: finalUrl || t.url,
            inputUrl: finalUrl || t.inputUrl,
            title: cleanTitle,
            history: nextHistory,
            historyIndex: nextIndex,
            isLoading: false,
          };
        }),
      );
      if (finalUrl) {
        recordHistory(finalUrl, title);
      }
    },
    [recordHistory],
  );

  const handleOpenFromDirectory = useCallback(
    (url: string, openInNewTab?: boolean) => {
      if (openInNewTab) {
        const resolvedUrl = normalizeInputToUrl(url, searchEngine);
        let label = resolvedUrl;
        try {
          label = new URL(resolvedUrl).hostname;
        } catch {
          // fallback
        }
        const next: ProxyTab = {
          ...createEmptyTab(defaultMode, defaultBlockScripts),
          title: label,
          url: resolvedUrl,
          frameUrl: resolvedUrl,
          frameNonce: 1,
          inputUrl: resolvedUrl,
          history: [resolvedUrl],
          historyIndex: 0,
          isLoading: true,
        };
        setTabs((prev) => [...prev, next]);
        setActiveTabId(next.id);
        setActiveView('browser');
        recordHistory(resolvedUrl, label);
      } else {
        setActiveView('browser');
        handleNavigateTab(activeTabId, url);
      }
    },
    [activeTabId, defaultBlockScripts, defaultMode, handleNavigateTab, recordHistory, searchEngine],
  );

  const handleToggleBookmark = useCallback((url: string, title: string) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.url === url);
      if (exists) {
        return prev.filter((b) => b.url !== url);
      }
      let host = url;
      try {
        host = new URL(url).hostname;
      } catch {
        // fallback
      }
      return [
        {
          id: `bm-custom-${Date.now()}`,
          title: title || host,
          url,
          category: 'Custom',
          description: `Bookmarked page on ${host}`,
          isCustom: true,
        },
        ...prev,
      ];
    });
  }, []);

  const handleAddBookmark = useCallback((item: Omit<BookmarkItem, 'id' | 'isCustom'>) => {
    setBookmarks((prev) => [
      {
        ...item,
        id: `bm-custom-${Date.now()}`,
        isCustom: true,
      },
      ...prev,
    ]);
  }, []);

  const handleRemoveBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const handleInspectUrl = useCallback((url: string) => {
    setInspectTargetUrl(url);
    setActiveView('inspector');
  }, []);

  const handlePanicReset = useCallback(() => {
    const fresh = createEmptyTab(defaultMode, defaultBlockScripts);
    setTabs([fresh]);
    setActiveTabId(fresh.id);
    setHistory([]);
    setCloakId('docs');
    setActiveView('browser');
  }, [defaultBlockScripts, defaultMode]);

  // Global Alt + P panic reset shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePanicReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePanicReset]);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <TopBar
        activeView={activeView}
        onNavigateView={setActiveView}
        onNewTab={handleNewTab}
      />

      {activeView === 'browser' && (
        <BrowserWorkspace
          tabs={tabs}
          activeTabId={activeTabId}
          searchEngine={searchEngine}
          bookmarks={bookmarks}
          onSelectTab={setActiveTabId}
          onCloseTab={handleCloseTab}
          onNewTab={handleNewTab}
          onNavigateTab={handleNavigateTab}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
          onReload={handleReload}
          onUpdateTabInput={handleUpdateTabInput}
          onChangeTabMode={handleChangeTabMode}
          onToggleTabScripts={handleToggleTabScripts}
          onSelectSearchEngine={setSearchEngine}
          onToggleBookmark={handleToggleBookmark}
          onInspectUrl={handleInspectUrl}
          onProxyFrameLoaded={handleProxyFrameLoaded}
          onProxyFrameNavigating={handleProxyFrameNavigating}
        />
      )}

      {activeView === 'directory' && (
        <DirectoryView
          bookmarks={bookmarks}
          history={history}
          onOpenUrl={handleOpenFromDirectory}
          onAddBookmark={handleAddBookmark}
          onRemoveBookmark={handleRemoveBookmark}
          onClearHistory={() => setHistory([])}
        />
      )}

      {activeView === 'inspector' && (
        <InspectorView
          initialUrl={inspectTargetUrl || activeTab?.url || ''}
          searchEngine={searchEngine}
          onOpenInBrowser={(url) => handleOpenFromDirectory(url, false)}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          theme={theme}
          onToggleTheme={setTheme}
          cloakId={cloakId}
          onSelectCloak={setCloakId}
          searchEngine={searchEngine}
          onSelectSearchEngine={setSearchEngine}
          defaultMode={defaultMode}
          onSelectDefaultMode={setDefaultMode}
          defaultBlockScripts={defaultBlockScripts}
          onToggleDefaultBlockScripts={setDefaultBlockScripts}
          onPanicReset={handlePanicReset}
        />
      )}
    </div>
  );
}
