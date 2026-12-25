import React, { useEffect, useState } from 'react';
import {
  Battery,
  Bluetooth,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Monitor,
  OctagonX,
  Palette,
  RefreshCw,
  Search,
  Shield,
  Sliders,
  Trash2,
  Volume2,
  Wifi,
} from 'lucide-react';
import {
  checkForUpdates,
  currentWindowAction,
  DefaultBrowser,
  downloadAndRunUpdate,
  forceStopShell,
  getDisplayCount,
  getShellConfig,
  getSystemTelemetry,
  hideCurrentWindow,
  previewMessageBanner,
  quitShell,
  replaySplash,
  runSystemAction,
  setAppBarReserved,
  setLowBatteryMode,
  setSystemBrightness,
  setSystemVolume,
  setWindowsTaskbarHidden,
  ShellConfig,
  SystemTelemetry,
  UpdateCheckResult,
  updateShellConfig,
} from '../lib/tauriBridge';
import {
  BuiltinWidgetKind,
  CustomMetricKey,
  DesktopWidget,
  loadStoredWidgets,
  saveStoredWidgets,
} from './WidgetsBoard';
import { applyLiquidGlassVars, GLASS_TINT_PRESETS } from '../lib/liquidGlassTheme';

type SettingsSectionId =
  | 'general'
  | 'wifi'
  | 'bluetooth'
  | 'appearance'
  | 'widgets'
  | 'displays'
  | 'sound'
  | 'battery'
  | 'messages'
  | 'privacy';

interface SettingsSection {
  id: SettingsSectionId;
  label: string;
  badgeColor: string;
  icon: React.FC<{ className?: string }>;
}

const SECTIONS: SettingsSection[] = [
  { id: 'general', label: 'General', badgeColor: '#64748b', icon: Cpu },
  { id: 'wifi', label: 'Wi-Fi & Network', badgeColor: '#0a84ff', icon: Wifi },
  { id: 'bluetooth', label: 'Bluetooth & Devices', badgeColor: '#007aff', icon: Bluetooth },
  { id: 'appearance', label: 'Appearance', badgeColor: '#5e5ce6', icon: Palette },
  { id: 'widgets', label: 'Desktop & Widgets', badgeColor: '#0284c7', icon: LayoutGrid },
  { id: 'displays', label: 'Displays & GPU', badgeColor: '#30d158', icon: Monitor },
  { id: 'sound', label: 'Sound', badgeColor: '#ff375f', icon: Volume2 },
  { id: 'battery', label: 'Battery & Power', badgeColor: '#34c759', icon: Battery },
  { id: 'messages', label: 'Messages & Phone', badgeColor: '#28c840', icon: MessageSquare },
  { id: 'privacy', label: 'Privacy & Hotkeys', badgeColor: '#ff9f0a', icon: Shield },
];

const ACCENTS = ['#0a84ff', '#30d158', '#5e5ce6', '#ff9f0a', '#94a3b8'];

interface SettingsAppProps {
  onClose?: () => void;
  onThemeChange?: (theme: 'dark' | 'light') => void;
}

