import React, { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  hideCurrentWindow,
  isTauriRuntime,
  runAppMenuCommand,
  runSystemAction,
  toggleShellWindow,
} from '../lib/tauriBridge';

export type MenuBarCategory = 'File' | 'Edit' | 'View' | 'Go' | 'Window' | 'Help';

interface DropdownEntry {
  kind?: 'item' | 'divider';
  label?: string;
  shortcut?: string;
  run?: () => void;
}

interface MenuBarDropdownPayload {
  menu: string;
  app_name: string;
  hwnd: number;
}

interface MenuBarDropdownProps {
  initialMenu?: MenuBarCategory;
  initialAppName?: string;
  onClose?: () => void;
  onOpenSettings?: () => void;
  onOpenSpotlight?: () => void;
}

export const MenuBarDropdown: React.FC<MenuBarDropdownProps> = ({
  initialMenu = 'File',
  initialAppName = 'Active App',
  onClose,
  onOpenSettings,
  onOpenSpotlight,
}) => {
  const [menu, setMenu] = useState<MenuBarCategory>(initialMenu);
  const [appName, setAppName] = useState<string>(initialAppName);
  const [hwnd, setHwnd] = useState<number>(0);

  useEffect(() => {
    setMenu(initialMenu);
  }, [initialMenu]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let mounted = true;
    let unlisten: (() => void) | null = null;
    listen<MenuBarDropdownPayload>('menubar-dropdown-open', (event) => {
      if (!mounted) return;
      const p = event.payload;
      if (p?.menu) {
        setMenu(p.menu as MenuBarCategory);
      }
      setAppName(p?.app_name || 'Active App');
      setHwnd(p?.hwnd || 0);
    })
      .then((fn) => {
        if (mounted) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void hideCurrentWindow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      mounted = false;
      window.removeEventListener('keydown', onKey);
      if (unlisten) unlisten();
    };
  }, []);

  const dismiss = () => {
    if (onClose) onClose();
    else void hideCurrentWindow();
  };

  const sendCmd = (cmd: string) => {
    dismiss();
    void runAppMenuCommand(cmd, hwnd);
  };

  const sysAction = (action: string) => {
    dismiss();
    void runSystemAction(action);
  };

  const itemsByMenu: Record<MenuBarCategory, DropdownEntry[]> = {
    File: [
      { label: 'New Window', shortcut: 'Ctrl+N', run: () => sendCmd('new_window') },
      { label: 'New Tab', shortcut: 'Ctrl+T', run: () => sendCmd('new_tab') },
      { label: 'Open...', shortcut: 'Ctrl+O', run: () => sendCmd('open_file') },
      { kind: 'divider' },
      { label: 'Save', shortcut: 'Ctrl+S', run: () => sendCmd('save') },
      { label: 'Print...', shortcut: 'Ctrl+P', run: () => sendCmd('print') },
      { kind: 'divider' },
      { label: 'Close Tab', shortcut: 'Ctrl+W', run: () => sendCmd('close_tab') },
      { label: 'Close Window', shortcut: 'Alt+F4', run: () => sendCmd('close_window') },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', run: () => sendCmd('undo') },
      { label: 'Redo', shortcut: 'Ctrl+Y', run: () => sendCmd('redo') },
      { kind: 'divider' },
      { label: 'Cut', shortcut: 'Ctrl+X', run: () => sendCmd('cut') },
      { label: 'Copy', shortcut: 'Ctrl+C', run: () => sendCmd('copy') },
      { label: 'Paste', shortcut: 'Ctrl+V', run: () => sendCmd('paste') },
      { kind: 'divider' },
      { label: 'Select All', shortcut: 'Ctrl+A', run: () => sendCmd('select_all') },
      { label: 'Find...', shortcut: 'Ctrl+F', run: () => sendCmd('find') },
    ],
    View: [
      { label: 'Reload', shortcut: 'Ctrl+R', run: () => sendCmd('reload') },
      { kind: 'divider' },
      { label: 'Zoom In', shortcut: 'Ctrl++', run: () => sendCmd('zoom_in') },
      { label: 'Zoom Out', shortcut: 'Ctrl+-', run: () => sendCmd('zoom_out') },
      { label: 'Actual Size', shortcut: 'Ctrl+0', run: () => sendCmd('zoom_reset') },
      { kind: 'divider' },
      { label: 'Toggle Full Screen', shortcut: 'F11', run: () => sendCmd('fullscreen') },
    ],
    Go: [
      { label: 'Back', shortcut: 'Alt+←', run: () => sendCmd('go_back') },
      { label: 'Forward', shortcut: 'Alt+→', run: () => sendCmd('go_forward') },
      { kind: 'divider' },
      { label: 'Files Management', run: () => sysAction('explorer') },
      { label: 'Desktop', run: () => sysAction('explorer_desktop') },
      { label: 'Downloads', run: () => sysAction('explorer_downloads') },
      { label: 'Documents', run: () => sysAction('explorer_documents') },
      { kind: 'divider' },
      {
        label: 'Application Search',
        shortcut: 'Alt+Space',
        run: () => {
          dismiss();
          if (onOpenSpotlight) onOpenSpotlight();
          else void toggleShellWindow('spotlight');
        },
      },
    ],
    Window: [
      { label: 'Minimize', run: () => sendCmd('minimize') },
      { label: 'Maximize / Restore', run: () => sendCmd('maximize') },
      { kind: 'divider' },
      { label: 'Tile Window Left', shortcut: 'Win+←', run: () => sendCmd('snap_left') },
      { label: 'Tile Window Right', shortcut: 'Win+→', run: () => sendCmd('snap_right') },
      { label: 'Snap Top / Maximize', shortcut: 'Win+↑', run: () => sendCmd('snap_top') },
      { label: 'Snap Bottom / Restore', shortcut: 'Win+↓', run: () => sendCmd('snap_bottom') },
      { kind: 'divider' },
      { label: 'Mission Control', shortcut: 'Win+Tab', run: () => sendCmd('mission_control') },
    ],
    Help: [
      { label: `${appName} Help`, shortcut: 'F1', run: () => sendCmd('app_help') },
      {
        label: 'Application Search',
        shortcut: 'Alt+Space',
        run: () => {
          dismiss();
          if (onOpenSpotlight) onOpenSpotlight();
          else void toggleShellWindow('spotlight');
        },
      },
      { kind: 'divider' },
      {
        label: 'Check for Updates...',
        run: () => {
          dismiss();
          if (onOpenSettings) onOpenSettings();
          else void toggleShellWindow('settings');
        },
      },
      {
        label: 'mymacOS System Settings...',
        run: () => {
          dismiss();
          if (onOpenSettings) onOpenSettings();
          else void toggleShellWindow('settings');
        },
      },
    ],
  };

  const entries = itemsByMenu[menu] || itemsByMenu.File;

  return (
    <div className="w-full h-full p-1 select-none">
      <div className="w-full rounded-[12px] p-1.5 solid-panel-surface animate-glass-reveal text-[12.5px] shadow-2xl">
        <div className="px-2.5 py-1 text-[10.5px] font-semibold opacity-55 truncate flex items-center justify-between">
          <span>{menu}</span>
          <span className="truncate max-w-[140px]">{appName}</span>
        </div>
        <div className="my-1 border-t border-current/10" />
        {entries.map((entry, idx) =>
          entry.kind === 'divider' ? (
            <div key={`div-${idx}`} className="my-1 border-t border-current/10" />
          ) : (
            <button
              key={`${menu}-${entry.label}-${idx}`}
              type="button"
              onClick={entry.run}
              className="w-full text-left px-2.5 py-1.5 rounded-[7px] hover:bg-[#0a84ff] hover:text-white transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <span className="truncate">{entry.label}</span>
              {entry.shortcut && (
                <span className="text-[10.5px] opacity-55 font-mono shrink-0">
                  {entry.shortcut}
                </span>
              )}
            </button>
          )
        )}
      </div>
    </div>
  );
};
