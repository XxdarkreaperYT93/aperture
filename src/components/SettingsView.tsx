import {Moon, ShieldAlert, Sun} from 'lucide-react';
import {CLOAK_PRESETS, SEARCH_ENGINES} from '../data/presets';
import type {ProxyMode, SearchEngineId} from '../types/proxy';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: (next: 'light' | 'dark') => void;
  cloakId: string;
  onSelectCloak: (id: string) => void;
  searchEngine: SearchEngineId;
  onSelectSearchEngine: (engine: SearchEngineId) => void;
  defaultMode: ProxyMode;
  onSelectDefaultMode: (mode: ProxyMode) => void;
  defaultBlockScripts: boolean;
  onToggleDefaultBlockScripts: (block: boolean) => void;
  onPanicReset: () => void;
}

export function SettingsView({
  theme,
  onToggleTheme,
  cloakId,
  onSelectCloak,
  searchEngine,
  onSelectSearchEngine,
  defaultMode,
  onSelectDefaultMode,
  defaultBlockScripts,
  onToggleDefaultBlockScripts,
  onPanicReset,
}: SettingsViewProps) {
  return (
    <div className="mx-auto w-full max-w-[1000px] px-4 py-8 sm:px-6">
      <div className="border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Privacy, Cloak & Relay Settings
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Configure how Aperture disguises your browser tab, handles client scripts, and routes search queries.
        </p>
      </div>

      <div className="mt-8 space-y-8">
        {/* Tab Cloaking */}
        <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Tab Cloak Preset
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Disguises the outer browser tab title and icon immediately. Stored locally in your browser.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CLOAK_PRESETS.map((preset) => {
              const active = cloakId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectCloak(preset.id)}
                  className={`flex items-center gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-red-600 bg-red-50/70 dark:border-red-500 dark:bg-red-950/35'
                      : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                    aria-hidden="true"
                  >
                    <img
                      src={`data:image/svg+xml,${encodeURIComponent(preset.iconSvg)}`}
                      alt=""
                      className="h-4 w-4"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                      {preset.label}
                    </p>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {preset.pageTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Search & Default Mode */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              Default Search Relay
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Used when entering keywords instead of a domain in the address bar.
            </p>
            <div className="mt-4 space-y-2.5">
              {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((engineId) => {
                const engine = SEARCH_ENGINES[engineId];
                const active = searchEngine === engineId;
                return (
                  <button
                    key={engineId}
                    type="button"
                    onClick={() => onSelectSearchEngine(engineId)}
                    className={`block w-full rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-red-600 bg-red-50/70 dark:border-red-500 dark:bg-red-950/35'
                        : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700'
                    }`}
                  >
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      {engine.label}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {engine.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              Rendering & Appearance
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Default proxy mode and workspace theme preferences.
            </p>

            <div className="mt-4 space-y-5">
              <div>
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Default Proxy Mode
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => onSelectDefaultMode('full')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      defaultMode === 'full'
                        ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    Standard Proxy
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectDefaultMode('reader')}
                    className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      defaultMode === 'reader'
                        ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    Reader Mode
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <div>
                  <p className="text-sm font-medium text-zinc-950 dark:text-zinc-100">
                    Strip Page Scripts by Default
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Removes upstream JavaScript for faster, tracker-free reading.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={defaultBlockScripts}
                  onClick={() => onToggleDefaultBlockScripts(!defaultBlockScripts)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    defaultBlockScripts
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {defaultBlockScripts ? 'Blocked' : 'Allowed'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <div>
                  <p className="text-sm font-medium text-zinc-950 dark:text-zinc-100">
                    Color Theme
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Switch between obsidian crimson dark and crisp daylight mode.
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => onToggleTheme('light')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      theme === 'light'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTheme('dark')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-zinc-800 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    <span>Dark</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Panic Reset */}
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-6 sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                Quick Cloak & Session Wipe
              </h2>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Press <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-200">Alt + P</span> at any time to close all tabs, clear local history, and cloak the tab as Google Docs.
            </p>
          </div>
          <button
            type="button"
            onClick={onPanicReset}
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
          >
            Wipe & Cloak Now
          </button>
        </section>
      </div>
    </div>
  );
}
