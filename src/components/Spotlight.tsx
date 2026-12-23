import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  Calculator,
  Globe,
  MessageCircle,
  Search,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  getSystemTelemetry,
  hideCurrentWindow,
  InstalledApp,
  launchApp,
  listInstalledApps,
  openMessageChannel,
  runSystemAction,
  storeOpenMicrosoftPage,
  SystemTelemetry,
  toggleShellWindow,
} from '../lib/tauriBridge';

interface SpotlightResult {
  id: string;
  title: string;
  subtitle: string;
  kind: 'math' | 'app' | 'message' | 'command' | 'web';
  iconDataUrl?: string | null;
  run: () => void;
}

function formatAppSubtitle(app: InstalledApp): string {
  const p = app.path || '';
  if (p.toLowerCase().startsWith('shell:appsfolder\\')) {
    return `${app.category} · Windows App`;
  }
  if (p.toLowerCase().startsWith('steam://')) {
    return `${app.category} · Steam`;
  }
  return `${app.category} · ${p}`;
}

function rankAppMatch(app: InstalledApp, q: string): number {
  const name = app.name.toLowerCase();
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(/[\s\-_().]+/).some((w) => w.startsWith(q))) return 2;
  if (name.includes(q)) return 3;
  if (app.category.toLowerCase().includes(q)) return 4;
  return 99;
}

function tryEvaluateMath(expr: string): string | null {
  const cleaned = expr.trim();
  if (!cleaned || !/^[0-9+\-*/().\s%^]+$/.test(cleaned)) return null;
  if (!/[+\-*/%^]/.test(cleaned)) return null;
  try {
    // Safe arithmetic-only parser (no identifiers allowed by regex above)
    const jsExpr = cleaned.replace(/\^/g, '**');
    const result = Function(`"use strict"; return (${jsExpr});`)() as unknown;
    if (typeof result === 'number' && Number.isFinite(result)) {
      return Number(result.toFixed(6)).toString();
    }
  } catch {
    return null;
  }
  return null;
}

interface SpotlightProps {
  onClose?: () => void;
  onOpenMessages?: () => void;
  initialQuery?: string;
}

