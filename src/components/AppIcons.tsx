import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Unique mymacOS "Files" icon — sculpted translucent Liquid Glass layered folder prism
 * (original design for Windows 11, not a copy of Apple's Finder face).
 */
export const FilesPrismIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="fpBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e3a8a" />
        <stop offset="55%" stopColor="#2563eb" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="fpTab" x1="12" y1="16" x2="52" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.88" />
      </linearGradient>
      <linearGradient id="fpFront" x1="12" y1="24" x2="52" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.82" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#fpBg)" />
    {/* Back frosted folder sheet */}
    <path
      d="M14 21C14 18.8 15.8 17 18 17H27.5C29 17 30.3 17.8 31.1 19L32.8 21.5H46C48.2 21.5 50 23.3 50 25.5V43C50 45.2 48.2 47 46 47H18C15.8 47 14 45.2 14 43V21Z"
      fill="url(#fpTab)"
    />
    {/* Front elevated glass sheet */}
    <rect
      x="14"
      y="25.5"
      width="36"
      height="21.5"
      rx="5"
      fill="url(#fpFront)"
      stroke="white"
      strokeOpacity="0.85"
      strokeWidth="1"
    />
    {/* Subtle precision bar detail */}
    <rect x="21" y="34" width="22" height="2.6" rx="1.3" fill="#0369a1" fillOpacity="0.45" />
    <rect x="25" y="39" width="14" height="2.2" rx="1.1" fill="#0369a1" fillOpacity="0.3" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.42" />
  </svg>
);

export const EdgeIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="edgeBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f8fafc" />
        <stop offset="100%" stopColor="#dbeafe" />
      </linearGradient>
      <linearGradient id="edgeWave1" x1="12" y1="12" x2="52" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#34d399" />
        <stop offset="55%" stopColor="#0ea5e9" />
        <stop offset="100%" stopColor="#1d4ed8" />
      </linearGradient>
      <linearGradient id="edgeWave2" x1="16" y1="30" x2="48" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e3a8a" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#edgeBg)" />
    <circle cx="32" cy="32" r="21" fill="url(#edgeWave2)" />
    <path
      d="M12.5 29C14.5 17.5 24 11 35 11.5C45.5 12 53 20 53 30C53 35.5 49 39.5 43.5 39.5C39.2 39.5 36.2 37 36.2 33.8C36.2 31.8 37.3 30.2 38.6 29.2C36.8 25.6 32.8 23.5 28.4 24.4C22.4 25.6 19 31.8 21.2 37.6C23.1 42.6 28.4 45.2 34.4 44.5C39.4 43.9 43.6 41.5 46.8 38.5C44 47.4 35.6 53 26.8 52C17.2 50.9 10.6 40.5 12.5 29Z"
      fill="url(#edgeWave1)"
    />
    <circle cx="31.5" cy="33.5" r="7.2" fill="#f8fafc" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.6" />
  </svg>
);

export const ChromeIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#f8fafc" />
    <circle cx="32" cy="32" r="21" fill="#fbbc05" />
    <path d="M32 11A21 21 0 0 1 50.2 21.5H32V11Z" fill="#ea4335" />
    <path d="M13.8 21.5A21 21 0 0 1 50.2 21.5H32C26.2 21.5 21.5 26.2 21.5 32L13.8 21.5Z" fill="#ea4335" />
    <path d="M13.8 21.5A21 21 0 0 0 32 53L41 37.3C39 40.5 35.7 42.5 32 42.5C26.2 42.5 21.5 37.8 21.5 32L13.8 21.5Z" fill="#34a853" />
    <circle cx="32" cy="32" r="10.2" fill="#ffffff" />
    <circle cx="32" cy="32" r="8" fill="#1a73e8" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.6" />
  </svg>
);

export const FirefoxIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="ffBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e1b4b" />
        <stop offset="100%" stopColor="#312e81" />
      </linearGradient>
      <linearGradient id="ffOrb" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7c3aed" />
        <stop offset="100%" stopColor="#2563eb" />
      </linearGradient>
      <linearGradient id="ffFlame" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fde047" />
        <stop offset="48%" stopColor="#f97316" />
        <stop offset="100%" stopColor="#e11d48" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#ffBg)" />
    <circle cx="33" cy="33" r="15" fill="url(#ffOrb)" />
    <path
      d="M47 21C49 25 51 29.5 50.5 35C49.5 45.5 41 53 30.5 52.5C19.5 52 12 43 13 31.5C13.8 23.2 18.8 17.5 25 14C23.5 18.2 24.5 22.8 28 25.5C26 26.8 25 29.5 25.5 32.5C26.5 37.5 31.8 40.2 36.8 38.6C41.8 37 44.5 31 42.2 26C44.5 26 46.2 23.8 47 21Z"
      fill="url(#ffFlame)"
    />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.4" />
  </svg>
);

