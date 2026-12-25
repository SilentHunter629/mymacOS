import { invoke } from '@tauri-apps/api/core';

export interface DiskInfo {
  name: string;
  mount_point: string;
  used_gb: number;
  total_gb: number;
}

export interface SystemTelemetry {
  cpu_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  gpu_name: string;
  gpu_percent: number;
  gpu_temp_c: number;
  gpu_vram_used_mb: number;
  gpu_vram_total_mb: number;
  battery_percent: number;
  is_charging: boolean;
  battery_health_percent?: number;
  battery_design_mwh?: number;
  battery_full_charge_mwh?: number;
  battery_remaining_mwh?: number;
  battery_cycle_count?: number;
  battery_power_watts?: number;
  battery_full_charge_minutes?: number;
  battery_remaining_minutes?: number | null;
  battery_time_to_full_minutes?: number | null;
  battery_estimate_short?: string;
  battery_estimate_detail?: string;
  battery_estimate_source?: string;
  volume_percent: number;
  brightness_percent: number;
  wifi_connected: boolean;
  wifi_name: string;
  bluetooth_enabled: boolean;
  dark_mode: boolean;
  active_app_name: string;
  active_window_title: string;
  os_version: string;
  cpu_brand: string;
  cpu_short?: string;
  gpu_short?: string;
  gpu_vendor?: string;
  manufacturer?: string;
  device_name?: string;
  device_short_name?: string;
  system_name?: string;
  disks: DiskInfo[];
}

export interface RunningWindow {
  hwnd: number;
  title: string;
  process_name: string;
  exe_path: string;
  icon_data_url?: string | null;
  is_minimized: boolean;
  is_focused: boolean;
}

export interface InstalledApp {
  name: string;
  path: string;
  category: string;
  icon_data_url?: string | null;
}

export interface NowPlayingMedia {
  has_session: boolean;
  title: string;
  artist: string;
  album: string;
  source_app: string;
  source_id: string;
  source_accent: string;
  is_playing: boolean;
  thumbnail_data_url?: string | null;
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string;
  update_available: boolean;
  release_title: string;
  release_notes: string;
  download_url: string;
  has_direct_installer: boolean;
  published_at: string;
  source_kind: string;
}

export type DefaultBrowser = 'edge' | 'chrome' | 'firefox';

export interface ShellConfig {
  taskbar_hidden: boolean;
  appbar_reserved: boolean;
  glass_theme: 'dark' | 'light';
  dock_magnification: boolean;
  show_hw_telemetry: boolean;
  default_message_channel: string;
  default_browser: DefaultBrowser;
  glass_tint: string;
  glass_clarity: number;
  dock_auto_hide?: boolean;
  low_battery_mode?: boolean;
  fullscreen_auto_hide?: boolean;
  multi_monitor_menubar?: boolean;
  dock_follow_cursor_monitor?: boolean;
  genie_animations?: boolean;
  genie_style?: 'genie' | 'scale';
}

export interface MyMacOSAndroidBridge {
  getPlatformInfo(): string;
  getSystemTelemetry(): string;
  scanStartMenuApps(): string;
  launchTarget(target: string): boolean;
  openBrowser(browser: string, url: string): boolean;
  runSystemAction(action: string): boolean;
  setSystemVolume(percent: number): void;
  setSystemBrightness(percent: number): void;
  isNotificationAccessGranted(): boolean;
  requestNotificationAccess(): boolean;
  getNotifications(): string;
  getNowPlayingMedia(): string;
  mediaControl(action: string): boolean;
  toggleFullscreen(): boolean;
  setImmersiveMode(enabled: boolean): void;
  quitApp(): void;
}

