import React, { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { MessageCircle, X } from 'lucide-react';
import {
  dismissMessageBanner,
  isTauriRuntime,
  openMessagesFromBanner,
} from '../lib/tauriBridge';

export interface IncomingMessageBannerPayload {
  sender: string;
  platform: string;
  format_label: string;
  accent: string;
}

export const MessageBanner: React.FC = () => {
  const [banner, setBanner] = useState<IncomingMessageBannerPayload | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;

    listen<IncomingMessageBannerPayload>('incoming-message-banner', (event) => {
      if (active) {
        setBanner(event.payload);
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

  if (!banner) {
    return <div className="w-full h-full" />;
  }

  return (
    <div className="w-full h-full flex items-start justify-center pt-1 px-3 select-none">
      <div
        role="button"
        tabIndex={0}
        onClick={() => void openMessagesFromBanner()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            void openMessagesFromBanner();
          }
        }}
        className="group max-w-[510px] rounded-full pl-2.5 pr-2.5 py-2 solid-panel-surface animate-glass-reveal flex items-center gap-2.5 cursor-pointer hover:brightness-110 transition-all"
        title="Open Messages"
      >
        {/* Platform Accent Badge */}
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
          style={{ background: banner.accent || '#0a84ff' }}
        >
          <MessageCircle className="w-3.5 h-3.5" />
        </span>

        {/* Privacy-Safe Summary: User Name · Platform · Message Format (zero message text) */}
        <div className="min-w-0 flex items-center gap-2 text-[12.5px] leading-none">
          <span className="font-semibold truncate max-w-[135px]">{banner.sender}</span>
          <span className="opacity-35 shrink-0">—</span>
          <span className="opacity-80 font-medium truncate max-w-[130px]">{banner.platform}</span>
          <span className="opacity-35 shrink-0">—</span>
          <span
            className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold text-white shrink-0 whitespace-nowrap"
            style={{ background: banner.accent || '#0a84ff' }}
          >
            {banner.format_label}
          </span>
        </div>

        {/* Dismiss Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void dismissMessageBanner();
          }}
          className="ml-0.5 w-6 h-6 rounded-full solid-panel-pill flex items-center justify-center opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
          title="Dismiss"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