export const BrowserBrandIcon: React.FC<{
  browser: 'edge' | 'chrome' | 'firefox';
  className?: string;
}> = ({ browser, className = 'w-12 h-12' }) => {
  if (browser === 'chrome') return <ChromeIcon className={className} />;
  if (browser === 'firefox') return <FirefoxIcon className={className} />;
  return <EdgeIcon className={className} />;
};

export const MessagesIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="msgBg" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6ef287" />
        <stop offset="100%" stopColor="#19b842" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#msgBg)" />
    <path
      d="M32 15C20.4 15 11 22.4 11 31.5C11 36.4 13.7 40.8 18 43.8C17.4 47.1 15.6 49.5 15.6 49.5C15.6 49.5 20.6 49.1 24.4 46.8C26.8 47.5 29.3 47.8 32 47.8C43.6 47.8 53 40.4 53 31.5C53 22.4 43.6 15 32 15Z"
      fill="white"
    />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const TerminalIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="termBg" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3b3f4a" />
        <stop offset="100%" stopColor="#14161c" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#d1d5db" />
    <rect x="5" y="5" width="54" height="54" rx="11" fill="url(#termBg)" />
    <path d="M16 22L26 30L16 38" stroke="white" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="30" y1="38" x2="43" y2="38" stroke="white" strokeWidth="3.6" strokeLinecap="round" />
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
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#codeBg)" />
    <path d="M24 23L15 32L24 41" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M40 23L49 32L40 41" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="35" y1="19" x2="29" y2="45" stroke="#7dd3fc" strokeWidth="3.2" strokeLinecap="round" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="setBg" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e5e7eb" />
        <stop offset="100%" stopColor="#9ca3af" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#setBg)" />
    <circle cx="32" cy="32" r="18" fill="#4b5563" />
    <circle cx="32" cy="32" r="14" stroke="#e5e7eb" strokeWidth="4.5" strokeDasharray="4.5 3.2" />
    <circle cx="32" cy="32" r="7" fill="#d1d5db" />
    <circle cx="32" cy="32" r="3.5" fill="#374151" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.6" />
  </svg>
);

export const LaunchpadIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="lpBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6366f1" />
        <stop offset="100%" stopColor="#2563eb" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#lpBg)" />
    {[18, 30, 42].map((y) =>
      [18, 30, 42].map((x) => (
        <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="8" height="8" rx="2.5" fill="white" fillOpacity="0.92" />
      ))
    )}
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.45" />
  </svg>
);

export const GpuMonitorIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="gpuBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="100%" stopColor="#0f172a" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#gpuBg)" />
    <path d="M14 38L23 26L31 34L41 20L50 32" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="41" cy="20" r="3.2" fill="#a7f3d0" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.35" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="trashBg" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#64748b" stopOpacity="0.92" />
      </linearGradient>
    </defs>
    <path
      d="M17 16H47L43 55C42.8 57.5 40.8 59 38.4 59H25.6C23.2 59 21.2 57.5 21 55L17 16Z"
      fill="url(#trashBg)"
      stroke="white"
      strokeOpacity="0.55"
      strokeWidth="1.5"
    />
    <ellipse cx="32" cy="16" rx="15" ry="3.5" fill="#e2e8f0" stroke="white" strokeOpacity="0.7" />
    <line x1="25" y1="23" x2="27" y2="52" stroke="white" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
    <line x1="32" y1="23" x2="32" y2="52" stroke="white" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
    <line x1="39" y1="23" x2="37" y2="52" stroke="white" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const MissionControlIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="mcBg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="100%" stopColor="#0f172a" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#mcBg)" />
    <rect x="10" y="13" width="21" height="15" rx="3.5" fill="#38bdf8" fillOpacity="0.9" />
    <rect x="35" y="13" width="19" height="15" rx="3.5" fill="#818cf8" fillOpacity="0.88" />
    <rect x="16" y="34" width="32" height="17" rx="4" fill="#f8fafc" fillOpacity="0.9" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.45" />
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
