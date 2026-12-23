import React, { useEffect, useMemo, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  ArrowLeft,
  ExternalLink,
  Maximize2,
  MessageCircle,
  MessagesSquare,
  Minimize2,
  Phone,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  getMessagesMiniMode,
  getShellConfig,
  isTauriRuntime,
  launchApp,
  messagesGoBack,
  messagesNavigate,
  messagesReload,
  messagesWindowAction,
} from '../lib/tauriBridge';

interface MessageProvider {
  id: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  url: string;
  accent: string;
  kind: 'web' | 'phone-link';
}

const MESSAGE_PROVIDERS: MessageProvider[] = [
  {
    id: 'imessage',
    label: 'iMessage',
    shortLabel: 'iMsg',
    subtitle: 'iPhone Only · In-Window',
    url: 'internal://imessage-pane',
    accent: '#30d158',
    kind: 'web',
  },
  {
    id: 'google-messages',
    label: 'Google Messages',
    shortLabel: 'RCS',
    subtitle: 'Real SMS & RCS Sync',
    url: 'https://messages.google.com/web/conversations',
    accent: '#0a84ff',
    kind: 'web',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    shortLabel: 'WA',
    subtitle: 'E2E Encrypted Chats',
    url: 'https://web.whatsapp.com',
    accent: '#25d366',
    kind: 'web',
  },
  {
    id: 'discord',
    label: 'Discord',
    shortLabel: 'DC',
    subtitle: 'Servers, Voice & DMs',
    url: 'https://discord.com/app',
    accent: '#5865f2',
    kind: 'web',
  },
];

interface MessagesAppProps {
  mode?: 'sidebar' | 'full';
  onClose?: () => void;
}