export const SettingsApp: React.FC<SettingsAppProps> = ({ onClose, onThemeChange }) => {
  const [section, setSection] = useState<SettingsSectionId>('general');
  const [search, setSearch] = useState('');
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [config, setConfig] = useState<ShellConfig | null>(null);
  const [widgets, setWidgets] = useState<DesktopWidget[]>(loadStoredWidgets);
  const [brightness, setBrightness] = useState(84);
  const [volume, setVolume] = useState(68);
  const [powerMode, setPowerMode] = useState<'efficiency' | 'balanced' | 'performance'>('balanced');
  const [displayCount, setDisplayCount] = useState<number>(1);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);

  // Custom Widget Builder inside Settings -> Desktop & Widgets
  const [cwTitle, setCwTitle] = useState('My System Card');
  const [cwSize, setCwSize] = useState<'small' | 'wide'>('small');
  const [cwAccent, setCwAccent] = useState('#0a84ff');
  const [cwMetrics, setCwMetrics] = useState<CustomMetricKey[]>(['cpu', 'gpu', 'battery']);
  const [cwLaunch, setCwLaunch] = useState('');

  useEffect(() => {
    Promise.all([
      getSystemTelemetry(),
      getShellConfig(),
      getDisplayCount().catch(() => 1),
    ])
      .then(([t, c, displays]) => {
        setTelemetry(t);
        setConfig(c);
        setBrightness(t.brightness_percent);
        setVolume(t.volume_percent);
        setDisplayCount(displays);
      })
      .catch(() => {});
  }, []);

  const handleCheckForUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateStatus(null);
    try {
      const res = await checkForUpdates();
      setUpdateInfo(res);
    } catch {
      setUpdateStatus('Could not check GitHub for updates right now.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateInfo?.download_url) return;
    setInstallingUpdate(true);
    setUpdateStatus(
      updateInfo.has_direct_installer
        ? 'Downloading Windows installer...'
        : 'Opening latest GitHub build...'
    );
    try {
      const msg = await downloadAndRunUpdate(updateInfo.download_url);
      setUpdateStatus(msg);
    } catch (err) {
      setUpdateStatus(typeof err === 'string' ? err : 'Update download failed.');
    } finally {
      setInstallingUpdate(false);
    }
  };

  const persistWidgets = (next: DesktopWidget[]) => {
    setWidgets(next);
    saveStoredWidgets(next);
  };

  const saveConfig = async (next: ShellConfig) => {
    setConfig(next);
    await updateShellConfig(next);
  };

  const addSystemWidget = (kind: Exclude<BuiltinWidgetKind, 'custom'>) => {
    const presets: Record<Exclude<BuiltinWidgetKind, 'custom'>, Omit<DesktopWidget, 'id'>> = {
      calendar: { kind: 'calendar', title: 'Date & Clock', size: 'small', accent: '#0a84ff' },
      hardware: {
        kind: 'hardware',
        title: telemetry?.device_short_name || 'System',
        size: 'small',
        accent: '#30d158',
      },
      battery: { kind: 'battery', title: 'Battery', size: 'small', accent: '#30d158' },
      storage: { kind: 'storage', title: 'Storage (C:)', size: 'small', accent: '#5e5ce6' },
      notes: {
        kind: 'notes',
        title: 'Quick Notes',
        size: 'small',
        accent: '#ff9f0a',
        noteText: 'Type a quick note...',
      },
      shortcuts: { kind: 'shortcuts', title: 'Quick Launch', size: 'wide', accent: '#0a84ff' },
    };
    persistWidgets([...widgets, { id: `w-${Date.now()}`, ...presets[kind] }]);
  };

  const handleCreateCustomWidget = (e: React.FormEvent) => {
    e.preventDefault();
    const next: DesktopWidget = {
      id: `custom-${Date.now()}`,
      kind: 'custom',
      title: cwTitle.trim() || 'Custom Widget',
      size: cwSize,
      accent: cwAccent,
      metrics: cwMetrics.length ? cwMetrics : ['cpu', 'gpu'],
      launchTarget: cwLaunch || undefined,
      launchLabel:
        cwLaunch === 'action:browser'
          ? 'Open Browser'
          : cwLaunch === 'action:explorer'
          ? 'Open Files'
          : cwLaunch === 'action:messages'
          ? 'Open Messages'
          : cwLaunch
          ? 'Launch App'
          : undefined,
    };
    persistWidgets([...widgets, next]);
  };

  const filteredSections = SECTIONS.filter(
    (s) => !search.trim() || s.label.toLowerCase().includes(search.trim().toLowerCase())
  );

  const primaryDisk = telemetry?.disks?.[0] ?? {
    name: 'Windows SSD',
    mount_point: 'C:\\',
    used_gb: 342,
    total_gb: 1000,
  };

  return (
    <div className="w-full h-full select-none">
      <div className="w-full h-full rounded-[12px] liquid-glass-elevated overflow-hidden flex">
        {/* Authentic macOS System Settings Sidebar */}
        <aside className="w-[225px] mac-sidebar-surface border-r border-white/15 flex flex-col shrink-0">
          {/* Draggable Traffic Lights (All 3 Interactive: Close / Minimize / Maximize) */}
          <div
            data-tauri-drag-region
            onMouseDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              void currentWindowAction('drag');
            }}
            className="h-11 px-3.5 flex items-center shrink-0"
          >
            <div className="group/lights flex items-center gap-2">
              <button
                type="button"
                onClick={() => (onClose ? onClose() : hideCurrentWindow())}
                className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/20 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
                title="Close mymacOS System Settings"
              >
                <span className="opacity-0 group-hover/lights:opacity-100">×</span>
              </button>
              <button
                type="button"
                onClick={() => void currentWindowAction('minimize')}
                className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/20 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
                title="Minimize mymacOS System Settings"
              >
                <span className="opacity-0 group-hover/lights:opacity-100">−</span>
              </button>
              <button
                type="button"
                onClick={() => void currentWindowAction('maximize')}
                className="w-3 h-3 rounded-full bg-[#28c840] border border-black/20 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
                title="Maximize / Restore mymacOS System Settings"
              >
                <span className="opacity-0 group-hover/lights:opacity-100">+</span>
              </button>
            </div>
          </div>

          {/* Search Box */}
          <div className="px-3 pb-2.5 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[12px]">
              <Search className="w-3.5 h-3.5 opacity-55 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full bg-transparent focus:outline-none placeholder:opacity-55"
              />
            </div>
          </div>

          {/* User / Host PC Profile Card */}
          <div className="px-3 pb-2.5 shrink-0">
            <div className="p-2 rounded-xl bg-white/8 border border-white/10 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-white text-[12px] font-semibold shrink-0">
                PC
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[12.5px] font-semibold truncate">
                  {telemetry?.device_short_name || 'This PC'}
                </div>
                <div className="text-[10.5px] opacity-60 truncate">
                  {telemetry?.os_version || 'Windows'}
                </div>
              </div>
            </div>
          </div>

          {/* Category List */}
          <nav className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5 text-[12.5px]">
            {filteredSections.map((s) => {
              const Icon = s.icon;
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSection(s.id)}
                  className={`w-full px-2 py-1.5 rounded-[9px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#0a84ff] text-white font-medium' : 'hover:bg-white/10'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-[6px] flex items-center justify-center text-white shrink-0"
                    style={{ background: s.badgeColor }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Detail Pane */}
        <section className="flex-1 mac-pane-surface flex flex-col min-w-0">
          <div
            data-tauri-drag-region
            className="h-11 px-5 border-b border-white/12 flex items-center justify-between shrink-0"
          >
            <h2 className="text-[15px] font-semibold">
              {SECTIONS.find((s) => s.id === section)?.label}
            </h2>
            <span className="text-[11px] opacity-55">mymacOS System Settings</span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-[12.5px]">
            {/* 1. GENERAL */}
            {section === 'general' && (
              <>
                <div className="rounded-2xl p-4 liquid-pill space-y-2.5">
                  <div className="font-semibold text-[13.5px]">
                    About This {telemetry?.device_short_name || 'PC'}
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 text-[12px]">
                    <span className="opacity-65">Device</span>
                    <span className="text-right font-medium">{telemetry?.device_name || 'Windows PC'}</span>
                    <span className="opacity-65">System Name</span>
                    <span className="text-right font-medium">{telemetry?.system_name || 'Windows PC'}</span>
                    <span className="opacity-65">Processor</span>
                    <span className="text-right font-medium">{telemetry?.cpu_brand || 'Processor'}</span>
                    <span className="opacity-65">Graphics</span>
                    <span className="text-right font-medium">{telemetry?.gpu_name || 'Graphics'}</span>
                    <span className="opacity-65">Memory</span>
                    <span className="text-right font-medium">{(telemetry?.ram_total_gb ?? 16).toFixed(0)} GB</span>
                    <span className="opacity-65">Operating System</span>
                    <span className="text-right font-medium">{telemetry?.os_version || 'Windows'}</span>
                  </div>
                </div>

                {/* Software Update (macOS-style GitHub Releases & Builds Updater) */}
                <div className="rounded-2xl p-4 liquid-pill space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[13.5px] flex items-center gap-1.5">
                        <Download className="w-4 h-4 text-[#0a84ff]" />
                        <span>Software Update</span>
                      </div>
                      <div className="text-[11.5px] opacity-65">
                        Installed: mymacOS v{updateInfo?.current_version || '0.1.0'} · GitHub
                        Releases &amp; Builds
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={checkingUpdate}
                      onClick={() => void handleCheckForUpdates()}
                      className="px-3 py-1.5 rounded-lg bg-[#0a84ff] text-white font-medium hover:brightness-110 disabled:opacity-60 cursor-pointer flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                      <span>{checkingUpdate ? 'Checking…' : 'Check for Updates'}</span>
                    </button>
                  </div>

                  {updateInfo && (
                    <div className="rounded-xl p-3 bg-white/8 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[12.5px] flex items-center gap-1.5">
                            {!updateInfo.update_available && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#30d158] shrink-0" />
                            )}
                            <span className="truncate">{updateInfo.release_title}</span>
                          </div>
                          <div className="text-[11px] opacity-65">
                            Latest: {updateInfo.latest_version}
                            {updateInfo.published_at
                              ? ` · ${new Date(updateInfo.published_at).toLocaleDateString()}`
                              : ''}
                          </div>
                        </div>
                        {updateInfo.update_available && (
                          <button
                            type="button"
                            disabled={installingUpdate}
                            onClick={() => void handleInstallUpdate()}
                            className="px-3 py-1.5 rounded-lg bg-[#30d158] text-white font-semibold hover:brightness-110 disabled:opacity-60 cursor-pointer shrink-0"
                          >
                            {installingUpdate
                              ? 'Updating…'
                              : updateInfo.has_direct_installer
                              ? 'Download & Install'
                              : 'Open Latest Build'}
                          </button>
                        )}
                      </div>
                      {updateInfo.release_notes && (
                        <div className="text-[11.5px] opacity-75 whitespace-pre-line line-clamp-3">
                          {updateInfo.release_notes}
                        </div>
                      )}
                    </div>
                  )}

                  {updateStatus && (
                    <div className="text-[11.5px] text-sky-400 font-medium">{updateStatus}</div>
                  )}
                </div>

                <div className="rounded-2xl p-3.5 liquid-pill flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Welcome Splash Screen</div>
                    <div className="text-[11.5px] opacity-65">
                      Replay the animated startup welcome for {telemetry?.system_name || 'your PC'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => replaySplash()}
                    className="px-3 py-1.5 rounded-lg bg-[#0a84ff] text-white font-medium hover:brightness-110 cursor-pointer"
                  >
                    Replay Splash
                  </button>
                </div>

                <div className="rounded-2xl p-4 liquid-pill space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-[#0a84ff]" />
                      Storage ({primaryDisk.mount_point})
                    </span>
                    <span className="font-mono text-[11.5px] opacity-70">
                      {Math.round(primaryDisk.total_gb - primaryDisk.used_gb)} GB available of{' '}
                      {Math.round(primaryDisk.total_gb)} GB
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0a84ff]"
                      style={{
                        width: `${Math.round((primaryDisk.used_gb / Math.max(1, primaryDisk.total_gb)) * 100)}%`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => runSystemAction('storage_settings')}
                    className="pt-1 text-[#0a84ff] hover:underline flex items-center gap-1 text-[12px] cursor-pointer"
                  >
                    Open Windows Storage Settings <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <div className="rounded-2xl p-3.5 liquid-pill flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Windows Update</div>
                    <div className="text-[11.5px] opacity-65">
                      Check for {telemetry?.os_version || 'Windows'} &amp; {telemetry?.manufacturer || 'system'} drivers
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runSystemAction('windows_update')}
                    className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  >
                    Check Now
                  </button>
                </div>

                <div className="rounded-2xl p-4 liquid-pill space-y-2.5 border border-rose-400/20">
                  <div>
                    <div className="font-semibold">Return to Windows 11 UI</div>
                    <div className="text-[11.5px] opacity-65">
                      Exit or immediately force stop mymacOS and restore your native Windows taskbar &amp; desktop.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void quitShell()}
                      className="px-3 py-1.5 rounded-lg bg-white/14 hover:bg-white/22 font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Exit mymacOS
                    </button>
                    <button
                      type="button"
                      onClick={() => void forceStopShell()}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <OctagonX className="w-3.5 h-3.5" />
                      Force Stop mymacOS
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* 2. WI-FI & NETWORK */}
            {section === 'wifi' && (
              <div className="rounded-2xl p-4 liquid-pill space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Wi-Fi</div>
                    <div className="text-[11.5px] opacity-65">
                      {telemetry?.wifi_connected ? `Connected · ${telemetry.wifi_name}` : 'Disconnected'}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#30d158]/25 text-[#30d158] font-medium">
                    Active
                  </span>
                </div>
                <div className="border-t border-white/10 pt-3 flex items-center justify-between">
                  <span>Manage Networks, VPN &amp; Ethernet</span>
                  <button
                    type="button"
                    onClick={() => runSystemAction('wifi_settings')}
                    className="px-3 py-1.5 rounded-lg bg-[#0a84ff] text-white cursor-pointer"
                  >
                    Open Network Settings
                  </button>
                </div>
              </div>
            )}

            {/* 3. BLUETOOTH & DEVICES */}
            {section === 'bluetooth' && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 liquid-pill flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Bluetooth &amp; Paired Phones</div>
                    <div className="text-[11.5px] opacity-65">
                      Manage Bluetooth audio, mice, keyboards &amp; Phone Link
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runSystemAction('bluetooth_settings')}
                    className="px-3 py-1.5 rounded-lg bg-[#0a84ff] text-white cursor-pointer"
                  >
                    Manage Devices
                  </button>
                </div>
                <div className="rounded-2xl p-4 liquid-pill flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Precision Touchpad &amp; Gestures</div>
                    <div className="text-[11.5px] opacity-65">
                      Configure 3- and 4-finger Mission Control &amp; swipe gestures
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runSystemAction('touchpad_settings')}
                    className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  >
                    Touchpad Settings
                  </button>
                </div>
              </div>
            )}

            {/* 4. APPEARANCE — Liquid Glass Color Tint & Clarity Customizer */}
            {section === 'appearance' && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 liquid-pill space-y-3">
                  <div className="font-semibold">Liquid Glass Mode</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['dark', 'light'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          if (!config) return;
                          onThemeChange?.(mode);
                          const next = { ...config, glass_theme: mode };
                          applyLiquidGlassVars(next.glass_tint, next.glass_clarity, mode);
                          saveConfig(next);
                          runSystemAction('toggle_windows_dark_mode');
                        }}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          config?.glass_theme === mode
                            ? 'bg-[#0a84ff] border-sky-300/60 text-white'
                            : 'bg-white/8 border-white/15 hover:bg-white/14'
                        }`}
                      >
                        <div className="font-semibold capitalize">{mode} Glass</div>
                        <div className="text-[11px] opacity-75">
                          Syncs with Windows 11 appearance
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl p-4 liquid-pill space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Liquid Glass Color Tint</span>
                    <label className="flex items-center gap-1.5 text-[11.5px] opacity-80 cursor-pointer">
                      <span>Custom</span>
                      <input
                        type="color"
                        value={
                          config?.glass_tint?.startsWith('#') ? config.glass_tint : '#5f8fb0'
                        }
                        onChange={(e) => {
                          if (!config) return;
                          const next = { ...config, glass_tint: e.target.value };
                          applyLiquidGlassVars(
                            next.glass_tint,
                            next.glass_clarity,
                            next.glass_theme
                          );
                          saveConfig(next);
                        }}
                        className="w-6 h-6 rounded-full cursor-pointer bg-transparent border-0"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {GLASS_TINT_PRESETS.map((preset) => {
                      const active = (config?.glass_tint ?? 'clear') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            if (!config) return;
                            const next = { ...config, glass_tint: preset.id };
                            applyLiquidGlassVars(
                              next.glass_tint,
                              next.glass_clarity,
                              next.glass_theme
                            );
                            saveConfig(next);
                          }}
                          className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer ${
                            active
                              ? 'border-[#0a84ff] bg-[#0a84ff]/25'
                              : 'border-white/15 bg-white/6 hover:bg-white/12'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-white/50 shadow"
                            style={{ background: preset.swatch }}
                          />
                          <span className="text-[11px] truncate max-w-full">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-1 space-y-1.5">
                    <div className="flex justify-between text-[12px]">
                      <span className="opacity-75">Glass Translucency</span>
                      <span className="font-mono opacity-75">{config?.glass_clarity ?? 78}%</span>
                    </div>
                    <div className="mac-slider-wrap">
                      <div
                        className="mac-slider-fill"
                        style={{ width: `${config?.glass_clarity ?? 78}%` }}
                      />
                      <input
                        type="range"
                        min={25}
                        max={100}
                        value={config?.glass_clarity ?? 78}
                        onChange={(e) => {
                          if (!config) return;
                          const clarity = Number(e.target.value);
                          const next = { ...config, glass_clarity: clarity };
                          applyLiquidGlassVars(next.glass_tint, clarity, next.glass_theme);
                          saveConfig(next);
                        }}
                        className="mac-slider-input"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl p-4 liquid-pill flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Desktop Wallpaper</div>
                    <div className="text-[11.5px] opacity-65">Customize Windows 11 background image</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runSystemAction('personalization_settings')}
                    className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  >
                    Wallpaper Settings
                  </button>
                </div>
              </div>
            )}

            {/* 5. DESKTOP, DOCK & WIDGETS (Only place for Add/Edit Widgets + PC Right-Click!) */}
            {section === 'widgets' && (
              <div className="space-y-3.5">
                {/* Default Browser */}
                <div className="rounded-2xl p-3.5 liquid-pill space-y-2">
                  <div className="font-semibold">Default Dock Browser</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['edge', 'Edge'],
                        ['chrome', 'Chrome'],
                        ['firefox', 'Firefox'],
                      ] as [DefaultBrowser, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => config && saveConfig({ ...config, default_browser: id })}
                        className={`py-1.5 px-2 rounded-xl text-[12px] font-medium cursor-pointer ${
                          (config?.default_browser ?? 'edge') === id
                            ? 'bg-[#0a84ff] text-white'
                            : 'bg-white/10 hover:bg-white/16'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Add Built-in System Widgets */}
                <div className="rounded-2xl p-3.5 liquid-pill space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Add System Widget to Home Screen</span>
                    <span className="text-[11px] opacity-55">Also via Desktop Right-Click</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11.5px]">
                    {(
                      [
                        ['calendar', 'Date & Clock'],
                        ['hardware', 'CPU & GPU'],
                        ['battery', 'Battery'],
                        ['storage', 'Storage (C:)'],
                        ['notes', 'Quick Notes'],
                        ['shortcuts', 'Quick Launch'],
                      ] as const
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => addSystemWidget(kind)}
                        className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-[#0a84ff] hover:text-white transition-colors font-medium cursor-pointer"
                      >
                        + {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Create Custom Widget */}
                <form
                  onSubmit={handleCreateCustomWidget}
                  className="rounded-2xl p-3.5 liquid-pill space-y-2.5"
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[#0a84ff]" />
                    Create Custom System Widget
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={cwTitle}
                      onChange={(e) => setCwTitle(e.target.value)}
                      placeholder="Widget name"
                      className="col-span-2 px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff]"
                    />
                    <select
                      value={cwSize}
                      onChange={(e) => setCwSize(e.target.value as 'small' | 'wide')}
                      className="px-2 py-1.5 rounded-xl bg-neutral-900 text-white border border-white/15"
                    >
                      <option value="small">Small</option>
                      <option value="wide">Wide</option>
                    </select>
                  </div>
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
                    ).map(([m, label]) => {
                      const active = cwMetrics.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setCwMetrics((prev) =>
                              active ? prev.filter((x) => x !== m) : [...prev, m]
                            )
                          }
                          className={`px-2.5 py-0.5 rounded-full text-[11.5px] cursor-pointer ${
                            active ? 'bg-[#0a84ff] text-white' : 'bg-white/10 opacity-80'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={cwLaunch}
                      onChange={(e) => setCwLaunch(e.target.value)}
                      className="px-2.5 py-1 rounded-xl bg-neutral-900 text-white border border-white/15 text-[11.5px]"
                    >
                      <option value="">No Shortcut Button</option>
                      <option value="action:browser">Launch Browser</option>
                      <option value="action:explorer">Open Files</option>
                      <option value="action:messages">Open Messages</option>
                      <option value="wt.exe">Windows Terminal</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                      {ACCENTS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setCwAccent(hex)}
                          className="w-4 h-4 rounded-full border-2 cursor-pointer"
                          style={{
                            background: hex,
                            borderColor: cwAccent === hex ? '#fff' : 'transparent',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded-xl bg-[#0a84ff] text-white font-semibold cursor-pointer"
                  >
                    Add Custom Widget to Home Screen
                  </button>
                </form>

                {/* Manage Active Widgets */}
                <div className="rounded-2xl p-3.5 liquid-pill space-y-2">
                  <div className="font-semibold">Active Home Screen Widgets ({widgets.length})</div>
                  {widgets.length === 0 ? (
                    <div className="opacity-60 text-[12px]">No widgets placed on Home Screen.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {widgets.map((w) => (
                        <div
                          key={w.id}
                          className="px-2.5 py-1.5 rounded-xl bg-white/8 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ background: w.accent }}
                            />
                            <span className="truncate font-medium">{w.title}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                persistWidgets(
                                  widgets.map((x) =>
                                    x.id === w.id
                                      ? { ...x, size: x.size === 'small' ? 'wide' : 'small' }
                                      : x
                                  )
                                )
                              }
                              className="px-2 py-0.5 rounded-md bg-white/12 text-[11px] capitalize cursor-pointer"
                            >
                              {w.size}
                            </button>
                            <button
                              type="button"
                              onClick={() => persistWidgets(widgets.filter((x) => x.id !== w.id))}
                              className="p-1 rounded-md hover:bg-rose-500/80 text-rose-300 hover:text-white cursor-pointer"
                              title="Remove widget"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Taskbar & AppBar Integration */}
                <div className="rounded-2xl p-3.5 liquid-pill space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span>Hide Windows Taskbar while running</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!config) return;
                        const actual = await setWindowsTaskbarHidden(!config.taskbar_hidden);
                        saveConfig({ ...config, taskbar_hidden: actual });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                        config?.taskbar_hidden ? 'bg-[#0a84ff] text-white' : 'bg-white/12'
                      }`}
                    >
                      {config?.taskbar_hidden ? 'Hidden' : 'Visible'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span>Reserve Top Menu Bar Space (AppBar)</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!config) return;
                        const actual = await setAppBarReserved(!config.appbar_reserved);
                        saveConfig({ ...config, appbar_reserved: actual });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                        config?.appbar_reserved ? 'bg-[#0a84ff] text-white' : 'bg-white/12'
                      }`}
                    >
                      {config?.appbar_reserved ? 'Active' : 'Off'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span>Auto-minimize Dock when apps are open</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!config) return;
                        const nextAutoHide = !(config.dock_auto_hide ?? true);
                        saveConfig({ ...config, dock_auto_hide: nextAutoHide });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                        (config?.dock_auto_hide ?? true) ? 'bg-[#0a84ff] text-white' : 'bg-white/12'
                      }`}
                    >
                      {(config?.dock_auto_hide ?? true) ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div>
                      <div>Minimize Animation (Shrink into Pill)</div>
                      <div className="text-[11px] opacity-60">
                        Warp windows smoothly into the Dock Pill when minimizing or restoring
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!config) return;
                        const nextGenie = !(config.genie_animations ?? true);
                        saveConfig({ ...config, genie_animations: nextGenie });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer shrink-0 ${
                        (config?.genie_animations ?? true) ? 'bg-[#0a84ff] text-white' : 'bg-white/12'
                      }`}
                    >
                      {(config?.genie_animations ?? true) ? 'On' : 'Off'}
                    </button>
                  </div>
                  {(config?.genie_animations ?? true) && (
                    <div className="flex items-center justify-between border-t border-white/10 pt-2">
                      <span>Minimize Effect Style</span>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            ['genie', 'Genie Effect'],
                            ['scale', 'Scale Effect'],
                          ] as const
                        ).map(([styleId, label]) => {
                          const active = (config?.genie_style ?? 'genie') === styleId;
                          return (
                            <button
                              key={styleId}
                              type="button"
                              onClick={() => {
                                if (!config) return;
                                saveConfig({ ...config, genie_style: styleId });
                              }}
                              className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                                active ? 'bg-[#0a84ff] text-white' : 'bg-white/12 opacity-80'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 6. DISPLAYS & GPU */}
            {section === 'displays' && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 liquid-pill space-y-2">
                  <div className="flex justify-between font-semibold">
                    <span>Built-in Display Brightness</span>
                    <span className="font-mono opacity-70">{brightness}%</span>
                  </div>
                  <div className="mac-slider-wrap">
                    <div className="mac-slider-fill" style={{ width: `${brightness}%` }} />
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={brightness}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBrightness(val);
                        setSystemBrightness(val);
                      }}
                      className="mac-slider-input"
                    />
                  </div>
                </div>
                <div className="rounded-2xl p-4 liquid-pill space-y-2">
                  <div className="font-semibold">
                    {telemetry?.gpu_name || 'Graphics Processor'}
                  </div>
                  {telemetry && (telemetry.gpu_temp_c > 0 || telemetry.gpu_vram_total_mb > 0) ? (
                    <div className="text-[12px] opacity-70">
                      Load: {Math.round(telemetry.gpu_percent)}%
                      {telemetry.gpu_temp_c > 0 ? ` · Temp: ${Math.round(telemetry.gpu_temp_c)}°C` : ''}
                      {telemetry.gpu_vram_total_mb > 0
                        ? ` · VRAM: ${Math.round(telemetry.gpu_vram_used_mb)} / ${Math.round(telemetry.gpu_vram_total_mb)} MB`
                        : ''}
                    </div>
                  ) : (
                    <div className="text-[12px] opacity-70">
                      Active system graphics adapter on {telemetry?.device_short_name || 'this PC'}
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => runSystemAction('display_settings')}
                      className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                    >
                      Resolution &amp; HDR
                    </button>
                    {telemetry?.gpu_vendor === 'nvidia' && (
                      <button
                        type="button"
                        onClick={() => runSystemAction('nvidia_panel')}
                        className="px-3 py-1.5 rounded-lg bg-[#0a84ff] text-white cursor-pointer"
                      >
                        NVIDIA Control Panel
                      </button>
                    )}
                  </div>
                </div>

                {/* Multi-Monitor & Fullscreen Game / Video Behavior */}
                <div className="rounded-2xl p-4 liquid-pill space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold">Multi-Monitor &amp; Fullscreen</div>
                      <div className="text-[11.5px] opacity-65">
                        {displayCount} {displayCount === 1 ? 'display' : 'displays'} detected
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/12">
                      {displayCount > 1 ? 'Multi-Display Active' : 'Single Display'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div>
                      <div className="font-medium">Auto-hide Menu Bar &amp; Dock in Fullscreen</div>
                      <div className="text-[11px] opacity-60">
                        Automatically hides overlays during fullscreen games and videos
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!config) return;
                        saveConfig({
                          ...config,
                          fullscreen_auto_hide: !(config.fullscreen_auto_hide ?? true),
                        });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer shrink-0 ${
                        (config?.fullscreen_auto_hide ?? true)
                          ? 'bg-[#0a84ff] text-white'
                          : 'bg-white/12'
                      }`}
                    >
                      {(config?.fullscreen_auto_hide ?? true) ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div>
                      <div className="font-medium">Show Menu Bar on All Displays</div>
                      <div className="text-[11px] opacity-60">
                        Extends the Liquid Glass Menu Bar across every connected monitor
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!config) return;
                        saveConfig({
                          ...config,
                          multi_monitor_menubar: !(config.multi_monitor_menubar ?? true),
                        });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer shrink-0 ${
                        (config?.multi_monitor_menubar ?? true)
                          ? 'bg-[#0a84ff] text-white'
                          : 'bg-white/12'
                      }`}
                    >
                      {(config?.multi_monitor_menubar ?? true) ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div>
                      <div className="font-medium">Dock Follows Active Display</div>
                      <div className="text-[11px] opacity-60">
                        Moves the Dock &amp; Applications Fan to whichever monitor your cursor is on
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!config) return;
                        saveConfig({
                          ...config,
                          dock_follow_cursor_monitor: !(config.dock_follow_cursor_monitor ?? true),
                        });
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer shrink-0 ${
                        (config?.dock_follow_cursor_monitor ?? true)
                          ? 'bg-[#0a84ff] text-white'
                          : 'bg-white/12'
                      }`}
                    >
                      {(config?.dock_follow_cursor_monitor ?? true) ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 7. SOUND */}
            {section === 'sound' && (
              <div className="rounded-2xl p-4 liquid-pill space-y-3">
                <div className="flex justify-between font-semibold">
                  <span>Output Volume</span>
                  <span className="font-mono opacity-70">{volume}%</span>
                </div>
                <div className="mac-slider-wrap">
                  <div className="mac-slider-fill" style={{ width: `${volume}%` }} />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={volume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setVolume(val);
                      setSystemVolume(val);
                    }}
                    className="mac-slider-input"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => runSystemAction('sound_settings')}
                  className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                >
                  Open Windows Sound &amp; Input Devices
                </button>
              </div>
            )}

            {/* 8. BATTERY & POWER */}
            {section === 'battery' && (
              <div className="rounded-2xl p-4 liquid-pill space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold">Battery Level &amp; Live Estimate</div>
                    <div className="text-[11.5px] opacity-70 truncate">
                      {telemetry?.battery_estimate_detail ||
                        (telemetry?.is_charging ? 'Plugged in & Charging' : 'On Battery Power')}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[20px] font-light tabular-nums leading-tight">
                      {telemetry?.battery_percent ?? 92}%
                    </div>
                    {telemetry?.battery_estimate_short && (
                      <div className="text-[11px] font-medium text-sky-400 tabular-nums">
                        {telemetry.battery_estimate_short}
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Battery Health & Capacity Diagnostics */}
                <div className="rounded-xl p-3 bg-white/6 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium">Actual Battery Health</span>
                    <span className="font-semibold tabular-nums text-emerald-400">
                      {telemetry?.battery_health_percent
                        ? `${telemetry.battery_health_percent.toFixed(1)}%`
                        : '100%'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, telemetry?.battery_health_percent ?? 100)}%`,
                        background:
                          (telemetry?.battery_health_percent ?? 100) >= 80
                            ? '#30d158'
                            : (telemetry?.battery_health_percent ?? 100) >= 60
                              ? '#facc15'
                              : '#ff453a',
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div>
                      <div className="opacity-55">Capacity</div>
                      <div className="font-medium tabular-nums">
                        {telemetry?.battery_full_charge_mwh && telemetry?.battery_design_mwh
                          ? `${(telemetry.battery_full_charge_mwh / 1000).toFixed(1)} / ${(
                              telemetry.battery_design_mwh / 1000
                            ).toFixed(1)} Wh`
                          : 'Detected'}
                      </div>
                    </div>
                    <div>
                      <div className="opacity-55">Rated Full Life</div>
                      <div className="font-medium tabular-nums">
                        {telemetry?.battery_full_charge_minutes
                          ? (() => {
                              const mins = telemetry.battery_full_charge_minutes;
                              const h = Math.floor(mins / 60);
                              const m = mins % 60;
                              return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
                            })()
                          : 'Calibrating'}
                      </div>
                    </div>
                    <div>
                      <div className="opacity-55">
                        {telemetry?.battery_power_watts && telemetry.battery_power_watts > 0
                          ? telemetry.is_charging
                            ? 'Charge Rate'
                            : 'Live Draw'
                          : 'Cycle Count'}
                      </div>
                      <div className="font-medium tabular-nums">
                        {telemetry?.battery_power_watts && telemetry.battery_power_watts > 0
                          ? `${telemetry.battery_power_watts.toFixed(1)} W`
                          : telemetry?.battery_cycle_count
                            ? `${telemetry.battery_cycle_count} cycles`
                            : 'AC Idle'}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <div>
                    <div className="font-semibold">Low Battery Mode (LBM)</div>
                    <div className="text-[11.5px] opacity-65">
                      Enables Windows Energy Saver and displays yellow LBM badge in Menu Bar
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!config) return;
                      const next = !config.low_battery_mode;
                      await setLowBatteryMode(next);
                      setConfig({ ...config, low_battery_mode: next });
                      setPowerMode(next ? 'efficiency' : 'balanced');
                    }}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                      config?.low_battery_mode
                        ? 'bg-[#facc15] text-[#111827]'
                        : 'bg-white/12 hover:bg-white/20'
                    }`}
                  >
                    {config?.low_battery_mode ? 'LBM On' : 'Off'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['efficiency', 'Low Power'],
                      ['balanced', 'Balanced'],
                      ['performance', 'High Perf'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={async () => {
                        setPowerMode(id);
                        const enableLbm = id === 'efficiency';
                        await setLowBatteryMode(enableLbm);
                        if (config) setConfig({ ...config, low_battery_mode: enableLbm });
                      }}
                      className={`py-1.5 rounded-xl font-medium cursor-pointer ${
                        powerMode === id ? 'bg-[#0a84ff] text-white' : 'bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => runSystemAction('power_settings')}
                  className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                >
                  Screen &amp; Sleep Timers
                </button>
              </div>
            )}

            {/* 9. MESSAGES & PHONE LINK */}
            {section === 'messages' && (
              <div className="rounded-2xl p-4 liquid-pill space-y-3">
                <div className="font-semibold">SMS, RCS &amp; Multi-Protocol Messaging</div>
                <p className="opacity-70 leading-relaxed">
                  Connect iPhone via <strong>iMessage (iPhone Only · Phone Link)</strong>, Android via{' '}
                  <strong>Google Messages (RCS &amp; SMS)</strong>, or stay synced with{' '}
                  <strong>WhatsApp</strong> and <strong>Discord</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => runSystemAction('phone_link')}
                    className="px-3 py-1.5 rounded-lg bg-[#30d158] text-white cursor-pointer"
                  >
                    Pair iPhone (iMessage · Phone Link)
                  </button>
                  <button
                    type="button"
                    onClick={() => previewMessageBanner()}
                    className="px-3 py-1.5 rounded-lg liquid-pill cursor-pointer"
                  >
                    Preview Top Message Alert
                  </button>
                </div>
              </div>
            )}

            {/* 10. PRIVACY & HOTKEYS */}
            {section === 'privacy' && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 liquid-pill flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Windows Security &amp; Firewall</div>
                    <div className="text-[11.5px] opacity-65">Virus protection, BitLocker &amp; Defender</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runSystemAction('windows_security')}
                    className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  >
                    Open Security
                  </button>
                </div>
                <div className="rounded-2xl p-4 liquid-pill space-y-2">
                  <div className="font-semibold">Global Shell Hotkeys</div>
                  <div className="flex justify-between"><span>Application Search</span><kbd className="font-mono px-2 py-0.5 rounded bg-white/12">Alt + Space</kbd></div>
                  <div className="flex justify-between"><span>Messages Hub</span><kbd className="font-mono px-2 py-0.5 rounded bg-white/12">Alt + M</kbd></div>
                  <div className="flex justify-between text-amber-300"><span>Restore Windows Taskbar (Failsafe)</span><kbd className="font-mono px-2 py-0.5 rounded bg-white/12">Ctrl + Alt + Shift + R</kbd></div>
                  <div className="flex justify-between text-rose-300"><span>Force Stop mymacOS &amp; Return to Windows UI</span><kbd className="font-mono px-2 py-0.5 rounded bg-white/12">Ctrl + Alt + Shift + Q</kbd></div>
                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void quitShell()}
                      className="px-3 py-1.5 rounded-lg bg-white/14 hover:bg-white/22 font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Exit mymacOS
                    </button>
                    <button
                      type="button"
                      onClick={() => void forceStopShell()}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <OctagonX className="w-3.5 h-3.5" />
                      Force Stop mymacOS
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
