import React, { useId } from 'react';

interface IconProps {
  className?: string;
}

interface BrandMarkProps {
  className?: string;
  variant?: 'monochrome' | 'glass';
}

const MYMACOS_BODY_PATH =
  'M 12.0 7.7 C 10.6 7.7, 9.7 6.8, 8.1 6.8 C 5.4 6.8, 3.8 9.2, 3.8 12.5 C 3.8 16.9, 6.6 21.7, 9.3 21.7 C 10.5 21.7, 11.1 21.0, 12.0 21.0 C 12.9 21.0, 13.5 21.7, 14.7 21.7 C 17.4 21.7, 20.2 16.9, 20.2 12.5 C 20.2 9.2, 18.6 6.8, 15.9 6.8 C 14.3 6.8, 13.4 7.7, 12.0 7.7 Z';

const MYMACOS_SLASH_PATH =
  'M 20.4 8.5 C 15.4 10.3, 12.0 13.6, 10.1 19.0 C 12.7 15.0, 16.0 12.1, 20.9 10.6 Z';

/**
 * Original mymacOS Liquid Glass brand emblem — whole symmetrical fruit silhouette (no Apple bite),
 * asymmetric twin-leaf crown, and a sweeping curved glass-prism refraction cut.
 */
export const MyMacOsBrandMark: React.FC<BrandMarkProps> = ({
  className = 'w-4 h-4',
  variant = 'monochrome',
}) => {
  const uid = useId().replace(/:/g, '');
  const maskId = `mm-slash-${uid}`;
  const clipId = `mm-body-${uid}`;
  const topGradId = `mm-top-${uid}`;
  const lowGradId = `mm-low-${uid}`;
  const leafMainId = `mm-lmain-${uid}`;
  const leafSubId = `mm-lsub-${uid}`;

  if (variant === 'glass') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={topGradId} x1="3" y1="2" x2="18" y2="19" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="52%" stopColor="#e0f2fe" />
            <stop offset="100%" stopColor="#7dd3fc" />
          </linearGradient>
          <linearGradient id={lowGradId} x1="11" y1="10" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="55%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id={leafMainId} x1="12" y1="1.5" x2="17.5" y2="6.2" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#7dd3fc" />
          </linearGradient>
          <linearGradient id={leafSubId} x1="7.5" y1="2.5" x2="11.5" y2="6.2" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="100%" stopColor="#818cf8" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={MYMACOS_BODY_PATH} />
          </clipPath>
          <mask id={maskId}>
            <rect width="24" height="24" fill="white" />
            <path d={MYMACOS_SLASH_PATH} fill="black" />
          </mask>
        </defs>
        <path
          d="M 12.5 6.0 C 12.7 3.5, 14.8 1.7, 17.4 1.6 C 17.2 4.1, 15.1 6.0, 12.5 6.0 Z"
          fill={`url(#${leafMainId})`}
        />
        <path
          d="M 11.3 6.0 C 11.0 4.2, 9.6 2.9, 7.7 2.8 C 7.9 4.6, 9.4 6.0, 11.3 6.0 Z"
          fill={`url(#${leafSubId})`}
        />
        <g clipPath={`url(#${clipId})`} mask={`url(#${maskId})`}>
          <rect width="24" height="24" fill={`url(#${topGradId})`} />
          <path
            d="M 21 9.5 C 15.5 11.5, 12.2 14.8, 10.1 22.5 L 22 22.5 Z"
            fill={`url(#${lowGradId})`}
          />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <path d={MYMACOS_SLASH_PATH} fill="black" />
        </mask>
      </defs>
      <path
        d="M 12.5 6.0 C 12.7 3.5, 14.8 1.7, 17.4 1.6 C 17.2 4.1, 15.1 6.0, 12.5 6.0 Z"
        fill="currentColor"
      />
      <path
        d="M 11.3 6.0 C 11.0 4.2, 9.6 2.9, 7.7 2.8 C 7.9 4.6, 9.4 6.0, 11.3 6.0 Z"
        fill="currentColor"
        opacity="0.78"
      />
      <path d={MYMACOS_BODY_PATH} fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
};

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

