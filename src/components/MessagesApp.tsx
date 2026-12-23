import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Phone,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import {
  embedMessageChannel,
  hideCurrentWindow,
  hideMessageEmbeds,
  isTauriRuntime,
  launchApp,
  reloadMessageEmbed,
  resizeMessageEmbeds,
  runSystemAction,
} from '../lib/tauriBridge';

interface MessageProvider {
  id: string;
  label: string;
  subtitle: string;
  url: string;
  accent: string;
  kind: 'embed' | 'native';
}

const MESSAGE_PROVIDERS: MessageProvider[] = [
  {
    id: 'google-messages',
    label: 'Google Messages',
    subtitle: 'Real SMS & RCS Sync',
    url: 'https://messages.google.com/web',
    accent: '#0a84ff',
    kind: 'embed',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    subtitle: 'E2E Encrypted Chats',
    url: 'https://web.whatsapp.com',
    accent: '#25d366',
    kind: 'embed',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    subtitle: 'Cloud Messaging',
    url: 'https://web.telegram.org/a/',
    accent: '#2aabee',
    kind: 'embed',
  },
  {
    id: 'discord',
    label: 'Discord',
    subtitle: 'Servers, Voice & DMs',
    url: 'https://discord.com/app',
    accent: '#5865f2',
    kind: 'embed',
  },
  {
    id: 'beeper',
    label: 'Beeper',
    subtitle: 'All-in-One Inbox',
    url: 'https://chat.beeper.com',
    accent: '#8b5cf6',
    kind: 'embed',
  },
];

interface MessagesAppProps {
  onClose?: () => void;
}

