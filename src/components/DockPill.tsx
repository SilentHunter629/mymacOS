import React, { useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { isTauriRuntime, peekDock } from '../lib/tauriBridge';

interface DockPillProps {
  onPeek?: () => void;
}

export const DockPill: React.FC<DockPillProps> = ({ onPeek }) => {
  const [hovered, setHovered] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;
    listen<boolean>('dock-pill-pulse', () => {
      if (!active) return;
      setPulsing(true);
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      pulseTimerRef.current = window.setTimeout(() => {
        if (active) setPulsing(false);
      }, 340);
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    return () => {
      active = false;
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      if (unlisten) unlisten();
    };
  }, []);

  const triggerPeek = () => {
    setHovered(true);
    if (onPeek) {
      onPeek();
    } else {
      void peekDock(true);
    }
  };

  return (
    <div
      className="w-full h-full flex items-end justify-center pb-[3px] select-none cursor-pointer"
      onMouseEnter={triggerPeek}
      onMouseLeave={() => setHovered(false)}
      onClick={triggerPeek}
      title="Hover or click to show Dock"
    >
      <div
        className={`rounded-full transition-all duration-200 ease-out ${
          pulsing
            ? 'w-[144px] h-[8px] bg-[#0a84ff]/75 border border-sky-200 shadow-[0_0_18px_rgba(10,132,255,0.85)]'
            : hovered
            ? 'w-[128px] h-[7px] bg-white/45 border border-white/95 shadow-[0_0_12px_rgba(255,255,255,0.45)]'
            : 'w-[116px] h-[6px] bg-white/25 border border-white/80 shadow-[0_0_6px_rgba(0,0,0,0.35)]'
        }`}
        style={{
          backdropFilter: 'blur(14px) saturate(160%)',
          WebkitBackdropFilter: 'blur(14px) saturate(160%)',
        }}
      />
    </div>
  );
};