export const EdgeIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <defs>
        <linearGradient id={`egSq-${uid}`} x1="32" y1="2" x2="32" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e8eef5" />
        </linearGradient>
        <clipPath id={`egClip-${uid}`}>
          <circle cx="32" cy="32" r="23.5" />
        </clipPath>
        <linearGradient id={`egDeep-${uid}`} x1="16" y1="44" x2="54" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0c59a4" />
          <stop offset="55%" stopColor="#114a8b" />
          <stop offset="100%" stopColor="#0a3970" />
        </linearGradient>
        <radialGradient id={`egSh-${uid}`} cx="38" cy="44" r="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#051c3d" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#051c3d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`egMid-${uid}`} x1="9" y1="24" x2="34" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1b9de2" />
          <stop offset="55%" stopColor="#0e76cc" />
          <stop offset="100%" stopColor="#0a4f99" />
        </linearGradient>
        <linearGradient id={`egTop-${uid}`} x1="14" y1="10" x2="53" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5ce87d" />
          <stop offset="34%" stopColor="#2ed6a6" />
          <stop offset="68%" stopColor="#16b3eb" />
          <stop offset="100%" stopColor="#1182db" />
        </linearGradient>
        <radialGradient id={`egGlow-${uid}`} cx="20" cy="14" r="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7cf597" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#35c9a5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="14" fill={`url(#egSq-${uid})`} />
      <g clipPath={`url(#egClip-${uid})`}>
        {/* 1. Bottom deep-cobalt crescent & tail */}
        <path
          d="M52.8 43.2C48.8 50.8 40.9 55.6 31.8 55.6C18.8 55.6 8.5 45.2 8.5 32.6C8.5 23.4 14.3 15.8 22.8 13.6C18.2 18.8 16.5 25.8 18.8 32.8C21.2 40.2 28.4 44.6 36.2 44.2C42.5 43.9 48.2 41.6 52.4 38.4C53.6 37.5 54.4 40.2 52.8 43.2Z"
          fill={`url(#egDeep-${uid})`}
        />
        <path
          d="M52.8 43.2C48.8 50.8 40.9 55.6 31.8 55.6C18.8 55.6 8.5 45.2 8.5 32.6C8.5 23.4 14.3 15.8 22.8 13.6C18.2 18.8 16.5 25.8 18.8 32.8C21.2 40.2 28.4 44.6 36.2 44.2C42.5 43.9 48.2 41.6 52.4 38.4C53.6 37.5 54.4 40.2 52.8 43.2Z"
          fill={`url(#egSh-${uid})`}
        />
        {/* 2. Left-middle ocean-blue swirl hugging the outer arc & inner eye */}
        <path
          d="M25.4 46.6C21.4 43.4 19.6 38.8 19.8 33.8C20 27.6 24.2 23 30.2 22C26.4 18.8 19.6 18.6 13.8 22.8C9.8 25.8 8.2 31.4 8.8 38.2C10.2 48.2 19.2 55.5 30.2 55.5C35.8 55.5 40.8 54 44.8 51.4C37.6 52.8 30.2 50.4 25.4 46.6Z"
          fill={`url(#egMid-${uid})`}
        />
        {/* Soft fold shadow cast by top crest */}
        <path
          d="M8.9 28.8C10.8 16.8 20.8 8.5 33.4 8.5C46.2 8.5 55.5 18 55.5 29.8C55.5 36.8 50.8 41.6 44.2 41.6C39.2 41.6 36.4 39.2 36.4 36.2C36.4 34.4 37.6 32.6 38.6 31.2C37.4 26.8 33.4 24.2 28.4 24.8C23.4 25.4 20.2 29.8 20.8 35.6C15.6 34.8 11.4 32.2 8.9 28.8Z"
          fill="rgba(7,35,74,0.2)"
          transform="translate(0, 1.5)"
        />
        {/* 3. Smooth Fluent green-teal-azure top crest */}
        <path
          d="M8.8 29.2C10.6 16.8 20.8 8.5 33.4 8.5C46.2 8.5 55.5 18 55.5 29.8C55.5 36.6 50.8 41.4 44.2 41.4C39.2 41.4 36.4 39 36.4 36C36.4 34.2 37.6 32.4 38.6 31C37.4 26.6 33.4 24 28.4 24.6C23.4 25.2 20.2 29.8 20.8 35.8C16.2 35.6 11.4 33.4 8.8 29.2Z"
          fill={`url(#egTop-${uid})`}
        />
        <path
          d="M8.8 29.2C10.6 16.8 20.8 8.5 33.4 8.5C46.2 8.5 55.5 18 55.5 29.8C55.5 36.6 50.8 41.4 44.2 41.4C39.2 41.4 36.4 39 36.4 36C36.4 34.2 37.6 32.4 38.6 31C37.4 26.6 33.4 24 28.4 24.6C23.4 25.2 20.2 29.8 20.8 35.8C16.2 35.6 11.4 33.4 8.8 29.2Z"
          fill={`url(#egGlow-${uid})`}
        />
      </g>
      <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.65" />
    </svg>
  );
};

