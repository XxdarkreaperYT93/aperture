import {ExternalLink, Plus, Search, Trash2} from 'lucide-react';
import {useMemo, useState, type FormEvent} from 'react';
import type {BookmarkItem, HistoryEntry} from '../types/proxy';

interface DirectoryViewProps {
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  onOpenUrl: (url: string, openInNewTab?: boolean) => void;
  onAddBookmark: (item: Omit<BookmarkItem, 'id' | 'isCustom'>) => void;
  onRemoveBookmark: (id: string) => void;
  onClearHistory: () => void;
}

export function DirectoryView({
  bookmarks,
  history,
  onOpenUrl,
  onAddBookmark,
  onRemoveBookmark,
  onClearHistory,
}: DirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newCategory, setNewCategory] = useState('Custom');
  const [formError, setFormError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    bookmarks.forEach((b) => set.add(b.category));
    return Array.from(set);
  }, [bookmarks]);

  const filteredBookmarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookmarks.filter((b) => {
      const catMatch = selectedCategory === 'All' || b.category === selectedCategory;
      const textMatch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [bookmarks, searchQuery, selectedCategory]);

  const handleCreateBookmark = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedUrl = newUrl.trim();
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle || !trimmedUrl) {
      setFormError('Enter both a site title and a web address.');
      return;
    }

    const normalized = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setFormError('Only HTTP and HTTPS web addresses are allowed.');
        return;
      }
      onAddBookmark({
        title: trimmedTitle,
        url: parsed.toString(),
        category: newCategory.trim() || 'Custom',
        description: `Saved site on ${parsed.hostname}`,
      });
      setNewTitle('');
      setNewUrl('');
      setFormError(null);
    } catch {
      setFormError('Enter a valid URL such as https://example.org.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Site Directory & History
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Launch proxy-friendly reference sites, save custom mirrors locally, or revisit recent pages.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter bookmarks..."
            aria-label="Filter bookmarks"
            className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-red-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-red-500"
          />
        </div>
      </div>

      {/* Category segmented filter */}
      <div className="mt-6 flex flex-wrap items-center gap-1.5">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-red-600 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Bookmarks Grid */}
      {filteredBookmarks.length === 0 ? (
        <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm font-medium text-zinc-950 dark:text-white">
            No bookmarks match your filter.
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Clear your search query or add a new site below.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBookmarks.map((bm) => {
            let hostname = bm.url;
            try {
              hostname = new URL(bm.url).hostname;
            } catch {
              // keep raw
            }
            return (
              <div
                key={bm.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-red-500"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                      {bm.title}
                    </h2>
                    {bm.isCustom && (
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(bm.id)}
                        aria-label={`Remove ${bm.title}`}
                        className="rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-red-500 cursor-pointer dark:hover:bg-zinc-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{bm.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono truncate">{hostname}</span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {bm.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => onOpenUrl(bm.url, false)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-500 whitespace-nowrap cursor-pointer dark:text-red-400 dark:hover:text-red-300"
                  >
                    <span>Open in Tab</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenUrl(bm.url, true)}
                    className="text-xs font-medium text-zinc-500 hover:text-zinc-950 whitespace-nowrap cursor-pointer dark:text-zinc-400 dark:hover:text-zinc-200"
                  >
                    New Tab
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Bookmark + Recent History Two-Column Split */}
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Save Custom Mirror
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Stored strictly in your browser on this device.
          </p>
          <form onSubmit={handleCreateBookmark} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Project Gutenberg"
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-red-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Target URL
              </label>
              <input
                type="text"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://www.gutenberg.org"
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs text-zinc-950 focus:border-red-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Category
              </label>
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Custom"
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-red-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-red-500"
              />
            </div>
            {formError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>
            )}
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Bookmark</span>
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                Recent Session History
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Pages opened through the proxy in this browser.
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap cursor-pointer dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Clear History
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                No proxied pages visited yet.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
              {history.slice(0, 10).map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenUrl(entry.url, false)}
                      className="block truncate text-left text-sm font-medium text-zinc-950 hover:text-red-600 cursor-pointer dark:text-zinc-100 dark:hover:text-red-400"
                    >
                      {entry.title || entry.url}
                    </button>
                    <p className="mt-0.5 truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {entry.url}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-zinc-400 whitespace-nowrap shrink-0">
                    {new Date(entry.visitedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
