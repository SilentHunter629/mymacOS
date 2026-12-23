import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  ExternalLink,
  MessageCircle,
  MessagesSquare,
  Phone,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import {
  getShellConfig,
  isTauriRuntime,
  launchApp,
  listWindowsNotifications,
  messagesGoBack,
  messagesNavigate,
  messagesReload,
  messagesWindowAction,
  runSystemAction,
  WindowsNotification,
} from '../lib/tauriBridge';

interface MessageProvider {
  id: string;
  label: string;
  subtitle: string;
  url: string;
  accent: string;
}

const MESSAGE_PROVIDERS: MessageProvider[] = [
  {
    id: 'google-messages',
    label: 'Google Messages',
    subtitle: 'Real SMS & RCS Sync',
    url: 'https://messages.google.com/web/conversations',
    accent: '#0a84ff',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    subtitle: 'E2E Encrypted Chats',
    url: 'https://web.whatsapp.com',
    accent: '#25d366',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    subtitle: 'Cloud Messaging',
    url: 'https://web.telegram.org/a/',
    accent: '#2aabee',
  },
  {
    id: 'discord',
    label: 'Discord',
    subtitle: 'Servers, Voice & DMs',
    url: 'https://discord.com/app',
    accent: '#5865f2',
  },
  {
    id: 'beeper',
    label: 'Beeper',
    subtitle: 'All-in-One Inbox',
    url: 'https://chat.beeper.com',
    accent: '#8b5cf6',
  },
];

function isMessagingAlert(n: WindowsNotification): boolean {
  const app = n.app.toLowerCase();
  return (
    app.includes('phone link') ||
    app.includes('messages') ||
    app.includes('whatsapp') ||
    app.includes('telegram') ||
    app.includes('discord') ||
    app.includes('messenger') ||
    app.includes('signal') ||
    app.includes('teams')
  );
}

interface MessagesAppProps {
  mode?: 'sidebar' | 'full';
  onClose?: () => void;
}

