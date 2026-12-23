import React, { useEffect, useState } from 'react';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { MenuBar } from './components/MenuBar';
import { Dock } from './components/Dock';
import { DockPill } from './components/DockPill';
import { MessageBanner } from './components/MessageBanner';
import { ControlCenter } from './components/ControlCenter';
import { Spotlight } from './components/Spotlight';
import { MessagesApp } from './components/MessagesApp';
import { SettingsApp } from './components/SettingsApp';
import { AppStoreApp } from './components/AppStoreApp';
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
  const [showAppStore, setShowAppStore] = useState(false);

  useEffect(() => {
    const viewParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('view')
        : null;
    if (viewParam) {
      setWindowLabel(viewParam);
    } else if (isTauriRuntime()) {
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
    const id = setInterval(syncGlass, 700);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', glassTheme === 'light');
  }, [glassTheme]);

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

  if (windowLabel === 'dock-pill') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <DockPill />
      </div>
    );
  }

  if (windowLabel === 'message-banner') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <MessageBanner />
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

  if (windowLabel === 'messages-sidebar' || windowLabel === 'messages') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <MessagesApp mode={windowLabel === 'messages-sidebar' ? 'sidebar' : 'full'} />
      </div>
    );
  }

  if (windowLabel === 'app-store') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <AppStoreApp />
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
            ? 'radial-gradient(ellipse at 22% 18%, #284b7a 0%, transparent 52%), radial-gradient(ellipse at 82% 24%, #1e3a5f 0%, transparent 50%), radial-gradient(ellipse at 52% 92%, #2c4e6b 0%, transparent 54%), linear-gradient(155deg, #0b1322 0%, #122136 52%, #0d1726 100%)'
            : 'radial-gradient(ellipse at 20% 18%, #cfe2f5 0%, transparent 54%), radial-gradient(ellipse at 84% 25%, #dce6f2 0%, transparent 50%), radial-gradient(ellipse at 50% 90%, #e4edf7 0%, transparent 54%), linear-gradient(155deg, #d7e4f2 0%, #e6eef7 55%, #f2f6fb 100%)',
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
                  if (label === 'app-store') setShowAppStore(true);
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

        {showAppStore && (
          <div className="absolute inset-0 flex items-center justify-center p-6 bg-black/15 z-30">
            <div className="w-full max-w-[920px] h-[580px]">
              <AppStoreApp onClose={() => setShowAppStore(false)} />
            </div>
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
                onOpenAppStore={() => {
                  setShowSpotlight(false);
                  setShowAppStore(true);
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="h-[92px] shrink-0">
        <Dock
          minimized={showMessages || showSettings || showAppStore}
          onOpenMessages={() => setShowMessages(true)}
          onOpenSpotlight={() => setShowSpotlight(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenAppStore={() => setShowAppStore(true)}
        />
      </div>
    </div>
  );
};

export default App;
