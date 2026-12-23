import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  MessageSquare,
  Moon,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import {
  getNowPlayingMedia,
  getShellConfig,
  getSystemTelemetry,
  mediaControl,
  NowPlayingMedia,
  runSystemAction,
  setSystemBrightness,
  setSystemVolume,
  ShellConfig,
  SystemTelemetry,
  toggleShellWindow,
  updateShellConfig,
} from '../lib/tauriBridge';

interface ControlCenterProps {
  onThemeChange?: (theme: 'dark' | 'light') => void;
  onOpenMessages?: () => void;
}

const EMPTY_MEDIA: NowPlayingMedia = {
  has_session: false,
  title: '',
  artist: '',
  album: '',
  source_app: '',
  source_id: '',
  source_accent: '#0a84ff',
  is_playing: false,
  thumbnail_data_url: null,
};

export const ControlCenter: React.FC<ControlCenterProps> = ({
  onThemeChange,
  onOpenMessages,
}) => {
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [config, setConfig] = useState<ShellConfig | null>(null);
  const [media, setMedia] = useState<NowPlayingMedia>(EMPTY_MEDIA);
  const [volume, setVolume] = useState(68);
  const [brightness, setBrightness] = useState(84);
  const volTimerRef = useRef<number | null>(null);
  const brightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (volTimerRef.current !== null) window.clearTimeout(volTimerRef.current);
      if (brightTimerRef.current !== null) window.clearTimeout(brightTimerRef.current);
    };
  }, []);

  const refreshMedia = useCallback(async () => {
    try {
      const m = await getNowPlayingMedia();
      setMedia(m);
    } catch {
      // Ignore transient SMTC query failures
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState === 'visible';

    const loadAll = async () => {
      try {
        const [t, c, m] = await Promise.all([
          getSystemTelemetry(),
          getShellConfig(),
          isVisible() ? getNowPlayingMedia().catch(() => EMPTY_MEDIA) : Promise.resolve(null),
        ]);
        if (mounted) {
          setTelemetry(t);
          setConfig(c);
          if (m) setMedia(m);
          setVolume(t.volume_percent);
          setBrightness(t.brightness_percent);
        }
      } catch {
        // Ignore transient errors
      }
    };
    void loadAll();

    const onFocusOrShow = () => {
      if (isVisible()) {
        void loadAll();
      }
    };
    window.addEventListener('focus', onFocusOrShow);
    document.addEventListener('visibilitychange', onFocusOrShow);

    const id = setInterval(async () => {
      if (!isVisible()) return;
      try {
        const [t, m] = await Promise.all([
          getSystemTelemetry(),
          getNowPlayingMedia().catch(() => EMPTY_MEDIA),
        ]);
        if (mounted) {
          setTelemetry(t);
          setMedia(m);
          setVolume(t.volume_percent);
        }
      } catch {
        // Ignore
      }
    }, 2400);
    return () => {
      mounted = false;
      clearInterval(id);
      window.removeEventListener('focus', onFocusOrShow);
      document.removeEventListener('visibilitychange', onFocusOrShow);
    };
  }, []);

  const handleToggleTheme = async () => {
    if (!config) return;
    const nextTheme = config.glass_theme === 'dark' ? 'light' : 'dark';
    const updated: ShellConfig = { ...config, glass_theme: nextTheme };
    setConfig(updated);
    onThemeChange?.(nextTheme);
    await updateShellConfig(updated);
    await runSystemAction('toggle_windows_dark_mode');
  };

  const handleMediaAction = async (action: 'previous' | 'play_pause' | 'next') => {
    if (action === 'play_pause' && media.has_session) {
      setMedia((prev) => ({ ...prev, is_playing: !prev.is_playing }));
    }
    await mediaControl(action);
    window.setTimeout(() => {
      void refreshMedia();
    }, 360);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (volTimerRef.current !== null) window.clearTimeout(volTimerRef.current);
    volTimerRef.current = window.setTimeout(() => {
      volTimerRef.current = null;
      void setSystemVolume(val);
    }, 60);
  };

  const handleBrightnessChange = (val: number) => {
    setBrightness(val);
    if (brightTimerRef.current !== null) window.clearTimeout(brightTimerRef.current);
    brightTimerRef.current = window.setTimeout(() => {
      brightTimerRef.current = null;
      void setSystemBrightness(val);
    }, 60);
  };

  const sourceAccent = media.source_accent || '#0a84ff';

  return (
    <div className="w-full h-full p-2.5 select-none">
      <div className="w-full max-h-full overflow-y-auto no-scrollbar rounded-[22px] p-3 solid-panel-surface animate-glass-reveal space-y-2.5 text-[12.5px]">
        {/* Top Bento Row */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[16px] p-2.5 solid-panel-card space-y-2.5">
            <button
              type="button"
              onClick={() => runSystemAction('wifi_settings')}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer rounded-[10px] p-1 -m-1 hover:bg-white/8 transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-[#0a84ff] flex items-center justify-center text-white shrink-0">
                <Wifi className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold">Wi-Fi</div>
                <div className="text-[11px] opacity-75 truncate">
                  {telemetry?.wifi_name || 'Connected'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => runSystemAction('bluetooth_settings')}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer rounded-[10px] p-1 -m-1 hover:bg-white/8 transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-[#0a84ff] flex items-center justify-center text-white shrink-0">
                <Bluetooth className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold">Bluetooth</div>
                <div className="text-[11px] opacity-75 truncate">
                  {telemetry?.bluetooth_enabled ? 'Phone Link' : 'Off'}
                </div>
              </div>
            </button>
          </div>

          <div className="grid grid-rows-2 gap-2.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              className="rounded-[16px] px-2.5 py-2 solid-panel-card hover:brightness-110 transition-all flex items-center gap-2.5 cursor-pointer text-left"
            >
              <span className="w-7 h-7 rounded-full solid-panel-pill flex items-center justify-center shrink-0">
                {config?.glass_theme === 'light' ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </span>
              <div className="leading-tight min-w-0">
                <div className="font-semibold">Appearance</div>
                <div className="text-[11px] opacity-75 capitalize">
                  {config?.glass_theme || 'dark'} Glass
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMessages ? onOpenMessages() : toggleShellWindow('messages')
              }
              className="rounded-[16px] px-2.5 py-2 solid-panel-card hover:brightness-110 transition-all flex items-center gap-2.5 cursor-pointer text-left"
            >
              <span className="w-7 h-7 rounded-full bg-[#30d158] flex items-center justify-center text-white shrink-0">
                <MessageSquare className="w-3.5 h-3.5" />
              </span>
              <div className="leading-tight min-w-0">
                <div className="font-semibold">Messages</div>
                <div className="text-[11px] opacity-75">SMS &amp; RCS</div>
              </div>
            </button>
          </div>
        </div>

        {/* macOS-Style Live Now Playing Media Module */}
        <div className="relative rounded-[16px] p-2.5 solid-panel-card space-y-2.5 overflow-hidden">
          {media.has_session && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 18% 28%, ${sourceAccent}2e 0%, transparent 64%)`,
              }}
            />
          )}
          <div className="relative z-10 flex items-center gap-3">
            {/* Album Artwork / Source Music Tile */}
            <div
              className="w-14 h-14 rounded-[12px] shrink-0 overflow-hidden flex items-center justify-center relative shadow-md border border-white/15"
              style={{
                background: media.has_session
                  ? `linear-gradient(145deg, ${sourceAccent}, rgba(15,23,42,0.88))`
                  : 'rgba(128,128,128,0.18)',
              }}
            >
              {media.thumbnail_data_url ? (
                <img
                  src={media.thumbnail_data_url}
                  alt={media.title || 'Album art'}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              ) : (
                <Music2
                  className={`w-6 h-6 ${media.has_session ? 'text-white' : 'opacity-70'}`}
                />
              )}
              {media.has_session && media.is_playing && (
                <div
                  aria-hidden="true"
                  className="absolute bottom-1 right-1 flex items-end gap-[2px] h-3 px-1 py-[2px] rounded bg-black/75"
                >
                  <span
                    className="w-[2px] h-full rounded-full np-eq-bar"
                    style={{ backgroundColor: sourceAccent, animationDelay: '0ms' }}
                  />
                  <span
                    className="w-[2px] h-full rounded-full np-eq-bar"
                    style={{ backgroundColor: sourceAccent, animationDelay: '180ms' }}
                  />
                  <span
                    className="w-[2px] h-full rounded-full np-eq-bar"
                    style={{ backgroundColor: sourceAccent, animationDelay: '340ms' }}
                  />
                </div>
              )}
            </div>

            {/* Source Pill + Song Title + Artist */}
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: media.has_session ? sourceAccent : 'rgba(148,163,184,0.6)',
                  }}
                />
                <span className="text-[10.5px] font-semibold uppercase tracking-wide opacity-80 truncate">
                  {media.has_session ? media.source_app || 'Now Playing' : 'Now Playing'}
                </span>
                {media.has_session && (
                  <span className="text-[10px] opacity-70 shrink-0">
                    · {media.is_playing ? 'Playing' : 'Paused'}
                  </span>
                )}
              </div>
              <div
                className="font-semibold text-[13px] truncate"
                title={media.title || 'Not Playing'}
              >
                {media.has_session ? media.title || media.source_app : 'Not Playing'}
              </div>
              <div className="text-[11px] opacity-75 truncate">
                {media.has_session
                  ? media.artist || media.album || media.source_app
                  : 'Play music in Spotify, Apple Music, or browser'}
              </div>
            </div>
          </div>

          {/* Transport Controls: Back · Pause/Play · Skip */}
          <div className="relative z-10 flex items-center justify-center gap-4 pt-0.5">
            <button
              type="button"
              onClick={() => void handleMediaAction('previous')}
              title="Previous track"
              aria-label="Previous track"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/12 active:scale-95 transition-all cursor-pointer"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => void handleMediaAction('play_pause')}
              title={media.is_playing ? 'Pause' : 'Play'}
              aria-label={media.is_playing ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full flex items-center justify-center shadow-sm active:scale-95 transition-all cursor-pointer"
              style={{
                background: media.has_session ? sourceAccent : 'rgba(128,128,128,0.22)',
                color: media.has_session ? '#ffffff' : 'inherit',
              }}
            >
              {media.is_playing ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current translate-x-[0.5px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleMediaAction('next')}
              title="Skip track"
              aria-label="Skip track"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/12 active:scale-95 transition-all cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          {/* Inline Media / System Volume Adjustment */}
          <div className="relative z-10 flex items-center gap-2 pt-0.5">
            {volume === 0 ? (
              <VolumeX className="w-3.5 h-3.5 opacity-75 shrink-0" />
            ) : (
              <Volume1 className="w-3.5 h-3.5 opacity-75 shrink-0" />
            )}
            <div className="mac-slider-wrap flex-1">
              <div className="mac-slider-fill" style={{ width: `${volume}%` }} />
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                aria-label="Media volume"
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="mac-slider-input"
              />
            </div>
            <Volume2 className="w-3.5 h-3.5 opacity-75 shrink-0" />
            <span className="text-[10.5px] opacity-75 tabular-nums w-7 text-right shrink-0">
              {volume}%
            </span>
          </div>
        </div>

        {/* Display Brightness Pill Slider (macOS inset icon style) */}
        <div className="rounded-[16px] p-2.5 solid-panel-card space-y-1.5">
          <div className="flex items-center justify-between font-semibold">
            <span>Display</span>
            <span className="font-normal opacity-75 tabular-nums">{brightness}%</span>
          </div>
          <div className="mac-slider-wrap">
            <div className="mac-slider-fill" style={{ width: `${brightness}%` }} />
            <Sun
              className="w-3.5 h-3.5 pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 z-10"
              style={{ color: 'var(--slider-icon)' }}
            />
            <input
              type="range"
              min={10}
              max={100}
              value={brightness}
              onChange={(e) => handleBrightnessChange(Number(e.target.value))}
              className="mac-slider-input"
            />
          </div>
        </div>

        {/* Dynamic Host Hardware Telemetry Row */}
        <div className="rounded-[16px] px-3 py-2.5 solid-panel-card flex items-center justify-between gap-2">
          <span className="opacity-75 truncate">
            {telemetry?.device_short_name || 'This PC'}
          </span>
          <span className="font-mono text-[11px] tabular-nums opacity-90 shrink-0">
            {telemetry?.cpu_short || 'CPU'} {Math.round(telemetry?.cpu_percent ?? 0)}% ·{' '}
            {telemetry?.gpu_short || 'GPU'}
            {telemetry && telemetry.gpu_temp_c > 0
              ? ` ${Math.round(telemetry.gpu_temp_c)}°C`
              : ''}
          </span>
        </div>
      </div>
    </div>
  );
};