export const MessagesApp: React.FC<MessagesAppProps> = ({ mode = 'full', onClose }) => {
  const [activeId, setActiveId] = useState<string>('google-messages');
  const [composeOpen, setComposeOpen] = useState<boolean>(false);
  const [newNumber, setNewNumber] = useState<string>('');
  const [newBody, setNewBody] = useState<string>('');
  const [recentAlerts, setRecentAlerts] = useState<WindowsNotification[]>([]);
  const [navError, setNavError] = useState<string | null>(null);

  const isSidebarMode = mode === 'sidebar';
  const activeProvider = useMemo(
    () => MESSAGE_PROVIDERS.find((p) => p.id === activeId) ?? MESSAGE_PROVIDERS[0],
    [activeId]
  );

  // Sync initially saved default channel from persisted config.json
  useEffect(() => {
    getShellConfig()
      .then((cfg) => {
        if (cfg.default_message_channel) {
          const exists = MESSAGE_PROVIDERS.some((p) => p.id === cfg.default_message_channel);
          if (exists) setActiveId(cfg.default_message_channel);
        }
      })
      .catch(() => {});
  }, []);

  // Poll live Windows 11 messaging notifications (Phone Link, Google Messages, WhatsApp, etc.)
  useEffect(() => {
    let active = true;
    const pollAlerts = () => {
      listWindowsNotifications()
        .then((list) => {
          if (!active) return;
          setRecentAlerts(list.filter(isMessagingAlert).slice(0, 3));
        })
        .catch(() => {});
    };
    pollAlerts();
    const id = window.setInterval(pollAlerts, 3500);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const handleSelectProvider = async (provider: MessageProvider) => {
    setActiveId(provider.id);
    setNavError(null);
    if (isTauriRuntime()) {
      try {
        await messagesNavigate(provider.id, provider.url);
      } catch (err) {
        setNavError(err instanceof Error ? err.message : 'Navigation failed');
      }
    }
  };

  const handleClose = async () => {
    if (isTauriRuntime()) {
      await messagesWindowAction('close');
    } else if (onClose) {
      onClose();
    }
  };

  const handleSendNativeSms = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = newNumber.trim();
    if (!num) return;
    const uri = `sms:${encodeURIComponent(num)}${
      newBody.trim() ? `?body=${encodeURIComponent(newBody.trim())}` : ''
    }`;
    await launchApp(uri);
    setComposeOpen(false);
    setNewNumber('');
    setNewBody('');
  };

  const sidebarContent = (
    <aside
      className={`h-full mac-sidebar-surface border-r border-white/15 flex flex-col shrink-0 ${
        isSidebarMode ? 'w-full' : 'w-[248px]'
      }`}
    >
      {/* Draggable macOS Traffic Lights Titlebar */}
      <div
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          if (isTauriRuntime()) {
            void messagesWindowAction('drag');
          }
        }}
        className="h-11 px-3.5 flex items-center justify-between shrink-0 cursor-default"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/20 hover:brightness-110 cursor-pointer"
            title="Hide to Background (Keeps Live Sync Active)"
          />
          <button
            type="button"
            onClick={() => void messagesWindowAction('minimize')}
            className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/20 hover:brightness-110 cursor-pointer"
            title="Minimize"
          />
          <button
            type="button"
            onClick={() => void messagesWindowAction('maximize')}
            className="w-3 h-3 rounded-full bg-[#28c840] border border-black/20 hover:brightness-110 cursor-pointer"
            title="Expand / Restore"
          />
        </div>
        <span className="text-[11.5px] font-semibold opacity-75">Messages</span>
      </div>

      {/* Live WebView Controls (Back / Reload / Open in Browser) */}
      <div className="px-2.5 pb-2 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void messagesGoBack()}
          className="h-7 px-2 rounded-lg liquid-pill text-[11px] flex items-center justify-center cursor-pointer"
          title="Back"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void messagesReload()}
          className="h-7 flex-1 rounded-lg liquid-pill text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
          title="Reload live inbox"
        >
          <RefreshCw className="w-3 h-3" />
          Reload
        </button>
        <button
          type="button"
          onClick={() => void launchApp(activeProvider.url)}
          className="h-7 px-2.5 rounded-lg liquid-pill text-[11px] flex items-center justify-center gap-1 cursor-pointer"
          title="Open in default browser"
        >
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      {/* Quick SMS via Windows Phone Link */}
      <div className="px-2.5 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => setComposeOpen((prev) => !prev)}
          className={`w-full py-1.5 px-2.5 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            composeOpen ? 'bg-[#0a84ff] text-white' : 'liquid-pill'
          }`}
        >
          <Send className="w-3 h-3" />
          {composeOpen ? 'Close Quick SMS' : 'Quick SMS (Phone Link)'}
        </button>
      </div>

      {composeOpen && (
        <form
          onSubmit={handleSendNativeSms}
          className="mx-2.5 mb-2 p-2.5 rounded-xl liquid-pill space-y-2 text-[11.5px] shrink-0"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[11.5px]">
            <Phone className="w-3.5 h-3.5 text-[#0a84ff]" />
            Send via Windows SMS
          </div>
          <input
            type="tel"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            placeholder="+1 555 234 5678"
            className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff] text-[11.5px]"
            required
          />
          <textarea
            rows={2}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Message..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff] text-[11.5px] resize-none"
          />
          <button
            type="submit"
            className="w-full py-1.5 rounded-lg bg-[#0a84ff] text-white font-medium text-[11.5px] cursor-pointer"
          >
            Send SMS
          </button>
        </form>
      )}

      {navError && (
        <div className="mx-2.5 mb-2 px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/30 text-[11px] shrink-0">
          {navError}
        </div>
      )}

      <div className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider opacity-50 shrink-0">
        Live Synced Inboxes
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5 text-[12.5px]">
        {MESSAGE_PROVIDERS.map((p) => {
          const active = activeId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => void handleSelectProvider(p)}
              className={`w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                active ? 'bg-[#0a84ff] text-white font-medium shadow-sm' : 'hover:bg-white/10'
              }`}
            >
              <span
                className="w-6 h-6 rounded-[7px] flex items-center justify-center text-white shrink-0"
                style={{ background: p.accent }}
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate">{p.label}</div>
                <div
                  className={`text-[10.5px] truncate ${
                    active ? 'text-white/85' : 'opacity-60'
                  }`}
                >
                  {p.subtitle}
                </div>
              </div>
            </button>
          );
        })}

        {/* Live Windows 11 Message Notifications Strip (Real Phone Link / Chat Toasts) */}
        {recentAlerts.length > 0 && (
          <div className="pt-2.5">
            <div className="px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider opacity-50 flex items-center gap-1">
              <Bell className="w-2.5 h-2.5" />
              Recent Windows Alerts
            </div>
            <div className="space-y-1">
              {recentAlerts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => void runSystemAction('phone_link')}
                  className="w-full p-2 rounded-[10px] liquid-pill text-left space-y-0.5 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold truncate flex items-center gap-1.5">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: a.accent }}
                    />
                    <span className="truncate">{a.app}</span>
                  </div>
                  <div className="text-[11px] font-medium truncate opacity-90">{a.title}</div>
                  {a.body && (
                    <div className="text-[10.5px] opacity-65 truncate">{a.body}</div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Native Windows 11 Phone Link Bridge + Background Sync Status */}
      <div className="p-2.5 border-t border-white/12 shrink-0 space-y-2">
        <button
          type="button"
          onClick={() => void runSystemAction('phone_link')}
          className="w-full px-2.5 py-2 rounded-xl liquid-pill flex items-center gap-2 text-left text-[12px] cursor-pointer"
        >
          <span className="w-6 h-6 rounded-[7px] bg-[#30d158] flex items-center justify-center text-white shrink-0">
            <Smartphone className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="font-medium truncate">Windows Phone Link</div>
            <div className="text-[10.5px] opacity-60 truncate">Android &amp; iPhone SMS</div>
          </div>
        </button>
        <div className="flex items-center gap-1.5 px-1 text-[10px] opacity-65">
          <span className="w-1.5 h-1.5 rounded-full bg-[#30d158] shrink-0" />
          <span className="truncate">Live session stays synced in background</span>
        </div>
      </div>
    </aside>
  );

  // Native Tauri multi-webview mode: this webview IS the 248px left sidebar;
  // the real WebView2 inbox sits cleanly beside it with zero overlap!
  if (isSidebarMode) {
    return <div className="w-full h-full select-none overflow-hidden">{sidebarContent}</div>;
  }

  // Fallback full preview mode (non-Tauri browser / mobile preview)
  return (
    <div className="w-full h-full select-none">
      <div className="w-full h-full rounded-[12px] liquid-glass-elevated overflow-hidden flex">
        {sidebarContent}
        <section className="flex-1 mac-pane-surface flex flex-col min-w-0 items-center justify-center p-6 text-center">
          <div className="max-w-[380px] space-y-2.5 opacity-85 text-[12.5px]">
            <div
              className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center text-white shadow"
              style={{ background: activeProvider.accent }}
            >
              <MessagesSquare className="w-5 h-5" />
            </div>
            <div className="font-semibold text-[14px]">
              {activeProvider.label} — Live Split-Window Sync
            </div>
            <p className="opacity-70 text-[12px] leading-relaxed">
              On your Windows 11 PC, {activeProvider.label} loads directly in the native WebView2
              pane beside this sidebar and stays synced in the background when closed.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
