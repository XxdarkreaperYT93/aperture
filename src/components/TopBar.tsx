import type {AppView} from '../types/proxy';

interface TopBarProps {
  activeView: AppView;
  onNavigateView: (view: AppView) => void;
  onNewTab: () => void;
}

const NAV_ITEMS: Array<{id: AppView; label: string}> = [
  {id: 'browser', label: 'Browser'},
  {id: 'directory', label: 'Directory'},
  {id: 'inspector', label: 'Inspector'},
  {id: 'settings', label: 'Settings'},
];

export function TopBar({activeView, onNavigateView, onNewTab}: TopBarProps) {
  return (
    <header className="w-full border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        <a
          href="#browser"
          onClick={(e) => {
            e.preventDefault();
            onNavigateView('browser');
          }}
          className="font-display text-lg font-extrabold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600 dark:text-white"
        >
          Aperture
        </a>

        <nav aria-label="Primary" className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateView(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600 ${
                  isActive
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-red-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewTab}
            className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            New Tab
          </button>
        </div>
      </div>
    </header>
  );
}
