import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Cpu,
  ExternalLink,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  getSystemTelemetry,
  listWindowsNotifications,
  runSystemAction,
  storeOpenMicrosoftPage,
  SystemTelemetry,
  toggleShellWindow,
  WindowsNotification,
} from '../lib/tauriBridge';

const DISMISSED_STORAGE_KEY = 'mymacos.dismissed.notifications.v1';

function loadDismissedIds(): Set<number> {
  try {
    const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((n): n is number => typeof n === 'number'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function saveDismissedIds(ids: Set<number>): void {
  try {
    // Keep at most the latest 400 dismissed IDs so storage never bloats
    const arr = Array.from(ids).slice(-400);
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

function formatRelativeTime(unixSec: number, nowMs: number): string {
  if (!unixSec || unixSec <= 0) return 'Now';
  const diffSec = Math.max(0, Math.floor(nowMs / 1000 - unixSec));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const d = new Date(unixSec * 1000);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function targetWindowForNotification(appName: string): string | null {
  const lower = appName.toLowerCase();
  if (
    lower.includes('imessage') ||
    lower.includes('phone link') ||
    lower.includes('messages') ||
    lower.includes('whatsapp') ||
    lower.includes('discord')
  ) {
    return 'messages';
  }
  if (lower.includes('microsoft store') || lower.includes('winget')) {
    return 'app-store';
  }
  if (lower.includes('windows security') || lower.includes('settings') || lower.includes('update')) {
    return 'settings';
  }
  return null;
}

interface NotificationCenterProps {
  onOpenWindow?: (label: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ onOpenWindow }) => {
  const [notifications, setNotifications] = useState<WindowsNotification[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<number>>(() => loadDismissedIds());
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  const syncLive = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [liveNotifs, liveTel] = await Promise.all([
        listWindowsNotifications().catch(() => [] as WindowsNotification[]),
        getSystemTelemetry().catch(() => null),
      ]);
      setNotifications(liveNotifs);
      if (liveTel) setTelemetry(liveTel);
      setNowMs(Date.now());
    } finally {
      if (manual) {
        window.setTimeout(() => setRefreshing(false), 320);
      }
    }
  }, []);

  useEffect(() => {
    void syncLive(false);
    const interval = window.setInterval(() => {
      void syncLive(false);
    }, 2500);
    const onFocus = () => {
      void syncLive(false);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncLive]);

  const visibleNotifications = useMemo(
    () => notifications.filter((n) => !dismissedIds.has(n.id)),
    [notifications, dismissedIds]
  );

  const dismissOne = (id: number) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveDismissedIds(next);
      return next;
    });
  };

  const clearAll = () => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      for (const n of visibleNotifications) {
        next.add(n.id);
      }
      saveDismissedIds(next);
      return next;
    });
  };

  const handleOpenNotification = (n: WindowsNotification) => {
    const win = targetWindowForNotification(n.app);
    if (win === 'app-store') {
      void storeOpenMicrosoftPage();
    } else if (win) {
      if (onOpenWindow) {
        onOpenWindow(win);
      } else {
        void toggleShellWindow(win);
      }
    } else {
      void runSystemAction('windows_notifications');
    }
  };

  const now = new Date(nowMs);
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const cpuPct = telemetry ? Math.round(telemetry.cpu_percent) : null;
  const gpuTemp = telemetry ? Math.round(telemetry.gpu_temp_c) : null;
  const batPct = telemetry ? telemetry.battery_percent : null;

  return (
    <div className="w-full h-full p-2 select-none animate-slide-right">
      <div className="w-full h-full rounded-[24px] p-3 solid-panel-surface flex flex-col gap-2.5 overflow-y-auto">
        {/* Solid Calendar Widget */}
        <div className="rounded-[18px] p-3.5 solid-panel-card space-y-2 shrink-0">
          <div className="flex items-center justify-between text-[12px] font-semibold">
            <span className="flex items-center gap-1.5 text-sky-400 uppercase tracking-wide">
              <Calendar className="w-3.5 h-3.5" />
              {now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </span>
            <span className="opacity-70 font-normal">
              {now.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px]">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span key={`${d}-${i}`} className="opacity-55 font-semibold">
                {d}
              </span>
            ))}
            {cells.map((day, i) => (
              <span
                key={i}
                className={`h-5 flex items-center justify-center rounded-full tabular-nums ${
                  day === today
                    ? 'bg-[#0a84ff] text-white font-semibold shadow'
                    : day
                    ? 'opacity-90'
                    : ''
                }`}
              >
                {day ?? ''}
              </span>
            ))}
          </div>
        </div>

        {/* Live Hardware Glance Card */}
        <div className="rounded-[16px] px-3.5 py-2.5 solid-panel-card flex items-center justify-between text-[12px] shrink-0">
          <span className="flex items-center gap-1.5 font-semibold">
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            Lenovo Pro
          </span>
          <span className="font-mono tabular-nums opacity-90 text-[11.5px]">
            {telemetry
              ? `U9 ${cpuPct}% · RTX ${gpuTemp}°C · ${batPct}%`
              : 'Syncing sensors…'}
          </span>
        </div>

        {/* Notifications Header */}
        <div className="flex items-center justify-between px-1 pt-0.5 text-[12px] gap-1.5 shrink-0">
          <span className="font-semibold flex items-center gap-1.5 opacity-95">
            <Bell className="w-3.5 h-3.5" />
            Notifications
            {visibleNotifications.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#0a84ff] text-white text-[10px] font-semibold tabular-nums">
                {visibleNotifications.length}
              </span>
            )}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void syncLive(true)}
              className="w-6 h-6 rounded-full solid-panel-pill flex items-center justify-center cursor-pointer"
              title="Refresh Windows 11 notifications"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void runSystemAction('windows_notifications')}
              className="px-2 py-0.5 rounded-full solid-panel-pill text-[10.5px] flex items-center gap-1 cursor-pointer"
              title="Open native Windows 11 Notification Center (Win + N)"
            >
              <ExternalLink className="w-2.5 h-2.5" />
              Win + N
            </button>
            {visibleNotifications.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="px-2 py-0.5 rounded-full solid-panel-pill text-[10.5px] flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-2.5 h-2.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Live Windows 11 Notification Cards */}
        {visibleNotifications.length === 0 ? (
          <div className="rounded-[18px] p-5 solid-panel-card text-center space-y-1.5">
            <div className="text-[12.5px] font-semibold opacity-90">No New Notifications</div>
            <div className="text-[11px] opacity-65 leading-relaxed">
              Synced live with Windows 11 Notifications. New alerts from Mail, Phone Link,
              Messages, and system apps appear here automatically.
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleNotifications.map((n) => (
              <div
                key={n.id}
                onClick={() => handleOpenNotification(n)}
                className="group relative rounded-[18px] p-3 solid-panel-card hover:brightness-110 transition-all cursor-pointer space-y-1"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissOne(n.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 w-5 h-5 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center transition-opacity cursor-pointer"
                  title="Dismiss"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="flex items-center justify-between text-[11px] pr-5 gap-2">
                  <span className="font-semibold flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: n.accent }}
                    />
                    <span className="truncate">{n.app}</span>
                  </span>
                  <span className="opacity-60 shrink-0 tabular-nums">
                    {formatRelativeTime(n.arrival_unix_sec, nowMs)}
                  </span>
                </div>
                {n.is_message ? (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[12.5px] font-semibold truncate">
                      {n.sender || n.title}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold text-white shrink-0"
                      style={{ background: n.accent || '#0a84ff' }}
                    >
                      {n.message_format || '1 Text Message'}
                    </span>
                  </div>
                ) : (
                  <>
                    {n.title && (
                      <div className="text-[12.5px] font-semibold leading-snug break-words">
                        {n.title}
                      </div>
                    )}
                    {n.body && (
                      <div className="text-[12px] opacity-85 leading-snug break-words line-clamp-3">
                        {n.body}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
