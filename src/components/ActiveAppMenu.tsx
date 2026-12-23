import React, { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { LogOut, OctagonX, X } from 'lucide-react';
import {
  ActiveAppTarget,
  exitAppWindow,
  forceStopApp,
  getActiveAppTarget,
  hideCurrentWindow,
  isTauriRuntime,
} from '../lib/tauriBridge';

export const ActiveAppMenu: React.FC = () => {
  const [target, setTarget] = useState<ActiveAppTarget | null>(null);

  useEffect(() => {
    const sync = () => {
      getActiveAppTarget()
        .then(setTarget)
        .catch(() => {});
    };
    sync();

    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;

    listen<ActiveAppTarget | null>('active-app-menu-target', (event) => {
      if (active) setTarget(event.payload);
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    window.addEventListener('focus', sync);
    return () => {
      active = false;
      if (unlisten) unlisten();
      window.removeEventListener('focus', sync);
    };
  }, []);

  const appName = target?.app_name || 'Files';
  const canExit = Boolean(target && target.hwnd !== 0);
  const canForceStop = Boolean(target && !target.is_system_shell && target.hwnd !== 0);

  const handleExit = async () => {
    await hideCurrentWindow();
    if (target) {
      await exitAppWindow(target.hwnd, target.process_name);
    }
  };

  const handleForceStop = async () => {
    await hideCurrentWindow();
    if (target) {
      await forceStopApp(target.hwnd, target.process_name);
    }
  };

  return (
    <div className="w-full h-full p-1.5 select-none">
      <div className="w-full rounded-[14px] p-1.5 solid-panel-surface animate-glass-reveal space-y-1 text-[12.5px]">
        <div className="px-2.5 py-1 flex items-center justify-between gap-2 border-b border-white/10">
          <span className="font-semibold truncate">{appName}</span>
          <span className="text-[10px] opacity-55 truncate max-w-[85px]">
            {target?.process_name || 'Desktop'}
          </span>
        </div>

        <button
          type="button"
          disabled={!canExit}
          onClick={() => void handleExit()}
          className={`w-full text-left px-2.5 py-1.5 rounded-[8px] flex items-center gap-2 transition-colors ${
            canExit
              ? 'hover:bg-[#0a84ff] hover:text-white cursor-pointer'
              : 'opacity-40 cursor-not-allowed'
          }`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Exit {appName}</span>
        </button>

        <button
          type="button"
          disabled={!canForceStop}
          onClick={() => void handleForceStop()}
          className={`w-full text-left px-2.5 py-1.5 rounded-[8px] flex items-center gap-2 transition-colors ${
            canForceStop
              ? 'text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer'
              : 'opacity-40 cursor-not-allowed'
          }`}
          title={
            target?.is_system_shell
              ? 'Windows core shell cannot be force stopped'
              : `Force terminate ${appName}`
          }
        >
          <OctagonX className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Force Stop {appName}</span>
        </button>

        <div className="border-t border-white/10 pt-1">
          <button
            type="button"
            onClick={() => void hideCurrentWindow()}
            className="w-full text-left px-2.5 py-1 rounded-[8px] flex items-center gap-2 opacity-75 hover:opacity-100 hover:bg-white/10 cursor-pointer text-[12px]"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    </div>
  );
};
