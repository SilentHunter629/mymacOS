import React, { useEffect, useState } from 'react';
import { Bell, Calendar, Cpu, MessageSquare, Trash2, X } from 'lucide-react';
import { getSystemTelemetry, SystemTelemetry, toggleShellWindow } from '../lib/tauriBridge';

interface NotificationItem {
  id: string;
  app: string;
  title: string;
  body: string;
  time: string;
  accent: string;
  actionWindow?: string;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n1',
    app: 'Messages · Live Sync',
    title: 'Connect Your Phone',
    body: 'Open Messages to pair Google Messages (SMS/RCS), WhatsApp, or Windows Phone Link.',
    time: 'Ready',
    accent: '#0a84ff',
    actionWindow: 'messages',
  },
  {
    id: 'n2',
    app: 'App Store · Microsoft Store',
    title: 'Windows Apps Ready',
    body: 'Search, install, and update Microsoft Store & winget apps directly inside mymacOS.',
    time: 'Ready',
    accent: '#30d158',
    actionWindow: 'app-store',
  },
  {
    id: 'n3',
    app: 'Lenovo Pro · RTX 5070',
    title: 'Hardware Acceleration Active',
    body: 'Windows 11 DWM Liquid Glass & real-time telemetry running smoothly.',
    time: 'Now',
    accent: '#5e5ce6',
    actionWindow: 'settings',
  },
];

interface NotificationCenterProps {
  onOpenWindow?: (label: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ onOpenWindow }) => {
  const [items, setItems] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const now = new Date();

  useEffect(() => {
    getSystemTelemetry().then(setTelemetry).catch(() => {});
  }, []);

  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="w-full h-full p-2.5 select-none animate-slide-right">
      <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-0.5">
        {/* Floating Liquid Glass Calendar Widget */}
        <div className="rounded-[22px] p-3.5 liquid-glass-elevated space-y-2">
          <div className="flex items-center justify-between text-[12px] font-semibold">
            <span className="flex items-center gap-1.5 text-sky-300 uppercase tracking-wide">
              <Calendar className="w-3.5 h-3.5" />
              {now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </span>
            <span className="opacity-65 font-normal">
              {now.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px]">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span key={`${d}-${i}`} className="opacity-50 font-semibold">
                {d}
              </span>
            ))}
            {cells.map((day, i) => (
              <span
                key={i}
                className={`h-5 flex items-center justify-center rounded-full tabular-nums ${
                  day === today
                    ? 'bg-[#0a84ff] text-white font-semibold shadow'
                    : day
                    ? 'opacity-85'
                    : ''
                }`}
              >
                {day ?? ''}
              </span>
            ))}
          </div>
        </div>

        {/* Live Hardware Glance Card */}
        <div className="rounded-[20px] px-3.5 py-2.5 liquid-glass-elevated flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-1.5 font-semibold">
            <Cpu className="w-3.5 h-3.5 text-emerald-300" />
            Lenovo Pro
          </span>
          <span className="font-mono tabular-nums opacity-85">
            U9 {Math.round(telemetry?.cpu_percent ?? 14)}% · RTX{' '}
            {Math.round(telemetry?.gpu_temp_c ?? 44)}°C · {telemetry?.battery_percent ?? 92}%
          </span>
        </div>

        {/* Notifications Header */}
        <div className="flex items-center justify-between px-1 pt-1 text-[12px]">
          <span className="font-semibold flex items-center gap-1.5 opacity-90">
            <Bell className="w-3.5 h-3.5" />
            Notification Center
          </span>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setItems([])}
              className="px-2 py-0.5 rounded-full liquid-pill text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear All
            </button>
          )}
        </div>

        {/* Floating Notification Cards */}
        {items.length === 0 ? (
          <div className="rounded-[20px] p-5 liquid-glass text-center text-[12px] opacity-65">
            No New Notifications
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (n.actionWindow) {
                    onOpenWindow
                      ? onOpenWindow(n.actionWindow)
                      : toggleShellWindow(n.actionWindow);
                  }
                }}
                className="group relative rounded-[20px] p-3 liquid-glass-elevated cursor-pointer space-y-1"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setItems((prev) => prev.filter((item) => item.id !== n.id));
                  }}
                  className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 w-5 h-5 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-opacity cursor-pointer"
                  title="Dismiss"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="flex items-center justify-between text-[11px] pr-5">
                  <span className="font-semibold flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ background: n.accent }}
                    />
                    {n.app}
                  </span>
                  <span className="opacity-55">{n.time}</span>
                </div>
                <div className="text-[12.5px] font-semibold flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 opacity-70" />
                  {n.title}
                </div>
                <div className="text-[12px] opacity-80 leading-snug">{n.body}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
