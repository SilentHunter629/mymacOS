import React, { useEffect, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Calendar,
  Cpu,
  HardDrive,
  Minus,
  Rocket,
  SlidersHorizontal,
  StickyNote,
  X,
} from 'lucide-react';
import {
  getSystemTelemetry,
  launchApp,
  openBrowser,
  runSystemAction,
  SystemTelemetry,
  toggleShellWindow,
} from '../lib/tauriBridge';

export type BuiltinWidgetKind =
  | 'calendar'
  | 'hardware'
  | 'battery'
  | 'storage'
  | 'notes'
  | 'shortcuts'
  | 'custom';

export type CustomMetricKey = 'clock' | 'cpu' | 'gpu' | 'ram' | 'battery' | 'disk';

export interface DesktopWidget {
  id: string;
  kind: BuiltinWidgetKind;
  title: string;
  size: 'small' | 'wide';
  accent: string;
  metrics?: CustomMetricKey[];
  noteText?: string;
  launchLabel?: string;
  launchTarget?: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  widgetId: string | null;
}

const STORAGE_KEY = 'mymacos.desktop.widgets.v1';

const DEFAULT_WIDGETS: DesktopWidget[] = [
  { id: 'w-cal', kind: 'calendar', title: 'Date & Clock', size: 'small', accent: '#0a84ff' },
  { id: 'w-hw', kind: 'hardware', title: 'System', size: 'small', accent: '#30d158' },
];

const ACCENTS = [
  { name: 'Blue', value: '#0a84ff' },
  { name: 'Green', value: '#30d158' },
  { name: 'Indigo', value: '#5e5ce6' },
  { name: 'Amber', value: '#ff9f0a' },
  { name: 'Graphite', value: '#94a3b8' },
];

const SHORTCUT_PRESETS = [
  { label: 'Files (Explorer)', target: 'action:explorer' },
  { label: 'Default Browser', target: 'action:browser' },
  { label: 'Messages', target: 'action:messages' },
  { label: 'Windows Terminal', target: 'wt.exe' },
  { label: 'Task Manager', target: 'action:task_manager' },
  { label: 'Windows Settings', target: 'ms-settings:' },
];

