import React, { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  BatteryLow,
  Info,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  OctagonX,
  RotateCcw,
  Settings,
  Sliders,
} from 'lucide-react';
import {
  forceStopShell,
  getShellConfig,
  getSystemTelemetry,
  hideCurrentWindow,
  isTauriRuntime,
  quitShell,
  runSystemAction,
  setLowBatteryMode,
  toggleShellWindow,
} from '../lib/tauriBridge';

export const ShellMenu: React.FC = () => {
  const [lowBatteryMode, setLowBatteryModeState] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState<string>('PC');

  useEffect(() => {
    let active = true;
    const sync = () => {
      getShellConfig()
        .then((c) => {
          if (active) setLowBatteryModeState(Boolean(c.low_battery_mode));
        })
        .catch(() => {});
      getSystemTelemetry()
        .then((t) => {
          if (active && t.device_short_name) {
            setDeviceLabel(t.device_short_name);
          }
        })
        .catch(() => {});
    };
    sync();
    window.addEventListener('focus', sync);

    let unlisten: (() => void) | null = null;
    if (isTauriRuntime()) {
      listen<boolean>('low-battery-mode', (e) => {
        if (active) setLowBatteryModeState(Boolean(e.payload));
      })
        .then((fn) => {
          if (active) unlisten = fn;
          else fn();
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      window.removeEventListener('focus', sync);
      if (unlisten) unlisten();
    };
  }, []);
  const openWin = async (label: string) => {
    await hideCurrentWindow();
    await toggleShellWindow(label);
  };

  const runAction = async (action: string) => {
    await hideCurrentWindow();
    await runSystemAction(action);
  };

  const handleToggleLowBatteryMode = async () => {
    const next = !lowBatteryMode;
    setLowBatteryModeState(next);
    await setLowBatteryMode(next);
    await hideCurrentWindow();
  };

  return (
    <div className="w-full h-full p-1.5 select-none">
      <div className="w-full rounded-[14px] p-1.5 solid-panel-surface animate-glass-reveal space-y-0.5 text-[12.5px]">
        <button
          type="button"
          onClick={() => void openWin('settings')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Info className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span className="truncate">About This {deviceLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => void openWin('settings')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>mymacOS System Settings...</span>
        </button>

        <div className="my-1 border-t border-white/12" />

        <button
          type="button"
          onClick={() => void openWin('messages')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Messages</span>
        </button>

        <button
          type="button"
          onClick={() => void runAction('task_manager')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Force Quit Apps (Task Manager)...</span>
        </button>

        <button
          type="button"
          onClick={() => void handleToggleLowBatteryMode()}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center justify-between gap-2 cursor-pointer"
          title="Toggle Low Battery Mode (turns battery icon yellow with LBM and enables Windows Energy Saver)"
        >
          <span className="flex items-center gap-2 min-w-0">
            <BatteryLow
              className={`w-3.5 h-3.5 shrink-0 ${
                lowBatteryMode ? 'text-[#facc15]' : 'opacity-80'
              }`}
            />
            <span className="truncate">Low Battery Mode</span>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-tight shrink-0 ${
              lowBatteryMode
                ? 'bg-[#facc15] text-[#111827]'
                : 'solid-panel-pill opacity-65'
            }`}
          >
            {lowBatteryMode ? 'LBM ON' : 'OFF'}
          </span>
        </button>

        <div className="my-1 border-t border-white/12" />

        <button
          type="button"
          onClick={() => void runAction('sleep')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Moon className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Sleep</span>
        </button>

        <button
          type="button"
          onClick={() => void runAction('restart')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Restart...</span>
        </button>

        <button
          type="button"
          onClick={() => void runAction('lock')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Lock Screen</span>
        </button>

        <div className="my-1 border-t border-white/12" />

        <button
          type="button"
          onClick={() => void quitShell()}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 font-medium cursor-pointer"
          title="Cleanly exit mymacOS and restore your Windows 11 taskbar and desktop"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>Exit mymacOS (Windows UI)</span>
        </button>

        <button
          type="button"
          onClick={() => void forceStopShell()}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-rose-400 hover:bg-rose-500 hover:text-white transition-colors flex items-center gap-2 font-semibold cursor-pointer"
          title="Immediately terminate mymacOS and restore native Windows 11 UI (Ctrl+Alt+Shift+Q)"
        >
          <OctagonX className="w-3.5 h-3.5 shrink-0" />
          <span>Force Stop mymacOS</span>
        </button>
      </div>
    </div>
  );
};
