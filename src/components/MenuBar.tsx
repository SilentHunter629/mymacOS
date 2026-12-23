import React, { useEffect, useState } from 'react';
import {
  getSystemTelemetry,
  quitShell,
  runSystemAction,
  SystemTelemetry,
  toggleShellWindow,
} from '../lib/tauriBridge';

interface MenuBarProps {
  onToggleControlCenter?: () => void;
  onToggleSpotlight?: () => void;
  onOpenMessages?: () => void;
  onOpenSettings?: () => void;
  unreadMessages?: number;
}

export const MenuBar: React.FC<MenuBarProps> = ({
  onToggleControlCenter,
  onToggleSpotlight,
  onOpenMessages,
  onOpenSettings,
}) => {
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [clock, setClock] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const dateStr = now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const timeStr = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      setClock(`${dateStr}  ${timeStr}`);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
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

  const handleAction = async (action: string) => {
    setMenuOpen(false);
    await runSystemAction(action);
  };

  const battPct = Math.max(8, Math.min(100, telemetry?.battery_percent ?? 92));

  return (
    <div className="relative w-full h-[30px] px-3.5 flex items-center justify-between text-[13px] font-medium liquid-glass border-x-0 border-t-0 select-none">
      {/* Left: Crisp monochrome emblem + Active App + Native macOS Menu Items */}
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="px-1.5 py-0.5 rounded-[5px] hover:bg-white/15 transition-colors cursor-pointer flex items-center"
            title="mymacOS"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 1.4C9.5 1.4 10.6 2.1 11.4 3.2C10.2 3.9 9.7 5.2 10 6.5C10.3 7.8 11.4 8.6 12.6 8.8C12.2 10.4 11.1 13.7 9.5 13.7C8.8 13.7 8.4 13.2 7.7 13.2C7 13.2 6.5 13.7 5.8 13.7C4.2 13.7 2.8 10.1 2.8 7.5C2.8 4.8 4.4 3.4 6.1 3.4C6.8 3.4 7.3 3.9 7.8 3.9C8.2 3.9 8.9 3.3 9.8 3.3C9.3 2.2 8.7 1.4 8 1.4Z" />
              <path d="M8.9 0.5C9.7 0.5 10.4 0.9 10.6 1.6C9.8 1.8 9 1.4 8.7 0.7C8.7 0.6 8.8 0.5 8.9 0.5Z" />
            </svg>
          </button>

          {menuOpen && (
            <div
              className="fixed left-2.5 top-[34px] w-56 rounded-[12px] p-1 liquid-glass-elevated animate-glass-reveal z-50 text-[13px]"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings ? onOpenSettings() : toggleShellWindow('settings');
                }}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                About This Lenovo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings ? onOpenSettings() : toggleShellWindow('settings');
                }}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                System Settings...
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenMessages ? onOpenMessages() : toggleShellWindow('messages');
                }}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Messages (SMS &amp; RCS)
              </button>
              <button
                type="button"
                onClick={() => handleAction('task_manager')}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Force Quit...
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => handleAction('sleep')}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Sleep
              </button>
              <button
                type="button"
                onClick={() => handleAction('restart')}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Restart...
              </button>
              <button
                type="button"
                onClick={() => handleAction('lock')}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Lock Screen
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  quitShell();
                }}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-rose-500 hover:text-white transition-colors"
              >
                Quit mymacOS &amp; Restore Taskbar
              </button>
            </div>
          )}
        </div>

        <span className="font-semibold tracking-tight truncate max-w-[160px]">
          {telemetry?.active_app_name || 'Finder'}
        </span>

        <div className="hidden md:flex items-center gap-3.5 opacity-88 font-normal">
          {['File', 'Edit', 'View', 'Go', 'Window', 'Help'].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() =>
                item === 'Window'
                  ? toggleShellWindow('settings')
                  : handleAction('explorer')
              }
              className="hover:opacity-100 cursor-pointer"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Right: Authentic monochrome SF-style status icons */}
      <div className="flex items-center gap-3">
        {telemetry && (
          <button
            type="button"
            onClick={() =>
              onToggleControlCenter
                ? onToggleControlCenter()
                : toggleShellWindow('control-center')
            }
            className="hidden sm:inline-flex items-center text-[12px] opacity-80 hover:opacity-100 tabular-nums cursor-pointer"
            title={`${telemetry.cpu_brand} · ${telemetry.gpu_name}`}
          >
            U9 {Math.round(telemetry.cpu_percent)}% · RTX {Math.round(telemetry.gpu_temp_c)}°C
          </button>
        )}

        {/* Wi-Fi */}
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="opacity-90">
          <path d="M5 12.55a11 11 0 0 1 14.08 0" />
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
          <circle cx="12" cy="20" r="1.1" fill="currentColor" stroke="none" />
        </svg>

        {/* Spotlight */}
        <button
          type="button"
          onClick={() =>
            onToggleSpotlight ? onToggleSpotlight() : toggleShellWindow('spotlight')
          }
          className="p-0.5 rounded hover:bg-white/15 opacity-90 hover:opacity-100 cursor-pointer"
          title="Spotlight Search (Alt + Space)"
        >
          <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <line x1="16.5" y1="16.5" x2="21" y2="21" />
          </svg>
        </button>

        {/* Authentic macOS Control Center Dual-Toggle Glyph */}
        <button
          type="button"
          onClick={() =>
            onToggleControlCenter
              ? onToggleControlCenter()
              : toggleShellWindow('control-center')
          }
          className="p-0.5 rounded hover:bg-white/15 opacity-90 hover:opacity-100 cursor-pointer"
          title="Control Center"
        >
          <svg width="15" height="14" viewBox="0 0 20 18" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="1.5" y="2" width="17" height="5.5" rx="2.75" />
            <circle cx="14.5" cy="4.75" r="1.9" fill="currentColor" stroke="none" />
            <rect x="1.5" y="10.5" width="17" height="5.5" rx="2.75" />
            <circle cx="5.5" cy="13.25" r="1.9" fill="currentColor" stroke="none" />
          </svg>
        </button>

        {/* Authentic macOS Battery Capsule */}
        <div className="hidden sm:flex items-center gap-1.5 opacity-90">
          <span className="text-[12px] tabular-nums opacity-80">{battPct}%</span>
          <svg width="23" height="12" viewBox="0 0 25 12" fill="none">
            <rect x="0.75" y="0.75" width="20.5" height="10.5" rx="3" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.2" />
            <rect x="2.5" y="2.5" width={(17 * battPct) / 100} height="7" rx="1.4" fill="currentColor" />
            <path d="M23 4.2V7.8C23.7 7.5 24.2 6.8 24.2 6C24.2 5.2 23.7 4.5 23 4.2Z" fill="currentColor" fillOpacity="0.65" />
          </svg>
        </div>

        <button
          type="button"
          onClick={() =>
            onToggleControlCenter
              ? onToggleControlCenter()
              : toggleShellWindow('control-center')
          }
          className="tabular-nums opacity-95 hover:opacity-100 cursor-pointer"
        >
          {clock}
        </button>
      </div>
    </div>
  );
};
