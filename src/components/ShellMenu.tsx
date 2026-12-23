import React from 'react';
import {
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
  hideCurrentWindow,
  quitShell,
  runSystemAction,
  toggleShellWindow,
} from '../lib/tauriBridge';

export const ShellMenu: React.FC = () => {
  const openWin = async (label: string) => {
    await hideCurrentWindow();
    await toggleShellWindow(label);
  };

  const runAction = async (action: string) => {
    await hideCurrentWindow();
    await runSystemAction(action);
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
          <span>About This Lenovo</span>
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
          <span>Messages (SMS &amp; RCS)</span>
        </button>

        <button
          type="button"
          onClick={() => void runAction('task_manager')}
          className="w-full text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[#0a84ff] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Force Quit Apps (Task Manager)...</span>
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
