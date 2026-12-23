import React, { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { dismissSplash, getSystemName, isTauriRuntime } from '../lib/tauriBridge';

type SplashPhase = 'boot' | 'welcome';

interface SplashScreenProps {
  onComplete?: () => void;
}

function MyMacOsOrbitalEmblem({ grow = false }: { grow?: boolean }) {
  return (
    <div className={`sh-boot-circle-wrap ${grow ? 'grow' : ''}`}>
      <div className="sh-boot-avatar-frame flex items-center justify-center">
        <div className="mymacos-splash-core-glow" aria-hidden="true" />
        <svg
          className="mymacos-splash-apple-icon"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="mymacosEmblemFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="48%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#818cf8" />
            </linearGradient>
          </defs>
          <path
            d="M12.2 2.2c.6 0 1 .4 1 1v2.2h-1.8V3.2c0-.6.3-1 .8-1z"
            fill="url(#mymacosEmblemFill)"
          />
          <path
            d="M14.1 2.4c1.6-.2 3 .4 3.7 1.6-1.3.8-2.8.8-4.1.1-.1-.7.1-1.3.4-1.7z"
            fill="url(#mymacosEmblemFill)"
          />
          <path
            d="M12 6.2c-1.1 0-1.9.6-2.8.6-2.9 0-5.4 2.4-5.4 6.2 0 4.2 2.7 8.4 5.9 8.4 1 0 1.6-.5 2.3-.5.7 0 1.3.5 2.3.5 2.3 0 4.3-2 5.3-4.6-1.2-.2-2.1-1-2.2-2.2 1.1-.6 1.7-1.5 1.7-2.6 0-1.1-.6-2-1.7-2.5.1-1 .8-1.9 1.8-2.3-1-.7-2.2-1-3.4-1-1 0-1.6.5-1.8.5-.2 0-.8-.5-2-.5z"
            fill="url(#mymacosEmblemFill)"
          />
        </svg>
      </div>

      <svg
        className="sh-boot-svg-rings"
        viewBox="0 0 108 108"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="shBootRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#2dd4bf" />
          </linearGradient>
        </defs>

        <circle
          className="sh-emblem-draw-ring"
          cx="54"
          cy="54"
          r="50"
          stroke="url(#shBootRingGrad)"
          strokeWidth="1.2"
          strokeOpacity="0.72"
        />
        <g className="sh-emblem-orbit-cw">
          <circle
            cx="54"
            cy="54"
            r="46"
            stroke="#38bdf8"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeDasharray="76 213"
          />
        </g>
        <g className="sh-emblem-orbit-ccw">
          <circle
            cx="54"
            cy="54"
            r="42.5"
            stroke="#818cf8"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeDasharray="50 217"
          />
        </g>
      </svg>
    </div>
  );
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [runNonce, setRunNonce] = useState(0);
  const [phase, setPhase] = useState<SplashPhase>('boot');
  const [progress, setProgress] = useState(0);
  const [phaseLeaving, setPhaseLeaving] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [systemName, setSystemName] = useState<string>('');
  const [nameLoaded, setNameLoaded] = useState(false);
  const [typedHeadlineCount, setTypedHeadlineCount] = useState(0);
  const [typedSystemCount, setTypedSystemCount] = useState(0);

  const exitingRef = useRef(false);
  const nameLoadedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const phaseSwapTimerRef = useRef<number | null>(null);

  const headlineText = 'Welcome to mymacOS';
  const resolvedSystemName = systemName.trim() || 'Windows PC';

  const clearTimers = useCallback(() => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (phaseSwapTimerRef.current !== null) {
      window.clearTimeout(phaseSwapTimerRef.current);
      phaseSwapTimerRef.current = null;
    }
  }, []);

  const beginExitDissolve = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    clearTimers();
    setExiting(true);
    finishTimerRef.current = window.setTimeout(() => {
      if (isTauriRuntime()) {
        void dismissSplash();
      }
      onComplete?.();
    }, 850);
  }, [clearTimers, onComplete]);

  // Fetch Windows system name immediately on mount / replay
  useEffect(() => {
    let active = true;
    getSystemName()
      .then((name) => {
        if (!active) return;
        const clean = name?.trim();
        if (clean) setSystemName(clean);
        nameLoadedRef.current = true;
        setNameLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        nameLoadedRef.current = true;
        setNameLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [runNonce]);

  // Listen for replay requests from Settings
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;
    listen('splash-replay', () => {
      if (!active) return;
      clearTimers();
      exitingRef.current = false;
      setExiting(false);
      setPhaseLeaving(false);
      setProgress(0);
      setTypedHeadlineCount(0);
      setTypedSystemCount(0);
      setPhase('boot');
      setRunNonce((n) => n + 1);
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  // Phase 1: Smooth Apple / SilentHunter-style boot progress bar
  useEffect(() => {
    if (phase !== 'boot') return;
    const bootStart = Date.now();
    setProgress(0);

    let transitioned = false;
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - bootStart;
      const ready = nameLoadedRef.current || elapsed >= 1400;
      const rawPct = Math.min(100, (elapsed / 2250) * 100);
      const capped = ready ? rawPct : Math.min(92, rawPct);

      setProgress(Math.round(capped));

      if (ready && rawPct >= 100 && !transitioned) {
        transitioned = true;
        window.clearInterval(interval);
        finishTimerRef.current = window.setTimeout(() => {
          setPhaseLeaving(true);
          phaseSwapTimerRef.current = window.setTimeout(() => {
            setPhaseLeaving(false);
            setPhase('welcome');
          }, 420);
        }, 200);
      }
    }, 34);

    return () => window.clearInterval(interval);
  }, [phase, runNonce]);

  // Phase 2: Type "Welcome to mymacOS", draw flourish, then type the user's system name live
  useEffect(() => {
    if (phase !== 'welcome') {
      setTypedHeadlineCount(0);
      setTypedSystemCount(0);
      return;
    }

    setTypedHeadlineCount(0);
    setTypedSystemCount(0);

    let line1Timer: number | null = null;
    let line2Delay: number | null = null;
    let line2Timer: number | null = null;
    let holdTimer: number | null = null;

    const startDelay = window.setTimeout(() => {
      let count1 = 0;
      line1Timer = window.setInterval(() => {
        count1 += 1;
        setTypedHeadlineCount(count1);
        if (count1 >= headlineText.length) {
          if (line1Timer !== null) {
            window.clearInterval(line1Timer);
            line1Timer = null;
          }
          line2Delay = window.setTimeout(() => {
            let count2 = 0;
            line2Timer = window.setInterval(() => {
              count2 += 1;
              setTypedSystemCount(count2);
              if (count2 >= resolvedSystemName.length) {
                if (line2Timer !== null) {
                  window.clearInterval(line2Timer);
                  line2Timer = null;
                }
                holdTimer = window.setTimeout(() => {
                  beginExitDissolve();
                }, 2600);
              }
            }, 68);
          }, 260);
        }
      }, 62);
    }, 280);

    return () => {
      window.clearTimeout(startDelay);
      if (line1Timer !== null) window.clearInterval(line1Timer);
      if (line2Delay !== null) window.clearTimeout(line2Delay);
      if (line2Timer !== null) window.clearInterval(line2Timer);
      if (holdTimer !== null) window.clearTimeout(holdTimer);
    };
  }, [phase, runNonce, headlineText, resolvedSystemName, beginExitDissolve]);

  // Allow Esc / Enter / Space to dismiss smoothly at any time
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        beginExitDissolve();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beginExitDissolve]);

  const getBootStatusLine = (pct: number): string => {
    if (pct < 28) return 'Initializing Liquid Glass shell...';
    if (pct < 62) {
      return nameLoaded && systemName.trim()
        ? `Calibrating ${systemName.trim()} display & compositor...`
        : 'Calibrating Windows 11 display & compositor...';
    }
    if (pct < 92) return 'Preparing Menu Bar, Dock & Desktop Widgets...';
    return 'mymacOS ready';
  };

  const bootStatusLine = getBootStatusLine(progress);
  const leavingClass = phaseLeaving || exiting ? 'phase-leaving' : '';
  const headlineDone = typedHeadlineCount >= headlineText.length;
  const systemDone = typedSystemCount >= resolvedSystemName.length;

  return (
    <div
      className={`mymacos-splash-stage ${exiting ? 'exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to mymacOS"
      onClick={() => {
        if (phase === 'welcome') beginExitDissolve();
      }}
    >
      <div className="mymacos-splash-ambient" aria-hidden="true" />

      {phase === 'boot' && (
        <div key={`boot-${runNonce}`} className={`startup-content startup-phase-enter ${leavingClass}`}>
          <MyMacOsOrbitalEmblem />
          <div className="startup-wordmark sh-word-slip sh-delay-1">MYMACOS</div>
          <div className="startup-tagline sh-word-slip sh-delay-2">Liquid Glass Desktop</div>
          <p className="startup-manifesto sh-word-slip sh-delay-3">
            Liquid Glass clarity, native Windows 11 speed — crafted for your desktop.
          </p>
          <div className="sh-boot-progress-track" aria-label="Loading mymacOS">
            <div className="sh-boot-progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div key={bootStatusLine} className="startup-status-text sh-status-slip">
            {bootStatusLine}
          </div>
        </div>
      )}

      {phase === 'welcome' && (
        <div key={`welcome-${runNonce}`} className={`startup-content startup-phase-enter ${leavingClass}`}>
          <MyMacOsOrbitalEmblem grow />

          <div className="startup-hello-wrap">
            <h1
              className="startup-hello-word compact startup-typed-line"
              aria-label={headlineText}
            >
              {headlineText
                .slice(0, typedHeadlineCount)
                .split('')
                .map((ch, idx) => (
                  <span key={idx} className="startup-typed-char">
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                ))}
              {!headlineDone && <span className="startup-caret" aria-hidden="true" />}
            </h1>

            {headlineDone && (
              <svg className="startup-flourish" viewBox="0 0 220 22" fill="none" aria-hidden="true">
                <path
                  className="startup-flourish-path"
                  d="M12 14 C 58 4, 152 4, 208 13"
                  stroke="url(#mymacosHelloStroke)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="mymacosHelloStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="50%" stopColor="#818cf8" />
                    <stop offset="100%" stopColor="#2dd4bf" />
                  </linearGradient>
                </defs>
              </svg>
            )}

            <div
              className="mymacos-splash-system-name startup-typed-line"
              aria-label={resolvedSystemName}
            >
              {resolvedSystemName
                .slice(0, typedSystemCount)
                .split('')
                .map((ch, idx) => (
                  <span key={idx} className="mymacos-splash-system-char">
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                ))}
              {headlineDone && (
                <span
                  className={`startup-caret system-caret ${systemDone ? 'done' : ''}`}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          beginExitDissolve();
        }}
        className="mymacos-splash-skip"
      >
        Skip
      </button>
    </div>
  );
};

export default SplashScreen;
