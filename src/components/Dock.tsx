import React, { useEffect, useMemo, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { ExternalLink, LogOut, Minimize2, OctagonX, RotateCcw } from 'lucide-react';
import {
  AppStackIcon,
  AppStoreIcon,
  BrowserBrandIcon,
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
  minimizeWindow,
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
  'app-fan',
  'mission-control',
  'launchpad',
  'messages',
  'browser',
  'app-store',
  'terminal',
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
  isMinimized?: boolean;
  isFocused?: boolean;
  draggable?: boolean;
  hwnd?: number;
  processName?: string;
  internalWindow?: string;
  canForceStop?: boolean;
  onClick: () => void;
}

interface DockProps {
  onOpenAppFan?: () => void;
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
  onOpenAppFan,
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
  const [appFanOpen, setAppFanOpen] = useState<boolean>(false);
  const [pinnedOrder, setPinnedOrder] = useState<string[]>(() => loadPinnedOrder());
  const pinnedOrderRef = useRef<string[]>(pinnedOrder);
  pinnedOrderRef.current = pinnedOrder;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);
  const [contextMenu, setContextMenu] = useState<{ itemId: string; idx: number } | null>(null);
  const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragStateRef = useRef<{
    id: string;
    pointerId: number;
    anchorX: number;
    active: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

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
    let unlistenDock: (() => void) | null = null;
    let unlistenFan: (() => void) | null = null;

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
          unlistenDock = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    listen<boolean>('app-fan-state', (event) => {
      if (active) {
        setAppFanOpen(Boolean(event.payload));
      }
    })
      .then((fn) => {
        if (active) {
          unlistenFan = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlistenDock) unlistenDock();
      if (unlistenFan) unlistenFan();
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
    if (id !== 'app-fan') {
      window.setTimeout(() => {
        void peekDock(false);
      }, 220);
    }
  };

  const findRunningWindow = (needle: string) =>
    runningWindows.find((w) => w.process_name.toLowerCase().includes(needle));

  const hasProcess = (needle: string) => Boolean(findRunningWindow(needle));

  const safeBrowser: DefaultBrowser =
    browser === 'chrome' || browser === 'firefox' ? browser : 'edge';
  const activeBrowser = BROWSER_META[safeBrowser];

  const pinnedItemsById = useMemo<Record<string, DockItem>>(() => {
    const filesWin = findRunningWindow('explorer');
    const browserWin = findRunningWindow(activeBrowser.proc);
    const storeWin = findRunningWindow('winstore');
    const termWin =
      findRunningWindow('windowsterminal') ?? findRunningWindow('powershell');

    const handleRunningWindowClick = (
      win: RunningWindow | undefined,
      fallbackLaunch: () => void
    ) => {
      if (!win) {
        fallbackLaunch();
        return;
      }
      if (win.is_focused && !win.is_minimized) {
        void minimizeWindow(win.hwnd);
      } else {
        void focusWindow(win.hwnd);
      }
    };

    return {
      files: {
        id: 'files',
        label: 'Files Management',
        icon: <FilesPrismIcon className="w-full h-full" />,
        running: Boolean(filesWin),
        isMinimized: Boolean(filesWin?.is_minimized),
        isFocused: Boolean(filesWin?.is_focused),
        draggable: true,
        hwnd: filesWin?.hwnd,
        processName: filesWin?.process_name || 'explorer.exe',
        canForceStop: false,
        onClick: () => handleRunningWindowClick(filesWin, () => void runSystemAction('explorer')),
      },
      'app-fan': {
        id: 'app-fan',
        label: 'Applications',
        icon: <AppStackIcon className="w-full h-full" />,
        running: appFanOpen,
        draggable: true,
        internalWindow: 'app-fan',
        canForceStop: false,
        onClick: () => (onOpenAppFan ? onOpenAppFan() : toggleShellWindow('app-fan')),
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
        label: 'Application Search',
        icon: <LaunchpadIcon className="w-full h-full" />,
        draggable: true,
        internalWindow: 'spotlight',
        canForceStop: false,
        onClick: () => (onOpenSpotlight ? onOpenSpotlight() : toggleShellWindow('spotlight')),
      },
      messages: {
        id: 'messages',
        label: 'Messages',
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
        isMinimized: Boolean(browserWin?.is_minimized),
        isFocused: Boolean(browserWin?.is_focused),
        draggable: true,
        hwnd: browserWin?.hwnd,
        processName: browserWin?.process_name || activeBrowser.exe,
        canForceStop: Boolean(browserWin),
        onClick: () => handleRunningWindowClick(browserWin, () => void openBrowser(safeBrowser)),
      },
      'app-store': {
        id: 'app-store',
        label: 'Microsoft Store',
        icon: <AppStoreIcon className="w-full h-full" />,
        running: Boolean(storeWin),
        isMinimized: Boolean(storeWin?.is_minimized),
        isFocused: Boolean(storeWin?.is_focused),
        draggable: true,
        hwnd: storeWin?.hwnd,
        processName: storeWin?.process_name || 'WinStore.App.exe',
        canForceStop: Boolean(storeWin),
        onClick: () => handleRunningWindowClick(storeWin, () => void storeOpenMicrosoftPage()),
      },
      terminal: {
        id: 'terminal',
        label: 'Terminal',
        icon: <TerminalIcon className="w-full h-full" />,
        running: Boolean(termWin),
        isMinimized: Boolean(termWin?.is_minimized),
        isFocused: Boolean(termWin?.is_focused),
        draggable: true,
        hwnd: termWin?.hwnd,
        processName: termWin?.process_name || 'WindowsTerminal.exe',
        canForceStop: Boolean(termWin),
        onClick: () => handleRunningWindowClick(termWin, () => void launchApp('wt.exe')),
      },
      gpu: {
        id: 'gpu',
        label: 'Task Manager',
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
  }, [
    activeBrowser,
    appFanOpen,
    browser,
    effectiveUnread,
    runningWindows,
    onOpenAppFan,
    onOpenMessages,
    onOpenSettings,
    onOpenSpotlight,
  ]);

  const pinnedItems: DockItem[] = useMemo(
    () => pinnedOrder.map((id) => pinnedItemsById[id]).filter(Boolean),
    [pinnedOrder, pinnedItemsById]
  );

  // Active applications right of the partition — strictly locked (not draggable/movable)
  const pinnedProcessTokens = ['explorer', 'edge', 'chrome', 'firefox', 'windowsterminal', 'mymacos'];
  const dynamicItems: DockItem[] = runningWindows
    .filter(
      (w) =>
        !pinnedProcessTokens.some((tok) => w.process_name.toLowerCase().includes(tok))
    )
    .slice(0, 4)
    .map((w) => ({
      id: `win-${w.hwnd}`,
      label: w.is_minimized
        ? `${w.title || w.process_name} (Minimized)`
        : w.title || w.process_name,
      icon: w.icon_data_url ? (
        <div
          className={`w-full h-full rounded-[13px] liquid-pill p-1.5 flex items-center justify-center shadow-md transition-opacity ${
            w.is_minimized ? 'opacity-85 ring-1 ring-sky-400/50' : ''
          }`}
        >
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
      isMinimized: w.is_minimized,
      isFocused: w.is_focused,
      draggable: false,
      hwnd: w.hwnd,
      processName: w.process_name,
      canForceStop: true,
      onClick: () => {
        if (w.is_focused && !w.is_minimized) {
          void minimizeWindow(w.hwnd);
        } else {
          void focusWindow(w.hwnd);
        }
      },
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
      pinnedOrderRef.current = next;
      savePinnedOrder(next);
      return next;
    });
  };

  const handleItemPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    item: DockItem
  ) => {
    if (!item.draggable || e.button !== 0) return;
    suppressNextClickRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    dragStateRef.current = {
      id: item.id,
      pointerId: e.pointerId,
      anchorX: e.clientX,
      active: false,
    };
  };

  const handleItemPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.anchorX;
    if (!drag.active) {
      if (Math.abs(dx) < 6) return;
      drag.active = true;
      suppressNextClickRef.current = true;
      closeContextMenu();
      cancelLeaveTimer();
      setHoveredIdx(null);
      setDraggedId(drag.id);
    }

    const order = pinnedOrderRef.current;
    const currentIdx = order.indexOf(drag.id);
    if (currentIdx !== -1) {
      // Swap smoothly left or right within pinned apps ONLY (never crossing the partition)
      if (currentIdx > 0) {
        const leftId = order[currentIdx - 1];
        const leftRect = slotRefs.current[leftId]?.getBoundingClientRect();
        if (leftRect && e.clientX < leftRect.left + leftRect.width * 0.6) {
          handleReorderPinned(drag.id, leftId);
          drag.anchorX = leftRect.left + leftRect.width / 2;
        }
      }
      const updatedOrder = pinnedOrderRef.current;
      const updatedIdx = updatedOrder.indexOf(drag.id);
      if (updatedIdx !== -1 && updatedIdx < updatedOrder.length - 1) {
        const rightId = updatedOrder[updatedIdx + 1];
        const rightRect = slotRefs.current[rightId]?.getBoundingClientRect();
        if (rightRect && e.clientX > rightRect.left + rightRect.width * 0.4) {
          handleReorderPinned(drag.id, rightId);
          drag.anchorX = rightRect.left + rightRect.width / 2;
        }
      }
    }

    const clampedOffset = Math.max(-40, Math.min(40, e.clientX - drag.anchorX));
    setDragOffsetX(clampedOffset);
  };

  const finishItemDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const wasActive = drag.active;
    dragStateRef.current = null;
    setDraggedId(null);
    setDragOffsetX(0);
    if (wasActive) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);
    }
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
          const isDraggingThis = draggedId === item.id;
          const canExit = Boolean(
            item.running && (item.hwnd || item.processName || item.internalWindow)
          );

          return (
            <React.Fragment key={item.id}>
              {showDividerBefore && (
                <div className="w-px h-10 self-center mx-1 dock-partition rounded-full" />
              )}
              <div
                ref={(el) => {
                  if (item.draggable) {
                    slotRefs.current[item.id] = el;
                  }
                }}
                className="relative flex flex-col items-center overflow-visible"
              >
                {/* Hover Label Tooltip */}
                {hoveredIdx === idx && !contextMenu && !draggedId && (
                  <div className="absolute -top-[54px] whitespace-nowrap px-3 py-1 rounded-full text-[11.5px] font-medium liquid-glass-elevated pointer-events-none animate-glass-reveal z-20">
                    {item.label}
                  </div>
                )}

                {/* Right-Click Context Menu (Restore / Minimize / Exit / Force Stop) */}
                {isMenuTarget && (
                  <div
                    data-dock-context-menu
                    className="absolute bottom-[68px] left-1/2 -translate-x-1/2 w-[192px] rounded-[14px] p-1.5 solid-panel-surface animate-glass-reveal z-40 space-y-0.5 text-[12px]"
                  >
                    <div className="px-2 py-1 text-[11px] font-semibold opacity-70 truncate border-b border-white/10">
                      {item.label}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBounce(item.id, () => {
                          if (item.hwnd) {
                            void focusWindow(item.hwnd);
                          } else {
                            item.onClick();
                          }
                        })
                      }
                      className="w-full text-left px-2 py-1.5 rounded-[8px] flex items-center gap-2 hover:bg-[#0a84ff] hover:text-white cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {item.isMinimized
                          ? 'Restore from Pill'
                          : item.running
                            ? 'Show / Focus'
                            : 'Open'}
                      </span>
                    </button>
                    {item.hwnd && !item.isMinimized && (
                      <button
                        type="button"
                        onClick={() => {
                          closeContextMenu();
                          void minimizeWindow(item.hwnd!);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] flex items-center gap-2 hover:bg-[#0a84ff] hover:text-white cursor-pointer"
                      >
                        <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Minimize to Pill</span>
                      </button>
                    )}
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
                        className="w-full text-left px-2 py-1.5 rounded-[8px] flex items-center gap-2 opacity-75 hover:opacity-100 hover:bg-white/10 cursor-pointer text-[11px] border-t border-white/10 mt-0.5 pt-1.5"
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>Reset Dock Order</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  onPointerDown={(e) => handleItemPointerDown(e, item)}
                  onPointerMove={handleItemPointerMove}
                  onPointerUp={finishItemDrag}
                  onPointerCancel={finishItemDrag}
                  onContextMenu={(e) => handleOpenContextMenu(e, item, idx)}
                  onMouseEnter={() => {
                    if (!draggedId) setHoveredIdx(idx);
                  }}
                  onClick={() => {
                    if (suppressNextClickRef.current) {
                      suppressNextClickRef.current = false;
                      return;
                    }
                    triggerBounce(item.id, item.onClick);
                  }}
                  style={{
                    transform: isDraggingThis
                      ? `translate3d(${dragOffsetX}px, -10px, 0) scale(1.16)`
                      : `translateY(${lift}px) scale(${scale})`,
                    transformOrigin: 'bottom center',
                    touchAction: 'none',
                  }}
                  className={`relative w-12 h-12 focus:outline-none ${
                    isDraggingThis
                      ? 'z-30 cursor-grabbing drop-shadow-[0_12px_18px_rgba(0,0,0,0.5)]'
                      : `transition-transform duration-150 ease-out ${
                          item.draggable ? 'cursor-grab' : 'cursor-pointer'
                        }`
                  } ${bouncingId === item.id ? 'animate-dock-bounce' : ''}`}
                >
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center shadow-md border border-white/40">
                      {item.badge}
                    </span>
                  ) : null}
                  {item.isMinimized && (
                    <span
                      title="Minimized in Dock Pill — click to restore"
                      className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0a84ff] text-white flex items-center justify-center shadow-md border border-white/60"
                    >
                      <Minimize2 className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>

                <span
                  className={`w-1.5 h-1.5 rounded-full mt-1 transition-all ${
                    item.running
                      ? item.isMinimized
                        ? 'dock-active-dot opacity-55'
                        : 'dock-active-dot opacity-100'
                      : 'opacity-0'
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
