import React, { useEffect, useState } from 'react';
import {
  Cpu,
  EyeOff,
  Keyboard,
  Layers,
  MessageSquare,
  Monitor,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  getShellConfig,
  getSystemTelemetry,
  hideCurrentWindow,
  setAppBarReserved,
  setWindowsTaskbarHidden,
  ShellConfig,
  SystemTelemetry,
  updateShellConfig,
} from '../lib/tauriBridge';

interface SettingsAppProps {
  onClose?: () => void;
  onThemeChange?: (theme: 'dark' | 'light') => void;
}

export const SettingsApp: React.FC<SettingsAppProps> = ({
  onClose,
  onThemeChange,
}) => {
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [config, setConfig] = useState<ShellConfig | null>(null);

  useEffect(() => {
    Promise.all([getSystemTelemetry(), getShellConfig()])
      .then(([t, c]) => {
        setTelemetry(t);
        setConfig(c);
      })
      .catch(() => {});
  }, []);

  const save = async (next: ShellConfig) => {
    setConfig(next);
    await updateShellConfig(next);
  };

  return (
    <div className="w-full h-full p-2 select-none">
      <div className="w-full h-full rounded-[26px] liquid-glass-elevated overflow-hidden flex flex-col">
        {/* Titlebar */}
        <div
          data-tauri-drag-region
          className="h-12 px-4 flex items-center justify-between border-b border-white/15 shrink-0"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onClose ? onClose() : hideCurrentWindow())}
              className="w-3.5 h-3.5 rounded-full bg-[#ff5f57] border border-black/20 hover:brightness-110 cursor-pointer"
              title="Close Settings"
            />
            <span className="w-3.5 h-3.5 rounded-full bg-[#febc2e] border border-black/20" />
            <span className="w-3.5 h-3.5 rounded-full bg-[#28c840] border border-black/20" />
            <span className="ml-2 font-semibold text-[14px]">mymacOS Settings</span>
          </div>
          <span className="text-[11.5px] opacity-65">Liquid Glass Edition v0.1</span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* About This Lenovo */}
          <div className="rounded-2xl p-4 liquid-pill flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center shadow-lg border border-white/40">
                <Monitor className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="text-[15px] font-semibold">Lenovo Windows 11 Pro</div>
                <div className="text-[12px] opacity-75">
                  {telemetry?.cpu_brand || 'Intel Core Ultra 9'} ·{' '}
                  {telemetry?.gpu_name || 'NVIDIA GeForce RTX 5070 Laptop'}
                </div>
                <div className="text-[11.5px] opacity-60 mt-0.5">
                  {telemetry?.os_version || 'Windows 11 Pro'} ·{' '}
                  {(telemetry?.ram_total_gb ?? 32).toFixed(0)} GB RAM
                </div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/35 text-emerald-200 text-[11.5px] font-medium flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              Hardware Ready
            </span>
          </div>

          {/* Liquid Glass Appearance */}
          <div className="rounded-2xl p-4 liquid-pill space-y-3">
            <div className="text-[13px] font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-300" />
              Liquid Glass Appearance
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['dark', 'light'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (!config) return;
                    onThemeChange?.(mode);
                    save({ ...config, glass_theme: mode });
                  }}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    config?.glass_theme === mode
                      ? 'bg-[#0a84ff] border-sky-300/60 text-white shadow'
                      : 'bg-white/8 border-white/15 hover:bg-white/14'
                  }`}
                >
                  <div className="text-[13px] font-semibold capitalize">
                    Liquid Glass {mode}
                  </div>
                  <div className="text-[11px] opacity-75">
                    {mode === 'dark'
                      ? 'Obsidian translucent blur with specular edges'
                      : 'Frosted crystal ice with luminous highlights'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Default Browser (Edge / Chrome / Firefox) */}
          <div className="rounded-2xl p-4 liquid-pill space-y-3">
            <div className="text-[13px] font-semibold">Default Dock Browser</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['edge', 'Microsoft Edge'],
                  ['chrome', 'Google Chrome'],
                  ['firefox', 'Firefox'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (!config) return;
                    save({ ...config, default_browser: id });
                  }}
                  className={`py-2 px-3 rounded-xl border text-[12.5px] font-medium transition-all cursor-pointer ${
                    (config?.default_browser ?? 'edge') === id
                      ? 'bg-[#0a84ff] border-sky-300/60 text-white shadow'
                      : 'bg-white/8 border-white/15 hover:bg-white/14'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Windows Shell Integration */}
          <div className="rounded-2xl p-4 liquid-pill space-y-3">
            <div className="text-[13px] font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-300" />
              Windows 11 Shell Integration
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 opacity-75" />
                  Hide Windows Taskbar while running
                </div>
                <div className="text-[11.5px] opacity-65">
                  Automatically restored whenever you quit mymacOS
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!config) return;
                  const actual = await setWindowsTaskbarHidden(!config.taskbar_hidden);
                  save({ ...config, taskbar_hidden: actual });
                }}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer ${
                  config?.taskbar_hidden ? 'bg-sky-500 text-white' : 'bg-white/15'
                }`}
              >
                {config?.taskbar_hidden ? 'Hidden' : 'Visible'}
              </button>
            </div>

            <div className="flex items-center justify-between py-1 border-t border-white/10 pt-2.5">
              <div>
                <div className="text-[13px] font-medium">
                  Reserve Top Menu Bar Screen Space (Win32 AppBar)
                </div>
                <div className="text-[11.5px] opacity-65">
                  Maximized Windows apps stop cleanly below the 34px mymacOS bar
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!config) return;
                  const actual = await setAppBarReserved(!config.appbar_reserved);
                  save({ ...config, appbar_reserved: actual });
                }}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer ${
                  config?.appbar_reserved ? 'bg-sky-500 text-white' : 'bg-white/15'
                }`}
              >
                {config?.appbar_reserved ? 'Active' : 'Off'}
              </button>
            </div>
          </div>

          {/* Messaging Protocol Info */}
          <div className="rounded-2xl p-4 liquid-pill space-y-2">
            <div className="text-[13px] font-semibold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-300" />
              SMS, RCS &amp; Multi-Protocol Messaging
            </div>
            <p className="text-[12px] opacity-75 leading-relaxed">
              mymacOS Messages connects to <strong>Google Messages (RCS &amp; SMS)</strong>,{' '}
              <strong>Windows Phone Link (iPhone &amp; Android SMS)</strong>,{' '}
              <strong>Beeper</strong>, <strong>WhatsApp</strong>, <strong>Telegram</strong>, and{' '}
              <strong>Discord</strong> using persistent native WebView2 sessions so your phone
              stays paired across restarts.
            </p>
          </div>

          {/* Global Shortcuts & Failsafe */}
          <div className="rounded-2xl p-4 liquid-pill space-y-2">
            <div className="text-[13px] font-semibold flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-amber-300" />
              Global Hotkeys &amp; Failsafe
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/8">
                <span>Spotlight Search</span>
                <kbd className="font-mono px-2 py-0.5 rounded bg-white/15">Alt + Space</kbd>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/8">
                <span>Open Messages Hub</span>
                <kbd className="font-mono px-2 py-0.5 rounded bg-white/15">Alt + M</kbd>
              </div>
              <div className="sm:col-span-2 flex items-center justify-between px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-300" />
                  Emergency Restore Windows Taskbar
                </span>
                <kbd className="font-mono px-2 py-0.5 rounded bg-white/15">
                  Ctrl + Alt + Shift + R
                </kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