export function loadStoredWidgets(): DesktopWidget[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DesktopWidget[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_WIDGETS;
}

export function saveStoredWidgets(widgets: DesktopWidget[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
    window.dispatchEvent(new Event('mymacos-widgets-updated'));
  } catch {
    // Ignore storage errors
  }
}

export const WidgetsBoard: React.FC = () => {
  const [widgets, setWidgets] = useState<DesktopWidget[]>(loadStoredWidgets);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [editMode, setEditMode] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryTab, setGalleryTab] = useState<'system' | 'custom'>('system');
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);

  // Custom Widget Builder state
  const [customTitle, setCustomTitle] = useState('My System Card');
  const [customSize, setCustomSize] = useState<'small' | 'wide'>('small');
  const [customAccent, setCustomAccent] = useState('#0a84ff');
  const [customMetrics, setCustomMetrics] = useState<CustomMetricKey[]>(['cpu', 'gpu', 'battery']);
  const [customNote, setCustomNote] = useState('');
  const [customLaunch, setCustomLaunch] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
    } catch {
      // Ignore storage errors
    }
  }, [widgets]);

  useEffect(() => {
    const sync = () => setWidgets(loadStoredWidgets());
    window.addEventListener('storage', sync);
    window.addEventListener('mymacos-widgets-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('mymacos-widgets-updated', sync);
    };
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const data = await getSystemTelemetry();
        if (mounted) setTelemetry(data);
      } catch {
        // Ignore transient polling errors
      }
    };
    poll();
    const id = setInterval(poll, 2200);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  // Dismiss right-click context menu when clicking anywhere outside it
  useEffect(() => {
    if (!ctxMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-widget-ctx]')) {
        setCtxMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ctxMenu]);

  const openContextMenu = (e: React.MouseEvent, widgetId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 216;
    const menuH = widgetId ? 170 : 210;
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - menuW - 8));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - menuH - 8));
    setCtxMenu({ x, y, widgetId });
  };

  const triggerTarget = async (target: string) => {
    if (target === 'action:explorer') return runSystemAction('explorer');
    if (target === 'action:task_manager') return runSystemAction('task_manager');
    if (target === 'action:browser') return openBrowser();
    if (target === 'action:messages') return toggleShellWindow('messages');
    return launchApp(target);
  };

  const addPreset = (kind: Exclude<BuiltinWidgetKind, 'custom'>) => {
    const map: Record<Exclude<BuiltinWidgetKind, 'custom'>, Omit<DesktopWidget, 'id'>> = {
      calendar: { kind: 'calendar', title: 'Date & Clock', size: 'small', accent: '#0a84ff' },
      hardware: {
        kind: 'hardware',
        title: telemetry?.device_short_name || 'System',
        size: 'small',
        accent: '#30d158',
      },
      battery: { kind: 'battery', title: 'Battery', size: 'small', accent: '#30d158' },
      storage: { kind: 'storage', title: 'Local Storage', size: 'small', accent: '#5e5ce6' },
      notes: {
        kind: 'notes',
        title: 'Quick Notes',
        size: 'small',
        accent: '#ff9f0a',
        noteText: 'Type a quick note right on your desktop...',
      },
      shortcuts: { kind: 'shortcuts', title: 'Quick Launch', size: 'wide', accent: '#0a84ff' },
    };
    setWidgets((prev) => [...prev, { id: `w-${Date.now()}`, ...map[kind] }]);
    setGalleryOpen(false);
  };

  const createCustomWidget = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenShortcut = SHORTCUT_PRESETS.find((s) => s.target === customLaunch);
    const next: DesktopWidget = {
      id: `custom-${Date.now()}`,
      kind: 'custom',
      title: customTitle.trim() || 'Custom Widget',
      size: customSize,
      accent: customAccent,
      metrics: customMetrics,
      noteText: customNote.trim() || undefined,
      launchTarget: customLaunch.trim() || undefined,
      launchLabel: chosenShortcut?.label || (customLaunch.trim() ? 'Open Shortcut' : undefined),
    };
    setWidgets((prev) => [...prev, next]);
    setGalleryOpen(false);
  };

  const toggleMetric = (m: CustomMetricKey) => {
    setCustomMetrics((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m]
    );
  };

  const removeWidget = (id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id));
  };

  const toggleWidgetSize = (id: string) => {
    setWidgets((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, size: w.size === 'small' ? 'wide' : 'small' } : w
      )
    );
  };

  const updateNote = (id: string, text: string) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, noteText: text } : w)));
  };

  const primaryDisk = telemetry?.disks?.[0] ?? {
    name: 'Windows SSD',
    mount_point: 'C:\\',
    used_gb: 342,
    total_gb: 1000,
  };
  const diskPct = Math.round((primaryDisk.used_gb / Math.max(1, primaryDisk.total_gb)) * 100);
  const battPct = telemetry?.battery_percent ?? 92;

  const renderMetricRow = (key: CustomMetricKey) => {
    switch (key) {
      case 'clock':
        return (
          <div key={key} className="flex justify-between text-[12px]">
            <span className="opacity-65">Time</span>
            <span className="font-mono tabular-nums">
              {now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
            </span>
          </div>
        );
      case 'cpu':
        return (
          <div key={key} className="flex justify-between gap-2 text-[12px]">
            <span className="opacity-65 truncate">{telemetry?.cpu_short || 'CPU'}</span>
            <span className="font-mono tabular-nums shrink-0">
              {Math.round(telemetry?.cpu_percent ?? 0)}%
            </span>
          </div>
        );
      case 'gpu':
        return (
          <div key={key} className="flex justify-between gap-2 text-[12px]">
            <span className="opacity-65 truncate">{telemetry?.gpu_short || 'GPU'}</span>
            <span className="font-mono tabular-nums shrink-0">
              {telemetry && telemetry.gpu_temp_c > 0
                ? `${Math.round(telemetry.gpu_percent)}% · ${Math.round(telemetry.gpu_temp_c)}°C`
                : 'Active'}
            </span>
          </div>
        );
      case 'ram':
        return (
          <div key={key} className="flex justify-between text-[12px]">
            <span className="opacity-65">Memory</span>
            <span className="font-mono tabular-nums">
              {(telemetry?.ram_used_gb ?? 11.4).toFixed(1)} / {(telemetry?.ram_total_gb ?? 32).toFixed(0)}G
            </span>
          </div>
        );
      case 'battery':
        return (
          <div key={key} className="flex justify-between text-[12px]">
            <span className="opacity-65">Battery</span>
            <span className="font-mono tabular-nums">
              {battPct}%{telemetry?.is_charging ? ' ⚡' : ''}
            </span>
          </div>
        );
      case 'disk':
        return (
          <div key={key} className="flex justify-between text-[12px]">
            <span className="opacity-65">{primaryDisk.mount_point}</span>
            <span className="font-mono tabular-nums">
              {Math.round(primaryDisk.total_gb - primaryDisk.used_gb)} GB free
            </span>
          </div>
        );
    }
  };

  return (
    <div
      className="w-full h-full p-2 select-none flex flex-col gap-2.5 overflow-y-auto"
      onContextMenu={(e) => openContextMenu(e, null)}
    >
      {/* Only show Done pill while actively in Edit Mode (Desktop stays uncluttered otherwise!) */}
      {editMode && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditMode(false)}
            className="px-3 py-1 rounded-full bg-[#0a84ff] text-white text-[12px] font-medium shadow cursor-pointer"
          >
            Done Editing Widgets
          </button>
        </div>
      )}

      {/* Clean macOS Liquid Glass Widget Grid (Right-click anywhere to add/customize) */}
      <div className="grid grid-cols-2 gap-3 max-w-[440px]">
        {widgets.map((w) => (
          <div
            key={w.id}
            onContextMenu={(e) => openContextMenu(e, w.id)}
            className={`relative rounded-[22px] p-3.5 liquid-glass-elevated transition-transform ${
              w.size === 'wide' ? 'col-span-2' : 'col-span-1'
            }`}
          >
            {editMode && (
              <button
                type="button"
                onClick={() => removeWidget(w.id)}
                className="absolute -top-2 -left-2 w-6 h-6 rounded-full bg-neutral-700/95 border border-white/40 text-white flex items-center justify-center shadow cursor-pointer"
                title="Remove widget"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            )}

            {w.kind === 'calendar' && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: w.accent }}>
                  {now.toLocaleDateString('en-US', { weekday: 'long' })}
                </div>
                <div className="text-[26px] font-light tracking-tight leading-tight mt-0.5">
                  {now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </div>
                <div className="text-[12px] opacity-65 mt-2 tabular-nums">
                  {now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                </div>
              </div>
            )}

            {w.kind === 'hardware' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5 text-[12px] font-semibold">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Cpu className="w-3.5 h-3.5 shrink-0" style={{ color: w.accent }} />
                    <span className="truncate">
                      {w.title === 'Lenovo Pro' || w.title === 'System' || w.title === 'This PC'
                        ? telemetry?.device_short_name || 'System'
                        : w.title}
                    </span>
                  </span>
                  {telemetry && telemetry.gpu_temp_c > 0 && (
                    <span className="font-mono text-[11px] opacity-70 shrink-0">
                      {Math.round(telemetry.gpu_temp_c)}°C
                    </span>
                  )}
                </div>
                {renderMetricRow('cpu')}
                {renderMetricRow('gpu')}
                {renderMetricRow('ram')}
              </div>
            )}

            {w.kind === 'battery' && (
              <div className="flex flex-col justify-between h-full gap-1.5">
                <div className="flex items-center justify-between text-[12px] font-semibold">
                  <span>Battery</span>
                  {telemetry?.is_charging ? (
                    <BatteryCharging className="w-4 h-4 text-[#30d158]" />
                  ) : (
                    <Battery className="w-4 h-4 opacity-80" />
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-[24px] font-light tabular-nums leading-none">{battPct}%</div>
                  {telemetry?.battery_estimate_short && (
                    <div className="text-[11px] font-medium opacity-80 tabular-nums truncate">
                      {telemetry.battery_estimate_short}
                    </div>
                  )}
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${battPct}%`, background: w.accent }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] opacity-65 tabular-nums truncate">
                  <span>
                    {telemetry?.battery_health_percent
                      ? `${Math.round(telemetry.battery_health_percent)}% Health`
                      : telemetry?.is_charging
                        ? 'Plugged In'
                        : 'On Battery'}
                  </span>
                  {telemetry?.battery_power_watts && telemetry.battery_power_watts > 0 ? (
                    <span>{telemetry.battery_power_watts.toFixed(1)}W</span>
                  ) : telemetry?.battery_full_charge_mwh ? (
                    <span>{(telemetry.battery_full_charge_mwh / 1000).toFixed(1)} Wh</span>
                  ) : null}
                </div>
              </div>
            )}

            {w.kind === 'storage' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px] font-semibold">
                  <span className="flex items-center gap-1.5 truncate">
                    <HardDrive className="w-3.5 h-3.5" style={{ color: w.accent }} />
                    {primaryDisk.mount_point}
                  </span>
                  <span className="font-mono text-[11px] opacity-70">{diskPct}%</span>
                </div>
                <div className="text-[12px] opacity-80 tabular-nums">
                  {Math.round(primaryDisk.total_gb - primaryDisk.used_gb)} GB free of{' '}
                  {Math.round(primaryDisk.total_gb)} GB
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${diskPct}%`, background: w.accent }}
                  />
                </div>
              </div>
            )}

            {w.kind === 'notes' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <StickyNote className="w-3.5 h-3.5" style={{ color: w.accent }} />
                  {w.title}
                </div>
                <textarea
                  value={w.noteText ?? ''}
                  onChange={(e) => updateNote(w.id, e.target.value)}
                  rows={3}
                  className="w-full bg-transparent text-[12px] opacity-85 resize-none focus:outline-none"
                />
              </div>
            )}

            {w.kind === 'shortcuts' && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <Rocket className="w-3.5 h-3.5" style={{ color: w.accent }} />
                  Quick Launch
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHORTCUT_PRESETS.slice(0, 3).map((s) => (
                    <button
                      key={s.target}
                      type="button"
                      onClick={() => triggerTarget(s.target)}
                      className="px-2.5 py-2 rounded-xl liquid-pill text-[11.5px] font-medium truncate cursor-pointer"
                    >
                      {s.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {w.kind === 'custom' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: w.accent }}
                  />
                  <span className="truncate">{w.title}</span>
                </div>
                {w.metrics?.map((m) => renderMetricRow(m))}
                {w.noteText && (
                  <p className="text-[11.5px] opacity-75 pt-0.5 leading-snug">{w.noteText}</p>
                )}
                {w.launchTarget && (
                  <button
                    type="button"
                    onClick={() => triggerTarget(w.launchTarget!)}
                    className="mt-1 w-full py-1.5 rounded-xl text-[11.5px] font-medium text-white cursor-pointer"
                    style={{ background: w.accent }}
                  >
                    {w.launchLabel || 'Launch'}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Native PC Right-Click macOS Liquid Glass Context Menu */}
      {ctxMenu && (
        <div
          data-widget-ctx
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed w-52 rounded-[13px] p-1 liquid-glass-elevated animate-glass-reveal z-50 text-[12.5px]"
        >
          {ctxMenu.widgetId ? (
            <>
              <button
                type="button"
                onClick={() => {
                  toggleWidgetSize(ctxMenu.widgetId!);
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                Toggle Size (Small / Wide)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditMode((p) => !p);
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                {editMode ? 'Done Editing Widgets' : 'Edit Widgets'}
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => {
                  removeWidget(ctxMenu.widgetId!);
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-rose-500 hover:text-white text-rose-300 cursor-pointer"
              >
                Remove Widget
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setGalleryTab('system');
                  setGalleryOpen(true);
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                Edit / Add Widgets...
              </button>
              <button
                type="button"
                onClick={() => {
                  setGalleryTab('custom');
                  setGalleryOpen(true);
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                Create Custom Widget...
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditMode((p) => !p);
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                {editMode ? 'Done Editing Widgets' : 'Arrange / Remove Widgets'}
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null);
                  runSystemAction('explorer');
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                Open Files
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null);
                  toggleShellWindow('settings');
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white cursor-pointer"
              >
                Change Wallpaper &amp; Settings...
              </button>
            </>
          )}
        </div>
      )}

      {/* macOS-Style Widget Gallery & Custom Widget Builder Modal */}
      {galleryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-3"
          onClick={() => setGalleryOpen(false)}
        >
          <div
            className="w-full max-w-[460px] rounded-[24px] liquid-glass-elevated p-4 space-y-3 animate-glass-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-semibold">
                <SlidersHorizontal className="w-4 h-4 text-[#0a84ff]" />
                Widget Gallery
              </div>
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 p-0.5 rounded-xl bg-white/10 text-[12px] font-medium">
              <button
                type="button"
                onClick={() => setGalleryTab('system')}
                className={`py-1.5 rounded-[10px] cursor-pointer ${
                  galleryTab === 'system' ? 'bg-[#0a84ff] text-white' : 'opacity-75'
                }`}
              >
                System Widgets
              </button>
              <button
                type="button"
                onClick={() => setGalleryTab('custom')}
                className={`py-1.5 rounded-[10px] cursor-pointer ${
                  galleryTab === 'custom' ? 'bg-[#0a84ff] text-white' : 'opacity-75'
                }`}
              >
                Create Custom Widget
              </button>
            </div>

            {galleryTab === 'system' ? (
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                {(
                  [
                    ['calendar', 'Date & Clock', Calendar],
                    ['hardware', `${telemetry?.cpu_short || 'CPU'} & ${telemetry?.gpu_short || 'GPU'}`, Cpu],
                    ['battery', 'Battery & Power', Battery],
                    ['storage', 'Local Drives (C:)', HardDrive],
                    ['notes', 'Quick Notes', StickyNote],
                    ['shortcuts', 'Quick Launch', Rocket],
                  ] as const
                ).map(([kind, label, Icon]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => addPreset(kind)}
                    className="p-3 rounded-2xl liquid-pill flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-[#0a84ff] shrink-0" />
                    <span className="font-medium">{label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <form onSubmit={createCustomWidget} className="space-y-3 text-[12px]">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Widget Title"
                    className="col-span-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff]"
                  />
                  <select
                    value={customSize}
                    onChange={(e) => setCustomSize(e.target.value as 'small' | 'wide')}
                    className="px-2 py-1.5 rounded-xl bg-neutral-900/90 border border-white/15 focus:outline-none"
                  >
                    <option value="small">Small</option>
                    <option value="wide">Wide</option>
                  </select>
                </div>

                <div>
                  <div className="opacity-70 mb-1.5">System Data to Include</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['clock', 'Clock'],
                        ['cpu', telemetry?.cpu_short || 'CPU'],
                        ['gpu', telemetry?.gpu_short || 'GPU'],
                        ['ram', 'Memory'],
                        ['battery', 'Battery'],
                        ['disk', 'Disk (C:)'],
                      ] as const
                    ).map(([key, label]) => {
                      const active = customMetrics.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleMetric(key)}
                          className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                            active
                              ? 'bg-[#0a84ff] border-[#0a84ff] text-white'
                              : 'liquid-pill opacity-80'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={customLaunch}
                    onChange={(e) => setCustomLaunch(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-neutral-900/90 border border-white/15 focus:outline-none"
                  >
                    <option value="">No Launch Button</option>
                    {SHORTCUT_PRESETS.map((s) => (
                      <option key={s.target} value={s.target}>
                        {s.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center justify-end gap-1.5">
                    {ACCENTS.map((a) => (
                      <button
                        key={a.value}
                        type="button"
                        onClick={() => setCustomAccent(a.value)}
                        className="w-5 h-5 rounded-full cursor-pointer border-2"
                        style={{
                          background: a.value,
                          borderColor: customAccent === a.value ? '#ffffff' : 'transparent',
                        }}
                        title={a.name}
                      />
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Optional note or subtitle..."
                  className="w-full px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff]"
                />

                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[#0a84ff] hover:brightness-110 text-white font-semibold cursor-pointer"
                >
                  Add Custom Widget to Home Screen
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
