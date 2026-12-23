import React, { useEffect, useMemo, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { ExternalLink, LogOut, OctagonX, RotateCcw } from 'lucide-react';
import {
  AppStoreIcon,
  BrowserBrandIcon,
  CodeIcon,
  FilesPrismIcon,
  GenericWindowIcon,
  GpuMonitorIcon,
  LaunchpadIcon,
  MessagesIcon,
  MissionControlIcon,
  SettingsIcon,
  TerminalIcon,
  TrashIcon,
} from './AppIcons';
import {
  DefaultBrowser,
  exitAppWindow,
  focusWindow,
  forceStopApp,
  getDockVisible,
  getShellConfig,
  isTauriRuntime,
  launchApp,
  listOpenWindows,
  listWindowsNotifications,
  openBrowser,
  peekDock,
  runSystemAction,
  RunningWindow,
  setDockMenuOpen,
  storeOpenMicrosoftPage,
  toggleShellWindow,
} from '../lib/tauriBridge';

const DOCK_ORDER_STORAGE_KEY = 'mymacos.dock.order.v1';

const DEFAULT_PINNED_ORDER = [
  'files',
  'mission-control',
  'launchpad',
  'messages',
  'browser',
  'app-store',
  'terminal',
  'code',
  'gpu',
  'settings',
];

function loadPinnedOrder(): string[] {
  try {
    const raw = localStorage.getItem(DOCK_ORDER_STORAGE_KEY);
    if (!raw) return DEFAULT_PINNED_ORDER;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (id): id is string => typeof id === 'string' && DEFAULT_PINNED_ORDER.includes(id)
      );
      const missing = DEFAULT_PINNED_ORDER.filter((id) => !valid.includes(id));
      return [...valid, ...missing];
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PINNED_ORDER;
}

function savePinnedOrder(order: string[]): void {
  try {
    localStorage.setItem(DOCK_ORDER_STORAGE_KEY, JSON.stringify(order));
  } catch {
    // ignore storage errors
  }
}

interface DockItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  running?: boolean;
  draggable?: boolean;
  hwnd?: number;
  processName?: string;
  internalWindow?: string;
  canForceStop?: boolean;
  onClick: () => void;
}

interface DockProps {
  onOpenMessages?: () => void;
  onOpenSpotlight?: () => void;
  onOpenSettings?: () => void;
  unreadMessages?: number;
  magnification?: boolean;
  defaultBrowser?: DefaultBrowser;
  minimized?: boolean;
}

const BROWSER_META: Record<DefaultBrowser, { label: string; exe: string; proc: string }> = {
  edge: { label: 'Microsoft Edge', exe: 'msedge.exe', proc: 'msedge' },
  chrome: { label: 'Google Chrome', exe: 'chrome.exe', proc: 'chrome' },
  firefox: { label: 'Firefox', exe: 'firefox.exe', proc: 'firefox' },
};