export const SafariIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => {
  const uid = React.useId().replace(/:/g, '');
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const deg = i * 10;
    const isMajor = i % 2 === 0;
    const rOuter = 22.6;
    const rInner = isMajor ? 18.8 : 20.4;
    const rad = (deg * Math.PI) / 180;
    const x1 = 32 + rInner * Math.sin(rad);
    const y1 = 32 - rInner * Math.cos(rad);
    const x2 = 32 + rOuter * Math.sin(rad);
    const y2 = 32 - rOuter * Math.cos(rad);
    return (
      <line
        key={deg}
        x1={x1.toFixed(2)}
        y1={y1.toFixed(2)}
        x2={x2.toFixed(2)}
        y2={y2.toFixed(2)}
        stroke="white"
        strokeOpacity={isMajor ? 0.92 : 0.68}
        strokeWidth={isMajor ? 1.05 : 0.72}
        strokeLinecap="round"
      />
    );
  });

  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <defs>
        <linearGradient id={`safSq-${uid}`} x1="32" y1="2" x2="32" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#eaedf2" />
        </linearGradient>
        <linearGradient id={`safDial-${uid}`} x1="32" y1="7" x2="32" y2="57" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#54cbff" />
          <stop offset="48%" stopColor="#1b8eff" />
          <stop offset="100%" stopColor="#0b5ee5" />
        </linearGradient>
        <radialGradient id={`safGl-${uid}`} cx="32" cy="14" r="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="14" fill={`url(#safSq-${uid})`} />
      <circle cx="32" cy="32" r="24.2" fill={`url(#safDial-${uid})`} />
      <circle cx="32" cy="32" r="24.2" fill={`url(#safGl-${uid})`} />
      <circle cx="32" cy="32" r="24.2" stroke="rgba(0,0,0,0.08)" strokeWidth="0.6" />
      {ticks}
      <polygon
        points="46.2,17.8 35.6,35.6 17.8,46.2 28.4,28.4"
        fill="rgba(6, 24, 68, 0.34)"
        transform="translate(0.5, 1.5)"
      />
      <polygon points="32,32 28.5,28.5 46.2,17.8" fill="#ff4d42" />
      <polygon points="32,32 35.5,35.5 46.2,17.8" fill="#d92218" />
      <polygon points="32,32 28.5,28.5 17.8,46.2" fill="#ffffff" />
      <polygon points="32,32 35.5,35.5 17.8,46.2" fill="#d4dbe5" />
      <circle cx="32" cy="32" r="1.4" fill="#eef2f6" stroke="rgba(15,23,42,0.18)" strokeWidth="0.4" />
      <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.65" />
    </svg>
  );
};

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

