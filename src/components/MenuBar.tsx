import React, { useEffect, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Cpu,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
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
  unreadMessages = 3,
}) => {
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [clock, setClock] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const formatted = now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const time = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      setClock(`${formatted}  ${time}`);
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
    const id = setInterval(poll, 2000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const handleAction = async (action: string) => {
    setMenuOpen(false);
    await runSystemAction(action);
  };

  return (
    <div className="relative w-full h-[34px] px-3 flex items-center justify-between text-[13px] font-medium liquid-glass border-x-0 border-t-0 select-none">
      {/* Left: Brand orb + active app + menus */}
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
            title="mymacOS Menu"
          >
            <span
              className="w-3.5 h-3.5 rounded-full inline-block shadow-sm border border-white/60"
              style={{
                background:
                  'radial-gradient(circle at 30% 30%, #ffffff 0%, #7dd3fc 42%, #2563eb 100%)',
              }}
            />
            <span className="font-semibold tracking-tight">mymacOS</span>
          </button>

          {menuOpen && (
            <div
              className="fixed left-2.5 top-[38px] w-56 rounded-2xl p-1.5 liquid-glass-elevated animate-glass-reveal z-50 text-[13px]"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings ? onOpenSettings() : toggleShellWindow('settings');
                }}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                About This Lenovo &amp; Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenMessages ? onOpenMessages() : toggleShellWindow('messages');
                }}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                Open Messages (SMS / RCS)
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => handleAction('task_manager')}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                Force Quit / Task Manager
              </button>
              <button
                type="button"
                onClick={() => handleAction('nvidia_panel')}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                NVIDIA RTX Control
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => handleAction('lock')}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                Lock Screen
              </button>
              <button
                type="button"
                onClick={() => handleAction('sleep')}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                Sleep
              </button>
              <button
                type="button"
                onClick={() => handleAction('restart')}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-sky-500/70 transition-colors"
              >
                Restart...
              </button>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  quitShell();
                }}
                className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-rose-500/75 text-rose-200 transition-colors"
              >
                Quit mymacOS &amp; Restore Taskbar
              </button>
            </div>
          )}
        </div>

        <span className="font-semibold px-2 py-0.5 rounded-full bg-white/10 truncate max-w-[160px]">
          {telemetry?.active_app_name || 'Finder'}
        </span>

        <div className="hidden md:flex items-center gap-0.5 text-white/80">
          {['File', 'Edit', 'View', 'Window', 'Help'].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() =>
                item === 'Window'
                  ? toggleShellWindow('settings')
                  : handleAction('explorer')
              }
              className="px-2 py-0.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Right: Hardware telemetry + Messages + Spotlight + Control Center + Clock */}
      <div className="flex items-center gap-1.5">
        {telemetry && (
          <button
            type="button"
            onClick={() =>
              onToggleControlCenter
                ? onToggleControlCenter()
                : toggleShellWindow('control-center')
            }
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full liquid-pill text-[11.5px] font-mono tabular-nums cursor-pointer"
            title={`${telemetry.cpu_brand} • ${telemetry.gpu_name}`}
          >
            <Cpu className="w-3.5 h-3.5 text-sky-300" />
            <span>{Math.round(telemetry.cpu_percent)}%</span>
            <span className="opacity-40">|</span>
            <span className="text-emerald-300">
              RTX {Math.round(telemetry.gpu_percent)}% · {Math.round(telemetry.gpu_temp_c)}°C
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')
          }
          className="relative p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
          title="mymacOS Messages (SMS, RCS & Unified Inbox)"
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-300" />
          {unreadMessages > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-[9.5px] font-bold flex items-center justify-center text-white shadow">
              {unreadMessages}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            onToggleSpotlight ? onToggleSpotlight() : toggleShellWindow('spotlight')
          }
          className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
          title="Spotlight Search (Alt + Space)"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() =>
            onToggleControlCenter
              ? onToggleControlCenter()
              : toggleShellWindow('control-center')
          }
          className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
          title="Control Center"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>

        <div className="hidden sm:flex items-center gap-2 px-1.5 text-white/85">
          {telemetry?.wifi_connected !== false ? (
            <Wifi className="w-3.5 h-3.5" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-rose-300" />
          )}
          <Volume2 className="w-3.5 h-3.5" />
          <div className="flex items-center gap-1 text-[12px] tabular-nums">
            {telemetry?.is_charging ? (
              <BatteryCharging className="w-4 h-4 text-emerald-300" />
            ) : (
              <Battery className="w-4 h-4" />
            )}
            <span>{telemetry?.battery_percent ?? 92}%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onToggleControlCenter
              ? onToggleControlCenter()
              : toggleShellWindow('control-center')
          }
          className="px-2 py-0.5 rounded-full hover:bg-white/15 transition-colors tabular-nums tracking-tight cursor-pointer"
        >
          {clock}
        </button>
      </div>
    </div>
  );
};
