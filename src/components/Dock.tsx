import React, { useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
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
  focusWindow,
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
  toggleShellWindow,
} from '../lib/tauriBridge';

interface DockItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  running?: boolean;
  onClick: () => void;
}

interface DockProps {
  onOpenMessages?: () => void;
  onOpenSpotlight?: () => void;
  onOpenSettings?: () => void;
  onOpenAppStore?: () => void;
  unreadMessages?: number;
  magnification?: boolean;
  defaultBrowser?: DefaultBrowser;
  minimized?: boolean;
}

const BROWSER_META: Record<DefaultBrowser, { label: string; exe: string; proc: string }> = {
  edge: { label: 'Microsoft Edge', exe: 'msedge.exe', proc: 'msedge' },
  safari: { label: 'Safari', exe: 'builtin', proc: 'mymacos-browser' },
  chrome: { label: 'Google Chrome', exe: 'chrome.exe', proc: 'chrome' },
  firefox: { label: 'Firefox', exe: 'firefox.exe', proc: 'firefox' },
};

export const Dock: React.FC<DockProps> = ({
  onOpenMessages,
  onOpenSpotlight,
  onOpenSettings,
  onOpenAppStore,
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

  const isMinimized = minimized || nativeMinimized;

  useEffect(() => {
    if (isMinimized) {
      setHoveredIdx(null);
    }
  }, [isMinimized]);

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
    cancelLeaveTimer();
    leaveTimerRef.current = window.setTimeout(() => {
      void peekDock(false);
    }, 260);
  };

  const triggerBounce = (id: string, fn: () => void) => {
    setBouncingId(id);
    setTimeout(() => setBouncingId((prev) => (prev === id ? null : prev)), 700);
    fn();
    // If the Dock was popped up from the bottom pill, let it smoothly minimize once the app opens
    window.setTimeout(() => {
      void peekDock(false);
    }, 220);
  };

  const hasProcess = (needle: string) =>
    runningWindows.some((w) => w.process_name.toLowerCase().includes(needle));

  const activeBrowser = BROWSER_META[browser];

  const pinnedItems: DockItem[] = [
    {
      id: 'files',
      label: 'Files (Desktop & Drives)',
      icon: <FilesPrismIcon className="w-full h-full" />,
      running: true,
      onClick: () => runSystemAction('explorer'),
    },
    {
      id: 'mission-control',
      label: 'Mission Control (Win + Tab)',
      icon: <MissionControlIcon className="w-full h-full" />,
      onClick: () => runSystemAction('mission_control'),
    },
    {
      id: 'launchpad',
      label: 'Spotlight & Apps',
      icon: <LaunchpadIcon className="w-full h-full" />,
      onClick: () => (onOpenSpotlight ? onOpenSpotlight() : toggleShellWindow('spotlight')),
    },
    {
      id: 'messages',
      label: 'Messages (SMS & RCS)',
      icon: <MessagesIcon className="w-full h-full" />,
      badge: effectiveUnread,
      running: true,
      onClick: () => (onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')),
    },
    {
      id: 'browser',
      label: activeBrowser.label,
      icon: <BrowserBrandIcon browser={browser} className="w-full h-full" />,
      running: hasProcess(activeBrowser.proc),
      onClick: () => openBrowser(browser),
    },
    {
      id: 'app-store',
      label: 'App Store (Microsoft Store & Apps)',
      icon: <AppStoreIcon className="w-full h-full" />,
      onClick: () => (onOpenAppStore ? onOpenAppStore() : toggleShellWindow('app-store')),
    },
    {
      id: 'terminal',
      label: 'Terminal',
      icon: <TerminalIcon className="w-full h-full" />,
      running: hasProcess('windowsterminal') || hasProcess('powershell'),
      onClick: () => launchApp('wt.exe'),
    },
    {
      id: 'code',
      label: 'VS Code',
      icon: <CodeIcon className="w-full h-full" />,
      running: hasProcess('code'),
      onClick: () => launchApp('code'),
    },
    {
      id: 'gpu',
      label: 'Activity & RTX Monitor',
      icon: <GpuMonitorIcon className="w-full h-full" />,
      onClick: () => runSystemAction('task_manager'),
    },
    {
      id: 'settings',
      label: 'System Settings',
      icon: <SettingsIcon className="w-full h-full" />,
      onClick: () => (onOpenSettings ? onOpenSettings() : toggleShellWindow('settings')),
    },
  ];

  // Show up to 4 additional live Windows apps with their REAL extracted .exe icons!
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
      onClick: () => focusWindow(w.hwnd),
    }));

  const trashItem: DockItem = {
    id: 'trash',
    label: 'Recycle Bin',
    icon: <TrashIcon className="w-full h-full" />,
    onClick: () => runSystemAction('recycle_bin'),
  };

  const allItems = [...pinnedItems, ...dynamicItems, trashItem];

  const getScale = (idx: number) => {
    if (!magnification || hoveredIdx === null) return 1;
    const dist = Math.abs(idx - hoveredIdx);
    if (dist === 0) return 1.35;
    if (dist === 1) return 1.18;
    if (dist === 2) return 1.06;
    return 1;
  };

  const getTranslateY = (idx: number) => {
    if (!magnification || hoveredIdx === null) return 0;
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

          return (
            <React.Fragment key={item.id}>
              {showDividerBefore && (
                <div className="w-px h-10 self-center mx-1 bg-white/25 rounded-full" />
              )}
              <div className="relative flex flex-col items-center overflow-visible">
                {hoveredIdx === idx && (
                  <div className="absolute -top-[54px] whitespace-nowrap px-3 py-1 rounded-full text-[11.5px] font-medium liquid-glass-elevated pointer-events-none animate-glass-reveal z-20">
                    {item.label}
                  </div>
                )}

                <button
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onClick={() => triggerBounce(item.id, item.onClick)}
                  style={{
                    transform: `translateY(${lift}px) scale(${scale})`,
                    transformOrigin: 'bottom center',
                  }}
                  className={`relative w-12 h-12 transition-transform duration-150 ease-out cursor-pointer focus:outline-none ${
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
