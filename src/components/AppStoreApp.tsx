import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Download,
  ExternalLink,
  Gamepad2,
  Loader2,
  MessageSquare,
  PackageCheck,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  hideCurrentWindow,
  StoreApp,
  storeInstallApp,
  storeListInstalled,
  storeOpenMicrosoftPage,
  storeSearchApps,
  storeUninstallApp,
  storeUpgradeAll,
} from '../lib/tauriBridge';

type StoreTab = 'discover' | 'productivity' | 'messaging' | 'gaming' | 'installed';

interface CuratedApp {
  id: string;
  name: string;
  subtitle: string;
  category: 'featured' | Exclude<StoreTab, 'discover' | 'installed'>;
  source: 'msstore' | 'winget';
  badge: string;
  accent: string;
}

const CURATED_CATALOG: CuratedApp[] = [
  {
    id: '9NCBCSZSJRSB',
    name: 'Spotify',
    subtitle: 'Music & Podcasts · Microsoft Store',
    category: 'featured',
    source: 'msstore',
    badge: 'SP',
    accent: 'linear-gradient(145deg,#22c55e,#15803d)',
  },
  {
    id: 'XPDC2RH70K22MN',
    name: 'Discord',
    subtitle: 'Voice, Video & Chat · Microsoft Store',
    category: 'messaging',
    source: 'msstore',
    badge: 'DC',
    accent: 'linear-gradient(145deg,#6366f1,#4338ca)',
  },
  {
    id: '9NKSQGP7F2NH',
    name: 'WhatsApp',
    subtitle: 'Native Desktop Messaging · Microsoft Store',
    category: 'messaging',
    source: 'msstore',
    badge: 'WA',
    accent: 'linear-gradient(145deg,#34d399,#059669)',
  },
  {
    id: '9NZKPSTSNW4P',
    name: 'QuickLook',
    subtitle: 'macOS-style Spacebar file preview for Windows',
    category: 'productivity',
    source: 'msstore',
    badge: 'QL',
    accent: 'linear-gradient(145deg,#38bdf8,#0284c7)',
  },
  {
    id: 'Microsoft.PowerToys',
    name: 'Microsoft PowerToys',
    subtitle: 'Window snapping, color picker & keyboard remap',
    category: 'productivity',
    source: 'winget',
    badge: 'PT',
    accent: 'linear-gradient(145deg,#0ea5e9,#1d4ed8)',
  },
  {
    id: 'Microsoft.VisualStudioCode',
    name: 'Visual Studio Code',
    subtitle: 'Code editing redefined · Windows',
    category: 'productivity',
    source: 'winget',
    badge: 'VS',
    accent: 'linear-gradient(145deg,#2563eb,#1e3a8a)',
  },
  {
    id: 'Google.Chrome',
    name: 'Google Chrome',
    subtitle: 'Fast, secure web browser',
    category: 'productivity',
    source: 'winget',
    badge: 'CH',
    accent: 'linear-gradient(145deg,#f59e0b,#dc2626)',
  },
  {
    id: 'Mozilla.Firefox',
    name: 'Firefox',
    subtitle: 'Privacy-first browser',
    category: 'productivity',
    source: 'winget',
    badge: 'FF',
    accent: 'linear-gradient(145deg,#f97316,#7c3aed)',
  },
  {
    id: 'Valve.Steam',
    name: 'Steam',
    subtitle: 'PC Gaming Library · RTX 5070 Ready',
    category: 'gaming',
    source: 'winget',
    badge: 'ST',
    accent: 'linear-gradient(145deg,#334155,#0f172a)',
  },
  {
    id: 'OBSProject.OBSStudio',
    name: 'OBS Studio',
    subtitle: 'NVENC Streaming & Recording · RTX 5070',
    category: 'gaming',
    source: 'winget',
    badge: 'OB',
    accent: 'linear-gradient(145deg,#475569,#1e293b)',
  },
  {
    id: 'Telegram.TelegramDesktop',
    name: 'Telegram Desktop',
    subtitle: 'Fast, synced cloud messaging',
    category: 'messaging',
    source: 'winget',
    badge: 'TG',
    accent: 'linear-gradient(145deg,#38bdf8,#0369a1)',
  },
];

interface AppStoreAppProps {
  onClose?: () => void;
}

