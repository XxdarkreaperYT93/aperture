import {ArrowRight, RefreshCw} from 'lucide-react';
import {useEffect, useState, type FormEvent} from 'react';
import {normalizeInputToUrl} from '../data/presets';
import type {InspectResult, SearchEngineId} from '../types/proxy';

interface InspectorViewProps {
  initialUrl: string;
  searchEngine: SearchEngineId;
  onOpenInBrowser: (url: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function InspectorView({initialUrl, searchEngine, onOpenInBrowser}: InspectorViewProps) {
  const [urlInput, setUrlInput] = useState(initialUrl || 'https://en.wikipedia.org/wiki/Main_Page');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);

  const runInspect = async (rawTarget: string) => {
    const normalized = normalizeInputToUrl(rawTarget, searchEngine);
    if (!normalized) return;
    setUrlInput(normalized);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/inspect?url=${encodeURIComponent(normalized)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to inspect target URL.');
        setResult(null);
      } else {
        setResult(data as InspectResult);
      }
    } catch {
      setError('Network error while contacting proxy inspector.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialUrl) {
      setUrlInput(initialUrl);
      void runInspect(initialUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runInspect(urlInput);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6">
      <div className="border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Relay Header & Redirect Inspector
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Inspect live HTTP status, redirect hops, payload size, and which frame-blocking headers Aperture strips before rendering.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.org"
            aria-label="URL to inspect"
            className="h-11 flex-1 rounded-lg border border-zinc-200 bg-white px-3.5 font-mono text-sm text-zinc-950 focus:border-red-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-red-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-red-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Inspecting...' : 'Inspect URL'}</span>
          </button>
        </form>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && !result && (
        <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm font-medium text-zinc-950 dark:text-zinc-100">
            Enter a web address above to inspect its relay response.
          </p>
        </div>
      )}

      {result && (
        <div className="mt-6 space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">HTTP Status</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-zinc-950 dark:text-white">
                {result.status} {result.statusText}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Relay Latency</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-zinc-950 dark:text-white">
                {result.latencyMs} ms
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Payload Size</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-zinc-950 dark:text-white">
                {formatBytes(result.sizeBytes)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Headers Stripped</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-red-600 dark:text-red-400">
                {result.strippedHeaders.length}
              </p>
            </div>
          </div>

          {/* Final URL & Action */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-5 sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-900">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Resolved Target ({result.contentType})
              </p>
              <p className="mt-1 truncate font-mono text-xs text-zinc-950 dark:text-zinc-100">
                {result.finalUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenInBrowser(result.finalUrl)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open in Proxy</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Redirect Chain */}
          {result.redirectChain.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                Redirect Chain ({result.redirectChain.length} hops)
              </h2>
              <ol className="mt-3 space-y-2">
                {result.redirectChain.map((hop, idx) => (
                  <li key={`${hop.url}-${idx}`} className="flex items-center gap-3 font-mono text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      0{idx + 1}. [{hop.status}]
                    </span>
                    <span className="truncate text-zinc-800 dark:text-zinc-200">{hop.url}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Headers Table */}
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                Upstream Response Headers
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                    <th className="px-5 py-2.5 font-medium">Header</th>
                    <th className="px-5 py-2.5 font-medium">Value</th>
                    <th className="px-5 py-2.5 text-right font-medium">Proxy Handling</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {result.responseHeaders.map((h, i) => (
                    <tr key={`${h.name}-${i}`} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                      <td className="px-5 py-2.5 font-mono font-medium text-zinc-950 whitespace-nowrap dark:text-zinc-100">
                        {h.name}
                      </td>
                      <td className="max-w-md truncate px-5 py-2.5 font-mono text-zinc-600 dark:text-zinc-300">
                        {h.value}
                      </td>
                      <td
                        className={`px-5 py-2.5 text-right font-medium whitespace-nowrap ${
                          h.stripped
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {h.stripped ? 'Stripped for embedding' : 'Forwarded'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
