import React, { useEffect, useState } from 'react';
import {
  forceStopShell,
  getSystemTelemetry,
  isTauriRuntime,
  openActiveAppMenu,
  openShellMenu,
  quitShell,
  runSystemAction,
  SystemTelemetry,
  toggleShellWindow,
} from '../lib/tauriBridge';

interface MenuBarProps {
  onToggleControlCenter?: () => void;
  onToggleNotificationCenter?: () => void;
  onToggleSpotlight?: () => void;
  onOpenMessages?: () => void;
  onOpenSettings?: () => void;
  unreadMessages?: number;
}

export const MenuBar: React.FC<MenuBarProps> = ({
  onToggleControlCenter,
  onToggleNotificationCenter,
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

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-mymacos-menu]')) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const handleAction = async (action: string) => {
    setMenuOpen(false);
    await runSystemAction(action);
  };

  const handleShellMenuTrigger = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (isTauriRuntime()) {
      void openShellMenu();
    } else {
      setMenuOpen((prev) => !prev);
    }
  };

  const battPct = Math.max(8, Math.min(100, telemetry?.battery_percent ?? 92));

  return (
    <div className="relative w-full h-full px-3 flex items-center justify-between gap-2 text-[12.5px] font-medium liquid-glass border-x-0 border-t-0 select-none overflow-hidden">
      {/* Left: Crisp monochrome emblem + Active App + Native macOS Menu Items */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative shrink-0" data-mymacos-menu>
          <button
            type="button"
            onClick={() => handleShellMenuTrigger()}
            onContextMenu={(e) => handleShellMenuTrigger(e)}
            className="px-1.5 py-0.5 rounded-[5px] hover:bg-white/15 transition-colors cursor-pointer flex items-center gap-1"
            title="mymacOS Menu (Exit / Force Stop mymacOS & Return to Windows UI)"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12.2 2.2c.6 0 1 .4 1 1v2.2h-1.8V3.2c0-.6.3-1 .8-1z" />
              <path d="M14.1 2.4c1.6-.2 3 .4 3.7 1.6-1.3.8-2.8.8-4.1.1-.1-.7.1-1.3.4-1.7z" />
              <path d="M12 6.2c-1.1 0-1.9.6-2.8.6-2.9 0-5.4 2.4-5.4 6.2 0 4.2 2.7 8.4 5.9 8.4 1 0 1.6-.5 2.3-.5.7 0 1.3.5 2.3.5 2.3 0 4.3-2 5.3-4.6-1.2-.2-2.1-1-2.2-2.2 1.1-.6 1.7-1.5 1.7-2.6 0-1.1-.6-2-1.7-2.5.1-1 .8-1.9 1.8-2.3-1-.7-2.2-1-3.4-1-1 0-1.6.5-1.8.5-.2 0-.8-.5-2-.5z" />
            </svg>
            <span className="text-[10px] font-semibold tracking-tight leading-none opacity-80">
              mymacOS
            </span>
          </button>

          {!isTauriRuntime() && menuOpen && (
            <div
              className="fixed left-2.5 top-[34px] w-60 rounded-[12px] p-1 solid-panel-surface animate-glass-reveal z-50 text-[13px]"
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
                mymacOS System Settings...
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
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Exit mymacOS (Windows UI)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  forceStopShell();
                }}
                className="w-full text-left px-2.5 py-1 rounded-[7px] text-rose-400 hover:bg-rose-500 hover:text-white transition-colors font-semibold"
              >
                Force Stop mymacOS
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onContextMenu={(e) => {
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            void openActiveAppMenu(Math.round(rect.left));
          }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            void openActiveAppMenu(Math.round(rect.left));
          }}
          className="font-semibold tracking-tight truncate max-w-[170px] px-1.5 py-0.5 rounded-[5px] hover:bg-white/15 transition-colors cursor-pointer"
          title="Right-click or click to Exit or Force Stop current app"
        >
          {telemetry?.active_app_name &&
          telemetry.active_app_name.trim().toLowerCase() !== 'mymacos'
            ? telemetry.active_app_name
            : 'Files'}
        </button>

        <div className="hidden md:flex items-center gap-3 opacity-85 font-normal">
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
      <div className="flex items-center gap-2.5 shrink-0">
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
            onToggleNotificationCenter
              ? onToggleNotificationCenter()
              : toggleShellWindow('notification-center')
          }
          className="tabular-nums opacity-95 hover:opacity-100 cursor-pointer"
          title="Notification Center"
        >
          {clock}
        </button>
      </div>
    </div>
  );
};
