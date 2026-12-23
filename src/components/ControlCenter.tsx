import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Eye,
  EyeOff,
  LayoutPanelTop,
  MessageSquare,
  Moon,
  Sun,
  Volume2,
  Wifi,
} from 'lucide-react';
import {
  getShellConfig,
  getSystemTelemetry,
  runSystemAction,
  setAppBarReserved,
  setSystemBrightness,
  setSystemVolume,
  setWindowsTaskbarHidden,
  ShellConfig,
  SystemTelemetry,
  toggleShellWindow,
  updateShellConfig,
} from '../lib/tauriBridge';

interface ControlCenterProps {
  onThemeChange?: (theme: 'dark' | 'light') => void;
  onOpenMessages?: () => void;
}

export const ControlCenter: React.FC<ControlCenterProps> = ({
  onThemeChange,
  onOpenMessages,
}) => {
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [config, setConfig] = useState<ShellConfig | null>(null);
  const [volume, setVolume] = useState(68);
  const [brightness, setBrightness] = useState(84);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [t, c] = await Promise.all([getSystemTelemetry(), getShellConfig()]);
        if (mounted) {
          setTelemetry(t);
          setConfig(c);
          setVolume(t.volume_percent);
          setBrightness(t.brightness_percent);
        }
      } catch {
        // Ignore transient errors
      }
    };
    load();
    const id = setInterval(async () => {
      try {
        const t = await getSystemTelemetry();
        if (mounted) setTelemetry(t);
      } catch {
        // Ignore
      }
    }, 2200);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const handleToggleTaskbar = async () => {
    if (!config) return;
    const actual = await setWindowsTaskbarHidden(!config.taskbar_hidden);
    const updated: ShellConfig = { ...config, taskbar_hidden: actual };
    setConfig(updated);
    await updateShellConfig(updated);
  };

  const handleToggleAppBar = async () => {
    if (!config) return;
    const actual = await setAppBarReserved(!config.appbar_reserved);
    const updated: ShellConfig = { ...config, appbar_reserved: actual };
    setConfig(updated);
    await updateShellConfig(updated);
  };

  const handleToggleTheme = async () => {
    if (!config) return;
    const nextTheme = config.glass_theme === 'dark' ? 'light' : 'dark';
    const updated: ShellConfig = { ...config, glass_theme: nextTheme };
    setConfig(updated);
    onThemeChange?.(nextTheme);
    await updateShellConfig(updated);
    await runSystemAction('toggle_windows_dark_mode');
  };

  return (
    <div className="w-full h-full p-2.5 select-none">
      <div className="w-full rounded-[22px] p-3 liquid-glass-elevated animate-glass-reveal space-y-2.5 text-[12.5px]">
        {/* Top Bento Row */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[16px] p-2.5 liquid-pill space-y-2.5">
            <button
              type="button"
              onClick={() => runSystemAction('wifi_settings')}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-[#0a84ff] flex items-center justify-center text-white shrink-0">
                <Wifi className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold">Wi-Fi</div>
                <div className="text-[11px] opacity-60 truncate">
                  {telemetry?.wifi_name || 'Connected'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => runSystemAction('bluetooth_settings')}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-[#0a84ff] flex items-center justify-center text-white shrink-0">
                <Bluetooth className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold">Bluetooth</div>
                <div className="text-[11px] opacity-60 truncate">
                  {telemetry?.bluetooth_enabled ? 'Phone Link' : 'Off'}
                </div>
              </div>
            </button>
          </div>

          <div className="grid grid-rows-2 gap-2.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              className="rounded-[16px] px-2.5 py-2 liquid-pill flex items-center gap-2.5 cursor-pointer text-left"
            >
              <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                {config?.glass_theme === 'light' ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </span>
              <div className="leading-tight min-w-0">
                <div className="font-semibold">Appearance</div>
                <div className="text-[11px] opacity-60 capitalize">
                  {config?.glass_theme || 'dark'} Glass
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')
              }
              className="rounded-[16px] px-2.5 py-2 liquid-pill flex items-center gap-2.5 cursor-pointer text-left"
            >
              <span className="w-7 h-7 rounded-full bg-[#30d158] flex items-center justify-center text-white shrink-0">
                <MessageSquare className="w-3.5 h-3.5" />
              </span>
              <div className="leading-tight min-w-0">
                <div className="font-semibold">Messages</div>
                <div className="text-[11px] opacity-60">SMS &amp; RCS</div>
              </div>
            </button>
          </div>
        </div>

        {/* Display Brightness Pill Slider (macOS inset icon style) */}
        <div className="rounded-[16px] p-2.5 liquid-pill space-y-1.5">
          <div className="flex items-center justify-between font-semibold">
            <span>Display</span>
            <span className="font-normal opacity-60 tabular-nums">{brightness}%</span>
          </div>
          <div className="mac-slider-wrap">
            <div className="mac-slider-fill" style={{ width: `${brightness}%` }} />
            <Sun
              className="w-3.5 h-3.5 pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 z-10"
              style={{ color: 'var(--slider-icon)' }}
            />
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

        {/* Sound Volume Pill Slider (macOS inset icon style) */}
        <div className="rounded-[16px] p-2.5 liquid-pill space-y-1.5">
          <div className="flex items-center justify-between font-semibold">
            <span>Sound</span>
            <span className="font-normal opacity-60 tabular-nums">{volume}%</span>
          </div>
          <div className="mac-slider-wrap">
            <div className="mac-slider-fill" style={{ width: `${volume}%` }} />
            <Volume2
              className="w-3.5 h-3.5 pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 z-10"
              style={{ color: 'var(--slider-icon)' }}
            />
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
        </div>

        {/* Subtle Lenovo Hardware Telemetry Row */}
        <div className="rounded-[16px] px-3 py-2.5 liquid-pill flex items-center justify-between">
          <span className="opacity-70">Lenovo Pro</span>
          <span className="font-mono text-[11.5px] tabular-nums opacity-90">
            U9 {Math.round(telemetry?.cpu_percent ?? 14)}% · RTX{' '}
            {Math.round(telemetry?.gpu_percent ?? 18)}% ·{' '}
            {Math.round(telemetry?.gpu_temp_c ?? 44)}°C
          </span>
        </div>

        {/* Safe Windows Shell Toggles */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleToggleTaskbar}
            className={`rounded-[14px] px-2.5 py-2 text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              config?.taskbar_hidden ? 'bg-[#0a84ff] text-white' : 'liquid-pill'
            }`}
          >
            {config?.taskbar_hidden ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            {config?.taskbar_hidden ? 'Show Taskbar' : 'Hide Taskbar'}
          </button>

          <button
            type="button"
            onClick={handleToggleAppBar}
            className={`rounded-[14px] px-2.5 py-2 text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              config?.appbar_reserved ? 'bg-[#0a84ff] text-white' : 'liquid-pill'
            }`}
          >
            <LayoutPanelTop className="w-3.5 h-3.5" />
            {config?.appbar_reserved ? 'AppBar On' : 'Reserve Bar'}
          </button>
        </div>
      </div>
    </div>
  );
};