export const Spotlight: React.FC<SpotlightProps> = ({
  onClose,
  onOpenMessages,
  initialQuery = '',
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncApps = () => {
      listInstalledApps().then(setApps).catch(() => {});
      getSystemTelemetry().then(setTelemetry).catch(() => {});
    };
    inputRef.current?.focus();
    syncApps();
    const onFocus = () => {
      inputRef.current?.focus();
      syncApps();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const dismiss = () => {
    setQuery('');
    if (onClose) onClose();
    else hideCurrentWindow();
  };

  const quickCommands: SpotlightResult[] = useMemo(
    () => [
      {
        id: 'cmd-appstore',
        title: 'Microsoft Store',
        subtitle: 'Open native Windows 11 Microsoft Store',
        kind: 'app',
        run: () => {
          dismiss();
          void storeOpenMicrosoftPage();
        },
      },
      {
        id: 'cmd-settings',
        title: 'mymacOS System Settings',
        subtitle: 'Liquid Glass, Widgets, Displays, Sound & Shell Options',
        kind: 'app',
        run: () => {
          dismiss();
          void toggleShellWindow('settings');
        },
      },
      {
        id: 'cmd-messages',
        title: 'Messages — SMS, RCS & Unified Inbox',
        subtitle: 'Open mymacOS Messages Hub',
        kind: 'message',
        run: () => {
          dismiss();
          onOpenMessages ? onOpenMessages() : toggleShellWindow('messages');
        },
      },
      {
        id: 'cmd-rcs',
        title: 'Google Messages (RCS & SMS)',
        subtitle: 'Open native RCS/SMS WebView session',
        kind: 'message',
        run: () => {
          dismiss();
          openMessageChannel('google-messages', 'https://messages.google.com/web', 'Messages — SMS & RCS');
        },
      },
      {
        id: 'cmd-phonelink',
        title: 'Phone Link (iPhone & Android SMS)',
        subtitle: 'Launch Windows 11 Phone Link',
        kind: 'message',
        run: () => {
          dismiss();
          runSystemAction('phone_link');
        },
      },
      {
        id: 'cmd-lock',
        title: 'Lock Screen',
        subtitle: 'System Action · Windows Lock',
        kind: 'command',
        run: () => {
          dismiss();
          runSystemAction('lock');
        },
      },
      {
        id: 'cmd-sleep',
        title: `Sleep ${telemetry?.device_short_name || 'PC'}`,
        subtitle: 'System Action · Suspend',
        kind: 'command',
        run: () => {
          dismiss();
          runSystemAction('sleep');
        },
      },
      {
        id: 'cmd-gpu',
        title:
          telemetry?.gpu_vendor === 'nvidia'
            ? `NVIDIA ${telemetry?.gpu_short || 'GPU'} Control`
            : `${telemetry?.gpu_short || 'Display'} & Graphics Settings`,
        subtitle: 'Graphics & Display Settings',
        kind: 'command',
        run: () => {
          dismiss();
          runSystemAction(
            telemetry?.gpu_vendor === 'nvidia' ? 'nvidia_panel' : 'display_settings'
          );
        },
      },
      {
        id: 'cmd-taskmgr',
        title: 'Task Manager',
        subtitle: `Inspect ${telemetry?.cpu_short || 'CPU'}, RAM & ${telemetry?.gpu_short || 'GPU'} usage`,
        kind: 'command',
        run: () => {
          dismiss();
          runSystemAction('task_manager');
        },
      },
    ],
    [telemetry]
  );

  const results = useMemo<SpotlightResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SpotlightResult[] = [];

    const mathResult = tryEvaluateMath(query);
    if (mathResult !== null) {
      list.push({
        id: 'math-result',
        title: `= ${mathResult}`,
        subtitle: `Copy result for "${query.trim()}"`,
        kind: 'math',
        run: () => {
          navigator.clipboard?.writeText(mathResult).catch(() => {});
          dismiss();
        },
      });
    }

    const matchedCommands = q
      ? quickCommands.filter(
          (c) =>
            c.title.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q)
        )
      : quickCommands.slice(0, 4);

    const matchedApps = (
      q
        ? apps
            .map((a) => ({ app: a, rank: rankAppMatch(a, q) }))
            .filter((entry) => entry.rank < 99)
            .sort((a, b) => a.rank - b.rank || a.app.name.localeCompare(b.app.name))
            .slice(0, 8)
            .map((entry) => entry.app)
        : apps.slice(0, 5)
    ).map<SpotlightResult>((app) => ({
      id: `app-${app.path}`,
      title: app.name,
      subtitle: formatAppSubtitle(app),
      kind: 'app',
      iconDataUrl: app.icon_data_url,
      run: () => {
        dismiss();
        launchApp(app.path);
      },
    }));

    if (q) {
      list.push(...matchedApps);
      list.push(...matchedCommands);
    } else {
      list.push(...matchedCommands);
      list.push(...matchedApps);
    }

    if (q) {
      list.push({
        id: 'web-search',
        title: `Search Web for "${query.trim()}"`,
        subtitle: 'Open in default browser',
        kind: 'web',
        run: () => {
          dismiss();
          launchApp(`https://www.google.com/search?q=${encodeURIComponent(query.trim())}`);
        },
      });
    }

    return list.slice(0, 10);
  }, [query, apps, quickCommands]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((prev) => Math.min(prev + 1, Math.max(0, results.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIdx]) {
      e.preventDefault();
      results[selectedIdx].run();
    }
  };

  const renderIcon = (kind: SpotlightResult['kind'], selected: boolean) => {
    if (selected) {
      switch (kind) {
        case 'math':
          return <Calculator className="w-4 h-4 text-white" />;
        case 'message':
          return <MessageCircle className="w-4 h-4 text-white" />;
        case 'command':
          return <Zap className="w-4 h-4 text-white" />;
        case 'web':
          return <Globe className="w-4 h-4 text-white" />;
        default:
          return <AppWindow className="w-4 h-4 text-white" />;
      }
    }
    switch (kind) {
      case 'math':
        return <Calculator className="w-4 h-4 text-amber-400" />;
      case 'message':
        return <MessageCircle className="w-4 h-4 text-emerald-400" />;
      case 'command':
        return <Zap className="w-4 h-4 text-sky-400" />;
      case 'web':
        return <Globe className="w-4 h-4 text-indigo-400" />;
      default:
        return <AppWindow className="w-4 h-4 opacity-85" />;
    }
  };

  return (
    <div className="w-full h-full p-3 flex flex-col justify-start select-none">
      <div className="w-full rounded-[22px] solid-panel-surface overflow-hidden animate-glass-reveal">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/12">
          <Search className="w-5 h-5 opacity-70 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Application Search — Apps, Messages, Math (e.g. 128*4), Commands..."
            className="w-full bg-transparent text-[16px] placeholder:opacity-45 focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-2 py-0.5 rounded-lg text-[11px] solid-panel-pill font-mono opacity-80">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[340px] overflow-y-auto p-2 space-y-1">
          {results.map((item, idx) => {
            const isSelected = idx === selectedIdx;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={item.run}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[14px] text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#0a84ff] text-white shadow-sm'
                    : 'hover:bg-white/10'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${
                    isSelected
                      ? 'bg-white/20 border border-white/30'
                      : 'solid-panel-pill'
                  }`}
                >
                  {item.iconDataUrl ? (
                    <img
                      src={item.iconDataUrl}
                      alt=""
                      className="w-6 h-6 object-contain rounded-[5px]"
                      draggable={false}
                    />
                  ) : (
                    renderIcon(item.kind, isSelected)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium truncate">{item.title}</div>
                  <div
                    className={`text-[11.5px] truncate ${
                      isSelected ? 'text-white/85' : 'opacity-65'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
                {isSelected && (
                  <span className="text-[11px] text-white/90 font-mono flex items-center gap-1">
                    <Terminal className="w-3 h-3" /> ↵
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