declare global {
  interface Window {
    __MYMACOS_ANDROID__?: MyMacOSAndroidBridge;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function getAndroidBridge(): MyMacOSAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  return window.__MYMACOS_ANDROID__ ?? null;
}

export function isAndroidNativeRuntime(): boolean {
  return getAndroidBridge() !== null;
}

export function isAndroidBrowser(): boolean {
  if (isAndroidNativeRuntime()) return true;
  return typeof navigator !== 'undefined' && /\bAndroid\b/i.test(navigator.userAgent);
}

export function toggleAndroidFullscreen(): boolean {
  const bridge = getAndroidBridge();
  if (!bridge) return false;
  try {
    return Boolean(bridge.toggleFullscreen());
  } catch {
    return false;
  }
}

export function isAndroidNotificationAccessGranted(): boolean {
  const bridge = getAndroidBridge();
  if (!bridge) return false;
  try {
    return Boolean(bridge.isNotificationAccessGranted());
  } catch {
    return false;
  }
}

export function requestAndroidNotificationAccess(): void {
  const bridge = getAndroidBridge();
  if (!bridge) return;
  try {
    bridge.requestNotificationAccess();
  } catch {
    // ignore
  }
}

const MOCK_TELEMETRY: SystemTelemetry = {
  cpu_percent: 14,
  ram_used_gb: 11.4,
  ram_total_gb: 32.0,
  gpu_name: 'NVIDIA GeForce RTX 5070',
  gpu_percent: 18,
  gpu_temp_c: 44,
  gpu_vram_used_mb: 1640,
  gpu_vram_total_mb: 8192,
  battery_percent: 92,
  is_charging: true,
  battery_health_percent: 96.2,
  battery_design_mwh: 84000,
  battery_full_charge_mwh: 80800,
  battery_remaining_mwh: 74336,
  battery_cycle_count: 54,
  battery_power_watts: 0,
  battery_full_charge_minutes: 900,
  battery_remaining_minutes: 828,
  battery_time_to_full_minutes: null,
  battery_estimate_short: '~13h 48m',
  battery_estimate_detail: 'Plugged in · ~13h 48m est. on battery (96.2% health)',
  battery_estimate_source: 'health_rated',
  volume_percent: 68,
  brightness_percent: 84,
  wifi_connected: true,
  wifi_name: 'Home-WiFi-6E',
  bluetooth_enabled: true,
  dark_mode: true,
  active_app_name: 'Files',
  active_window_title: 'mymacOS Desktop',
  os_version: 'Windows 11 Pro (26H2)',
  cpu_brand: 'Intel Core Ultra 9 275HX',
  cpu_short: 'Intel Core Ultra 9',
  gpu_short: 'RTX 5070',
  gpu_vendor: 'nvidia',
  manufacturer: 'Workstation',
  device_name: 'Windows 11 Workstation Pro',
  device_short_name: 'Workstation Pro',
  system_name: 'Workstation-Pro',
  disks: [
    { name: 'Windows SSD', mount_point: 'C:\\', used_gb: 342, total_gb: 1000 },
  ],
};

const MOCK_WINDOWS: RunningWindow[] = [
  {
    hwnd: 102,
    title: 'Visual Studio Code',
    process_name: 'Code.exe',
    exe_path: 'C:\\Users\\User\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
    is_minimized: false,
    is_focused: false,
  },
  {
    hwnd: 103,
    title: 'Microsoft Edge',
    process_name: 'msedge.exe',
    exe_path: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    is_minimized: false,
    is_focused: false,
  },
];

const MOCK_APPS: InstalledApp[] = [
  { name: 'Microsoft Edge', path: 'msedge.exe', category: 'Browsers' },
  { name: 'Google Chrome', path: 'chrome.exe', category: 'Browsers' },
  { name: 'Firefox', path: 'firefox.exe', category: 'Browsers' },
  { name: 'Discord', path: 'discord.exe', category: 'Communication' },
  { name: 'WhatsApp', path: 'whatsapp:', category: 'Communication' },
  { name: 'Slack', path: 'slack.exe', category: 'Communication' },
  { name: 'Visual Studio Code', path: 'code', category: 'Developer' },
  { name: 'Windows Terminal', path: 'wt.exe', category: 'Developer' },
  { name: 'Docker Desktop', path: 'docker', category: 'Developer' },
  { name: 'Steam', path: 'steam://', category: 'Games' },
  { name: 'NVIDIA App', path: 'nvidia-app', category: 'Games' },
  { name: 'Xbox', path: 'xbox:', category: 'Games' },
  { name: 'Spotify', path: 'spotify:', category: 'Media' },
  { name: 'Apple Music', path: 'apple-music:', category: 'Media' },
  { name: 'VLC Media Player', path: 'vlc.exe', category: 'Media' },
  { name: 'Paint', path: 'mspaint.exe', category: 'Creative' },
  { name: 'Snipping Tool', path: 'ms-screenclip:', category: 'Creative' },
  { name: 'Notepad', path: 'notepad.exe', category: 'Productivity' },
  { name: 'Calculator', path: 'calc.exe', category: 'Productivity' },
  { name: 'File Explorer', path: 'explorer.exe', category: 'System' },
  { name: 'Task Manager', path: 'taskmgr.exe', category: 'System' },
  { name: 'Windows Settings', path: 'ms-settings:', category: 'System' },
];

const DEMO_ALBUM_ART_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1e1b4b"/>
          <stop offset="48%" stop-color="#6d28d9"/>
          <stop offset="82%" stop-color="#db2777"/>
          <stop offset="100%" stop-color="#fb7185"/>
        </linearGradient>
        <radialGradient id="sun" cx="50%" cy="56%" r="34%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="55%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#db2777" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="240" height="240" fill="url(#sky)"/>
      <circle cx="120" cy="126" r="64" fill="url(#sun)"/>
      <circle cx="52" cy="48" r="2.2" fill="#fff" opacity="0.9"/>
      <circle cx="188" cy="42" r="1.8" fill="#fff" opacity="0.8"/>
      <circle cx="152" cy="64" r="1.5" fill="#fff" opacity="0.75"/>
      <circle cx="88" cy="34" r="1.4" fill="#fff" opacity="0.7"/>
      <path d="M0 154 L36 126 L74 146 L116 116 L160 144 L204 122 L240 148 L240 240 L0 240 Z" fill="#0f172a" opacity="0.92"/>
      <rect x="0" y="164" width="240" height="76" fill="#090d1a" opacity="0.82"/>
      <line x1="20" y1="184" x2="220" y2="184" stroke="#38bdf8" stroke-width="1.5" opacity="0.45"/>
      <line x1="40" y1="200" x2="200" y2="200" stroke="#f472b6" stroke-width="1.5" opacity="0.4"/>
      <line x1="65" y1="216" x2="175" y2="216" stroke="#38bdf8" stroke-width="1.5" opacity="0.35"/>
    </svg>`
  );

let MOCK_MEDIA_STATE: NowPlayingMedia = {
  has_session: true,
  title: 'Midnight City',
  artist: 'M83',
  album: "Hurry Up, We're Dreaming",
  source_app: 'Spotify',
  source_id: 'SpotifyAB.SpotifyMusic',
  source_accent: '#1db954',
  is_playing: true,
  thumbnail_data_url: DEMO_ALBUM_ART_DATA_URL,
};

const WEB_SHELL_CONFIG_KEY = 'mymacos.web.shell.config.v1';

interface WebHardwareSnapshot {
  isChromeOS: boolean;
  isAndroid: boolean;
  osVersion: string;
  deviceName: string;
  deviceShortName: string;
  systemName: string;
  cpuBrand: string;
  cpuShort: string;
  gpuName: string;
  gpuShort: string;
  ramTotalGb: number;
}

let cachedWebHardware: WebHardwareSnapshot | null = null;
let cachedWebGlGpu: { name: string; short: string } | null | undefined = undefined;
let liveWebBattery: {
  level: number;
  charging: boolean;
  dischargingTime: number;
  chargingTime: number;
} | null = null;
let batteryInitStarted = false;

function detectWebGlGpu(): { name: string; short: string } | null {
  if (cachedWebGlGpu !== undefined) return cachedWebGlGpu;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') ||
        canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const raw = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').trim();
        if (raw) {
          const cleaned = raw
            .replace(/^ANGLE\s*\(([^,]+,\s*)?/i, '')
            .replace(/\s*Direct3D.*|\s*OpenGL.*|\s*Vulkan.*|\)\s*$/gi, '')
            .trim();
          if (cleaned) {
            cachedWebGlGpu = {
              name: cleaned,
              short: cleaned.length > 22 ? cleaned.slice(0, 22).trim() : cleaned,
            };
            return cachedWebGlGpu;
          }
        }
      }
    }
  } catch {
    // WebGL unavailable
  }
  cachedWebGlGpu = null;
  return null;
}

function formatMinutesHm(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function initWebBatteryMonitor(): void {
  if (batteryInitStarted || typeof navigator === 'undefined') return;
  batteryInitStarted = true;
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{
      level: number;
      charging: boolean;
      dischargingTime: number;
      chargingTime: number;
      addEventListener: (ev: string, fn: () => void) => void;
    }>;
  };
  if (typeof nav.getBattery === 'function') {
    nav
      .getBattery()
      .then((bat) => {
        const update = () => {
          liveWebBattery = {
            level: Math.round(Math.max(0, Math.min(1, bat.level)) * 100),
            charging: Boolean(bat.charging),
            dischargingTime: Number(bat.dischargingTime),
            chargingTime: Number(bat.chargingTime),
          };
        };
        update();
        bat.addEventListener('levelchange', update);
        bat.addEventListener('chargingchange', update);
        bat.addEventListener('dischargingtimechange', update);
        bat.addEventListener('chargingtimechange', update);
      })
      .catch(() => {});
  }
}

function detectWebHardware(): WebHardwareSnapshot {
  if (cachedWebHardware) return cachedWebHardware;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isChromeOS = /\bCrOS\b/i.test(ua);
  const isAndroid = isAndroidNativeRuntime() || /\bAndroid\b/i.test(ua);
  const cores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 8;
  const navMem =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  const ramTotalGb = navMem && navMem > 0 ? navMem : isChromeOS ? 16 : isAndroid ? 12 : 32;

  const glGpu = detectWebGlGpu();
  const gpuName =
    glGpu?.name ||
    (isAndroid
      ? 'Android Accelerated GPU'
      : isChromeOS
        ? 'ChromeOS Accelerated GPU'
        : MOCK_TELEMETRY.gpu_name);
  const gpuShort =
    glGpu?.short ||
    (isAndroid
      ? 'Android GPU'
      : isChromeOS
        ? 'ChromeOS GPU'
        : MOCK_TELEMETRY.gpu_short || 'GPU');

  if (isAndroid) {
    const androidVerMatch = ua.match(/Android\s+([0-9.]+)/i);
    const androidVer = androidVerMatch ? `Android ${androidVerMatch[1]}` : 'Android OS';
    const isX86 = /x86_64|x64|intel/i.test(ua);
    const archLabel = isX86 ? 'x86_64' : 'ARM64';
    cachedWebHardware = {
      isChromeOS: false,
      isAndroid: true,
      osVersion: `${androidVer} (${archLabel})`,
      deviceName: 'Googlebook (Android Desktop)',
      deviceShortName: 'Googlebook',
      systemName: 'Googlebook',
      cpuBrand: `${cores}-Core ${archLabel} Android Processor`,
      cpuShort: `${archLabel} · ${cores}-Core`,
      gpuName,
      gpuShort,
      ramTotalGb,
    };
    return cachedWebHardware;
  }

  cachedWebHardware = isChromeOS
    ? {
        isChromeOS: true,
        isAndroid: false,
        osVersion: 'ChromeOS',
        deviceName: 'Google Chromebook (ChromeOS)',
        deviceShortName: 'Chromebook',
        systemName: 'ChromeOS',
        cpuBrand: `${cores}-Core ChromeOS Processor`,
        cpuShort: `${cores}-Core CPU`,
        gpuName,
        gpuShort,
        ramTotalGb,
      }
    : {
        isChromeOS: false,
        isAndroid: false,
        osVersion: MOCK_TELEMETRY.os_version,
        deviceName: MOCK_TELEMETRY.device_name || 'Windows 11 Workstation Pro',
        deviceShortName: MOCK_TELEMETRY.device_short_name || 'Workstation Pro',
        systemName: MOCK_TELEMETRY.system_name || 'Workstation-Pro',
        cpuBrand: MOCK_TELEMETRY.cpu_brand,
        cpuShort: MOCK_TELEMETRY.cpu_short || 'Intel Core Ultra 9',
        gpuName: MOCK_TELEMETRY.gpu_name,
        gpuShort: MOCK_TELEMETRY.gpu_short || 'RTX 5070',
        ramTotalGb: MOCK_TELEMETRY.ram_total_gb,
      };
  return cachedWebHardware;
}

function isStaticDemoCapture(): boolean {
  return (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('demo')
  );
}

export async function getSystemTelemetry(): Promise<SystemTelemetry> {
  const android = getAndroidBridge();
  if (android) {
    try {
      const parsed = JSON.parse(android.getSystemTelemetry()) as Partial<SystemTelemetry>;
      const glGpu = detectWebGlGpu();
      const gpuName =
        (parsed.gpu_name && parsed.gpu_name.trim()) || glGpu?.name || 'Android Accelerated GPU';
      const gpuShort =
        (parsed.gpu_short && parsed.gpu_short.trim()) || glGpu?.short || 'Android GPU';
      return {
        ...MOCK_TELEMETRY,
        ...parsed,
        gpu_name: gpuName,
        gpu_short: gpuShort,
        gpu_temp_c: parsed.gpu_temp_c ?? 0,
        gpu_vram_used_mb: parsed.gpu_vram_used_mb ?? 0,
        gpu_vram_total_mb: parsed.gpu_vram_total_mb ?? 0,
        disks: Array.isArray(parsed.disks) ? parsed.disks : [],
      };
    } catch {
      // Fall through to Android web hardware snapshot if native JSON fails
    }
  }

  if (!isTauriRuntime()) {
    if (isStaticDemoCapture()) return MOCK_TELEMETRY;
    initWebBatteryMonitor();
    const hw = detectWebHardware();
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const battPct = liveWebBattery ? liveWebBattery.level : MOCK_TELEMETRY.battery_percent;
    const isCharging = liveWebBattery ? liveWebBattery.charging : MOCK_TELEMETRY.is_charging;
    const fullChargeMins = hw.isChromeOS ? 900 : hw.isAndroid ? 720 : 600;
    const scaledMins = Math.max(1, Math.round((fullChargeMins * battPct) / 100));
    let estShort = `~${formatMinutesHm(scaledMins)}`;
    let estDetail = isCharging
      ? `Plugged in · ~${formatMinutesHm(scaledMins)} est. on battery`
      : `~${formatMinutesHm(scaledMins)} remaining`;
    let remMins: number | null = scaledMins;
    let ttfMins: number | null = null;
    let estSource = 'health_rated';

    if (liveWebBattery) {
      if (
        !isCharging &&
        Number.isFinite(liveWebBattery.dischargingTime) &&
        liveWebBattery.dischargingTime >= 60
      ) {
        remMins = Math.round(liveWebBattery.dischargingTime / 60);
        const hm = formatMinutesHm(remMins);
        estShort = hm;
        estDetail = `${hm} remaining (live ${hw.isAndroid ? 'Android' : 'ChromeOS'} estimate)`;
        estSource = 'os_kernel';
      } else if (
        isCharging &&
        Number.isFinite(liveWebBattery.chargingTime) &&
        liveWebBattery.chargingTime >= 60 &&
        battPct < 99
      ) {
        ttfMins = Math.round(liveWebBattery.chargingTime / 60);
        const ttfHm = formatMinutesHm(ttfMins);
        estShort = `${ttfHm} to full`;
        estDetail = `${ttfHm} until full · ~${formatMinutesHm(scaledMins)} on battery`;
        estSource = 'charging';
      }
    }

    return {
      ...MOCK_TELEMETRY,
      cpu_brand: hw.cpuBrand,
      cpu_short: hw.cpuShort,
      gpu_name: hw.gpuName,
      gpu_short: hw.gpuShort,
      gpu_temp_c: hw.isChromeOS || hw.isAndroid ? 0 : MOCK_TELEMETRY.gpu_temp_c,
      gpu_vram_used_mb: hw.isAndroid ? 0 : MOCK_TELEMETRY.gpu_vram_used_mb,
      gpu_vram_total_mb: hw.isAndroid ? 0 : MOCK_TELEMETRY.gpu_vram_total_mb,
      ram_total_gb: hw.ramTotalGb,
      ram_used_gb: Number((hw.ramTotalGb * 0.36).toFixed(1)),
      os_version: hw.osVersion,
      device_name: hw.deviceName,
      device_short_name: hw.deviceShortName,
      system_name: hw.systemName,
      battery_percent: battPct,
      is_charging: isCharging,
      battery_full_charge_minutes: fullChargeMins,
      battery_remaining_minutes: remMins,
      battery_time_to_full_minutes: ttfMins,
      battery_estimate_short: estShort,
      battery_estimate_detail: estDetail,
      battery_estimate_source: estSource,
      wifi_connected: online,
      wifi_name: online
        ? hw.isAndroid
          ? 'Android Wi-Fi'
          : hw.isChromeOS
            ? 'ChromeOS Wi-Fi'
            : 'Home-WiFi-6E'
        : 'Offline',
      disks: hw.isAndroid
        ? [{ name: 'Internal Storage', mount_point: '/', used_gb: 64, total_gb: 256 }]
        : MOCK_TELEMETRY.disks,
    };
  }
  return invoke<SystemTelemetry>('get_system_telemetry');
}

export async function getSystemName(): Promise<string> {
  const android = getAndroidBridge();
  if (android) {
    try {
      const info = JSON.parse(android.getPlatformInfo()) as { model?: string; manufacturer?: string };
      if (info.model && info.model.trim()) return info.model.trim();
      if (info.manufacturer && info.manufacturer.trim()) return info.manufacturer.trim();
    } catch {
      // fall through
    }
  }
  if (!isTauriRuntime()) {
    if (isStaticDemoCapture()) return MOCK_TELEMETRY.system_name || 'Workstation-Pro';
    return detectWebHardware().systemName;
  }
  return invoke<string>('get_system_name');
}

export async function dismissSplash(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('dismiss_splash');
}

export async function replaySplash(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('replay_splash');
}

export async function listOpenWindows(): Promise<RunningWindow[]> {
  if (isAndroidNativeRuntime() || isAndroidBrowser()) return [];
  if (!isTauriRuntime()) return MOCK_WINDOWS;
  return invoke<RunningWindow[]>('list_open_windows');
}

export interface ActiveAppTarget {
  hwnd: number;
  pid: number;
  app_name: string;
  process_name: string;
  window_title: string;
  is_system_shell: boolean;
}

export async function focusWindow(hwnd: number): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('focus_window', { hwnd });
}

export async function minimizeWindow(hwnd: number): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('minimize_window', { hwnd });
}

export async function exitAppWindow(hwnd: number, processName?: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>('exit_app_window', {
    hwnd,
    processName: processName ?? null,
  });
}

export async function forceStopApp(hwnd: number, processName?: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>('force_stop_app', {
    hwnd,
    processName: processName ?? null,
  });
}

export async function getActiveAppTarget(): Promise<ActiveAppTarget | null> {
  if (!isTauriRuntime()) return null;
  return invoke<ActiveAppTarget | null>('get_active_app_target');
}

export async function openActiveAppMenu(x?: number): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('open_active_app_menu', { x: x ?? null });
}

export async function openMenuBarDropdown(menu: string, x?: number): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('open_menubar_dropdown', { menu, x: x ?? null });
}

export async function runAppMenuCommand(command: string, hwnd?: number): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('run_app_menu_command', { command, hwnd: hwnd ?? null });
}

export async function getDisplayCount(): Promise<number> {
  if (!isTauriRuntime()) return 1;
  return invoke<number>('get_display_count');
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (!isTauriRuntime()) {
    return {
      current_version: '0.1.0',
      latest_version: '0.1.0',
      update_available: false,
      release_title: 'mymacOS v0.1.0 (Latest)',
      release_notes: 'You are running the latest preview build.',
      download_url: 'https://github.com/SilentHunter629/mymacOS/releases',
      has_direct_installer: false,
      published_at: '',
      source_kind: 'preview',
    };
  }
  return invoke<UpdateCheckResult>('check_for_updates');
}

export async function downloadAndRunUpdate(url: string): Promise<string> {
  if (!isTauriRuntime()) return 'Opened release page (preview).';
  return invoke<string>('download_and_run_update', { url });
}

export async function openShellMenu(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('open_shell_menu');
}

export interface WifiNetwork {
  ssid: string;
  signal_percent: number;
  auth: string;
  encryption: string;
  secured: boolean;
  connected: boolean;
  saved: boolean;
  auto_connect: boolean;
  band: string;
}

export interface WifiStatus {
  interface_name: string;
  connected: boolean;
  current_ssid: string;
  signal_percent: number;
  band: string;
  auto_connect: boolean;
  networks: WifiNetwork[];
}

export interface WifiActionResult {
  ok: boolean;
  message: string;
}

let mockWifiStatus: WifiStatus = {
  interface_name: 'Wi-Fi',
  connected: true,
  current_ssid: 'Home-WiFi-6E',
  signal_percent: 94,
  band: '5 GHz',
  auto_connect: true,
  networks: [
    {
      ssid: 'Home-WiFi-6E',
      signal_percent: 94,
      auth: 'WPA2-Personal',
      encryption: 'CCMP',
      secured: true,
      connected: true,
      saved: true,
      auto_connect: true,
      band: '5 GHz',
    },
    {
      ssid: 'Office-5G',
      signal_percent: 76,
      auth: 'WPA3-Personal',
      encryption: 'CCMP',
      secured: true,
      connected: false,
      saved: true,
      auto_connect: false,
      band: '5 GHz',
    },
    {
      ssid: 'CoffeeShop Guest',
      signal_percent: 62,
      auth: 'Open',
      encryption: 'None',
      secured: false,
      connected: false,
      saved: false,
      auto_connect: false,
      band: '2.4 GHz',
    },
    {
      ssid: 'Studio-Mesh',
      signal_percent: 48,
      auth: 'WPA2-Personal',
      encryption: 'CCMP',
      secured: true,
      connected: false,
      saved: false,
      auto_connect: false,
      band: '5 GHz',
    },
  ],
};

export async function openWifiMenu(x?: number): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('open_wifi_menu', { x: x ?? null });
}

export async function wifiScanNetworks(): Promise<WifiStatus> {
  const android = getAndroidBridge();
  if (android) {
    try {
      const t = JSON.parse(android.getSystemTelemetry()) as Partial<SystemTelemetry>;
      const connected = Boolean(t.wifi_connected);
      const ssid = (t.wifi_name || (connected ? 'Android Wi-Fi' : '')).trim();
      return {
        interface_name: 'Wi-Fi',
        connected,
        current_ssid: connected ? ssid : '',
        signal_percent: connected ? 92 : 0,
        band: connected ? 'Android' : '',
        auto_connect: true,
        networks: connected
          ? [
              {
                ssid: ssid || 'Android Wi-Fi',
                signal_percent: 92,
                auth: 'Android Managed',
                encryption: 'WPA2/WPA3',
                secured: true,
                connected: true,
                saved: true,
                auto_connect: true,
                band: 'Active',
              },
            ]
          : [],
      };
    } catch {
      // fall through
    }
  }
  if (!isTauriRuntime()) {
    return {
      ...mockWifiStatus,
      networks: mockWifiStatus.networks.map((n) => ({ ...n })),
    };
  }
  return invoke<WifiStatus>('wifi_scan_networks');
}

export async function wifiConnectNetwork(
  ssid: string,
  password: string | null,
  auth: string | null,
  autoConnect: boolean
): Promise<WifiActionResult> {
  const android = getAndroidBridge();
  if (android) {
    android.runSystemAction('wifi_settings');
    return { ok: true, message: 'Opened Android Internet Connectivity panel.' };
  }
  if (!isTauriRuntime()) {
    const clean = ssid.trim();
    if (!clean) return { ok: false, message: 'Network name cannot be empty.' };
    let found = false;
    mockWifiStatus = {
      ...mockWifiStatus,
      connected: true,
      current_ssid: clean,
      auto_connect: autoConnect,
      networks: mockWifiStatus.networks.map((n) => {
        if (n.ssid === clean) {
          found = true;
          return { ...n, connected: true, saved: true, auto_connect: autoConnect };
        }
        return { ...n, connected: false };
      }),
    };
    if (!found) {
      mockWifiStatus.networks.unshift({
        ssid: clean,
        signal_percent: 82,
        auth: auth || (password ? 'WPA2-Personal' : 'Open'),
        encryption: password ? 'CCMP' : 'None',
        secured: Boolean(password),
        connected: true,
        saved: true,
        auto_connect: autoConnect,
        band: '5 GHz',
      });
    }
    return { ok: true, message: `Connected to ${clean}.` };
  }
  return invoke<WifiActionResult>('wifi_connect_network', {
    ssid,
    password: password && password.length > 0 ? password : null,
    auth: auth ?? null,
    autoConnect,
  });
}

export async function wifiDisconnectNetwork(): Promise<WifiActionResult> {
  const android = getAndroidBridge();
  if (android) {
    android.runSystemAction('wifi_settings');
    return { ok: true, message: 'Opened Android Internet Connectivity panel.' };
  }
  if (!isTauriRuntime()) {
    mockWifiStatus = {
      ...mockWifiStatus,
      connected: false,
      current_ssid: '',
      signal_percent: 0,
      band: '',
      auto_connect: false,
      networks: mockWifiStatus.networks.map((n) => ({ ...n, connected: false })),
    };
    return { ok: true, message: 'Disconnected from Wi-Fi.' };
  }
  return invoke<WifiActionResult>('wifi_disconnect_network');
}

export async function wifiForgetNetwork(ssid: string): Promise<WifiActionResult> {
  const android = getAndroidBridge();
  if (android) {
    android.runSystemAction('wifi_settings');
    return { ok: true, message: 'Manage saved networks in Android Wi-Fi settings.' };
  }
  if (!isTauriRuntime()) {
    const wasCurrent = mockWifiStatus.current_ssid === ssid;
    mockWifiStatus = {
      ...mockWifiStatus,
      connected: wasCurrent ? false : mockWifiStatus.connected,
      current_ssid: wasCurrent ? '' : mockWifiStatus.current_ssid,
      networks: mockWifiStatus.networks.map((n) =>
        n.ssid === ssid ? { ...n, connected: false, saved: false, auto_connect: false } : n
      ),
    };
    return { ok: true, message: `Forgot saved network ${ssid}.` };
  }
  return invoke<WifiActionResult>('wifi_forget_network', { ssid });
}

export async function wifiSetAutoConnect(
  ssid: string,
  autoConnect: boolean
): Promise<WifiActionResult> {
  const android = getAndroidBridge();
  if (android) {
    android.runSystemAction('wifi_settings');
    return { ok: true, message: 'Opened Android Wi-Fi settings.' };
  }
  if (!isTauriRuntime()) {
    mockWifiStatus = {
      ...mockWifiStatus,
      auto_connect:
        mockWifiStatus.current_ssid === ssid ? autoConnect : mockWifiStatus.auto_connect,
      networks: mockWifiStatus.networks.map((n) =>
        n.ssid === ssid ? { ...n, auto_connect: autoConnect } : n
      ),
    };
    return {
      ok: true,
      message: autoConnect
        ? `${ssid} will connect automatically.`
        : `Auto-connect disabled for ${ssid}.`,
    };
  }
  return invoke<WifiActionResult>('wifi_set_auto_connect', { ssid, autoConnect });
}

export async function setDockMenuOpen(open: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('set_dock_menu_open', { open });
}

export async function launchApp(target: string): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.launchTarget(target);
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('launch_app', { target });
}

export async function listInstalledApps(): Promise<InstalledApp[]> {
  const android = getAndroidBridge();
  if (android) {
    try {
      const parsed = JSON.parse(android.scanStartMenuApps()) as InstalledApp[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // fall through
    }
    return [];
  }
  if (!isTauriRuntime()) return MOCK_APPS;
  return invoke<InstalledApp[]>('list_installed_apps');
}

export async function getNowPlayingMedia(): Promise<NowPlayingMedia> {
  const android = getAndroidBridge();
  if (android) {
    try {
      return JSON.parse(android.getNowPlayingMedia()) as NowPlayingMedia;
    } catch {
      return {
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
    }
  }
  if (!isTauriRuntime()) return { ...MOCK_MEDIA_STATE };
  return invoke<NowPlayingMedia>('get_now_playing_media');
}

export async function mediaControl(action: 'previous' | 'play_pause' | 'next'): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.mediaControl(action);
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) {
    if (action === 'play_pause') {
      MOCK_MEDIA_STATE = { ...MOCK_MEDIA_STATE, is_playing: !MOCK_MEDIA_STATE.is_playing };
    }
    return;
  }
  return invoke('media_control', { action });
}

export async function setSystemVolume(percent: number): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.setSystemVolume(Math.round(percent));
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('set_system_volume', { percent });
}

export async function setSystemBrightness(percent: number): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.setSystemBrightness(Math.round(percent));
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('set_system_brightness', { percent });
}

export async function setWindowsTaskbarHidden(hidden: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return hidden;
  return invoke<boolean>('set_windows_taskbar_hidden', { hidden });
}

export async function setAppBarReserved(reserved: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return reserved;
  return invoke<boolean>('set_appbar_reserved', { reserved });
}

export async function getShellConfig(): Promise<ShellConfig> {
  if (!isTauriRuntime()) {
    const themeParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('theme')
        : null;
    const defaults: ShellConfig = {
      taskbar_hidden: false,
      appbar_reserved: true,
      glass_theme: themeParam === 'light' ? 'light' : 'dark',
      dock_magnification: true,
      show_hw_telemetry: true,
      default_message_channel: 'google-messages',
      default_browser: 'chrome',
      glass_tint: 'clear',
      glass_clarity: 78,
      dock_auto_hide: true,
      low_battery_mode: false,
    };
    if (themeParam || isStaticDemoCapture()) {
      return defaults;
    }
    try {
      const raw = localStorage.getItem(WEB_SHELL_CONFIG_KEY);
      if (raw) {
        return { ...defaults, ...(JSON.parse(raw) as Partial<ShellConfig>) };
      }
    } catch {
      // Ignore storage errors
    }
    return defaults;
  }
  return invoke<ShellConfig>('get_shell_config');
}

export async function setLowBatteryMode(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return enabled;
  return invoke<boolean>('set_low_battery_mode', { enabled });
}

export async function getDockVisible(): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  return invoke<boolean>('get_dock_visible');
}

export async function peekDock(open: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('peek_dock', { open });
}

export async function updateShellConfig(config: ShellConfig): Promise<void> {
  if (!isTauriRuntime()) {
    try {
      localStorage.setItem(WEB_SHELL_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage errors
    }
    return;
  }
  return invoke('update_shell_config', { config });
}

export async function toggleShellWindow(label: string): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('toggle_shell_window', { label });
}

export async function hideCurrentWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('hide_current_window');
}

export async function currentWindowAction(
  action: 'close' | 'minimize' | 'maximize' | 'drag'
): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('current_window_action', { action });
}

export async function openMessageChannel(
  channelId: string,
  url: string,
  title: string
): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.launchTarget(url);
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  return invoke('open_message_channel', { channelId, url, title });
}

export async function messagesNavigate(channelId: string, url: string): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('messages_navigate', { channelId, url });
}

export async function messagesReload(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('messages_reload');
}

export async function messagesGoBack(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('messages_go_back');
}

export async function messagesWindowAction(
  action: 'close' | 'minimize' | 'minimize_taskbar' | 'maximize' | 'expand' | 'toggle_mini' | 'drag'
): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('messages_window_action', { action });
}

export async function getMessagesMiniMode(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>('get_messages_mini_mode');
}

export async function openBrowser(
  browser?: DefaultBrowser,
  url?: string
): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.openBrowser(browser ?? 'chrome', url || 'https://www.google.com');
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) {
    window.open(url || 'https://www.google.com', '_blank', 'noopener,noreferrer');
    return;
  }
  return invoke('open_browser', { browser: browser ?? null, url: url ?? null });
}

export async function storeOpenMicrosoftPage(productId?: string): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.runSystemAction('play_store');
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('store_open_ms_page', { productId: productId ?? null });
}

export interface WindowsNotification {
  id: number;
  app: string;
  title: string;
  body: string;
  arrival_unix_sec: number;
  accent: string;
  is_message: boolean;
  sender: string;
  message_format: string;
  message_kind: string;
}

export async function listWindowsNotifications(): Promise<WindowsNotification[]> {
  const android = getAndroidBridge();
  if (android) {
    try {
      const parsed = JSON.parse(android.getNotifications()) as WindowsNotification[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // ignore
    }
    return [];
  }
  if (isAndroidBrowser() && !isStaticDemoCapture()) {
    return [];
  }
  if (!isTauriRuntime()) {
    const nowSec = Math.floor(Date.now() / 1000);
    return [
      {
        id: 1001,
        app: 'Google Messages',
        title: 'Alex Rivera',
        body: '',
        arrival_unix_sec: nowSec - 120,
        accent: '#0a84ff',
        is_message: true,
        sender: 'Alex Rivera',
        message_format: '1 Image · 2 Text Messages',
        message_kind: 'image',
      },
      {
        id: 1002,
        app: 'Windows Security',
        title: 'Protection Status',
        body: 'No threats found. All system shields active.',
        arrival_unix_sec: nowSec - 900,
        accent: '#30d158',
        is_message: false,
        sender: 'Windows Security',
        message_format: '',
        message_kind: '',
      },
    ];
  }
  return invoke<WindowsNotification[]>('list_windows_notifications');
}

export async function dismissMessageBanner(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('dismiss_message_banner');
}

export async function openMessagesFromBanner(isMessage = true): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('open_messages_from_banner', { isMessage });
}

export async function previewMessageBanner(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('preview_message_banner');
}

export async function runSystemAction(action: string): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.runSystemAction(action);
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('run_system_action', { action });
}

export async function quitShell(): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.quitApp();
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('quit_shell');
}

export async function forceStopShell(): Promise<void> {
  const android = getAndroidBridge();
  if (android) {
    try {
      android.quitApp();
    } catch {
      // ignore
    }
    return;
  }
  if (!isTauriRuntime()) return;
  return invoke('force_stop_shell');
}