export const AppStoreApp: React.FC<AppStoreAppProps> = ({ onClose }) => {
  const [tab, setTab] = useState<StoreTab>('discover');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<StoreApp[]>([]);
  const [installed, setInstalled] = useState<StoreApp[]>([]);
  const [installedIds, setInstalledIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const refreshInstalled = async () => {
    const list = await storeListInstalled();
    setInstalled(list);
    setInstalledIds(new Set(list.map((a) => a.id.toLowerCase())));
  };

  useEffect(() => {
    refreshInstalled().catch(() => {});
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setStatusBanner(null);
    try {
      const found = await storeSearchApps(q);
      setSearchResults(found);
      if (found.length === 0) {
        setStatusBanner(`No exact matches from winget/msstore for "${q}" — try opening Microsoft Store directly.`);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleInstall = async (id: string, name: string, source?: string) => {
    setBusyId(id);
    setStatusBanner(`Downloading & installing ${name} via ${source === 'msstore' ? 'Microsoft Store' : 'Windows Package Manager'}...`);
    try {
      const res = await storeInstallApp(id, source);
      setStatusBanner(res.message);
      if (res.ok) {
        setInstalledIds((prev) => new Set(prev).add(id.toLowerCase()));
        refreshInstalled().catch(() => {});
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUninstall = async (id: string, name: string) => {
    setBusyId(id);
    setStatusBanner(`Removing ${name}...`);
    try {
      const res = await storeUninstallApp(id);
      setStatusBanner(res.message);
      if (res.ok) {
        setInstalledIds((prev) => {
          const next = new Set(prev);
          next.delete(id.toLowerCase());
          return next;
        });
        refreshInstalled().catch(() => {});
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUpgradeAll = async () => {
    setBusyId('__upgrade_all__');
    setStatusBanner('Checking Microsoft Store & Windows packages for updates...');
    try {
      const res = await storeUpgradeAll();
      setStatusBanner(res.message);
    } finally {
      setBusyId(null);
    }
  };

  const visibleCurated =
    tab === 'discover'
      ? CURATED_CATALOG
      : CURATED_CATALOG.filter((c) => c.category === tab);

  return (
    <div className="w-full h-full p-2 select-none">
      <div className="w-full h-full rounded-[20px] liquid-glass-elevated overflow-hidden flex">
        {/* Left macOS App Store Sidebar */}
        <aside className="w-[215px] mac-sidebar-surface border-r border-white/15 flex flex-col shrink-0">
          <div data-tauri-drag-region className="h-11 px-3.5 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (onClose ? onClose() : hideCurrentWindow())}
              className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/20 hover:brightness-110 cursor-pointer"
              title="Close App Store"
            />
            <span className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/20" />
            <span className="w-3 h-3 rounded-full bg-[#28c840] border border-black/20" />
          </div>

          <form onSubmit={handleSearch} className="px-3 pb-3 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[12px]">
              <Search className="w-3.5 h-3.5 opacity-55 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) setSearchResults([]);
                }}
                placeholder="Search Store..."
                className="w-full bg-transparent focus:outline-none placeholder:opacity-55"
              />
            </div>
          </form>

          <nav className="flex-1 px-2 space-y-0.5 text-[12.5px]">
            {(
              [
                ['discover', 'Discover', Compass],
                ['productivity', 'Work & Utilities', Wrench],
                ['messaging', 'Messages & Social', MessageSquare],
                ['gaming', 'Gaming & RTX', Gamepad2],
                ['installed', 'Installed & Updates', PackageCheck],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setSearchResults([]);
                }}
                className={`w-full px-2.5 py-1.5 rounded-[9px] flex items-center gap-2 text-left cursor-pointer ${
                  tab === id && searchResults.length === 0
                    ? 'bg-[#0a84ff] text-white font-medium'
                    : 'hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 opacity-85 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </nav>

          <div className="p-3 border-t border-white/12">
            <button
              type="button"
              onClick={() => storeOpenMicrosoftPage()}
              className="w-full py-1.5 px-2.5 rounded-xl liquid-pill text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Native Microsoft Store
            </button>
          </div>
        </aside>

        {/* Right Store Content Pane */}
        <section className="flex-1 mac-pane-surface flex flex-col min-w-0">
          <div
            data-tauri-drag-region
            className="h-11 px-5 border-b border-white/12 flex items-center justify-between shrink-0"
          >
            <span className="text-[15px] font-semibold">
              {searchResults.length > 0
                ? `Search Results for "${query}"`
                : tab === 'discover'
                ? 'Discover — Microsoft Store & Windows'
                : tab === 'installed'
                ? 'Installed & Updates'
                : tab === 'productivity'
                ? 'Work & Utilities'
                : tab === 'messaging'
                ? 'Messages & Social'
                : 'Gaming & RTX 5070'}
            </span>
            <button
              type="button"
              onClick={handleUpgradeAll}
              disabled={busyId === '__upgrade_all__'}
              className="px-3 py-1 rounded-full liquid-pill text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${busyId === '__upgrade_all__' ? 'animate-spin' : ''}`}
              />
              Update All
            </button>
          </div>

          {statusBanner && (
            <div className="px-5 py-2 bg-[#0a84ff]/20 border-b border-white/12 text-[12px] flex items-center justify-between gap-2">
              <span className="truncate">{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="opacity-70 hover:opacity-100 text-[11px] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {searching && (
              <div className="flex items-center gap-2 text-[13px] opacity-75 py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching Microsoft Store &amp; winget catalog...
              </div>
            )}

            {/* Live Winget / MS Store Search Results */}
            {!searching && searchResults.length > 0 && (
              <div className="space-y-2">
                {searchResults.map((app) => {
                  const isDone = installedIds.has(app.id.toLowerCase());
                  const isBusy = busyId === app.id;
                  return (
                    <div
                      key={app.id}
                      className="p-3 rounded-2xl liquid-pill flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold truncate">{app.name}</div>
                        <div className="text-[11px] opacity-60 truncate">
                          {app.id} · {app.source === 'msstore' ? 'Microsoft Store' : 'Windows'} · v{app.version}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleInstall(app.id, app.name, app.source)}
                        className={`px-3.5 py-1 rounded-full text-[12px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                          isDone
                            ? 'bg-white/15 text-white'
                            : 'bg-[#0a84ff] hover:brightness-110 text-white'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isDone ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        {isBusy ? 'Installing' : isDone ? 'Installed' : 'Get'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Installed Tab */}
            {!searching && searchResults.length === 0 && tab === 'installed' && (
              <div className="space-y-2">
                {installed.length === 0 ? (
                  <div className="p-6 rounded-2xl liquid-pill text-center text-[12.5px] opacity-70">
                    Installed Microsoft Store &amp; winget packages appear here when running on Windows 11 Pro.
                  </div>
                ) : (
                  installed.map((app) => (
                    <div
                      key={app.id}
                      className="p-3 rounded-2xl liquid-pill flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold truncate">{app.name}</div>
                        <div className="text-[11px] opacity-60 truncate">
                          {app.id} · v{app.version}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleUninstall(app.id, app.name)}
                        className="px-3 py-1 rounded-full bg-white/10 hover:bg-rose-500/80 text-[11.5px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        Uninstall
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Discover / Curated Categories */}
            {!searching && searchResults.length === 0 && tab !== 'installed' && (
              <>
                {tab === 'discover' && (
                  <div
                    className="rounded-2xl p-5 border border-white/15 flex items-center justify-between gap-4"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(10,132,255,0.28) 0%, rgba(30,41,59,0.55) 100%)',
                    }}
                  >
                    <div className="space-y-1">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-sky-300 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        Microsoft Store + Windows Built-In
                      </div>
                      <div className="text-[18px] font-semibold tracking-tight">
                        Download Windows &amp; Store Apps in One Click
                      </div>
                      <p className="text-[12px] opacity-75 max-w-[460px]">
                        Powered directly by Microsoft&apos;s official Windows Package Manager (`msstore` + `winget`). Search any app in the sidebar or install curated essentials below.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleCurated.map((app) => {
                    const isDone = installedIds.has(app.id.toLowerCase());
                    const isBusy = busyId === app.id;
                    return (
                      <div
                        key={app.id}
                        className="p-3 rounded-2xl liquid-pill flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-[11px] flex items-center justify-center text-white text-[12px] font-bold shrink-0 border border-white/25"
                            style={{ background: app.accent }}
                          >
                            {app.badge}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold truncate">{app.name}</div>
                            <div className="text-[11px] opacity-65 truncate">{app.subtitle}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleInstall(app.id, app.name, app.source)}
                          className={`px-3.5 py-1 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer ${
                            isDone
                              ? 'bg-white/15 text-white'
                              : 'bg-[#0a84ff] hover:brightness-110 text-white'
                          }`}
                        >
                          {isBusy ? '...' : isDone ? 'Installed' : 'Get'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
