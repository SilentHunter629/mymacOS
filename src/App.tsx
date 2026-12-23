import React, { useEffect, useState } from 'react';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { MenuBar } from './components/MenuBar';
import { Dock } from './components/Dock';
import { ControlCenter } from './components/ControlCenter';
import { Spotlight } from './components/Spotlight';
import { MessagesApp } from './components/MessagesApp';
import { SettingsApp } from './components/SettingsApp';
import { WidgetsBoard } from './components/WidgetsBoard';
import { NotificationCenter } from './components/NotificationCenter';
import { getShellConfig, isTauriRuntime } from './lib/tauriBridge';
import { applyLiquidGlassVars } from './lib/liquidGlassTheme';

export const App: React.FC = () => {
  const [windowLabel, setWindowLabel] = useState<string>('desktop-preview');
  const [glassTheme, setGlassTheme] = useState<'dark' | 'light'>('dark');

  // Interactive preview starts cleanly on the Desktop Home Screen
  const [showCC, setShowCC] = useState(false);
  const [showNC, setShowNC] = useState(false);
  const [showSpotlight, setShowSpotlight] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (isTauriRuntime()) {
      try {
        const win = getCurrentWebviewWindow();
        setWindowLabel(win.label);
      } catch {
        setWindowLabel('desktop-preview');
      }
    }
    const syncGlass = () => {
      getShellConfig()
        .then((c) => {
          setGlassTheme(c.glass_theme);
          applyLiquidGlassVars(c.glass_tint || 'clear', c.glass_clarity ?? 78, c.glass_theme);
        })
        .catch(() => {});
    };
    syncGlass();
    const id = setInterval(syncGlass, 1800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'Space') {
        e.preventDefault();
        setShowSpotlight((prev) => !prev);
      }
    };
    if (!isTauriRuntime()) {
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
    return undefined;
  }, []);

  const themeClass = glassTheme === 'light' ? 'theme-light' : '';

  if (windowLabel === 'menubar') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <MenuBar />
      </div>
    );
  }

  if (windowLabel === 'dock') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <Dock />
      </div>
    );
  }

  if (windowLabel === 'control-center') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <ControlCenter onThemeChange={setGlassTheme} />
      </div>
    );
  }

  if (windowLabel === 'notification-center') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <NotificationCenter />
      </div>
    );
  }

  if (windowLabel === 'spotlight') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <Spotlight />
      </div>
    );
  }

  if (windowLabel === 'messages') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <MessagesApp />
      </div>
    );
  }

  if (windowLabel === 'settings') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <SettingsApp onThemeChange={setGlassTheme} />
      </div>
    );
  }

  if (windowLabel === 'widgets') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <WidgetsBoard />
      </div>
    );
  }

  // Browser fallback / full desktop simulation mode
  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between ${themeClass}`}
      style={{
        background:
          glassTheme === 'dark'
            ? 'radial-gradient(circle at 18% 22%, #1d4ed8 0%, transparent 45%), radial-gradient(circle at 82% 28%, #7c3aed 0%, transparent 44%), radial-gradient(circle at 52% 85%, #0ea5e9 0%, transparent 48%), linear-gradient(135deg, #070b19 0%, #0f172a 55%, #111827 100%)'
            : 'radial-gradient(circle at 18% 22%, #7dd3fc 0%, transparent 50%), radial-gradient(circle at 82% 28%, #c4b5fd 0%, transparent 48%), radial-gradient(circle at 55% 88%, #67e8f9 0%, transparent 50%), linear-gradient(135deg, #dbeafe 0%, #e0e7ff 55%, #f0f9ff 100%)',
      }}
    >
      <MenuBar
        onToggleControlCenter={() => {
          setShowNC(false);
          setShowCC((p) => !p);
        }}
        onToggleNotificationCenter={() => {
          setShowCC(false);
          setShowNC((p) => !p);
        }}
        onToggleSpotlight={() => setShowSpotlight((p) => !p)}
        onOpenMessages={() => setShowMessages(true)}
        onOpenSettings={() => setShowSettings(true)}
      />

      <div className="relative flex-1 min-h-0 flex items-start justify-start p-4">
        <div className="w-full max-w-[460px] h-full">
          <WidgetsBoard />
        </div>
        {showNC && (
          <div className="absolute inset-0 z-40" onClick={() => setShowNC(false)}>
            <div
              className="absolute top-2 right-2 w-[348px] h-[540px]"
              onClick={(e) => e.stopPropagation()}
            >
              <NotificationCenter
                onOpenWindow={(label) => {
                  setShowNC(false);
                  if (label === 'messages') setShowMessages(true);
                  if (label === 'settings') setShowSettings(true);
                }}
              />
            </div>
          </div>
        )}
        {showMessages && (
          <div className="w-full max-w-[920px] h-[560px]">
            <MessagesApp onClose={() => setShowMessages(false)} />
          </div>
        )}

        {showSettings && (
          <div className="absolute inset-0 flex items-center justify-center p-6 bg-black/20 z-30">
            <div className="w-full max-w-[660px] h-[540px]">
              <SettingsApp
                onClose={() => setShowSettings(false)}
                onThemeChange={setGlassTheme}
              />
            </div>
          </div>
        )}

        {showCC && (
          <div
            className="absolute inset-0 z-40"
            onClick={() => setShowCC(false)}
          >
            <div
              className="absolute top-2 right-2 w-[340px]"
              onClick={(e) => e.stopPropagation()}
            >
              <ControlCenter
                onThemeChange={setGlassTheme}
                onOpenMessages={() => {
                  setShowCC(false);
                  setShowMessages(true);
                }}
              />
            </div>
          </div>
        )}

        {showSpotlight && (
          <div
            className="absolute inset-0 flex items-start justify-center pt-16 bg-black/25 z-50"
            onClick={() => setShowSpotlight(false)}
          >
            <div
              className="w-full max-w-[620px]"
              onClick={(e) => e.stopPropagation()}
            >
              <Spotlight
                onClose={() => setShowSpotlight(false)}
                onOpenMessages={() => {
                  setShowSpotlight(false);
                  setShowMessages(true);
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="h-[92px] shrink-0">
        <Dock
          onOpenMessages={() => setShowMessages(true)}
          onOpenSpotlight={() => setShowSpotlight(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      </div>
    </div>
  );
};

export default App;
