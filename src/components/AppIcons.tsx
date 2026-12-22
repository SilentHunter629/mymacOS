import React from 'react';

interface IconProps {
  className?: string;
}

export const FinderIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="finderBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#66d4ff" />
        <stop offset="100%" stopColor="#1b6ef3" />
      </linearGradient>
      <linearGradient id="finderRight" x1="32" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e6f5ff" />
        <stop offset="100%" stopColor="#b8dcff" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#finderBg)" />
    <path d="M35 4H46C53.732 4 60 10.268 60 18V46C60 53.732 53.732 60 46 60H33C29 48 28 38 34 34H27C28 22 30 12 35 4Z" fill="url(#finderRight)" />
    <rect x="20" y="21" width="4" height="9" rx="2" fill="#0d2240" />
    <rect x="41" y="21" width="4" height="9" rx="2" fill="#0d2240" />
    <path d="M18 41C23 47 41 47 46 41" stroke="#0d2240" strokeWidth="3.2" strokeLinecap="round" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const MessagesIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="msgBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#5ef27b" />
        <stop offset="55%" stopColor="#20c954" />
        <stop offset="100%" stopColor="#0f9f44" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#msgBg)" />
    <path
      d="M32 16C20.954 16 12 22.94 12 31.5C12 36.1 14.6 40.2 18.7 43C18.2 46.2 16.5 48.8 16.5 48.8C16.5 48.8 21.1 48.3 24.7 46.1C27 46.7 29.4 47 32 47C43.046 47 52 40.06 52 31.5C52 22.94 43.046 16 32 16Z"
      fill="white"
      fillOpacity="0.95"
    />
    <circle cx="24.5" cy="31.5" r="2.6" fill="#18b94c" />
    <circle cx="32" cy="31.5" r="2.6" fill="#0a84ff" />
    <circle cx="39.5" cy="31.5" r="2.6" fill="#18b94c" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.5" />
  </svg>
);

export const BrowserIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="safariBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#48c6ff" />
        <stop offset="100%" stopColor="#0066ff" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#safariBg)" />
    <circle cx="32" cy="32" r="20" stroke="white" strokeOpacity="0.88" strokeWidth="2.4" />
    <polygon points="32,16 37,32 32,32" fill="#ff453a" />
    <polygon points="32,48 27,32 32,32" fill="white" />
    <polygon points="32,16 27,32 32,32" fill="#ff6961" />
    <polygon points="32,48 37,32 32,32" fill="#dbeafe" />
    <circle cx="32" cy="32" r="2.5" fill="white" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const TerminalIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="termBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#343a48" />
        <stop offset="100%" stopColor="#141821" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#termBg)" />
    <path d="M18 24L27 31L18 38" stroke="#64d2ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="31" y1="38" x2="45" y2="38" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.35" />
  </svg>
);

export const CodeIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="codeBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#2684ff" />
        <stop offset="100%" stopColor="#0f3d91" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#codeBg)" />
    <path d="M24 23L15 32L24 41" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M40 23L49 32L40 41" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="35" y1="19" x2="29" y2="45" stroke="#7dd3fc" strokeWidth="3.2" strokeLinecap="round" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="setBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#b0b8c5" />
        <stop offset="100%" stopColor="#5d6675" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#setBg)" />
    <circle cx="32" cy="32" r="14" stroke="white" strokeWidth="4.2" strokeDasharray="5 3.5" />
    <circle cx="32" cy="32" r="6.5" fill="white" fillOpacity="0.92" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const LaunchpadIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="lpBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#a855f7" />
        <stop offset="50%" stopColor="#ec4899" />
        <stop offset="100%" stopColor="#f97316" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#lpBg)" />
    {[18, 30, 42].map((y) =>
      [18, 30, 42].map((x) => (
        <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="8" height="8" rx="2.5" fill="white" fillOpacity="0.92" />
      ))
    )}
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.5" />
  </svg>
);

export const GpuMonitorIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="gpuBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#84cc16" />
        <stop offset="100%" stopColor="#15803d" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#gpuBg)" />
    <path d="M14 38L23 26L31 34L41 20L50 32" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="41" cy="20" r="3.2" fill="#bef264" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="trashBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#94a3b8" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#trashBg)" />
    <path d="M21 22H43L40.5 47H23.5L21 22Z" stroke="white" strokeWidth="2.8" fill="white" fillOpacity="0.18" strokeLinejoin="round" />
    <line x1="18" y1="22" x2="46" y2="22" stroke="white" strokeWidth="3" strokeLinecap="round" />
    <path d="M27 22V18C27 17 28 16 29 16H35C36 16 37 17 37 18V22" stroke="white" strokeWidth="2.5" />
    <line x1="28" y1="28" x2="29" y2="41" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="36" y1="28" x2="35" y2="41" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="4.5" y="4.5" width="55" height="55" rx="13.5" stroke="white" strokeOpacity="0.4" />
  </svg>
);

export const GenericWindowIcon: React.FC<{ label: string; className?: string }> = ({
  label,
  className = 'w-12 h-12',
}) => {
  const initial = (label || 'A').trim().charAt(0).toUpperCase();
  return (
    <div
      className={`${className} rounded-[13px] flex items-center justify-center font-semibold text-white text-lg shadow-md border border-white/40`}
      style={{
        background: 'linear-gradient(145deg, rgba(99,102,241,0.92), rgba(14,165,233,0.92))',
      }}
    >
      {initial}
    </div>
  );
};