export const MessagesApp: React.FC<MessagesAppProps> = ({ onClose }) => {
  const [activeId, setActiveId] = useState<string>('google-messages');
  const [loading, setLoading] = useState<boolean>(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState<boolean>(false);
  const [newNumber, setNewNumber] = useState<string>('');
  const [newBody, setNewBody] = useState<string>('');
  const hostRef = useRef<HTMLDivElement>(null);

  const activeProvider =
    MESSAGE_PROVIDERS.find((p) => p.id === activeId) ?? MESSAGE_PROVIDERS[0];

  const measureAndMount = useCallback(
    async (provider: MessageProvider) => {
      if (!isTauriRuntime() || !hostRef.current) return;
      const rect = hostRef.current.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100) return;

      setLoading(true);
      setEmbedError(null);
      try {
        await embedMessageChannel(
          provider.id,
          provider.url,
          Math.round(rect.left),
          Math.round(rect.top),
          Math.round(rect.width),
          Math.round(rect.height)
        );
      } catch (err) {
        setEmbedError(
          err instanceof Error
            ? err.message
            : 'Could not embed live messaging session.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Mount live messaging session inside this exact window whenever active provider changes
  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (composeOpen) {
      hideMessageEmbeds().catch(() => {});
      return;
    }
    const timer = setTimeout(() => {
      measureAndMount(activeProvider);
    }, 60);
    return () => clearTimeout(timer);
  }, [activeProvider, composeOpen, measureAndMount]);

  // Keep the embedded WebView2 flush with the right pane on any window resize
  useEffect(() => {
    if (!isTauriRuntime() || !hostRef.current) return;
    const el = hostRef.current;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 100 && rect.height >= 100) {
        resizeMessageEmbeds(
          Math.round(rect.left),
          Math.round(rect.top),
          Math.round(rect.width),
          Math.round(rect.height)
        ).catch(() => {});
      }
    };
    const obs = new ResizeObserver(syncSize);
    obs.observe(el);
    window.addEventListener('resize', syncSize);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', syncSize);
    };
  }, []);

  // Re-sync visibility when the Messages window becomes visible or gains focus
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const onFocus = () => {
      if (!composeOpen) {
        measureAndMount(activeProvider);
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [activeProvider, composeOpen, measureAndMount]);

  const handleClose = async () => {
    await hideMessageEmbeds().catch(() => {});
    if (onClose) onClose();
    else await hideCurrentWindow();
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

  return (
    <div className="w-full h-full select-none">
      <div className="w-full h-full rounded-[12px] liquid-glass-elevated overflow-hidden flex">
        {/* Left macOS Liquid Glass Sidebar — Real Synced Messaging Services */}
        <aside className="w-[216px] mac-sidebar-surface border-r border-white/15 flex flex-col shrink-0">
          {/* Draggable macOS Traffic Lights */}
          <div
            data-tauri-drag-region
            className="h-11 px-3.5 flex items-center justify-between shrink-0"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/20 hover:brightness-110 cursor-pointer"
                title="Close Messages"
              />
              <span className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/20" />
              <span className="w-3 h-3 rounded-full bg-[#28c840] border border-black/20" />
            </div>
            <span className="text-[11px] font-semibold opacity-65">Messages</span>
          </div>

          <div className="px-2.5 pb-2 shrink-0">
            <button
              type="button"
              onClick={() => setComposeOpen((prev) => !prev)}
              className={`w-full py-1.5 px-2.5 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                composeOpen
                  ? 'bg-[#0a84ff] text-white'
                  : 'liquid-pill'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              {composeOpen ? 'Back to Live Inbox' : 'Quick SMS via Phone Link'}
            </button>
          </div>

          <div className="px-3 pt-1 pb-1 text-[10.5px] font-semibold uppercase tracking-wider opacity-50">
            Live Synced Inboxes
          </div>

          <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5 text-[12.5px]">
            {MESSAGE_PROVIDERS.map((p) => {
              const active = !composeOpen && activeId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setComposeOpen(false);
                    setActiveId(p.id);
                  }}
                  className={`w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#0a84ff] text-white font-medium' : 'hover:bg-white/10'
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
                        active ? 'text-white/80' : 'opacity-60'
                      }`}
                    >
                      {p.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Native Windows 11 Phone Link Bridge (Android & iPhone SMS/Calls) */}
          <div className="p-2.5 border-t border-white/12 shrink-0 space-y-1.5">
            <button
              type="button"
              onClick={() => runSystemAction('phone_link')}
              className="w-full px-2.5 py-2 rounded-xl liquid-pill flex items-center gap-2 text-left text-[12px] cursor-pointer"
            >
              <span className="w-6 h-6 rounded-[7px] bg-[#30d158] flex items-center justify-center text-white shrink-0">
                <Smartphone className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-medium truncate">Windows Phone Link</div>
                <div className="text-[10.5px] opacity-60 truncate">
                  Android &amp; iPhone SMS
                </div>
              </div>
            </button>
            <div className="text-[10px] opacity-55 px-1 leading-snug">
              Sign in once — sessions stay saved in your local profile.
            </div>
          </div>
        </aside>

        {/* Right Main Pane — Live Embedded Messaging Session (Zero Fake Messages) */}
        <section className="flex-1 mac-pane-surface flex flex-col min-w-0">
          {/* Draggable Titlebar for Active Service */}
          <div
            data-tauri-drag-region
            className="h-11 px-4 border-b border-white/12 flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: activeProvider.accent }}
              />
              <span className="text-[13.5px] font-semibold truncate">
                {composeOpen ? 'Quick SMS via Windows Phone Link' : activeProvider.label}
              </span>
              {!composeOpen && (
                <span className="text-[11px] opacity-55 truncate hidden sm:inline">
                  · {activeProvider.subtitle}
                </span>
              )}
            </div>

            {!composeOpen && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => reloadMessageEmbed()}
                  className="px-2.5 py-1 rounded-lg liquid-pill text-[11.5px] flex items-center gap-1 cursor-pointer"
                  title="Reload live inbox"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reload
                </button>
                <button
                  type="button"
                  onClick={() => launchApp(activeProvider.url)}
                  className="px-2.5 py-1 rounded-lg liquid-pill text-[11.5px] flex items-center gap-1 cursor-pointer"
                  title="Open in default browser"
                >
                  <ExternalLink className="w-3 h-3" />
                  Browser
                </button>
              </div>
            )}
          </div>

          {/* Embedded WebView2 Host Area (or Native SMS Quick-Compose Sheet) */}
          {composeOpen ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <form
                onSubmit={handleSendNativeSms}
                className="w-full max-w-[400px] rounded-2xl p-5 liquid-pill space-y-3.5 text-[12.5px]"
              >
                <div className="flex items-center gap-2 font-semibold text-[14px]">
                  <Phone className="w-4 h-4 text-[#0a84ff]" />
                  Send SMS via Windows Phone Link
                </div>
                <p className="opacity-65 text-[11.5px] leading-relaxed">
                  Hands off directly to Windows 11&apos;s built-in <code>sms:</code> handler paired
                  with your phone over Bluetooth/Wi-Fi.
                </p>
                <input
                  type="tel"
                  value={newNumber}
                  onChange={(e) => setNewNumber(e.target.value)}
                  placeholder="Phone number (e.g. +1 555 234 5678)"
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff]"
                  required
                />
                <textarea
                  rows={3}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Write your SMS message..."
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff] resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setComposeOpen(false)}
                    className="px-3.5 py-1.5 rounded-lg liquid-pill cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#0a84ff] text-white font-medium cursor-pointer"
                  >
                    Open &amp; Send
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div
              ref={hostRef}
              className="flex-1 relative flex items-center justify-center p-6 text-center"
            >
              {embedError ? (
                <div className="max-w-[380px] rounded-2xl p-5 liquid-pill space-y-3 text-[12.5px]">
                  <div className="font-semibold text-[14px]">
                    Could not load {activeProvider.label}
                  </div>
                  <p className="opacity-70 text-[12px]">{embedError}</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => measureAndMount(activeProvider)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0a84ff] text-white font-medium cursor-pointer"
                    >
                      Retry Inside Window
                    </button>
                    <button
                      type="button"
                      onClick={() => launchApp(activeProvider.url)}
                      className="px-3.5 py-1.5 rounded-lg liquid-pill cursor-pointer"
                    >
                      Open in Browser
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-w-[380px] space-y-2.5 opacity-80 text-[12.5px]">
                  <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center text-white shadow" style={{ background: activeProvider.accent }}>
                    {loading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <MessagesSquare className="w-5 h-5" />
                    )}
                  </div>
                  <div className="font-semibold text-[14px]">
                    {isTauriRuntime()
                      ? `Connecting to ${activeProvider.label}...`
                      : `${activeProvider.label} — Live Account Sync`}
                  </div>
                  <p className="opacity-70 text-[12px] leading-relaxed">
                    {isTauriRuntime()
                      ? 'Your real inbox loads directly inside this window. Sign in or scan the QR code with your phone once — your session stays saved locally.'
                      : 'On your Windows 11 PC, this pane embeds your live Google Messages (SMS & RCS), WhatsApp, Telegram, Discord, or Beeper session directly inside this window.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
