import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Cpu,
  Eye,
  EyeOff,
  Flame,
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
        // Ignore transient fetch errors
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
    }, 2000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const handleToggleTaskbar = async () => {
    if (!config) return;
    const next = !config.taskbar_hidden;
    const actual = await setWindowsTaskbarHidden(next);
    const updated: ShellConfig = { ...config, taskbar_hidden: actual };
    setConfig(updated);
    await updateShellConfig(updated);
  };

  const handleToggleAppBar = async () => {
    if (!config) return;
    const next = !config.appbar_reserved;
    const actual = await setAppBarReserved(next);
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
      <div className="w-full rounded-[26px] p-3.5 liquid-glass-elevated animate-glass-reveal space-y-3">
        {/* Top Row: Connectivity + Quick Modes */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl p-2.5 liquid-pill space-y-2">
            <button
              type="button"
              onClick={() => runSystemAction('wifi_settings')}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-sky-500/85 flex items-center justify-center text-white shadow">
                <Wifi className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold leading-tight">Wi-Fi</div>
                <div className="text-[11px] opacity-70 truncate">
                  {telemetry?.wifi_name || 'Connected'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => runSystemAction('bluetooth_settings')}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-blue-500/85 flex items-center justify-center text-white shadow">
                <Bluetooth className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold leading-tight">Bluetooth</div>
                <div className="text-[11px] opacity-70">
                  {telemetry?.bluetooth_enabled ? 'On · Phone Link' : 'Off'}
                </div>
              </div>
            </button>
          </div>

          <div className="grid grid-rows-2 gap-2.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              className="rounded-2xl px-3 py-2 liquid-pill flex items-center gap-2.5 cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-indigo-500/80 flex items-center justify-center text-white shadow">
                {config?.glass_theme === 'light' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </span>
              <div>
                <div className="text-[12.5px] font-semibold leading-tight">Liquid Glass</div>
                <div className="text-[11px] opacity-70 capitalize">
                  {config?.glass_theme || 'dark'} Mode
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')
              }
              className="rounded-2xl px-3 py-2 liquid-pill flex items-center gap-2.5 cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-emerald-500/85 flex items-center justify-center text-white shadow">
                <MessageSquare className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[12.5px] font-semibold leading-tight">Messages</div>
                <div className="text-[11px] opacity-70">SMS · RCS · Hub</div>
              </div>
            </button>
          </div>
        </div>

        {/* Display Brightness Slider */}
        <div className="rounded-2xl p-3 liquid-pill space-y-1.5">
          <div className="flex items-center justify-between text-[12px] font-medium">
            <span className="flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-300" />
              Display Brightness
            </span>
            <span className="font-mono tabular-nums opacity-75">{brightness}%</span>
          </div>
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
            className="w-full glass-slider"
          />
        </div>

        {/* Audio Volume Slider */}
        <div className="rounded-2xl p-3 liquid-pill space-y-1.5">
          <div className="flex items-center justify-between text-[12px] font-medium">
            <span className="flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-sky-300" />
              Sound Volume
            </span>
            <span className="font-mono tabular-nums opacity-75">{volume}%</span>
          </div>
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
            className="w-full glass-slider"
          />
        </div>

        {/* Lenovo Core Ultra 9 + RTX 5070 Live Hardware Card */}
        <div className="rounded-2xl p-3 liquid-pill space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-sky-300" />
              Lenovo Hardware Telemetry
            </span>
            <span className="text-[11px] font-mono text-emerald-300 flex items-center gap-1">
              <Flame className="w-3 h-3" />
              {Math.round(telemetry?.gpu_temp_c ?? 44)}°C
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/10 py-1.5 px-1">
              <div className="text-[10px] opacity-70">Core Ultra 9</div>
              <div className="text-[13px] font-mono font-semibold tabular-nums">
                {Math.round(telemetry?.cpu_percent ?? 14)}%
              </div>
            </div>
            <div className="rounded-xl bg-white/10 py-1.5 px-1">
              <div className="text-[10px] opacity-70">RTX 5070</div>
              <div className="text-[13px] font-mono font-semibold tabular-nums text-emerald-300">
                {Math.round(telemetry?.gpu_percent ?? 18)}%
              </div>
            </div>
            <div className="rounded-xl bg-white/10 py-1.5 px-1">
              <div className="text-[10px] opacity-70">Memory</div>
              <div className="text-[13px] font-mono font-semibold tabular-nums">
                {(telemetry?.ram_used_gb ?? 11.4).toFixed(1)}G
              </div>
            </div>
          </div>
        </div>

        {/* Shell Integration Controls (Safe & Reversible) */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleToggleTaskbar}
            className={`rounded-2xl px-3 py-2 text-[12px] font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              config?.taskbar_hidden
                ? 'bg-sky-500/80 border-sky-300/60 text-white'
                : 'liquid-pill'
            }`}
          >
            {config?.taskbar_hidden ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            {config?.taskbar_hidden ? 'Show Win Taskbar' : 'Hide Win Taskbar'}
          </button>

          <button
            type="button"
            onClick={handleToggleAppBar}
            className={`rounded-2xl px-3 py-2 text-[12px] font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              config?.appbar_reserved
                ? 'bg-sky-500/80 border-sky-300/60 text-white'
                : 'liquid-pill'
            }`}
          >
            <LayoutPanelTop className="w-3.5 h-3.5" />
            {config?.appbar_reserved ? 'AppBar Active' : 'Reserve Top Bar'}
          </button>
        </div>
      </div>
    </div>
  );
};
