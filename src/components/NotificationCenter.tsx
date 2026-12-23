import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  getSystemTelemetry,
  launchApp,
  listWindowsNotifications,
  runSystemAction,
  storeOpenMicrosoftPage,
  SystemTelemetry,
  toggleShellWindow,
  WindowsNotification,
} from '../lib/tauriBridge';

const DISMISSED_STORAGE_KEY = 'mymacos.dismissed.notifications.v1';
const CALENDAR_EVENTS_KEY = 'mymacos.calendar.events.v1';

interface CalendarEvent {
  id: string;
  title: string;
}

type CalendarEventsMap = Record<string, CalendarEvent[]>;

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function loadCalendarEvents(): CalendarEventsMap {
  try {
    const raw = localStorage.getItem(CALENDAR_EVENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as CalendarEventsMap;
  } catch {
    // ignore storage errors
  }
  return {};
}

function saveCalendarEvents(events: CalendarEventsMap): void {
  try {
    localStorage.setItem(CALENDAR_EVENTS_KEY, JSON.stringify(events));
  } catch {
    // ignore storage errors
  }
}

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

  const initialDate = new Date();
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());
  const [selectedDay, setSelectedDay] = useState<number>(initialDate.getDate());
  const [eventsMap, setEventsMap] = useState<CalendarEventsMap>(() => loadCalendarEvents());
  const [newEventTitle, setNewEventTitle] = useState<string>('');
  const [addingEvent, setAddingEvent] = useState<boolean>(false);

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
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth();
  const todayDay = now.getDate();

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const clampedSelectedDay = Math.min(selectedDay, daysInMonth);
  const cells = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const isViewingTodayMonth = viewYear === todayYear && viewMonth === todayMonth;
  const viewMonthDate = new Date(viewYear, viewMonth, 1);
  const selectedDateObj = new Date(viewYear, viewMonth, clampedSelectedDay);
  const activeKey = dateKey(viewYear, viewMonth, clampedSelectedDay);
  const dayEvents = eventsMap[activeKey] ?? [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  const jumpToToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelectedDay(todayDay);
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newEventTitle.trim();
    if (!title) return;
    setEventsMap((prev) => {
      const next: CalendarEventsMap = {
        ...prev,
        [activeKey]: [...(prev[activeKey] ?? []), { id: `${Date.now()}`, title }],
      };
      saveCalendarEvents(next);
      return next;
    });
    setNewEventTitle('');
    setAddingEvent(false);
  };

  const handleDeleteEvent = (eventId: string) => {
    setEventsMap((prev) => {
      const remaining = (prev[activeKey] ?? []).filter((ev) => ev.id !== eventId);
      const next = { ...prev };
      if (remaining.length === 0) {
        delete next[activeKey];
      } else {
        next[activeKey] = remaining;
      }
      saveCalendarEvents(next);
      return next;
    });
  };

  const cpuPct = telemetry ? Math.round(telemetry.cpu_percent) : null;
  const gpuTemp = telemetry ? Math.round(telemetry.gpu_temp_c) : null;
  const batPct = telemetry ? telemetry.battery_percent : null;

  return (
    <div className="w-full h-full p-2.5 select-none animate-slide-right">
      <div className="w-full max-h-full flex flex-col gap-2.5 overflow-y-auto pr-0.5">
        {/* Interactive Solid Calendar Widget */}
        <div className="rounded-[20px] p-3.5 solid-panel-card space-y-2.5 shrink-0">
          <div className="flex items-center justify-between text-[12px] font-semibold gap-1">
            <button
              type="button"
              onClick={() => void launchApp('outlookcal:')}
              className="flex items-center gap-1.5 text-sky-400 hover:underline uppercase tracking-wide cursor-pointer truncate"
              title="Open Windows Calendar"
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {viewMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>
            </button>
            <div className="flex items-center gap-1 shrink-0">
              {!isViewingTodayMonth && (
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="px-2 py-0.5 rounded-full solid-panel-pill text-[10px] font-medium cursor-pointer"
                  title="Jump back to today"
                >
                  Today
                </button>
              )}
              <button
                type="button"
                onClick={goPrevMonth}
                className="w-5 h-5 rounded-full solid-panel-pill flex items-center justify-center cursor-pointer"
                title="Previous month"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                className="w-5 h-5 rounded-full solid-panel-pill flex items-center justify-center cursor-pointer"
                title="Next month"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px]">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span key={`${d}-${i}`} className="opacity-55 font-semibold">
                {d}
              </span>
            ))}
            {cells.map((day, i) => {
              if (!day) {
                return <span key={i} className="h-6" />;
              }
              const isToday = isViewingTodayMonth && day === todayDay;
              const isSelected = day === clampedSelectedDay;
              const hasEvents = (eventsMap[dateKey(viewYear, viewMonth, day)]?.length ?? 0) > 0;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`relative h-6 flex flex-col items-center justify-center rounded-full tabular-nums transition-colors cursor-pointer ${
                    isToday
                      ? 'bg-[#0a84ff] text-white font-semibold shadow'
                      : isSelected
                      ? 'bg-white/20 ring-1 ring-[#0a84ff] font-semibold'
                      : 'opacity-90 hover:bg-white/10'
                  }`}
                >
                  <span className="leading-none">{day}</span>
                  {hasEvents && (
                    <span
                      className={`w-1 h-1 rounded-full mt-0.5 ${
                        isToday ? 'bg-white' : 'bg-[#0a84ff]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Day Agenda & Quick Reminder Adder */}
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold opacity-85">
                {selectedDateObj.toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              <button
                type="button"
                onClick={() => setAddingEvent((prev) => !prev)}
                className="px-2 py-0.5 rounded-full solid-panel-pill text-[10px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                {addingEvent ? 'Cancel' : 'Add Note'}
              </button>
            </div>

            {addingEvent && (
              <form onSubmit={handleAddEvent} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="Reminder or event..."
                  autoFocus
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff] text-[11px]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-[#0a84ff] text-white text-[11px] font-medium cursor-pointer shrink-0"
                >
                  Save
                </button>
              </form>
            )}

            {dayEvents.length > 0 ? (
              <div className="space-y-1">
                {dayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg solid-panel-pill text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0a84ff] shrink-0" />
                      <span className="truncate">{ev.title}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(ev.id)}
                      className="opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                      title="Remove"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : !addingEvent ? (
              <div className="text-[10.5px] opacity-55">
                No events — click Add Note or click a date.
              </div>
            ) : null}
          </div>
        </div>

        {/* Live Hardware Glance Card */}
        <div className="rounded-[18px] px-3.5 py-2.5 solid-panel-card flex items-center justify-between text-[12px] shrink-0">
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

        {/* Compact Solid Notifications Header Pill (no giant empty box below) */}
        <div className="rounded-[16px] px-3 py-2 solid-panel-card flex items-center justify-between text-[12px] gap-1.5 shrink-0">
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
          <div className="rounded-[18px] p-4 solid-panel-card text-center space-y-1">
            <div className="text-[12.5px] font-semibold opacity-90">No New Notifications</div>
            <div className="text-[11px] opacity-65 leading-relaxed">
              Synced live with Windows 11 Notifications.
            </div>
          </div>
        ) : (
          <div className="space-y-2 pb-1">
            {visibleNotifications.map((n) => {
              const showTitle =
                Boolean(n.title) &&
                n.title.trim().toLowerCase() !== n.app.trim().toLowerCase();
              return (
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
                      {showTitle && (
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
