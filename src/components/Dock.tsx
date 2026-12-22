import React, { useEffect, useState } from 'react';
import {
  BrowserIcon,
  CodeIcon,
  FinderIcon,
  GenericWindowIcon,
  GpuMonitorIcon,
  LaunchpadIcon,
  MessagesIcon,
  SettingsIcon,
  TerminalIcon,
  TrashIcon,
} from './AppIcons';
import {
  focusWindow,
  launchApp,
  listOpenWindows,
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
  unreadMessages?: number;
  magnification?: boolean;
}

export const Dock: React.FC<DockProps> = ({
  onOpenMessages,
  onOpenSpotlight,
  onOpenSettings,
  unreadMessages = 3,
  magnification = true,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const [runningWindows, setRunningWindows] = useState<RunningWindow[]>([]);

  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const wins = await listOpenWindows();
        if (mounted) setRunningWindows(wins);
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

  const triggerBounce = (id: string, fn: () => void) => {
    setBouncingId(id);
    setTimeout(() => setBouncingId((prev) => (prev === id ? null : prev)), 700);
    fn();
  };

  const hasProcess = (needle: string) =>
    runningWindows.some((w) => w.process_name.toLowerCase().includes(needle));

  const pinnedItems: DockItem[] = [
    {
      id: 'finder',
      label: 'Finder (Explorer)',
      icon: <FinderIcon className="w-full h-full" />,
      running: true,
      onClick: () => runSystemAction('explorer'),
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
      badge: unreadMessages,
      running: true,
      onClick: () => (onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')),
    },
    {
      id: 'browser',
      label: 'Browser',
      icon: <BrowserIcon className="w-full h-full" />,
      running: hasProcess('edge') || hasProcess('chrome'),
      onClick: () => launchApp('msedge.exe'),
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
      label: 'mymacOS Settings',
      icon: <SettingsIcon className="w-full h-full" />,
      onClick: () => (onOpenSettings ? onOpenSettings() : toggleShellWindow('settings')),
    },
  ];

  // Show up to 4 additional live Windows apps not already pinned
  const pinnedProcessTokens = ['explorer', 'edge', 'chrome', 'windowsterminal', 'code', 'mymacos'];
  const dynamicItems: DockItem[] = runningWindows
    .filter(
      (w) =>
        !pinnedProcessTokens.some((tok) => w.process_name.toLowerCase().includes(tok))
    )
    .slice(0, 4)
    .map((w) => ({
      id: `win-${w.hwnd}`,
      label: w.title || w.process_name,
      icon: <GenericWindowIcon label={w.title || w.process_name} className="w-full h-full" />,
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
    if (dist === 0) return 1.42;
    if (dist === 1) return 1.2;
    if (dist === 2) return 1.07;
    return 1;
  };

  const getTranslateY = (idx: number) => {
    if (!magnification || hoveredIdx === null) return 0;
    const dist = Math.abs(idx - hoveredIdx);
    if (dist === 0) return -12;
    if (dist === 1) return -5;
    if (dist === 2) return -2;
    return 0;
  };

  return (
    <div className="w-full h-full flex items-end justify-center pb-2.5 px-4 select-none">
      <div
        className="flex items-end gap-2 px-3.5 py-2 rounded-[26px] liquid-glass-elevated transition-all duration-200"
        onMouseLeave={() => setHoveredIdx(null)}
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
              <div className="relative flex flex-col items-center">
                {hoveredIdx === idx && (
                  <div className="absolute -top-11 whitespace-nowrap px-3 py-1 rounded-full text-[12px] font-medium liquid-glass-elevated pointer-events-none animate-glass-reveal">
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