export const SettingsIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => {
  // Original precision brushed-titanium mechanical dial inspired by macOS System Settings
  const outerTeeth = Array.from({ length: 16 }, (_, i) => i * 22.5);
  const innerSpokes = Array.from({ length: 6 }, (_, i) => i * 60);
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <defs>
        <linearGradient id="setPlate" x1="8" y1="2" x2="56" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f3f5f8" />
          <stop offset="48%" stopColor="#cfd5de" />
          <stop offset="100%" stopColor="#8d96a4" />
        </linearGradient>
        <radialGradient id="setWell" cx="50%" cy="46%" r="54%">
          <stop offset="0%" stopColor="#353b45" />
          <stop offset="72%" stopColor="#20252e" />
          <stop offset="100%" stopColor="#12161d" />
        </radialGradient>
        <linearGradient id="setGearMetal" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#d7dde6" />
          <stop offset="100%" stopColor="#8a93a2" />
        </linearGradient>
        <linearGradient id="setRim" x1="32" y1="10" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#e2e8f0" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#475569" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id="setCorePin" cx="38%" cy="34%" r="65%">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="55%" stopColor="#0a84ff" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </radialGradient>
      </defs>

      {/* Brushed aluminum squircle body */}
      <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#setPlate)" />

      {/* Recessed dark anodized dial housing */}
      <circle cx="32" cy="32" r="23.2" fill="url(#setWell)" stroke="url(#setRim)" strokeWidth="1.4" />

      {/* Outer precision gear teeth */}
      <g fill="url(#setGearMetal)">
        {outerTeeth.map((deg) => (
          <rect
            key={deg}
            x="30.2"
            y="10.4"
            width="3.6"
            height="5.2"
            rx="1.2"
            transform={`rotate(${deg} 32 32)`}
          />
        ))}
      </g>

      {/* Main machined gear ring */}
      <circle cx="32" cy="32" r="17.8" stroke="url(#setGearMetal)" strokeWidth="4.4" />
      <circle cx="32" cy="32" r="15.3" stroke="#181c24" strokeOpacity="0.55" strokeWidth="1" />

      {/* Secondary fine inner gear bezel */}
      <circle
        cx="32"
        cy="32"
        r="12.2"
        stroke="#cbd5e1"
        strokeOpacity="0.5"
        strokeWidth="1.2"
        strokeDasharray="2.4 2.1"
      />

      {/* 6 sculpted mechanical spokes */}
      <g stroke="url(#setGearMetal)" strokeWidth="2.8" strokeLinecap="round">
        {innerSpokes.map((deg) => (
          <line
            key={deg}
            x1="32"
            y1="17.5"
            x2="32"
            y2="25.2"
            transform={`rotate(${deg} 32 32)`}
          />
        ))}
      </g>

      {/* Center machined titanium hub + subtle sapphire mymacOS accent */}
      <circle cx="32" cy="32" r="7.4" fill="url(#setGearMetal)" stroke="#475569" strokeWidth="0.9" />
      <circle cx="32" cy="32" r="4.4" fill="#1e242e" />
      <circle cx="32" cy="32" r="2.6" fill="url(#setCorePin)" />

      {/* Top liquid-metal specular edge */}
      <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.65" />
    </svg>
  );
};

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

export const AppStoreIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="msStoreBackdrop" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#eef4fb" />
        <stop offset="100%" stopColor="#d7e3f1" />
      </linearGradient>
      <linearGradient id="msBagBody" x1="12" y1="19" x2="52" y2="55" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="65%" stopColor="#f3f6fa" />
        <stop offset="100%" stopColor="#dfe7f2" />
      </linearGradient>
      <linearGradient id="msBagTop" x1="12" y1="19" x2="52" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e2e8f0" />
        <stop offset="100%" stopColor="#cbd5e1" />
      </linearGradient>
      <linearGradient id="msHandle" x1="23" y1="10" x2="41" y2="21" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#94a3b8" />
        <stop offset="100%" stopColor="#64748b" />
      </linearGradient>
    </defs>

    {/* Clean Fluent squircle icon tile */}
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#msStoreBackdrop)" />

    {/* Authentic Windows 11 Microsoft Store shopping bag handle */}
    <path
      d="M24 20.5V16.2C24 12.6 27.3 10.2 32 10.2C36.7 10.2 40 12.6 40 16.2V20.5"
      stroke="url(#msHandle)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />

    {/* Sculpted Windows 11 shopping bag body */}
    <rect
      x="11"
      y="19.5"
      width="42"
      height="34.5"
      rx="5.5"
      fill="url(#msBagBody)"
      stroke="#cbd5e1"
      strokeWidth="1.2"
    />
    {/* Subtle top bag seam & handle grommets */}
    <path
      d="M11.6 24.5C11.6 21.8 13.8 20.1 16.5 20.1H47.5C50.2 20.1 52.4 21.8 52.4 24.5V25.5H11.6V24.5Z"
      fill="url(#msBagTop)"
      fillOpacity="0.65"
    />
    <circle cx="24" cy="22.8" r="1.4" fill="#64748b" />
    <circle cx="40" cy="22.8" r="1.4" fill="#64748b" />

    {/* Authentic 4-color Microsoft Fluent Windows Store emblem */}
    <rect x="21.5" y="29" width="9.4" height="9.4" rx="1.6" fill="#F25022" />
    <rect x="33.1" y="29" width="9.4" height="9.4" rx="1.6" fill="#7FBA00" />
    <rect x="21.5" y="40.6" width="9.4" height="9.4" rx="1.6" fill="#00A4EF" />
    <rect x="33.1" y="40.6" width="9.4" height="9.4" rx="1.6" fill="#FFB900" />

    {/* Subtle crisp glass border */}
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.78" />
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

