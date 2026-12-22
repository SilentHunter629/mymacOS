import React, { useMemo, useState } from 'react';
import {
  CheckCheck,
  ExternalLink,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  hideCurrentWindow,
  launchApp,
  openMessageChannel,
  runSystemAction,
} from '../lib/tauriBridge';

type ProtocolId =
  | 'all'
  | 'rcs'
  | 'sms'
  | 'phonelink'
  | 'beeper'
  | 'whatsapp'
  | 'telegram'
  | 'discord';

interface ChannelProvider {
  id: Exclude<ProtocolId, 'all' | 'sms'>;
  name: string;
  protocols: string;
  badgeColor: string;
  url?: string;
  action?: string;
  description: string;
}

interface ChatMessage {
  id: string;
  fromMe: boolean;
  text: string;
  time: string;
  protocol: 'RCS' | 'SMS' | 'Phone Link' | 'WhatsApp' | 'Telegram' | 'Discord';
  reaction?: string;
}

interface Thread {
  id: string;
  contact: string;
  handle: string;
  avatarGradient: string;
  protocol: 'RCS' | 'SMS' | 'Phone Link' | 'WhatsApp' | 'Telegram' | 'Discord';
  providerId: Exclude<ProtocolId, 'all' | 'sms'>;
  encrypted: boolean;
  unread: number;
  lastTime: string;
  messages: ChatMessage[];
}

const PROVIDERS: ChannelProvider[] = [
  {
    id: 'rcs',
    name: 'Google Messages',
    protocols: 'RCS + SMS',
    badgeColor: 'bg-sky-500',
    url: 'https://messages.google.com/web',
    description: 'Full E2E encrypted RCS, SMS, typing indicators, reactions & HD media from Android.',
  },
  {
    id: 'phonelink',
    name: 'Windows Phone Link',
    protocols: 'iPhone + Android SMS',
    badgeColor: 'bg-emerald-500',
    action: 'phone_link',
    description: 'Native Windows 11 Bluetooth bridge for iPhone iMessage/SMS notifications & Android SMS.',
  },
  {
    id: 'beeper',
    name: 'Beeper Unified',
    protocols: 'RCS · SMS · iMsg · IG',
    badgeColor: 'bg-violet-500',
    url: 'https://chat.beeper.com',
    description: 'All-in-one cloud bridge combining SMS, RCS, WhatsApp, Instagram, Signal & more.',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    protocols: 'E2E Chat & Calls',
    badgeColor: 'bg-green-500',
    url: 'https://web.whatsapp.com',
    description: 'Persistent native WebView2 session for WhatsApp.',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    protocols: 'Cloud & Secret',
    badgeColor: 'bg-cyan-500',
    url: 'https://web.telegram.org/a/',
    description: 'Fast cloud messaging synced across all devices.',
  },
  {
    id: 'discord',
    name: 'Discord',
    protocols: 'DMs & Servers',
    badgeColor: 'bg-indigo-500',
    url: 'https://discord.com/app',
    description: 'Gaming & community DMs right inside mymacOS Messages.',
  },
];