export const MessagesApp: React.FC<MessagesAppProps> = ({ mode = 'full', onClose }) => {
  const [activeId, setActiveId] = useState<string>('google-messages');
  const [miniMode, setMiniMode] = useState<boolean>(false);
  const [composeOpen, setComposeOpen] = useState<boolean>(false);
  const [newNumber, setNewNumber] = useState<string>('');
  const [newBody, setNewBody] = useState<string>('');
  const [navError, setNavError] = useState<string | null>(null);

  const isSidebarMode = mode === 'sidebar';
  const activeProvider = useMemo(
    () =>
      MESSAGE_PROVIDERS.find((p) => p.id === activeId) ?? MESSAGE_PROVIDERS[1],
    [activeId]
  );

  // Sync initially saved default web channel from persisted config.json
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

  // Listen for live switches between Full Split Window and Compact Floating Mini Widget
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;

    getMessagesMiniMode()
      .then((m) => {
        if (active) setMiniMode(m);
      })
      .catch(() => {});

    listen<boolean>('messages-mode', (event) => {
      if (active) {
        setMiniMode(Boolean(event.payload));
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

  const handleSelectProvider = async (provider: MessageProvider) => {
    setNavError(null);
    setActiveId(provider.id);
    if (isTauriRuntime()) {
      try {
        const targetUrl =
          provider.id === 'imessage'
            ? `${window.location.origin}/index.html?view=imessage-pane`
            : provider.url;
        await messagesNavigate(provider.id, targetUrl);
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

  // Compact Draggable Floating Mini-Widget Header (44px top bar above live chat)
  if (isSidebarMode && miniMode) {
    return (
      <div
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          void messagesWindowAction('drag');
        }}
        className="w-full h-full px-3.5 solid-panel-surface border-0 border-b border-white/10 flex items-center justify-between gap-2 select-none cursor-grab active:cursor-grabbing"
        title="Drag anywhere to move floating Messages widget"
      >
        {/* Left: All 3 Interactive Traffic Lights (Close / Minimize / Expand) */}
        <div className="group/lights flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/15 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
            title="Close (Hide to Background Sync)"
          >
            <span className="opacity-0 group-hover/lights:opacity-100">×</span>
          </button>
          <button
            type="button"
            onClick={() => void messagesWindowAction('minimize_taskbar')}
            className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/15 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
            title="Minimize Floating Widget"
          >
            <span className="opacity-0 group-hover/lights:opacity-100">−</span>
          </button>
          <button
            type="button"
            onClick={() => void messagesWindowAction('expand')}
            className="w-3 h-3 rounded-full bg-[#28c840] border border-black/15 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
            title="Expand to Full Messages"
          >
            <span className="opacity-0 group-hover/lights:opacity-100">+</span>
          </button>
        </div>

        {/* Center: Calm Monochrome Quick-Switch Channel Pills */}
        <div className="flex items-center gap-1 p-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.06] min-w-0">
          {MESSAGE_PROVIDERS.map((p) => {
            const active = activeId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => void handleSelectProvider(p)}
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0a84ff] text-white shadow-xs'
                    : 'opacity-70 hover:opacity-100 hover:bg-white/10'
                }`}
                title={`${p.label} (${p.subtitle})`}
              >
                {p.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Right: Quiet Reload + Expand */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void messagesReload()}
            className="w-6 h-6 rounded-full hover:bg-white/10 opacity-70 hover:opacity-100 flex items-center justify-center transition-colors cursor-pointer"
            title="Reload inbox"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => void messagesWindowAction('expand')}
            className="w-6 h-6 rounded-full hover:bg-white/10 opacity-70 hover:opacity-100 flex items-center justify-center transition-colors cursor-pointer"
            title="Expand to Full Messages"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <aside
      className={`h-full solid-panel-surface border-0 border-r border-white/10 flex flex-col shrink-0 ${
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
        className="h-12 px-4 flex items-center justify-between shrink-0 cursor-default"
      >
        <div className="group/lights flex items-center gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/15 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
            title="Close (Hide to Background Sync)"
          >
            <span className="opacity-0 group-hover/lights:opacity-100">×</span>
          </button>
          <button
            type="button"
            onClick={() => void messagesWindowAction('minimize')}
            className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/15 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
            title="Minimize to Floating Mini Widget"
          >
            <span className="opacity-0 group-hover/lights:opacity-100">−</span>
          </button>
          <button
            type="button"
            onClick={() => void messagesWindowAction('maximize')}
            className="w-3 h-3 rounded-full bg-[#28c840] border border-black/15 hover:brightness-110 flex items-center justify-center text-[8px] font-bold text-black/70 leading-none cursor-pointer"
            title="Maximize / Restore"
          >
            <span className="opacity-0 group-hover/lights:opacity-100">+</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => void messagesWindowAction('minimize')}
          className="px-2.5 py-1 rounded-full solid-panel-pill text-[10.5px] font-medium flex items-center gap-1 opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
          title="Pop out as a small movable floating widget"
        >
          <Minimize2 className="w-2.5 h-2.5" />
          Mini Widget
        </button>
      </div>

      {/* Quiet, Low-Contrast Utility Bar */}
      <div className="px-3 pb-2.5 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void messagesGoBack()}
          className="h-7 w-7 rounded-xl solid-panel-pill opacity-80 hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
          title="Back"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void messagesReload()}
          className="h-7 flex-1 rounded-xl solid-panel-pill text-[11px] font-medium opacity-85 hover:opacity-100 flex items-center justify-center gap-1.5 transition-opacity cursor-pointer"
          title="Reload live inbox"
        >
          <RefreshCw className="w-3 h-3" />
          Reload
        </button>
        <button
          type="button"
          onClick={() => setComposeOpen((prev) => !prev)}
          className={`h-7 px-2.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            composeOpen
              ? 'bg-[#0a84ff] text-white'
              : 'solid-panel-pill opacity-85 hover:opacity-100'
          }`}
          title="Quick SMS (iPhone)"
        >
          <Send className="w-3 h-3" />
          SMS
        </button>
        <button
          type="button"
          onClick={() => void launchApp(activeProvider.url)}
          className="h-7 w-7 rounded-xl solid-panel-pill opacity-75 hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
          title="Open in default browser"
        >
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      {composeOpen && (
        <form
          onSubmit={handleSendNativeSms}
          className="mx-3 mb-2.5 p-2.5 rounded-2xl solid-panel-card space-y-2 text-[11.5px] shrink-0"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[11.5px] opacity-90">
            <Phone className="w-3.5 h-3.5 opacity-75" />
            Quick SMS (iPhone)
          </div>
          <input
            type="tel"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            placeholder="+1 555 234 5678"
            className="w-full px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/12 focus:outline-none focus:border-[#0a84ff] text-[11.5px]"
            required
          />
          <textarea
            rows={2}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Message..."
            className="w-full px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/12 focus:outline-none focus:border-[#0a84ff] text-[11.5px] resize-none"
          />
          <button
            type="submit"
            className="w-full py-1.5 rounded-xl bg-[#0a84ff] text-white font-medium text-[11.5px] cursor-pointer"
          >
            Send SMS
          </button>
        </form>
      )}

      {navError && (
        <div className="mx-3 mb-2 px-2.5 py-1.5 rounded-xl bg-rose-500/15 text-[11px] shrink-0">
          {navError}
        </div>
      )}

      <div className="px-4 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-45 shrink-0">
        Inboxes
      </div>

      {/* Calm, Monochrome-First Inbox List with Single Soft Accent */}
      <nav className="flex-1 overflow-y-auto px-2.5 pb-2 space-y-1 text-[12.5px]">
        {MESSAGE_PROVIDERS.map((p) => {
          const active = activeId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => void handleSelectProvider(p)}
              className={`w-full px-2.5 py-2 rounded-[14px] flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                active
                  ? 'solid-panel-card font-semibold'
                  : 'opacity-80 hover:opacity-100 hover:bg-white/10'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${
                  active ? 'bg-[#0a84ff] text-white' : 'solid-panel-pill opacity-80'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate">{p.label}</div>
                <div className="text-[10.5px] opacity-55 truncate font-normal">
                  {p.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Subtle Background Sync Footer */}
      <div className="px-4 py-2.5 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] opacity-55">
          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 shrink-0" />
          <span className="truncate">Synced in background</span>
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
      <div className="w-full h-full rounded-[20px] solid-panel-surface overflow-hidden flex">
        {sidebarContent}
        <section className="flex-1 solid-panel-card border-0 flex flex-col min-w-0 items-center justify-center p-6 text-center">
          <div className="max-w-[380px] space-y-2.5 opacity-85 text-[12.5px]">
            <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center bg-[#0a84ff] text-white shadow">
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