export const AppStackIcon: React.FC<IconProps> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <defs>
      <linearGradient id="stackBase" x1="6" y1="4" x2="58" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="52%" stopColor="#0f172a" />
        <stop offset="100%" stopColor="#020617" />
      </linearGradient>
      <linearGradient id="stackCardBack" x1="16" y1="8" x2="48" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#c084fc" />
        <stop offset="100%" stopColor="#7c3aed" />
      </linearGradient>
      <linearGradient id="stackCardMid" x1="12" y1="12" x2="46" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="stackFront" x1="8" y1="24" x2="56" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.96" />
        <stop offset="50%" stopColor="#2563eb" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.98" />
      </linearGradient>
      <linearGradient id="stackSheen" x1="32" y1="24" x2="32" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
        <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
    </defs>

    {/* Dark obsidian squircle frame */}
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#stackBase)" />

    {/* Fanned rear app tile (curved right-upward) */}
    <g transform="rotate(14 32 42)">
      <rect x="21" y="9" width="24" height="24" rx="6" fill="url(#stackCardBack)" />
      <rect x="21.5" y="9.5" width="23" height="23" rx="5.5" stroke="white" strokeOpacity="0.55" />
    </g>

    {/* Fanned middle app tile (curved slightly) */}
    <g transform="rotate(4 32 42)">
      <rect x="17" y="13" width="26" height="26" rx="6.5" fill="url(#stackCardMid)" />
      <rect x="17.5" y="13.5" width="25" height="25" rx="6" stroke="white" strokeOpacity="0.6" />
    </g>

    {/* Sculpted front translucent Applications folder pocket */}
    <path
      d="M8 29C8 25.686 10.686 23 14 23H26.2C27.9 23 29.5 23.72 30.6 25L32.4 27C33.5 28.28 35.1 29 36.8 29H50C53.314 29 56 31.686 56 35V50C56 53.314 53.314 56 50 56H14C10.686 56 8 53.314 8 50V29Z"
      fill="url(#stackFront)"
    />
    <path
      d="M8 29C8 25.686 10.686 23 14 23H26.2C27.9 23 29.5 23.72 30.6 25L32.4 27C33.5 28.28 35.1 29 36.8 29H50C53.314 29 56 31.686 56 35V50C56 53.314 53.314 56 50 56H14C10.686 56 8 53.314 8 50V29Z"
      fill="url(#stackSheen)"
    />

    {/* Subtle 2x2 app grid glyph embossed on the front pocket */}
    <rect x="23" y="36" width="7.2" height="7.2" rx="2" fill="white" fillOpacity="0.92" />
    <rect x="33.8" y="36" width="7.2" height="7.2" rx="2" fill="white" fillOpacity="0.72" />
    <rect x="23" y="45.8" width="7.2" height="7.2" rx="2" fill="white" fillOpacity="0.72" />
    <rect x="33.8" y="45.8" width="7.2" height="7.2" rx="2" fill="white" fillOpacity="0.92" />

    {/* Outer glass rim */}
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="white" strokeOpacity="0.38" />
  </svg>
);