const INITIAL_THREADS: Thread[] = [
  {
    id: 't1',
    contact: 'Alex Rivera',
    handle: '+1 (555) 234-8910',
    avatarGradient: 'from-sky-400 to-blue-600',
    protocol: 'RCS',
    providerId: 'rcs',
    encrypted: true,
    unread: 2,
    lastTime: '3:42 PM',
    messages: [
      {
        id: 'm1',
        fromMe: false,
        text: 'Did you get mymacOS running on your Lenovo yet?',
        time: '3:40 PM',
        protocol: 'RCS',
      },
      {
        id: 'm2',
        fromMe: true,
        text: 'Yep! Liquid Glass dock + top bar running smooth on the RTX 5070.',
        time: '3:41 PM',
        protocol: 'RCS',
        reaction: '🔥',
      },
      {
        id: 'm3',
        fromMe: false,
        text: 'Whoa, and RCS messages work right in the same glass window? Send a screenshot!',
        time: '3:42 PM',
        protocol: 'RCS',
      },
    ],
  },
  {
    id: 't2',
    contact: 'Mom',
    handle: '+1 (555) 890-4412',
    avatarGradient: 'from-emerald-400 to-green-600',
    protocol: 'SMS',
    providerId: 'phonelink',
    encrypted: false,
    unread: 1,
    lastTime: '2:15 PM',
    messages: [
      {
        id: 'm4',
        fromMe: false,
        text: 'Dinner is at 6:30 tonight! Pick up sparkling water on the way?',
        time: '2:15 PM',
        protocol: 'SMS',
      },
    ],
  },
  {
    id: 't3',
    contact: 'Design Squad',
    handle: 'WhatsApp Group · 5 members',
    avatarGradient: 'from-teal-400 to-emerald-600',
    protocol: 'WhatsApp',
    providerId: 'whatsapp',
    encrypted: true,
    unread: 0,
    lastTime: '1:08 PM',
    messages: [
      {
        id: 'm5',
        fromMe: false,
        text: 'The Liquid Glass specular borders look super crisp on OLED displays.',
        time: '1:05 PM',
        protocol: 'WhatsApp',
      },
      {
        id: 'm6',
        fromMe: true,
        text: 'Agreed — keeping blur at 34px + 195% saturation hits the sweet spot.',
        time: '1:08 PM',
        protocol: 'WhatsApp',
      },
    ],
  },
  {
    id: 't4',
    contact: 'Jordan (iPhone)',
    handle: 'Phone Link Bluetooth Bridge',
    avatarGradient: 'from-indigo-400 to-purple-600',
    protocol: 'Phone Link',
    providerId: 'phonelink',
    encrypted: true,
    unread: 0,
    lastTime: 'Yesterday',
    messages: [
      {
        id: 'm7',
        fromMe: false,
        text: 'Testing replies through Windows Phone Link from iPhone!',
        time: 'Yesterday',
        protocol: 'Phone Link',
      },
    ],
  },
];

interface MessagesAppProps {
  onClose?: () => void;
}

