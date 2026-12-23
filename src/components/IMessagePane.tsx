import React, { useEffect, useState } from 'react';
import { MessageCircle, RefreshCw, Send, Smartphone } from 'lucide-react';
import {
  launchApp,
  listWindowsNotifications,
  WindowsNotification,
} from '../lib/tauriBridge';

const BLUEBUBBLES_URL_KEY = 'mymacos.imessage.relay.url.v1';

export const IMessagePane: React.FC = () => {
  const [alerts, setAlerts] = useState<WindowsNotification[]>([]);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [replyText, setReplyText] = useState('');
  const [relayUrl, setRelayUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(BLUEBUBBLES_URL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showRelayConfig, setShowRelayConfig] = useState(false);
  const [draftRelay, setDraftRelay] = useState(relayUrl);
  const [refreshing, setRefreshing] = useState(false);

  const syncAlerts = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const all = await listWindowsNotifications();
      const iphoneOnly = all.filter((n) => {
        const app = n.app.toLowerCase();
        return app.includes('imessage') || app.includes('phone link');
      });
      setAlerts(iphoneOnly);
    } catch {
      // ignore transient errors
    } finally {
      if (manual) {
        window.setTimeout(() => setRefreshing(false), 300);
      }
    }
  };

  useEffect(() => {
    void syncAlerts(false);
    const id = window.setInterval(() => void syncAlerts(false), 2500);
    return () => window.clearInterval(id);
  }, []);

  const handleSaveRelay = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftRelay.trim();
    setRelayUrl(cleaned);
    try {
      if (cleaned) localStorage.setItem(BLUEBUBBLES_URL_KEY, cleaned);
      else localStorage.removeItem(BLUEBUBBLES_URL_KEY);
    } catch {
      // ignore
    }
    setShowRelayConfig(false);
  };

  const handleQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = phoneNumber.trim();
    if (!num) return;
    const uri = `sms:${encodeURIComponent(num)}${
      replyText.trim() ? `?body=${encodeURIComponent(replyText.trim())}` : ''
    }`;
    await launchApp(uri);
    setReplyText('');
  };

  if (relayUrl && !showRelayConfig) {
    return (
      <div className="w-full h-full flex flex-col bg-[#101218] text-white">
        <div className="h-10 px-3 border-b border-white/10 flex items-center justify-between text-[12px] shrink-0">
          <span className="font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#30d158]" />
            iMessage (Live Relay)
          </span>
          <button
            type="button"
            onClick={() => setShowRelayConfig(true)}
            className="px-2.5 py-1 rounded-lg solid-panel-pill text-[11px] cursor-pointer"
          >
            Relay Settings
          </button>
        </div>
        <iframe
          src={relayUrl}
          title="iMessage Live Relay"
          className="flex-1 w-full border-0 bg-transparent"
          allow="clipboard-read; clipboard-write"
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-[#101218] text-white select-none">
      {/* Top Bar */}
      <div className="h-12 px-4 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#30d158] flex items-center justify-center text-white">
            <MessageCircle className="w-4 h-4" />
          </span>
          <div>
            <div className="text-[13px] font-semibold leading-tight">iMessage (iPhone Sync)</div>
            <div className="text-[10.5px] opacity-60">
              In-window view — stays inside mymacOS without launching Phone Link
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void syncAlerts(true)}
            className="w-7 h-7 rounded-lg solid-panel-pill flex items-center justify-center cursor-pointer"
            title="Refresh live iPhone alerts"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowRelayConfig((v) => !v)}
            className="px-2.5 py-1 rounded-lg solid-panel-pill text-[11px] cursor-pointer"
          >
            {showRelayConfig ? 'Back' : 'iMessage Relay (BlueBubbles)'}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {showRelayConfig ? (
          <form
            onSubmit={handleSaveRelay}
            className="max-w-[460px] mx-auto rounded-2xl p-4 solid-panel-card space-y-3 text-[12px]"
          >
            <div className="font-semibold text-[13.5px]">Connect Live iMessage Relay</div>
            <p className="opacity-70 leading-relaxed text-[11.5px]">
              Apple restricts direct iMessage access on Windows. If you run a self-hosted{' '}
              <strong>BlueBubbles</strong> web relay on a Mac, paste its HTTPS URL here to send and
              receive live blue-bubble iMessages right inside this pane with zero external windows.
            </p>
            <input
              type="url"
              value={draftRelay}
              onChange={(e) => setDraftRelay(e.target.value)}
              placeholder="https://your-bluebubbles-server.example.com"
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#30d158] text-[12px]"
            />
            <div className="flex justify-end gap-2">
              {relayUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftRelay('');
                    setRelayUrl('');
                    try {
                      localStorage.removeItem(BLUEBUBBLES_URL_KEY);
                    } catch {
                      // ignore
                    }
                    setShowRelayConfig(false);
                  }}
                  className="px-3 py-1.5 rounded-lg solid-panel-pill text-rose-400 cursor-pointer"
                >
                  Disconnect
                </button>
              )}
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-[#30d158] text-white font-medium cursor-pointer"
              >
                Save &amp; Connect
              </button>
            </div>
          </form>
        ) : alerts.length === 0 ? (
          <div className="max-w-[460px] mx-auto mt-8 rounded-2xl p-5 solid-panel-card text-center space-y-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#30d158]/20 text-[#30d158] mx-auto flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="text-[13.5px] font-semibold">Live iPhone Inbox Ready</div>
            <p className="text-[11.5px] opacity-70 leading-relaxed">
              Incoming iPhone alerts synced via Windows Bluetooth appear here live without opening
              the Phone Link window. Note: Apple locks direct iMessage sending on Windows — for full
              in-window blue-bubble threads, connect a <strong>BlueBubbles</strong> relay above, or
              use Quick Reply below.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-w-[560px] mx-auto">
            {alerts.map((a) => (
              <div
                key={a.id}
                onClick={() => setPhoneNumber(a.sender || a.title)}
                className="rounded-2xl p-3 solid-panel-card flex items-center justify-between gap-3 cursor-pointer hover:brightness-110"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold truncate">{a.sender || a.title}</div>
                  <div className="text-[11px] opacity-60">iMessage · Live Sync</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#30d158] text-white text-[11px] font-semibold shrink-0">
                  {a.message_format || '1 Text Message'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* In-Window Quick Reply Composer */}
      {!showRelayConfig && (
        <form
          onSubmit={handleQuickReply}
          className="p-3 border-t border-white/10 flex items-center gap-2 shrink-0 bg-[#14161e]"
        >
          <input
            type="text"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="Contact or +1 number"
            className="w-[155px] px-3 py-2 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#30d158] text-[12px]"
            required
          />
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="iMessage / SMS reply..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#30d158] text-[12px]"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-[#30d158] text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </form>
      )}
    </div>
  );
};