export const Dock: React.FC<DockProps> = ({
  onOpenMessages,
  onOpenSpotlight,
  onOpenSettings,
  unreadMessages,
  magnification = true,
  defaultBrowser,
  minimized = false,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const [runningWindows, setRunningWindows] = useState<RunningWindow[]>([]);
  const [browser, setBrowser] = useState<DefaultBrowser>(defaultBrowser ?? 'edge');
  const [liveMsgBadge, setLiveMsgBadge] = useState<number>(0);
  const [nativeMinimized, setNativeMinimized] = useState<boolean>(false);
  const [pinnedOrder, setPinnedOrder] = useState<string[]>(() => loadPinnedOrder());
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ itemId: string; idx: number } | null>(null);

  const isMinimized = minimized || nativeMinimized;

  const closeContextMenu = () => {
    setContextMenu(null);
    void setDockMenuOpen(false);
  };

  useEffect(() => {
    if (isMinimized) {
      setHoveredIdx(null);
      setContextMenu(null);
      void setDockMenuOpen(false);
    }
  }, [isMinimized]);

  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-dock-context-menu]')) {
        closeContextMenu();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;

    getDockVisible()
      .then((visible) => {
        if (active) setNativeMinimized(!visible);
      })
      .catch(() => {});

    listen<boolean>('dock-visibility', (event) => {
      if (active) {
        setNativeMinimized(!event.payload);
      }
    })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    if (defaultBrowser) {
      setBrowser(defaultBrowser);
    }
  }, [defaultBrowser]);

  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const [wins, cfg, notifs] = await Promise.all([
          listOpenWindows(),
          getShellConfig(),
          listWindowsNotifications().catch(() => []),
        ]);
        if (mounted) {
          setRunningWindows(wins);
          if (!defaultBrowser && cfg.default_browser) {
            setBrowser(cfg.default_browser);
          }
          const msgCount = notifs.filter((n) => {
            const a = n.app.toLowerCase();
            return (
              n.is_message ||
              a.includes('imessage') ||
              a.includes('phone link') ||
              a.includes('messages') ||
              a.includes('whatsapp') ||
              a.includes('discord') ||
              a.includes('messenger') ||
              a.includes('signal')
            );
          }).length;
          setLiveMsgBadge(Math.min(msgCount, 99));
        }
      } catch {
        // Ignore transient polling errors
      }
    };
    poll();
    const id = setInterval(poll, 2800);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, [defaultBrowser]);

  const effectiveUnread = unreadMessages ?? liveMsgBadge;

  const leaveTimerRef = useRef<number | null>(null);

  const cancelLeaveTimer = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  useEffect(() => () => cancelLeaveTimer(), []);

  const handleDockMouseEnter = () => {
    cancelLeaveTimer();
  };

  const handleDockMouseLeave = () => {
    setHoveredIdx(null);
    if (contextMenu || draggedId) return;
    cancelLeaveTimer();
    leaveTimerRef.current = window.setTimeout(() => {
      void peekDock(false);
    }, 260);
  };

  const triggerBounce = (id: string, fn: () => void) => {
    closeContextMenu();
    setBouncingId(id);
    setTimeout(() => setBouncingId((prev) => (prev === id ? null : prev)), 700);
    fn();
    window.setTimeout(() => {
      void peekDock(false);
    }, 220);
  };

  const findRunningWindow = (needle: string) =>
    runningWindows.find((w) => w.process_name.toLowerCase().includes(needle));

  const hasProcess = (needle: string) => Boolean(findRunningWindow(needle));

  const safeBrowser: DefaultBrowser =
    browser === 'chrome' || browser === 'firefox' ? browser : 'edge';
  const activeBrowser = BROWSER_META[safeBrowser];

  const pinnedItemsById = useMemo<Record<string, DockItem>>(() => {
    const browserWin = findRunningWindow(activeBrowser.proc);
    const storeWin = findRunningWindow('winstore');
    const termWin =
      findRunningWindow('windowsterminal') ?? findRunningWindow('powershell');
    const codeWin = findRunningWindow('code');

    return {
      files: {
        id: 'files',
        label: 'Files (Desktop & Drives)',
        icon: <FilesPrismIcon className="w-full h-full" />,
        running: true,
        draggable: true,
        processName: 'explorer.exe',
        canForceStop: false,
        onClick: () => runSystemAction('explorer'),
      },
      'mission-control': {
        id: 'mission-control',
        label: 'Mission Control (Win + Tab)',
        icon: <MissionControlIcon className="w-full h-full" />,
        draggable: true,
        canForceStop: false,
        onClick: () => runSystemAction('mission_control'),
      },
      launchpad: {
        id: 'launchpad',
        label: 'Spotlight & Apps',
        icon: <LaunchpadIcon className="w-full h-full" />,
        draggable: true,
        internalWindow: 'spotlight',
        canForceStop: false,
        onClick: () => (onOpenSpotlight ? onOpenSpotlight() : toggleShellWindow('spotlight')),
      },
      messages: {
        id: 'messages',
        label: 'Messages (SMS & RCS)',
        icon: <MessagesIcon className="w-full h-full" />,
        badge: effectiveUnread,
        running: true,
        draggable: true,
        internalWindow: 'messages',
        canForceStop: false,
        onClick: () => (onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')),
      },
      browser: {
        id: 'browser',
        label: activeBrowser.label,
        icon: <BrowserBrandIcon browser={safeBrowser} className="w-full h-full" />,
        running: Boolean(browserWin),
        draggable: true,
        hwnd: browserWin?.hwnd,
        processName: browserWin?.process_name || activeBrowser.exe,
        canForceStop: Boolean(browserWin),
        onClick: () => openBrowser(safeBrowser),
      },
      'app-store': {
        id: 'app-store',
        label: 'Microsoft Store',
        icon: <AppStoreIcon className="w-full h-full" />,
        running: Boolean(storeWin),
        draggable: true,
        hwnd: storeWin?.hwnd,
        processName: storeWin?.process_name || 'WinStore.App.exe',
        canForceStop: Boolean(storeWin),
        onClick: () => void storeOpenMicrosoftPage(),
      },
      terminal: {
        id: 'terminal',
        label: 'Terminal',
        icon: <TerminalIcon className="w-full h-full" />,
        running: Boolean(termWin),
        draggable: true,
        hwnd: termWin?.hwnd,
        processName: termWin?.process_name || 'WindowsTerminal.exe',
        canForceStop: Boolean(termWin),
        onClick: () => launchApp('wt.exe'),
      },
      code: {
        id: 'code',
        label: 'VS Code',
        icon: <CodeIcon className="w-full h-full" />,
        running: Boolean(codeWin),
        draggable: true,
        hwnd: codeWin?.hwnd,
        processName: codeWin?.process_name || 'Code.exe',
        canForceStop: Boolean(codeWin),
        onClick: () => launchApp('code'),
      },
      gpu: {
        id: 'gpu',
        label: 'Activity & RTX Monitor',
        icon: <GpuMonitorIcon className="w-full h-full" />,
        draggable: true,
        processName: 'Taskmgr.exe',
        canForceStop: hasProcess('taskmgr'),
        onClick: () => runSystemAction('task_manager'),
      },
      settings: {
        id: 'settings',
        label: 'mymacOS System Settings',
        icon: <SettingsIcon className="w-full h-full" />,
        draggable: true,
        internalWindow: 'settings',
        canForceStop: false,
        onClick: () => (onOpenSettings ? onOpenSettings() : toggleShellWindow('settings')),
      },
    };
  }, [activeBrowser, browser, effectiveUnread, runningWindows, onOpenMessages, onOpenSettings, onOpenSpotlight]);

  const pinnedItems: DockItem[] = useMemo(
    () => pinnedOrder.map((id) => pinnedItemsById[id]).filter(Boolean),
    [pinnedOrder, pinnedItemsById]
  );

  // Active applications right of the partition — strictly locked (not draggable/movable)
  const pinnedProcessTokens = ['explorer', 'edge', 'chrome', 'firefox', 'windowsterminal', 'code', 'mymacos'];
  const dynamicItems: DockItem[] = runningWindows
    .filter(
      (w) =>
        !pinnedProcessTokens.some((tok) => w.process_name.toLowerCase().includes(tok))
    )
    .slice(0, 4)
    .map((w) => ({
      id: `win-${w.hwnd}`,
      label: w.title || w.process_name,
      icon: w.icon_data_url ? (
        <div className="w-full h-full rounded-[13px] liquid-pill p-1.5 flex items-center justify-center shadow-md">
          <img
            src={w.icon_data_url}
            alt={w.title || w.process_name}
            className="w-full h-full object-contain drop-shadow"
            draggable={false}
          />
        </div>
      ) : (
        <GenericWindowIcon label={w.title || w.process_name} className="w-full h-full" />
      ),
      running: true,
      draggable: false,
      hwnd: w.hwnd,
      processName: w.process_name,
      canForceStop: true,
      onClick: () => focusWindow(w.hwnd),
    }));

  const trashItem: DockItem = {
    id: 'trash',
    label: 'Recycle Bin',
    icon: <TrashIcon className="w-full h-full" />,
    draggable: false,
    canForceStop: false,
    onClick: () => runSystemAction('recycle_bin'),
  };

  const allItems = [...pinnedItems, ...dynamicItems, trashItem];

  const handleReorderPinned = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setPinnedOrder((prev) => {
      const fromIdx = prev.indexOf(sourceId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      savePinnedOrder(next);
      return next;
    });
  };

  const handleOpenContextMenu = (e: React.MouseEvent, item: DockItem, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    cancelLeaveTimer();
    setHoveredIdx(null);
    setContextMenu({ itemId: item.id, idx });
    void setDockMenuOpen(true);
  };

  const handleExitItem = async (item: DockItem) => {
    closeContextMenu();
    if (item.internalWindow) {
      await toggleShellWindow(item.internalWindow);
      return;
    }
    if (item.hwnd || item.processName) {
      await exitAppWindow(item.hwnd ?? 0, item.processName);
    }
  };

  const handleForceStopItem = async (item: DockItem) => {
    closeContextMenu();
    if (item.hwnd || item.processName) {
      await forceStopApp(item.hwnd ?? 0, item.processName);
    }
  };

  const getScale = (idx: number) => {
    if (!magnification || hoveredIdx === null || contextMenu || draggedId) return 1;
    const dist = Math.abs(idx - hoveredIdx);
    if (dist === 0) return 1.35;
    if (dist === 1) return 1.18;
    if (dist === 2) return 1.06;
    return 1;
  };

  const getTranslateY = (idx: number) => {
    if (!magnification || hoveredIdx === null || contextMenu || draggedId) return 0;
    const dist = Math.abs(idx - hoveredIdx);
    if (dist === 0) return -8;
    if (dist === 1) return -4;
    if (dist === 2) return -1;
    return 0;
  };

  return (
    <div className="w-full h-full flex items-end justify-center pb-2 px-6 select-none overflow-visible">
      <div
        className={`flex items-end gap-2 px-3.5 py-1.5 rounded-[24px] liquid-glass-elevated transition-all duration-200 ease-out overflow-visible ${
          isMinimized
            ? 'translate-y-[145px] scale-[0.94] opacity-0 pointer-events-none'
            : 'translate-y-0 scale-100 opacity-100'
        }`}
        onMouseEnter={handleDockMouseEnter}
        onMouseLeave={handleDockMouseLeave}
      >
        {allItems.map((item, idx) => {
          const scale = getScale(idx);
          const lift = getTranslateY(idx);
          const isTrash = item.id === 'trash';
          const showDividerBefore =
            (dynamicItems.length > 0 && idx === pinnedItems.length) || isTrash;
          const isMenuTarget = contextMenu?.itemId === item.id;
          const isDragOver = Boolean(item.draggable && dragOverId === item.id && draggedId !== item.id);
          const canExit = Boolean(
            item.running && (item.hwnd || item.processName || item.internalWindow)
          );

          return (
            <React.Fragment key={item.id}>
              {showDividerBefore && (
                <div className="w-px h-10 self-center mx-1 bg-white/25 rounded-full" />
              )}
              <div
                className={`relative flex flex-col items-center overflow-visible transition-all duration-150 ${
                  isDragOver ? 'ring-2 ring-[#0a84ff] rounded-2xl scale-105' : ''
                }`}
                onDragOver={(e) => {
                  // Only allow dropping onto pinned items left of the partition
                  if (!item.draggable || !draggedId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverId !== item.id) {
                    setDragOverId(item.id);
                    handleReorderPinned(draggedId, item.id);
                  }
                }}
                onDrop={(e) => {
                  if (!item.draggable || !draggedId) return;
                  e.preventDefault();
                  handleReorderPinned(draggedId, item.id);
                  setDraggedId(null);
                  setDragOverId(null);
                }}
              >
                {/* Hover Label Tooltip */}
                {hoveredIdx === idx && !contextMenu && !draggedId && (
                  <div className="absolute -top-[54px] whitespace-nowrap px-3 py-1 rounded-full text-[11.5px] font-medium liquid-glass-elevated pointer-events-none animate-glass-reveal z-20">
                    {item.label}
                  </div>
                )}

                {/* Right-Click Context Menu (Exit / Force Stop / Open) */}
                {isMenuTarget && (
                  <div
                    data-dock-context-menu
                    className="absolute bottom-[68px] left-1/2 -translate-x-1/2 w-[184px] rounded-[14px] p-1.5 solid-panel-surface animate-glass-reveal z-40 space-y-0.5 text-[12px]"
                  >
                    <div className="px-2 py-1 text-[11px] font-semibold opacity-70 truncate border-b border-white/10">
                      {item.label}
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerBounce(item.id, item.onClick)}
                      className="w-full text-left px-2 py-1.5 rounded-[8px] flex items-center gap-2 hover:bg-[#0a84ff] hover:text-white cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.running ? 'Show / Focus' : 'Open'}</span>
                    </button>
                    {canExit && (
                      <button
                        type="button"
                        onClick={() => void handleExitItem(item)}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] flex items-center gap-2 hover:bg-[#0a84ff] hover:text-white cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                        <span>Exit App</span>
                      </button>
                    )}
                    {item.canForceStop && (
                      <button
                        type="button"
                        onClick={() => void handleForceStopItem(item)}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] flex items-center gap-2 text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer"
                      >
                        <OctagonX className="w-3.5 h-3.5 shrink-0" />
                        <span>Force Stop</span>
                      </button>
                    )}
                    {item.draggable && (
                      <button
                        type="button"
                        onClick={() => {
                          setPinnedOrder(DEFAULT_PINNED_ORDER);
                          savePinnedOrder(DEFAULT_PINNED_ORDER);
                          closeContextMenu();
                        }}
                        className="w-full text-left px-2 py-1 rounded-[8px] flex items-center gap-2 opacity-75 hover:opacity-100 hover:bg-white/10 cursor-pointer text-[11px] border-t border-white/10 mt-0.5 pt-1.5"
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>Reset Dock Order</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  draggable={Boolean(item.draggable)}
                  onDragStart={(e) => {
                    if (!item.draggable) {
                      e.preventDefault();
                      return;
                    }
                    closeContextMenu();
                    cancelLeaveTimer();
                    setDraggedId(item.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', item.id);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onContextMenu={(e) => handleOpenContextMenu(e, item, idx)}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => triggerBounce(item.id, item.onClick)}
                  style={{
                    transform: `translateY(${lift}px) scale(${scale})`,
                    transformOrigin: 'bottom center',
                  }}
                  className={`relative w-12 h-12 transition-transform duration-150 ease-out focus:outline-none ${
                    item.draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                  } ${draggedId === item.id ? 'opacity-50 scale-95' : ''} ${
                    bouncingId === item.id ? 'animate-dock-bounce' : ''
                  }`}
                >
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center shadow-md border border-white/40">
                      {item.badge}
                    </span>
                  ) : null}
                </button>

                <span
                  className={`w-1.5 h-1.5 rounded-full mt-1 transition-opacity ${
                    item.running ? 'bg-white/90 opacity-100 shadow-[0_0_6px_white]' : 'opacity-0'
                  }`}
                />
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
