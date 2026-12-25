import React, { useEffect, useState } from 'react';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { MenuBar } from './components/MenuBar';
import { MenuBarDropdown } from './components/MenuBarDropdown';
import { Dock } from './components/Dock';
import { DockPill } from './components/DockPill';
import { GenieFx } from './components/GenieFx';
import { AppFan } from './components/AppFan';
import { MessageBanner } from './components/MessageBanner';
import { ShellMenu } from './components/ShellMenu';
import { ActiveAppMenu } from './components/ActiveAppMenu';
import { WifiMenu } from './components/WifiMenu';
import { ControlCenter } from './components/ControlCenter';
import { Spotlight } from './components/Spotlight';
import { MessagesApp } from './components/MessagesApp';
import { IMessagePane } from './components/IMessagePane';
import { SettingsApp } from './components/SettingsApp';
import { WidgetsBoard } from './components/WidgetsBoard';
import { NotificationCenter } from './components/NotificationCenter';
import { SplashScreen } from './components/SplashScreen';
import {
  getShellConfig,
  isAndroidNativeRuntime,
  isTauriRuntime,
  toggleAndroidFullscreen,
} from './lib/tauriBridge';
import { applyLiquidGlassVars } from './lib/liquidGlassTheme';

export const App: React.FC = () => {
  const initialSearchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const demoParam = initialSearchParams?.get('demo') ?? null;
  const demoQuery = initialSearchParams?.get('q') ?? '';
  const initialTheme: 'dark' | 'light' =
    initialSearchParams?.get('theme') === 'light' ? 'light' : 'dark';

  const [windowLabel, setWindowLabel] = useState<string>('desktop-preview');
  const [glassTheme, setGlassTheme] = useState<'dark' | 'light'>(initialTheme);

  // Interactive preview starts cleanly on the Desktop Home Screen (or requested ?demo= scene)
  const [showSplashPreview, setShowSplashPreview] = useState(
    demoParam ? demoParam === 'splash' : true
  );
  const [showCC, setShowCC] = useState(demoParam === 'control-center');
  const [showNC, setShowNC] = useState(demoParam === 'notifications');
  const [showWifi, setShowWifi] = useState(demoParam === 'wifi');
  const [showSpotlight, setShowSpotlight] = useState(demoParam === 'spotlight');
  const [showAppFan, setShowAppFan] = useState(demoParam === 'app-fan');
  const [showMessages, setShowMessages] = useState(demoParam === 'messages');
  const [showSettings, setShowSettings] = useState(demoParam === 'settings');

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
    const isUnified =
      windowLabel === 'workspace' || windowLabel === 'desktop-preview';
    if (!isUnified) return undefined;

    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'Space') {
        e.preventDefault();
        setShowSpotlight((prev) => !prev);
      } else if (e.altKey && e.code === 'KeyM') {
        e.preventDefault();
        setShowMessages((prev) => !prev);
      } else if (e.altKey && e.code === 'KeyF') {
        e.preventDefault();
        if (isAndroidNativeRuntime()) {
          toggleAndroidFullscreen();
        } else if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          document.documentElement.requestFullscreen?.().catch(() => {});
        }
      } else if (e.key === 'Escape') {
        setShowSpotlight(false);
        setShowCC(false);
        setShowNC(false);
        setShowWifi(false);
        setShowAppFan(false);
        setShowMessages(false);
        setShowSettings(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [windowLabel]);

  const themeClass = glassTheme === 'light' ? 'theme-light' : '';

  if (windowLabel === 'splash') {
    return (
      <div className="w-full h-full">
        <SplashScreen />
      </div>
    );
  }

  if (windowLabel === 'menubar' || windowLabel === 'menubar-secondary') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <MenuBar secondary={windowLabel === 'menubar-secondary'} />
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

  if (windowLabel === 'genie-fx') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <GenieFx />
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

  if (windowLabel === 'shell-menu') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <ShellMenu />
      </div>
    );
  }

  if (windowLabel === 'app-menu') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <ActiveAppMenu />
      </div>
    );
  }

  if (windowLabel === 'menubar-dropdown') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <MenuBarDropdown />
      </div>
    );
  }

  if (windowLabel === 'wifi-menu') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <WifiMenu />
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

  if (windowLabel === 'app-fan') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <AppFan />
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

  if (windowLabel === 'imessage-pane') {
    return (
      <div className={`w-full h-full ${themeClass}`}>
        <IMessagePane />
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
      <div className="h-[32px] shrink-0 w-full z-40">
        <MenuBar
          unifiedWorkspace
          onToggleControlCenter={() => {
            setShowNC(false);
            setShowWifi(false);
            setShowCC((p) => !p);
          }}
          onToggleNotificationCenter={() => {
            setShowCC(false);
            setShowWifi(false);
            setShowNC((p) => !p);
          }}
          onToggleWifi={() => {
            setShowCC(false);
            setShowNC(false);
            setShowWifi((p) => !p);
          }}
          onToggleSpotlight={() => setShowSpotlight((p) => !p)}
          onOpenMessages={() => setShowMessages(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      </div>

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

        {showWifi && (
          <div
            className="absolute inset-0 z-40"
            onClick={() => setShowWifi(false)}
          >
            <div
              className="absolute top-2 right-24 w-[340px] h-[478px]"
              onClick={(e) => e.stopPropagation()}
            >
              <WifiMenu onClose={() => setShowWifi(false)} />
            </div>
          </div>
        )}

        {showAppFan && (
          <div
            className="absolute inset-0 z-40 flex items-end justify-center pb-1"
            onClick={() => setShowAppFan(false)}
          >
            <div
              className="w-[600px] h-[560px]"
              onClick={(e) => e.stopPropagation()}
            >
              <AppFan onClose={() => setShowAppFan(false)} />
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
                initialQuery={demoQuery}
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
          minimized={showMessages || showSettings}
          onOpenAppFan={() => setShowAppFan((p) => !p)}
          onOpenMessages={() => setShowMessages(true)}
          onOpenSpotlight={() => setShowSpotlight(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      </div>

      {showSplashPreview && (
        <div className="fixed inset-0 z-50">
          <SplashScreen
            staticPreview={demoParam === 'splash'}
            onComplete={() => setShowSplashPreview(false)}
          />
        </div>
      )}
    </div>
  );
};

export default App;
