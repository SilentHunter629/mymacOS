import React, { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { MyMacOsBrandMark } from './AppIcons';
import { MenuBarCategory, MenuBarDropdown } from './MenuBarDropdown';
import {
  forceStopShell,
  getShellConfig,
  getSystemTelemetry,
  isTauriRuntime,
  openActiveAppMenu,
  openMenuBarDropdown,
  openShellMenu,
  openWifiMenu,
  quitShell,
  runSystemAction,
  setLowBatteryMode,
  SystemTelemetry,
  toggleShellWindow,
} from '../lib/tauriBridge';

interface MenuBarProps {
  secondary?: boolean;
  unifiedWorkspace?: boolean;
  onToggleControlCenter?: () => void;
  onToggleNotificationCenter?: () => void;
  onToggleSpotlight?: () => void;
  onToggleWifi?: () => void;
  onOpenMessages?: () => void;
  onOpenSettings?: () => void;
  unreadMessages?: number;
}

export const MenuBar: React.FC<MenuBarProps> = ({
  secondary = false,
  unifiedWorkspace = false,
  onToggleControlCenter,
  onToggleNotificationCenter,
  onToggleSpotlight,
  onToggleWifi,
  onOpenMessages,
  onOpenSettings,
}) => {
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [lowBatteryMode, setLowBatteryModeState] = useState(false);
  const [clock, setClock] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewDropdown, setPreviewDropdown] = useState<{
    menu: MenuBarCategory;
    left: number;
  } | null>(null);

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
        const [data, cfg] = await Promise.all([
          getSystemTelemetry(),
          getShellConfig().catch(() => null),
        ]);
        if (mounted) {
          setTelemetry(data);
          if (cfg && typeof cfg.low_battery_mode === 'boolean') {
            setLowBatteryModeState(cfg.low_battery_mode);
          }
        }
      } catch {
        // Ignore transient polling errors
      }
    };
    poll();
    const id = setInterval(poll, 2200);

    let unlisten: (() => void) | null = null;
    if (isTauriRuntime()) {
      listen<boolean>('low-battery-mode', (e) => {
        if (mounted) setLowBatteryModeState(Boolean(e.payload));
      })
        .then((fn) => {
          if (mounted) unlisten = fn;
          else fn();
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
      clearInterval(id);
      if (unlisten) unlisten();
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

  const handleToggleLowBattery = async () => {
    const next = !lowBatteryMode;
    setLowBatteryModeState(next);
    await setLowBatteryMode(next);
  };

  const useInlineMenus = unifiedWorkspace || !isTauriRuntime();

  const handleShellMenuTrigger = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!useInlineMenus) {
      void openShellMenu();
    } else {
      setMenuOpen((prev) => !prev);
    }
  };

  const battPct = Math.max(0, Math.min(100, telemetry?.battery_percent ?? 92));
  const isCharging = Boolean(telemetry?.is_charging);
  const batteryFillColor = lowBatteryMode
    ? '#facc15'
    : battPct <= 10
    ? '#ff453a'
    : battPct < 25
    ? '#facc15'
    : '#30d158';
  const batteryFillWidth = Math.max(2, (19.6 * battPct) / 100);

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
            <MyMacOsBrandMark className="w-[15px] h-[15px] shrink-0" variant="monochrome" />
            <span className="text-[11px] font-semibold tracking-tight leading-none opacity-85">
              mymacOS
            </span>
          </button>

          {useInlineMenus && menuOpen && (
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
                About This {telemetry?.device_short_name || 'PC'}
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
                Messages
              </button>
              <button
                type="button"
                onClick={() => handleAction('task_manager')}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                Force Quit...
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void handleToggleLowBattery();
                }}
                className="w-full text-left px-2.5 py-1 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center justify-between"
              >
                <span>Low Battery Mode</span>
                <span className="text-[10px] font-bold opacity-80">
                  {lowBatteryMode ? 'LBM ON' : 'OFF'}
                </span>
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

        <div className="hidden md:flex items-center gap-1.5 opacity-90 font-normal">
          {(['File', 'Edit', 'View', 'Go', 'Window', 'Help'] as MenuBarCategory[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                if (!useInlineMenus) {
                  void openMenuBarDropdown(item, Math.round(rect.left));
                } else {
                  setPreviewDropdown((prev) =>
                    prev?.menu === item ? null : { menu: item, left: Math.round(rect.left) }
                  );
                }
              }}
              className={`px-1.5 py-0.5 rounded-[5px] hover:bg-white/15 hover:opacity-100 transition-colors cursor-pointer ${
                previewDropdown?.menu === item ? 'bg-white/20 opacity-100' : ''
              }`}
              title={`${item} menu for active application`}
            >
              {item}
            </button>
          ))}
        </div>

        {useInlineMenus && previewDropdown && (
          <div
            className="fixed inset-0 z-50"
            onClick={() => setPreviewDropdown(null)}
          >
            <div
              className="fixed top-[34px] w-[248px]"
              style={{ left: `${previewDropdown.left}px` }}
              onClick={(e) => e.stopPropagation()}
            >
              <MenuBarDropdown
                initialMenu={previewDropdown.menu}
                initialAppName={telemetry?.active_app_name || 'Files'}
                onClose={() => setPreviewDropdown(null)}
                onOpenSettings={() => {
                  setPreviewDropdown(null);
                  onOpenSettings?.();
                }}
                onOpenSpotlight={() => {
                  setPreviewDropdown(null);
                  onToggleSpotlight?.();
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Right: Expanded System Info Pill + Monochrome SF-style status icons */}
      <div className={`flex items-center gap-2.5 shrink-0 ${secondary ? 'opacity-80' : ''}`}>
        {telemetry && (
          <button
            type="button"
            onClick={() =>
              onToggleControlCenter
                ? onToggleControlCenter()
                : toggleShellWindow('control-center')
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/8 hover:bg-white/14 border border-white/10 text-[11.5px] font-medium opacity-90 hover:opacity-100 tabular-nums transition-colors cursor-pointer"
            title={`${telemetry.device_name || telemetry.device_short_name || 'This PC'} · ${telemetry.cpu_brand} · ${telemetry.gpu_name}`}
          >
            <span>{telemetry.cpu_short || telemetry.cpu_brand || 'CPU'}</span>
            <span className="opacity-70">{Math.round(telemetry.cpu_percent)}%</span>
            <span className="opacity-40">-</span>
            <span>{telemetry.gpu_short || telemetry.gpu_name || 'GPU'}</span>
            {telemetry.gpu_temp_c > 0 && (
              <span className="opacity-70">{Math.round(telemetry.gpu_temp_c)}°C</span>
            )}
          </button>
        )}

        {/* Wi-Fi */}
        <button
          type="button"
          onClick={(e) => {
            if (onToggleWifi) {
              onToggleWifi();
            } else {
              const rect = e.currentTarget.getBoundingClientRect();
              void openWifiMenu(Math.round(rect.right));
            }
          }}
          className="p-0.5 rounded hover:bg-white/15 opacity-90 hover:opacity-100 cursor-pointer transition-colors"
          title={
            telemetry?.wifi_connected
              ? `Wi-Fi: ${telemetry.wifi_name || 'Connected'} — Click to manage`
              : 'Wi-Fi: Not Connected — Click to connect'
          }
        >
          {telemetry && !telemetry.wifi_connected ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="opacity-65">
              <path d="M5 12.55a11 11 0 0 1 14.08 0" opacity="0.4" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" opacity="0.4" />
              <circle cx="12" cy="20" r="1.1" fill="currentColor" stroke="none" opacity="0.5" />
              <line x1="3" y1="3" x2="21" y2="21" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M5 12.55a11 11 0 0 1 14.08 0" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
              <circle cx="12" cy="20" r="1.1" fill="currentColor" stroke="none" />
            </svg>
          )}
        </button>

        {/* Application Search */}
        <button
          type="button"
          onClick={() =>
            onToggleSpotlight ? onToggleSpotlight() : toggleShellWindow('spotlight')
          }
          className="p-0.5 rounded hover:bg-white/15 opacity-90 hover:opacity-100 cursor-pointer"
          title="Application Search (Alt + Space)"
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

        {/* Dynamic Battery Capsule (Green >=25%, Yellow <25%, Red <=10%, Lightning Bolt when Charging, Yellow + LBM in Low Battery Mode) + Live Time Estimate */}
        <button
          type="button"
          onClick={() => void handleToggleLowBattery()}
          className="hidden sm:flex items-center gap-1.5 px-1.5 py-0.5 rounded-[5px] hover:bg-white/15 transition-colors cursor-pointer"
          title={`${battPct}% · ${
            telemetry?.battery_estimate_detail ||
            (isCharging ? 'Plugged In & Charging' : 'On Battery')
          }${
            telemetry?.battery_health_percent
              ? ` · Battery Health ${telemetry.battery_health_percent.toFixed(1)}%`
              : ''
          }${
            telemetry?.battery_full_charge_mwh && telemetry?.battery_design_mwh
              ? ` (${(telemetry.battery_full_charge_mwh / 1000).toFixed(1)} / ${(
                  telemetry.battery_design_mwh / 1000
                ).toFixed(1)} Wh${
                  telemetry.battery_cycle_count
                    ? ` · ${telemetry.battery_cycle_count} cycles`
                    : ''
                })`
              : ''
          }${
            lowBatteryMode ? ' · Low Battery Mode (LBM ON)' : ''
          } — Click to toggle Low Battery Mode`}
        >
          <span className="text-[12px] tabular-nums opacity-85">{battPct}%</span>
          {telemetry?.battery_estimate_short && (
            <span className="hidden lg:inline text-[11px] tabular-nums opacity-70">
              {telemetry.battery_estimate_short}
            </span>
          )}
          {lowBatteryMode ? (
            <div className="flex items-center gap-0.5">
              {isCharging && (
                <svg width="9" height="13" viewBox="0 0 12 16" fill="none" aria-label="Charging">
                  <path
                    d="M7.2 0.8L1.4 8.8H5.6L4.6 15.2L10.6 7.0H6.3L7.2 0.8Z"
                    fill="#facc15"
                    stroke="rgba(0,0,0,0.45)"
                    strokeWidth="0.7"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <svg width="34" height="15" viewBox="0 0 36 15" fill="none" aria-label="Low Battery Mode">
                <rect
                  x="0.75"
                  y="0.75"
                  width="31"
                  height="13.5"
                  rx="3.6"
                  fill="#facc15"
                  stroke="#ca8a04"
                  strokeWidth="1.2"
                />
                <path
                  d="M32.8 5.0V10.0C33.8 9.6 34.5 8.6 34.5 7.5C34.5 6.4 33.8 5.4 32.8 5.0Z"
                  fill="#ca8a04"
                />
                <text
                  x="16.25"
                  y="10.2"
                  textAnchor="middle"
                  fill="#111827"
                  fontSize="7.4"
                  fontWeight="800"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  letterSpacing="0.35"
                >
                  LBM
                </text>
              </svg>
            </div>
          ) : (
            <svg width="26" height="14" viewBox="0 0 28 14" fill="none" aria-label="Battery">
              <rect
                x="0.9"
                y="1"
                width="23"
                height="12"
                rx="3.4"
                stroke="currentColor"
                strokeOpacity="0.6"
                strokeWidth="1.2"
              />
              <rect
                x="2.6"
                y="2.7"
                width={batteryFillWidth}
                height="8.6"
                rx="1.8"
                fill={batteryFillColor}
              />
              <path
                d="M25.2 4.7V9.3C26.1 8.9 26.7 8.0 26.7 7C26.7 6.0 26.1 5.1 25.2 4.7Z"
                fill="currentColor"
                fillOpacity="0.6"
              />
              {isCharging && (
                <path
                  d="M13.7 1.8L9.5 7.7H12.4L11.3 12.2L15.6 6.1H12.7L13.7 1.8Z"
                  fill="#ffffff"
                  stroke="rgba(0,0,0,0.65)"
                  strokeWidth="0.75"
                  strokeLinejoin="round"
                  paintOrder="stroke"
                />
              )}
            </svg>
          )}
        </button>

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