export const MessagesApp: React.FC<MessagesAppProps> = ({ onClose }) => {
  const [filter, setFilter] = useState<ProtocolId>('all');
  const [search, setSearch] = useState('');
  const [threads, setThreads] = useState<Thread[]>(INITIAL_THREADS);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_THREADS[0].id);
  const [draft, setDraft] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [newNumber, setNewNumber] = useState('');
  const [newBody, setNewBody] = useState('');

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'rcs' && t.protocol === 'RCS') ||
        (filter === 'sms' && t.protocol === 'SMS') ||
        t.providerId === filter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.contact.toLowerCase().includes(q) ||
        t.handle.toLowerCase().includes(q) ||
        t.messages.some((m) => m.text.toLowerCase().includes(q));
      return matchesFilter && matchesSearch;
    });
  }, [threads, filter, search]);

  const activeThread =
    threads.find((t) => t.id === selectedId) || filteredThreads[0] || threads[0];

  const handleOpenProvider = async (provider: ChannelProvider) => {
    if (provider.action) {
      await runSystemAction(provider.action);
    } else if (provider.url) {
      await openMessageChannel(
        `msg-${provider.id}`,
        provider.url,
        `mymacOS Messages — ${provider.name}`
      );
    }
  };

  const handleSendLocal = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeThread) return;

    const now = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              lastTime: now,
              unread: 0,
              messages: [
                ...t.messages,
                {
                  id: `msg-${Date.now()}`,
                  fromMe: true,
                  text,
                  time: now,
                  protocol: t.protocol,
                },
              ],
            }
          : t
      )
    );
    setDraft('');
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

  const bubbleClass = (msg: ChatMessage) => {
    if (!msg.fromMe) {
      return 'bg-white/16 border border-white/20 text-white rounded-[20px] rounded-bl-md';
    }
    if (msg.protocol === 'SMS') {
      return 'bg-gradient-to-br from-emerald-400 to-green-600 text-white rounded-[20px] rounded-br-md shadow-md';
    }
    if (msg.protocol === 'WhatsApp') {
      return 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white rounded-[20px] rounded-br-md shadow-md';
    }
    return 'bg-gradient-to-br from-sky-400 to-blue-600 text-white rounded-[20px] rounded-br-md shadow-md';
  };

  return (
    <div className="w-full h-full p-2 select-none">
      <div className="w-full h-full rounded-[26px] liquid-glass-elevated overflow-hidden flex flex-col">
        {/* Liquid Glass macOS Titlebar */}
        <div
          data-tauri-drag-region
          className="h-12 px-4 flex items-center justify-between border-b border-white/15 shrink-0"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onClose ? onClose() : hideCurrentWindow())}
              className="w-3.5 h-3.5 rounded-full bg-[#ff5f57] border border-black/20 hover:brightness-110 cursor-pointer"
              title="Close Messages"
            />
            <span className="w-3.5 h-3.5 rounded-full bg-[#febc2e] border border-black/20" />
            <span className="w-3.5 h-3.5 rounded-full bg-[#28c840] border border-black/20" />
            <div className="ml-2 flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-300" />
              <span className="font-semibold text-[14px] tracking-tight">
                mymacOS Messages
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-sky-500/25 border border-sky-300/35 text-sky-200">
                <Sparkles className="w-3 h-3" />
                SMS · RCS · Unified Hub
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setComposeOpen((prev) => !prev)}
              className="px-3 py-1 rounded-full liquid-pill text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New SMS / RCS
            </button>
          </div>
        </div>

        {/* Live Protocol Connector Strip */}
        <div className="px-3.5 py-2 border-b border-white/12 flex items-center gap-2 overflow-x-auto shrink-0">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleOpenProvider(p)}
              className="shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-full liquid-pill text-[12px] cursor-pointer group"
              title={p.description}
            >
              <span className={`w-2 h-2 rounded-full ${p.badgeColor}`} />
              <span className="font-medium">{p.name}</span>
              <span className="text-[10.5px] opacity-65">{p.protocols}</span>
              <ExternalLink className="w-3 h-3 opacity-50 group-hover:opacity-100" />
            </button>
          ))}
        </div>

        {/* Optional Native SMS Handoff Composer */}
        {composeOpen && (
          <form
            onSubmit={handleSendNativeSms}
            className="px-4 py-3 bg-white/8 border-b border-white/15 flex flex-wrap items-center gap-2 animate-glass-reveal"
          >
            <Smartphone className="w-4 h-4 text-emerald-300 shrink-0" />
            <input
              type="tel"
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
              placeholder="Phone number (e.g. +1 555-234-8910)"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-full bg-white/12 border border-white/20 text-[12.5px] focus:outline-none focus:border-sky-400"
            />
            <input
              type="text"
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Message text..."
              className="flex-[2] min-w-[200px] px-3 py-1.5 rounded-full bg-white/12 border border-white/20 text-[12.5px] focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-[12px] font-semibold cursor-pointer"
            >
              Send via Phone Link
            </button>
          </form>
        )}

        {/* Main 2-Pane Liquid Glass Messages Body */}
        <div className="flex-1 flex min-h-0">
          {/* Left Sidebar: Filter + Search + Conversations */}
          <div className="w-[290px] border-r border-white/12 flex flex-col shrink-0 bg-black/10">
            <div className="p-3 space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-55" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SMS, RCS, chats..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-[12.5px] placeholder:text-white/45 focus:outline-none focus:border-sky-400/70"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(
                  [
                    ['all', 'All'],
                    ['rcs', 'RCS'],
                    ['sms', 'SMS'],
                    ['phonelink', 'Phone Link'],
                    ['whatsapp', 'WhatsApp'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      filter === id
                        ? 'bg-sky-500/85 text-white shadow'
                        : 'bg-white/10 hover:bg-white/18 opacity-80'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1">
              {filteredThreads.map((t) => {
                const isSelected = activeThread?.id === t.id;
                const lastMsg = t.messages[t.messages.length - 1];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(t.id);
                      setThreads((prev) =>
                        prev.map((item) =>
                          item.id === t.id ? { ...item, unread: 0 } : item
                        )
                      );
                    }}
                    className={`w-full p-2.5 rounded-2xl flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-500/65 shadow-sm' : 'hover:bg-white/10'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full bg-gradient-to-br ${t.avatarGradient} flex items-center justify-center font-semibold text-white shrink-0 shadow border border-white/35`}
                    >
                      {t.contact.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[13px] font-semibold truncate">
                          {t.contact}
                        </span>
                        <span className="text-[10.5px] opacity-65 shrink-0">
                          {t.lastTime}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9.5px] font-semibold ${
                            t.protocol === 'RCS'
                              ? 'bg-sky-400/30 text-sky-100'
                              : t.protocol === 'SMS'
                              ? 'bg-emerald-400/30 text-emerald-100'
                              : 'bg-white/20 text-white'
                          }`}
                        >
                          {t.protocol}
                        </span>
                        <span className="text-[11.5px] opacity-75 truncate">
                          {lastMsg?.text}
                        </span>
                      </div>
                    </div>
                    {t.unread > 0 && (
                      <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shrink-0 shadow-[0_0_8px_#38bdf8]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Conversation Pane */}
          {activeThread && (
            <div className="flex-1 flex flex-col min-w-0">
              <div className="px-4 py-3 border-b border-white/12 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full bg-gradient-to-br ${activeThread.avatarGradient} flex items-center justify-center font-semibold text-white shrink-0 border border-white/35`}
                  >
                    {activeThread.contact.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate flex items-center gap-1.5">
                      {activeThread.contact}
                      {activeThread.encrypted && (
                        <span title="End-to-end encrypted" className="inline-flex">
                          <Lock className="w-3 h-3 text-sky-300" />
                        </span>
                      )}
                    </div>
                    <div className="text-[11.5px] opacity-65 truncate">
                      {activeThread.protocol} · {activeThread.handle}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => runSystemAction('phone_link')}
                    className="p-2 rounded-full liquid-pill cursor-pointer"
                    title="Call via Windows Phone Link"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const provider = PROVIDERS.find(
                        (p) => p.id === activeThread.providerId
                      );
                      if (provider) handleOpenProvider(provider);
                    }}
                    className="px-3 py-1.5 rounded-full bg-sky-500/80 hover:bg-sky-400/90 text-white text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Open Live {activeThread.protocol} Session
                  </button>
                </div>
              </div>

              {/* Message Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="text-center text-[11px] opacity-55 pb-1">
                  {activeThread.encrypted
                    ? `${activeThread.protocol} · End-to-End Encrypted Bridge Ready`
                    : `${activeThread.protocol} · Carrier Text via Windows Phone Link / Google Messages`}
                </div>

                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.fromMe ? 'items-end' : 'items-start'}`}
                  >
                    <div className="relative max-w-[78%]">
                      <div className={`px-3.5 py-2 text-[13.5px] leading-snug ${bubbleClass(msg)}`}>
                        {msg.text}
                      </div>
                      {msg.reaction && (
                        <span className="absolute -top-2.5 -right-2 px-1.5 py-0.5 rounded-full text-[11px] liquid-glass-elevated">
                          {msg.reaction}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 px-1 flex items-center gap-1 text-[10.5px] opacity-55">
                      <span>{msg.time}</span>
                      {msg.fromMe && <CheckCheck className="w-3 h-3 text-sky-300" />}
                    </div>
                  </div>
                ))}
              </div>

              {/* Liquid Glass Composer */}
              <form
                onSubmit={handleSendLocal}
                className="p-3 border-t border-white/12 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`${activeThread.protocol} Message to ${activeThread.contact}...`}
                  className="flex-1 px-4 py-2 rounded-full bg-white/12 border border-white/22 text-[13.5px] placeholder:text-white/45 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  className="w-9 h-9 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow cursor-pointer shrink-0"
                  title="Send"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
