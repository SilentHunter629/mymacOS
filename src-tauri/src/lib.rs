mod win_shell;

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use sysinfo::{Disks, System};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::window::{Color, WindowBuilder};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, RunEvent, WebviewBuilder,
    WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use win_shell::{
    ActiveAppTarget, HardwareProfile, InstalledApp, NowPlayingMedia, RunningWindow,
    StoreActionResult, StoreApp, UpdateCheckResult, WifiActionResult, WifiStatus,
    WindowTrackSnapshot, WindowsNotification,
};

fn default_browser_name() -> String {
    "edge".into()
}

fn default_glass_tint() -> String {
    "clear".into()
}

fn default_glass_clarity() -> u8 {
    78
}

fn default_true() -> bool {
    true
}

fn default_genie_style() -> String {
    "genie".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShellConfig {
    pub taskbar_hidden: bool,
    pub appbar_reserved: bool,
    pub glass_theme: String,
    pub dock_magnification: bool,
    pub show_hw_telemetry: bool,
    pub default_message_channel: String,
    #[serde(default = "default_browser_name")]
    pub default_browser: String,
    #[serde(default = "default_glass_tint")]
    pub glass_tint: String,
    #[serde(default = "default_glass_clarity")]
    pub glass_clarity: u8,
    #[serde(default = "default_true")]
    pub dock_auto_hide: bool,
    #[serde(default)]
    pub low_battery_mode: bool,
    #[serde(default = "default_true")]
    pub fullscreen_auto_hide: bool,
    #[serde(default = "default_true")]
    pub multi_monitor_menubar: bool,
    #[serde(default = "default_true")]
    pub dock_follow_cursor_monitor: bool,
    #[serde(default = "default_true")]
    pub genie_animations: bool,
    #[serde(default = "default_genie_style")]
    pub genie_style: String,
}

impl Default for ShellConfig {
    fn default() -> Self {
        Self {
            taskbar_hidden: true,
            appbar_reserved: true,
            glass_theme: "dark".into(),
            dock_magnification: true,
            show_hw_telemetry: true,
            default_message_channel: "google-messages".into(),
            default_browser: "edge".into(),
            glass_tint: "clear".into(),
            glass_clarity: 78,
            dock_auto_hide: true,
            low_battery_mode: false,
            fullscreen_auto_hide: true,
            multi_monitor_menubar: true,
            dock_follow_cursor_monitor: true,
            genie_animations: true,
            genie_style: "genie".into(),
        }
    }
}

fn config_file_path() -> Option<std::path::PathBuf> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("APPDATA").map(std::path::PathBuf::from);
    #[cfg(not(target_os = "windows"))]
    let base = std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".config"));
    base.map(|dir| dir.join("mymacOS").join("config.json"))
}

fn load_persisted_config() -> ShellConfig {
    let Some(path) = config_file_path() else {
        return ShellConfig::default();
    };
    let mut cfg = std::fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<ShellConfig>(&raw).ok())
        .unwrap_or_default();
    if cfg.default_browser.eq_ignore_ascii_case("safari") {
        cfg.default_browser = "edge".into();
    }
    cfg
}

fn save_persisted_config(cfg: &ShellConfig) {
    let Some(path) = config_file_path() else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(cfg) {
        let _ = std::fs::write(path, json);
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub used_gb: f32,
    pub total_gb: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct SystemTelemetry {
    pub cpu_percent: f32,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub gpu_name: String,
    pub gpu_percent: f32,
    pub gpu_temp_c: f32,
    pub gpu_vram_used_mb: f32,
    pub gpu_vram_total_mb: f32,
    pub battery_percent: u8,
    pub is_charging: bool,
    pub battery_health_percent: f32,
    pub battery_design_mwh: u32,
    pub battery_full_charge_mwh: u32,
    pub battery_remaining_mwh: u32,
    pub battery_cycle_count: u32,
    pub battery_power_watts: f32,
    pub battery_full_charge_minutes: u32,
    pub battery_remaining_minutes: Option<u32>,
    pub battery_time_to_full_minutes: Option<u32>,
    pub battery_estimate_short: String,
    pub battery_estimate_detail: String,
    pub battery_estimate_source: String,
    pub volume_percent: u8,
    pub brightness_percent: u8,
    pub wifi_connected: bool,
    pub wifi_name: String,
    pub bluetooth_enabled: bool,
    pub dark_mode: bool,
    pub active_app_name: String,
    pub active_window_title: String,
    pub os_version: String,
    pub cpu_brand: String,
    pub cpu_short: String,
    pub gpu_short: String,
    pub gpu_vendor: String,
    pub manufacturer: String,
    pub device_name: String,
    pub device_short_name: String,
    pub system_name: String,
    pub disks: Vec<DiskInfo>,
}

fn resolve_system_name() -> String {
    if let Some(host) = System::host_name() {
        let trimmed = host.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Ok(name) = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")) {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    #[cfg(target_os = "windows")]
    {
        "Windows PC".into()
    }
    #[cfg(not(target_os = "windows"))]
    {
        "Chromebook".into()
    }
}

const DESKTOP_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

fn webview_data_dir(name: &str) -> Option<std::path::PathBuf> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("APPDATA").map(std::path::PathBuf::from);
    #[cfg(not(target_os = "windows"))]
    let base = std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".config"));
    let dir = base?.join("mymacOS").join("webviews").join(name);
    let _ = std::fs::create_dir_all(&dir);
    Some(dir)
}

#[derive(Debug, Clone)]
pub struct CachedWindowGenie {
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
    pub title: String,
    pub process_name: String,
    pub icon_data_url: Option<String>,
    pub thumbnail_data_url: Option<String>,
    pub suppressed_until_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct GenieAnimatePayload {
    pub seq: u64,
    pub direction: String,
    pub style: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub target_x: f64,
    pub target_y: f64,
    pub target_w: f64,
    pub title: String,
    pub icon_data_url: Option<String>,
    pub thumbnail_data_url: Option<String>,
    pub duration_ms: u32,
}

pub struct AppState {
    pub config: Mutex<ShellConfig>,
    pub sys: Mutex<System>,
    pub hardware: Mutex<HardwareProfile>,
    pub menubar_hwnd: Mutex<isize>,
    pub menubar_width: Mutex<i32>,
    pub appbar_active: AtomicBool,
    pub dock_minimized: AtomicBool,
    pub dock_peeking: AtomicBool,
    pub dock_menu_open: AtomicBool,
    pub uac_active: AtomicBool,
    pub fullscreen_active: AtomicBool,
    pub splash_active: AtomicBool,
    pub dock_peek_until_ms: AtomicU64,
    pub dock_anim_seq: AtomicU64,
    pub banner_seq: AtomicU64,
    pub genie_seq: AtomicU64,
    pub genie_snapshots: Mutex<HashMap<isize, CachedWindowGenie>>,
    pub messages_mini_mode: AtomicBool,
    pub messages_saved_bounds: Mutex<Option<(f64, f64, f64, f64)>>,
    pub last_active_app: Mutex<Option<ActiveAppTarget>>,
    pub last_dock_monitor_key: Mutex<(i32, i32)>,
    pub secondary_menubar_labels: Mutex<Vec<String>>,
    pub web_notifications: Mutex<Vec<WindowsNotification>>,
    pub web_notif_seq: AtomicU64,
    pub web_msg_burst: Mutex<Vec<WindowsNotification>>,
    pub web_msg_last_ms: AtomicU64,
    pub volume_percent: Mutex<u8>,
    pub brightness_percent: Mutex<u8>,
    pub active_msg_embed: Mutex<Option<String>>,
    pub msg_embed_labels: Mutex<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
struct WebMessageAlert {
    sender: String,
    platform: String,
    kind: String,
    format: String,
    accent: String,
}

const MESSAGES_NOTIFICATION_BRIDGE_JS: &str = r#"
(function () {
  if (window.__MYMACOS_MSG_BRIDGE_INSTALLED__) return;
  window.__MYMACOS_MSG_BRIDGE_INSTALLED__ = true;

  var seq = 0;
  var lastNotifyBySender = Object.create(null);
  var restoreTimer = null;
  var savedCleanTitle = document.title || 'Messages';

  function detectPlatform() {
    var host = (window.location.hostname || '').toLowerCase();
    if (host.indexOf('whatsapp') !== -1) return { name: 'WhatsApp', accent: '#25d366' };
    if (host.indexOf('discord') !== -1) return { name: 'Discord', accent: '#5865f2' };
    return { name: 'Google Messages', accent: '#0a84ff' };
  }

  function cleanSender(raw, fallback) {
    var s = String(raw || '').trim();
    s = s.replace(/^(New message from|Message from|Messages from)\s+/i, '');
    s = s.replace(/\s*\(\d+\s*(new\s*)?messages?\)\s*$/i, '').trim();
    if (!s || /^(google\s*messages|messages(\s*for\s*web)?)$/i.test(s)) {
      return fallback || 'New Message';
    }
    return s.slice(0, 64);
  }

  function classifyFormat(text) {
    var t = String(text || '').toLowerCase();
    if (/\bgif\b/.test(t)) return { kind: 'gif', format: '1 GIF' };
    if (/\bsticker\b/.test(t)) return { kind: 'sticker', format: '1 Sticker' };
    if (/\bvideo\b|🎥|📹|\.mp4\b|\.mov\b/.test(t)) return { kind: 'video', format: '1 Video' };
    if (/\bvoice\b|\baudio\b|🎤|🎙/.test(t)) return { kind: 'audio', format: '1 Voice Message' };
    if (/\bphoto\b|\bimage\b|\bpicture\b|\bmms\b|📷|🖼|\.jpe?g\b|\.png\b|\.webp\b|sent an? (image|photo|picture)/.test(t)) {
      return { kind: 'image', format: '1 Image' };
    }
    if (/\battachment\b|\bfile\b|\bdocument\b|\.pdf\b/.test(t)) {
      return { kind: 'file', format: '1 Attachment' };
    }
    return { kind: 'text', format: '1 Text Message' };
  }

  function emitToHost(rawSender, rawHintText) {
    try {
      var plat = detectPlatform();
      var sender = cleanSender(rawSender, plat.name);
      var meta = classifyFormat(rawHintText);
      var now = Date.now();
      var key = (plat.name + '|' + sender + '|' + meta.kind).toLowerCase();
      if (lastNotifyBySender[key] && now - lastNotifyBySender[key] < 2200) {
        return;
      }
      lastNotifyBySender[key] = now;

      if (document.title && document.title.indexOf('__MYMACOS_NOTIFY__:') !== 0) {
        savedCleanTitle = document.title;
      }
      var payload = JSON.stringify({
        sender: sender,
        platform: plat.name,
        kind: meta.kind,
        format: meta.format,
        accent: plat.accent,
        seq: ++seq
      });
      document.title = '__MYMACOS_NOTIFY__:' + payload;
      if (restoreTimer) clearTimeout(restoreTimer);
      restoreTimer = setTimeout(function () {
        if (document.title.indexOf('__MYMACOS_NOTIFY__:') === 0) {
          document.title = savedCleanTitle || 'Messages';
        }
      }, 120);
    } catch (_) {}
  }

  // 1. Auto-grant Notification API inside WebView2 and capture all web notifications
  try {
    function MyMacOSNotification(title, options) {
      this.title = String(title || '');
      this.body = (options && options.body) ? String(options.body) : '';
      this.tag = (options && options.tag) ? String(options.tag) : '';
      this.onclick = null;
      this.onclose = null;
      this.onerror = null;
      this.onshow = null;
      emitToHost(this.title, this.body + ' ' + ((options && options.image) ? 'image' : ''));
      var self = this;
      setTimeout(function () {
        if (typeof self.onshow === 'function') {
          try { self.onshow(new Event('show')); } catch (_) {}
        }
      }, 10);
    }
    MyMacOSNotification.prototype.close = function () {};
    MyMacOSNotification.prototype.addEventListener = function () {};
    MyMacOSNotification.prototype.removeEventListener = function () {};
    MyMacOSNotification.permission = 'granted';
    MyMacOSNotification.maxActions = 2;
    MyMacOSNotification.requestPermission = function (cb) {
      if (typeof cb === 'function') {
        try { cb('granted'); } catch (_) {}
      }
      return Promise.resolve('granted');
    };
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable: true,
      value: MyMacOSNotification
    });
  } catch (_) {}

  // 2. Patch navigator.permissions.query({ name: 'notifications' }) -> 'granted'
  try {
    if (navigator.permissions && navigator.permissions.query) {
      var origQuery = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = function (desc) {
        if (desc && desc.name === 'notifications') {
          return Promise.resolve({
            state: 'granted',
            name: 'notifications',
            onchange: null,
            addEventListener: function () {},
            removeEventListener: function () {},
            dispatchEvent: function () { return false; }
          });
        }
        return origQuery(desc);
      };
    }
  } catch (_) {}

  // 3. Hook ServiceWorkerRegistration.prototype.showNotification (used by Google Messages PWA)
  try {
    if (window.ServiceWorkerRegistration && ServiceWorkerRegistration.prototype) {
      var origShow = ServiceWorkerRegistration.prototype.showNotification;
      ServiceWorkerRegistration.prototype.showNotification = function (title, options) {
        emitToHost(title, (options && options.body ? options.body : '') + ' ' + ((options && options.image) ? 'image' : ''));
        if (typeof origShow === 'function') {
          try { return origShow.apply(this, arguments); } catch (_) {}
        }
        return Promise.resolve();
      };
    }
  } catch (_) {}

  // 4. Fallback DOM + Title Unread Detector for Google Messages / WhatsApp / Discord
  //    Catches incoming messages even if the web app suppresses window.Notification
  var seeded = false;
  var bootMs = Date.now();
  var seenThreads = Object.create(null);
  var lastTitleUnreadCount = 0;

  function parseTitleUnreadCount(t) {
    if (!t || t.indexOf('__MYMACOS_NOTIFY__:') === 0) return -1;
    var m = /^\((\d+)\)/.exec(t.trim());
    return m ? parseInt(m[1], 10) : 0;
  }

  function scanGoogleMessagesDom() {
    var host = (window.location.hostname || '').toLowerCase();
    if (host.indexOf('messages.google.com') === -1) return false;
    var rows = document.querySelectorAll('mws-conversation-list-item, [data-e2e-conversation]');
    if (!rows || !rows.length) return false;

    var foundNew = false;
    for (var i = 0; i < Math.min(rows.length, 25); i++) {
      var row = rows[i];
      var unreadEl =
        row.querySelector('[data-e2e-is-unread="true"], .unread, .text-content.unread, .snippet-text.unread, [aria-label*="unread" i]') ||
        (row.classList && row.classList.contains('unread') ? row : null);

      var isUnread = Boolean(unreadEl);
      if (!isUnread) {
        var nameCandidate = row.querySelector('[data-e2e-conversation-name], h2, h3, .name');
        if (nameCandidate) {
          var fw = parseInt(window.getComputedStyle(nameCandidate).fontWeight || '400', 10);
          if (fw >= 600) isUnread = true;
        }
      }

      var nameEl = row.querySelector('[data-e2e-conversation-name], h2, h3, .name, [data-e2e-name]');
      var sender = (nameEl && nameEl.textContent ? nameEl.textContent : '').trim();
      if (!sender) {
        var firstLine = (row.innerText || '').split('\n')[0] || '';
        sender = firstLine.trim();
      }
      if (!sender) continue;

      var snippetEl = row.querySelector('mws-conversation-snippet, .snippet-text, [data-e2e-conversation-snippet]');
      var timeEl = row.querySelector('mws-relative-timestamp, .timestamp, [data-e2e-conversation-timestamp]');
      var snippet = (snippetEl && snippetEl.textContent ? snippetEl.textContent : '').trim();
      var stamp = (timeEl && timeEl.textContent ? timeEl.textContent : '').trim();
      var sig = (isUnread ? 'U:' : 'R:') + snippet.length + ':' + snippet.slice(0, 24) + ':' + stamp;

      var prevSig = seenThreads[sender];
      seenThreads[sender] = sig;

      if (seeded && isUnread && prevSig !== sig) {
        foundNew = true;
        emitToHost(sender, snippet);
      }
    }
    return foundNew;
  }

  setInterval(function () {
    try {
      var curTitle = document.title || '';
      var curCount = parseTitleUnreadCount(curTitle);
      var domCaught = scanGoogleMessagesDom();

      if (!seeded) {
        if (Date.now() - bootMs >= 4200) {
          seeded = true;
          if (curCount >= 0) lastTitleUnreadCount = curCount;
        } else if (curCount >= 0) {
          lastTitleUnreadCount = curCount;
        }
        return;
      }

      if (curCount >= 0) {
        if (curCount > lastTitleUnreadCount && !domCaught) {
          emitToHost('New Message', 'text');
        }
        lastTitleUnreadCount = curCount;
      }
    } catch (_) {}
  }, 2000);
})();
"#;

#[derive(Debug, Clone, Serialize)]
pub struct IncomingMessageBannerPayload {
    pub sender: String,
    pub platform: String,
    pub format_label: String,
    pub accent: String,
    pub is_message: bool,
}

const MESSAGES_SIDEBAR_W: f64 = 248.0;
const MESSAGES_MINI_HEADER_H: f64 = 44.0;

fn messages_bg_color(is_dark: bool) -> Color {
    if is_dark {
        Color(24, 27, 35, 255)
    } else {
        Color(244, 246, 250, 255)
    }
}

fn message_provider_url(channel_id: &str) -> &'static str {
    match channel_id {
        "whatsapp" => "https://web.whatsapp.com",
        "discord" => "https://discord.com/app",
        _ => "https://messages.google.com/web/conversations",
    }
}

fn sync_messages_layout(app: &AppHandle) {
    let Some(win) = app.get_window("messages") else {
        return;
    };
    let Ok(inner) = win.inner_size() else {
        return;
    };
    let scale = win.scale_factor().unwrap_or(1.0);
    let mini = app
        .state::<AppState>()
        .messages_mini_mode
        .load(Ordering::SeqCst);

    if mini {
        let logical_w = (inner.width as f64 / scale).max(320.0);
        let logical_h = (inner.height as f64 / scale).max(360.0);
        if let Some(sb) = app.get_webview("messages-sidebar") {
            let _ = sb.set_position(LogicalPosition::new(0.0, 0.0));
            let _ = sb.set_size(LogicalSize::new(logical_w, MESSAGES_MINI_HEADER_H));
        }
        if let Some(pane) = app.get_webview("messages-pane") {
            let _ = pane.set_position(LogicalPosition::new(0.0, MESSAGES_MINI_HEADER_H));
            let _ = pane.set_size(LogicalSize::new(
                logical_w,
                (logical_h - MESSAGES_MINI_HEADER_H).max(200.0),
            ));
        }
    } else {
        let logical_w = (inner.width as f64 / scale).max(MESSAGES_SIDEBAR_W + 240.0);
        let logical_h = (inner.height as f64 / scale).max(320.0);
        if let Some(sb) = app.get_webview("messages-sidebar") {
            let _ = sb.set_position(LogicalPosition::new(0.0, 0.0));
            let _ = sb.set_size(LogicalSize::new(MESSAGES_SIDEBAR_W, logical_h));
        }
        if let Some(pane) = app.get_webview("messages-pane") {
            let _ = pane.set_position(LogicalPosition::new(MESSAGES_SIDEBAR_W, 0.0));
            let _ = pane.set_size(LogicalSize::new(
                (logical_w - MESSAGES_SIDEBAR_W).max(240.0),
                logical_h,
            ));
        }
    }

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = win.hwnd() {
        let maximized = !mini && win.is_maximized().unwrap_or(false);
        let radius_px = if maximized {
            0
        } else if mini {
            (22.0 * scale).round() as i32
        } else {
            (18.0 * scale).round() as i32
        };
        win_shell::apply_window_soft_rounded_corners(
            hwnd.0 as isize,
            inner.width as i32,
            inner.height as i32,
            radius_px,
        );
    }
}

fn set_messages_mini_mode(app: &AppHandle, state: &AppState, mini: bool) {
    let Some(win) = app.get_window("messages") else {
        return;
    };
    let scale = win.scale_factor().unwrap_or(1.0);
    let was_mini = state.messages_mini_mode.swap(mini, Ordering::SeqCst);

    if mini {
        if !was_mini {
            if win.is_maximized().unwrap_or(false) {
                let _ = win.unmaximize();
            }
            if let (Ok(pos), Ok(size)) = (win.outer_position(), win.inner_size()) {
                if let Ok(mut guard) = state.messages_saved_bounds.lock() {
                    *guard = Some((
                        pos.x as f64 / scale,
                        pos.y as f64 / scale,
                        (size.width as f64 / scale).max(760.0),
                        (size.height as f64 / scale).max(500.0),
                    ));
                }
            }
        }

        let mini_w = 384.0;
        let mini_h = 528.0;
        let _ = win.set_min_size(Some(LogicalSize::new(320.0, 380.0)));
        let _ = win.set_always_on_top(true);
        let _ = win.set_size(LogicalSize::new(mini_w, mini_h));

        let monitor = win
            .primary_monitor()
            .ok()
            .flatten()
            .or_else(|| win.current_monitor().ok().flatten());
        if let Some(m) = monitor {
            let mpos = m.position();
            let msize = m.size();
            let mscale = m.scale_factor();
            let log_x = mpos.x as f64 / mscale;
            let log_y = mpos.y as f64 / mscale;
            let log_w = msize.width as f64 / mscale;
            let log_h = msize.height as f64 / mscale;
            let x = (log_x + log_w - mini_w - 22.0).max(log_x + 12.0);
            let y = (log_y + log_h - mini_h - 68.0).max(log_y + 42.0);
            let _ = win.set_position(LogicalPosition::new(x, y));
        }

        let _ = win.show();
        let _ = win.set_focus();
    } else {
        let _ = win.set_always_on_top(false);
        let _ = win.set_min_size(Some(LogicalSize::new(760.0, 500.0)));

        let saved = state.messages_saved_bounds.lock().ok().and_then(|g| *g);
        if let Some((x, y, w, h)) = saved {
            let _ = win.set_size(LogicalSize::new(w, h));
            let _ = win.set_position(LogicalPosition::new(x, y));
        } else {
            let _ = win.set_size(LogicalSize::new(1080.0, 680.0));
            let _ = win.center();
        }
        let _ = win.show();
        let _ = win.set_focus();
    }

    sync_messages_layout(app);
    if let Some(sb) = app.get_webview("messages-sidebar") {
        let _ = sb.emit("messages-mode", mini);
    }
}

fn is_shell_chrome_label(label: &str) -> bool {
    label.starts_with("menubar-mon-")
        || matches!(
            label,
            "menubar"
                | "dock"
                | "dock-pill"
                | "message-banner"
                | "shell-menu"
                | "app-menu"
                | "menubar-dropdown"
                | "wifi-menu"
                | "app-fan"
                | "widgets"
                | "control-center"
                | "notification-center"
                | "spotlight"
                | "genie-fx"
                | "splash"
        )
}

fn position_splash_window(app: &AppHandle, show: bool) {
    let Some(splash) = app.get_webview_window("splash") else {
        return;
    };
    let monitor = splash
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| splash.current_monitor().ok().flatten());

    let (mon_x, mon_y, phys_w, phys_h, scale) = match monitor {
        Some(m) => {
            let pos = m.position();
            let size = m.size();
            (
                pos.x,
                pos.y,
                size.width as i32,
                size.height as i32,
                m.scale_factor(),
            )
        }
        None => (0, 0, 1920, 1080, 1.0),
    };

    let logical_w = phys_w as f64 / scale;
    let logical_h = phys_h as f64 / scale;
    let _ = splash.set_size(LogicalSize::new(logical_w, logical_h));
    let _ = splash.set_position(LogicalPosition::new(
        mon_x as f64 / scale,
        mon_y as f64 / scale,
    ));

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = splash.hwnd() {
        if show {
            win_shell::apply_windows_glass_backdrop(hwnd.0 as isize, true, false);
            win_shell::pin_window_physical(hwnd.0 as isize, mon_x, mon_y, phys_w, phys_h, 1);
        } else {
            win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if show {
            let _ = splash.show();
        } else {
            let _ = splash.hide();
        }
    }
}

fn has_visible_mymacos_app_window(app: &AppHandle) -> bool {
    let msg_mini = app
        .state::<AppState>()
        .messages_mini_mode
        .load(Ordering::SeqCst);
    for (label, win) in app.windows() {
        if is_shell_chrome_label(&label) {
            continue;
        }
        if label == "messages" && msg_mini {
            continue;
        }
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            return true;
        }
    }
    false
}

/// Resolves the monitor bounds (mon_x, mon_y, phys_w, phys_h, scale) for the Dock/Pill/AppFan.
/// When `dock_follow_cursor_monitor` is enabled, follows whichever display the user's cursor is on.
fn resolve_dock_monitor(app: &AppHandle) -> (i32, i32, i32, i32, f64) {
    let follow_cursor = app
        .state::<AppState>()
        .config
        .lock()
        .map(|c| c.dock_follow_cursor_monitor)
        .unwrap_or(true);

    if let Some(ref_win) = app
        .get_webview_window("menubar")
        .or_else(|| app.get_webview_window("dock"))
    {
        if follow_cursor {
            if let Some((cx, cy)) = win_shell::get_cursor_pos_physical() {
                if let Ok(monitors) = ref_win.available_monitors() {
                    for m in monitors {
                        let pos = m.position();
                        let sz = m.size();
                        let w = sz.width as i32;
                        let h = sz.height as i32;
                        if cx >= pos.x && cx < pos.x + w && cy >= pos.y && cy < pos.y + h {
                            return (pos.x, pos.y, w, h, m.scale_factor());
                        }
                    }
                }
            }
        }
        if let Some(m) = ref_win
            .primary_monitor()
            .ok()
            .flatten()
            .or_else(|| ref_win.current_monitor().ok().flatten())
        {
            let pos = m.position();
            let sz = m.size();
            return (
                pos.x,
                pos.y,
                sz.width as i32,
                sz.height as i32,
                m.scale_factor(),
            );
        }
    }
    (0, 0, 1920, 1080, 1.0)
}

fn position_app_fan_window(app: &AppHandle) {
    let Some(fan) = app.get_webview_window("app-fan") else {
        return;
    };
    let (mon_x, mon_y, phys_w, phys_h, scale) = resolve_dock_monitor(app);
    let logical_w = phys_w as f64 / scale;
    let logical_h = phys_h as f64 / scale;
    let bar_h_logical = 32.0;
    let fan_w = 600.0_f64.min((logical_w - 24.0).max(380.0));
    let fan_h = (logical_h - bar_h_logical - 116.0).clamp(440.0, 620.0);
    let fan_x = (mon_x as f64 / scale) + ((logical_w - fan_w) / 2.0).max(12.0);
    let fan_y = (mon_y as f64 / scale) + (logical_h - fan_h - 92.0).max(bar_h_logical + 8.0);
    let _ = fan.set_size(LogicalSize::new(fan_w, fan_h));
    let _ = fan.set_position(LogicalPosition::new(fan_x, fan_y));
}

fn trigger_genie_fx(
    app: &AppHandle,
    state: &AppState,
    direction: &str,
    rect_phys: (i32, i32, i32, i32),
    title: String,
    icon_data_url: Option<String>,
    thumbnail_data_url: Option<String>,
) {
    let (enabled, style) = state
        .config
        .lock()
        .map(|c| (c.genie_animations, c.genie_style.clone()))
        .unwrap_or((true, "genie".into()));
    if !enabled
        || state.uac_active.load(Ordering::SeqCst)
        || state.fullscreen_active.load(Ordering::SeqCst)
        || state.splash_active.load(Ordering::SeqCst)
    {
        return;
    }

    let (mon_x, mon_y, phys_w, phys_h, scale) = resolve_dock_monitor(app);
    let logical_w = phys_w as f64 / scale;
    let logical_h = phys_h as f64 / scale;

    let (left, top, width, height) = rect_phys;
    let x = ((left - mon_x) as f64 / scale).clamp(0.0, (logical_w - 160.0).max(0.0));
    let y = ((top - mon_y) as f64 / scale).clamp(24.0, (logical_h - 120.0).max(24.0));
    let w = (width as f64 / scale).clamp(220.0, logical_w);
    let h = (height as f64 / scale).clamp(150.0, logical_h - 32.0);

    let duration_ms: u32 = if direction == "minimize" { 390 } else { 340 };
    let seq = state.genie_seq.fetch_add(1, Ordering::SeqCst) + 1;

    let payload = GenieAnimatePayload {
        seq,
        direction: direction.to_string(),
        style: if style == "scale" {
            "scale".into()
        } else {
            "genie".into()
        },
        x,
        y,
        w,
        h,
        target_x: logical_w / 2.0,
        target_y: logical_h - 12.0,
        target_w: 116.0,
        title: if title.trim().is_empty() {
            "Application".into()
        } else {
            title
        },
        icon_data_url,
        thumbnail_data_url,
        duration_ms,
    };

    let app_show = app.clone();
    let payload_show = payload.clone();
    let _ = app.run_on_main_thread(move || {
        let Some(fx) = app_show.get_webview_window("genie-fx") else {
            return;
        };
        let _ = fx.set_ignore_cursor_events(true);
        let _ = fx.set_size(LogicalSize::new(logical_w, logical_h));
        let _ = fx.set_position(LogicalPosition::new(
            mon_x as f64 / scale,
            mon_y as f64 / scale,
        ));
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = fx.hwnd() {
            let raw = hwnd.0 as isize;
            win_shell::set_window_click_through_overlay(raw);
            win_shell::pin_window_physical(raw, mon_x, mon_y, phys_w, phys_h, 1);
        }
        #[cfg(not(target_os = "windows"))]
        let _ = fx.show();
        let _ = fx.emit("genie-animate", &payload_show);
    });

    // Pulse the bottom Dock Pill right as the minimized window lands inside it
    if direction == "minimize" {
        let app_pulse = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis((duration_ms as u64).saturating_sub(90)));
            let p2 = app_pulse.clone();
            let _ = app_pulse.run_on_main_thread(move || {
                if let Some(pill) = p2.get_webview_window("dock-pill") {
                    let _ = pill.emit("dock-pill-pulse", true);
                }
            });
        });
    }

    // Failsafe auto-hide so the transparent fullscreen overlay uses 0% idle GPU/CPU
    let app_hide = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(duration_ms as u64 + 140));
        let h2 = app_hide.clone();
        let _ = app_hide.run_on_main_thread(move || {
            let st = h2.state::<AppState>();
            if st.genie_seq.load(Ordering::SeqCst) == seq {
                if let Some(fx) = h2.get_webview_window("genie-fx") {
                    #[cfg(target_os = "windows")]
                    if let Ok(hwnd) = fx.hwnd() {
                        win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
                    }
                    #[cfg(not(target_os = "windows"))]
                    let _ = fx.hide();
                }
            }
        });
    });
}

fn minimize_hwnd_with_genie(app: &AppHandle, state: &AppState, hwnd: isize) {
    if hwnd == 0 {
        return;
    }
    let rect = win_shell::get_window_rect_physical(hwnd).unwrap_or_else(|| {
        let (mx, my, pw, ph, _) = resolve_dock_monitor(app);
        (mx + pw / 6, my + ph / 8, (pw * 2) / 3, (ph * 3) / 4)
    });
    let (title, process_name, _exe_path, icon) = win_shell::get_window_basic_meta(hwnd);
    let thumb = win_shell::capture_window_thumbnail_data_url(hwnd, 360);
    let now_ms = now_epoch_ms();

    if let Ok(mut map) = state.genie_snapshots.lock() {
        map.insert(
            hwnd,
            CachedWindowGenie {
                left: rect.0,
                top: rect.1,
                width: rect.2,
                height: rect.3,
                title: title.clone(),
                process_name,
                icon_data_url: icon.clone(),
                thumbnail_data_url: thumb.clone(),
                suppressed_until_ms: now_ms.saturating_add(950),
            },
        );
    }

    win_shell::minimize_window_by_hwnd(hwnd);
    trigger_genie_fx(app, state, "minimize", rect, title, icon, thumb);
}

fn restore_hwnd_with_genie(app: &AppHandle, state: &AppState, hwnd: isize) {
    if hwnd == 0 {
        return;
    }
    let is_min = win_shell::is_window_minimized_by_hwnd(hwnd);
    let genie_on = state
        .config
        .lock()
        .map(|c| c.genie_animations)
        .unwrap_or(true);

    if !is_min || !genie_on {
        win_shell::focus_window_by_hwnd(hwnd);
        return;
    }

    let now_ms = now_epoch_ms();
    let cached = state.genie_snapshots.lock().ok().and_then(|mut map| {
        if let Some(entry) = map.get_mut(&hwnd) {
            entry.suppressed_until_ms = now_ms.saturating_add(950);
            Some(entry.clone())
        } else {
            None
        }
    });

    let (rect, title, icon, thumb) = if let Some(c) = cached {
        (
            (c.left, c.top, c.width, c.height),
            c.title,
            c.icon_data_url,
            c.thumbnail_data_url,
        )
    } else {
        let (mx, my, pw, ph, _) = resolve_dock_monitor(app);
        let (t, proc_name, _, ic) = win_shell::get_window_basic_meta(hwnd);
        let fallback_rect = (mx + pw / 6, my + ph / 8, (pw * 2) / 3, (ph * 3) / 4);
        if let Ok(mut map) = state.genie_snapshots.lock() {
            map.insert(
                hwnd,
                CachedWindowGenie {
                    left: fallback_rect.0,
                    top: fallback_rect.1,
                    width: fallback_rect.2,
                    height: fallback_rect.3,
                    title: t.clone(),
                    process_name: proc_name,
                    icon_data_url: ic.clone(),
                    thumbnail_data_url: None,
                    suppressed_until_ms: now_ms.saturating_add(950),
                },
            );
        }
        (fallback_rect, t, ic, None)
    };

    trigger_genie_fx(app, state, "restore", rect, title, icon, thumb);

    // Reveal and focus the real window right as the reverse Genie unfold reaches full size
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(210));
        win_shell::focus_window_by_hwnd(hwnd);
    });
}

fn sync_secondary_menubars(app: &AppHandle, state: &AppState) {
    let enabled = state
        .config
        .lock()
        .map(|c| c.multi_monitor_menubar)
        .unwrap_or(true);
    let is_dark = state
        .config
        .lock()
        .map(|c| c.glass_theme != "light")
        .unwrap_or(true);
    let fullscreen = state.fullscreen_active.load(Ordering::SeqCst);
    let uac = state.uac_active.load(Ordering::SeqCst);

    let Some(primary_bar) = app.get_webview_window("menubar") else {
        return;
    };
    let primary_pos = primary_bar
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| (m.position().x, m.position().y))
        .unwrap_or((0, 0));

    let monitors = primary_bar.available_monitors().unwrap_or_default();
    let mut active_labels: Vec<String> = Vec::new();

    if enabled && monitors.len() > 1 {
        let mut sec_idx: usize = 1;
        for m in monitors {
            let pos = m.position();
            if (pos.x, pos.y) == primary_pos {
                continue;
            }
            let sz = m.size();
            let scale = m.scale_factor();
            let phys_w = sz.width as i32;
            let bar_h_logical = 32.0;
            let phys_bar_h = (bar_h_logical * scale).round() as i32;
            let logical_w = phys_w as f64 / scale;
            let label = format!("menubar-mon-{sec_idx}");
            sec_idx += 1;

            let win = if let Some(existing) = app.get_webview_window(&label) {
                existing
            } else {
                match WebviewWindowBuilder::new(
                    app,
                    &label,
                    WebviewUrl::App("index.html?view=menubar-secondary".into()),
                )
                .title(format!("mymacOS Menu Bar Display {sec_idx}"))
                .inner_size(logical_w, bar_h_logical)
                .position(pos.x as f64 / scale, pos.y as f64 / scale)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .shadow(false)
                .visible(false)
                .build()
                {
                    Ok(w) => w,
                    Err(_) => continue,
                }
            };

            let _ = win.set_size(LogicalSize::new(logical_w, bar_h_logical));
            let _ = win.set_position(LogicalPosition::new(
                pos.x as f64 / scale,
                pos.y as f64 / scale,
            ));

            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = win.hwnd() {
                win_shell::apply_windows_glass_backdrop(hwnd.0 as isize, is_dark, false);
                if fullscreen || uac {
                    win_shell::set_window_topmost(hwnd.0 as isize, false);
                    win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
                } else {
                    win_shell::pin_window_physical(
                        hwnd.0 as isize,
                        pos.x,
                        pos.y,
                        phys_w,
                        phys_bar_h,
                        1,
                    );
                }
            }
            #[cfg(not(target_os = "windows"))]
            {
                let _ = (is_dark, phys_bar_h);
                if fullscreen || uac {
                    let _ = win.hide();
                } else {
                    let _ = win.show();
                }
            }

            active_labels.push(label);
        }
    }

    // Hide any secondary menubar windows that are no longer needed (disconnected monitor or disabled)
    if let Ok(mut prev) = state.secondary_menubar_labels.lock() {
        for old_label in prev.iter() {
            if !active_labels.contains(old_label) {
                if let Some(w) = app.get_webview_window(old_label) {
                    let _ = w.hide();
                }
            }
        }
        *prev = active_labels;
    }
}

fn position_dock_window(app: &AppHandle, show: bool) {
    let Some(dock) = app.get_webview_window("dock") else {
        return;
    };
    let (mon_x, mon_y, phys_w, phys_h, scale) = resolve_dock_monitor(app);
    if let Ok(mut key) = app.state::<AppState>().last_dock_monitor_key.lock() {
        *key = (mon_x, mon_y);
    }

    let menu_open = app
        .state::<AppState>()
        .dock_menu_open
        .load(Ordering::SeqCst);
    let logical_w = phys_w as f64 / scale;
    let dock_w = (logical_w - 40.0).min(1040.0);
    let dock_h = if menu_open { 260.0 } else { 136.0 };
    let dock_w_px = (dock_w * scale).round() as i32;
    let dock_h_px = (dock_h * scale).round() as i32;
    let dock_x_px = mon_x + (phys_w - dock_w_px) / 2;
    let dock_y_px = mon_y + phys_h - dock_h_px - (4.0 * scale).round() as i32;
    let _ = dock.set_size(LogicalSize::new(dock_w, dock_h));
    let _ = dock.set_position(LogicalPosition::new(
        dock_x_px as f64 / scale,
        dock_y_px as f64 / scale,
    ));

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = dock.hwnd() {
        if show {
            win_shell::pin_window_physical(
                hwnd.0 as isize,
                dock_x_px,
                dock_y_px,
                dock_w_px,
                dock_h_px,
                1,
            );
        } else {
            win_shell::pin_window_physical(
                hwnd.0 as isize,
                dock_x_px,
                dock_y_px,
                dock_w_px,
                dock_h_px,
                0,
            );
            win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if show {
            let _ = dock.show();
        } else {
            let _ = dock.hide();
        }
    }
}

fn now_epoch_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn position_dock_pill_window(app: &AppHandle, show: bool) {
    let Some(pill) = app.get_webview_window("dock-pill") else {
        return;
    };
    let (mon_x, mon_y, phys_w, phys_h, scale) = resolve_dock_monitor(app);

    let pill_w = 168.0;
    let pill_h = 18.0;
    let pill_w_px = (pill_w * scale).round() as i32;
    let pill_h_px = (pill_h * scale).round() as i32;
    let pill_x_px = mon_x + (phys_w - pill_w_px) / 2;
    let pill_y_px = mon_y + phys_h - pill_h_px;

    let _ = pill.set_size(LogicalSize::new(pill_w, pill_h));
    let _ = pill.set_position(LogicalPosition::new(
        pill_x_px as f64 / scale,
        pill_y_px as f64 / scale,
    ));

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = pill.hwnd() {
        if show {
            win_shell::pin_window_physical(
                hwnd.0 as isize,
                pill_x_px,
                pill_y_px,
                pill_w_px,
                pill_h_px,
                1,
            );
        } else {
            win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if show {
            let _ = pill.show();
        } else {
            let _ = pill.hide();
        }
    }
}

fn position_message_banner_window(app: &AppHandle, show: bool) {
    let Some(banner) = app.get_webview_window("message-banner") else {
        return;
    };
    let monitor = banner
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| banner.current_monitor().ok().flatten());

    let (mon_x, mon_y, phys_w, scale) = match monitor {
        Some(m) => {
            let pos = m.position();
            let size = m.size();
            (pos.x, pos.y, size.width as i32, m.scale_factor())
        }
        None => (0, 0, 1920, 1.0),
    };

    let banner_w = 540.0;
    let banner_h = 64.0;
    let bar_h_px = (32.0 * scale).round() as i32;
    let banner_w_px = (banner_w * scale).round() as i32;
    let banner_h_px = (banner_h * scale).round() as i32;
    let banner_x_px = mon_x + (phys_w - banner_w_px) / 2;
    let banner_y_px = mon_y + bar_h_px + (6.0 * scale).round() as i32;

    let _ = banner.set_size(LogicalSize::new(banner_w, banner_h));
    let _ = banner.set_position(LogicalPosition::new(
        banner_x_px as f64 / scale,
        banner_y_px as f64 / scale,
    ));

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = banner.hwnd() {
        if show {
            win_shell::pin_window_physical(
                hwnd.0 as isize,
                banner_x_px,
                banner_y_px,
                banner_w_px,
                banner_h_px,
                1,
            );
        } else {
            win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if show {
            let _ = banner.show();
        } else {
            let _ = banner.hide();
        }
    }
}

fn hide_message_banner(app: &AppHandle, state: &AppState) {
    state.banner_seq.fetch_add(1, Ordering::SeqCst);
    let app_clone = app.clone();
    let _ = app.run_on_main_thread(move || {
        position_message_banner_window(&app_clone, false);
    });
}

fn show_incoming_message_banner(
    app: &AppHandle,
    state: &AppState,
    payload: IncomingMessageBannerPayload,
) {
    if state.uac_active.load(Ordering::SeqCst)
        || state.fullscreen_active.load(Ordering::SeqCst)
        || state.splash_active.load(Ordering::SeqCst)
    {
        return;
    }
    let seq = state.banner_seq.fetch_add(1, Ordering::SeqCst) + 1;
    let app_show = app.clone();
    let payload_clone = payload.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(banner) = app_show.get_webview_window("message-banner") {
            let _ = banner.emit("incoming-message-banner", &payload_clone);
        }
        position_message_banner_window(&app_show, true);
    });

    // Auto-hide cleanly after 5.5 seconds unless superseded by a newer message
    let app_hide = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(5500));
        let h2 = app_hide.clone();
        let _ = app_hide.run_on_main_thread(move || {
            let st = h2.state::<AppState>();
            if st.banner_seq.load(Ordering::SeqCst) == seq {
                position_message_banner_window(&h2, false);
            }
        });
    });
}

fn summarize_message_batch(items: &[&WindowsNotification]) -> String {
    if items.len() == 1 && !items[0].message_format.is_empty() {
        return items[0].message_format.clone();
    }
    let mut images: u32 = 0;
    let mut videos: u32 = 0;
    let mut audios: u32 = 0;
    let mut gifs: u32 = 0;
    let mut stickers: u32 = 0;
    let mut files: u32 = 0;
    let mut texts: u32 = 0;

    for item in items {
        match item.message_kind.as_str() {
            "image" => images += 1,
            "video" => videos += 1,
            "audio" => audios += 1,
            "gif" => gifs += 1,
            "sticker" => stickers += 1,
            "file" => files += 1,
            _ => texts += 1,
        }
    }

    let mut parts: Vec<String> = Vec::new();
    if images > 0 {
        parts.push(if images == 1 {
            "1 Image".into()
        } else {
            format!("{images} Images")
        });
    }
    if videos > 0 {
        parts.push(if videos == 1 {
            "1 Video".into()
        } else {
            format!("{videos} Videos")
        });
    }
    if audios > 0 {
        parts.push(if audios == 1 {
            "1 Voice Message".into()
        } else {
            format!("{audios} Voice Messages")
        });
    }
    if gifs > 0 {
        parts.push(if gifs == 1 {
            "1 GIF".into()
        } else {
            format!("{gifs} GIFs")
        });
    }
    if stickers > 0 {
        parts.push(if stickers == 1 {
            "1 Sticker".into()
        } else {
            format!("{stickers} Stickers")
        });
    }
    if files > 0 {
        parts.push(if files == 1 {
            "1 Attachment".into()
        } else {
            format!("{files} Attachments")
        });
    }
    if texts > 0 {
        parts.push(if texts == 1 {
            "1 Text Message".into()
        } else {
            format!("{texts} Text Messages")
        });
    }

    if parts.is_empty() {
        "1 Text Message".into()
    } else {
        parts.join(" · ")
    }
}

fn evaluate_should_minimize_dock(app: &AppHandle, state: &AppState) -> bool {
    let auto_hide = state
        .config
        .lock()
        .map(|c| c.dock_auto_hide)
        .unwrap_or(true);
    if !auto_hide {
        return false;
    }

    if state.dock_peeking.load(Ordering::SeqCst) || state.dock_menu_open.load(Ordering::SeqCst) {
        return false;
    }

    let currently_minimized = state.dock_minimized.load(Ordering::SeqCst);

    match win_shell::classify_foreground_window() {
        win_shell::ForegroundSurface::Desktop => false,
        win_shell::ForegroundSurface::ExternalApp => true,
        win_shell::ForegroundSurface::OwnProcess(fg_hwnd) => {
            #[cfg(target_os = "windows")]
            {
                let mut matched_label: Option<String> = None;
                for (label, win) in app.windows() {
                    if let Ok(h) = win.hwnd() {
                        if (h.0 as isize) == fg_hwnd {
                            matched_label = Some(label);
                            break;
                        }
                    }
                }
                match matched_label.as_deref() {
                    Some("widgets") | Some("dock") | Some("dock-pill") | Some("app-fan") => false,
                    Some("menubar")
                    | Some("shell-menu")
                    | Some("app-menu")
                    | Some("wifi-menu")
                    | Some("control-center")
                    | Some("notification-center")
                    | Some("spotlight")
                    | Some("splash")
                    | None => {
                        currently_minimized
                            && (has_visible_mymacos_app_window(app)
                                || win_shell::has_visible_external_app_window())
                    }
                    Some(_) => true,
                }
            }
            #[cfg(not(target_os = "windows"))]
            {
                let _ = fg_hwnd;
                currently_minimized
            }
        }
        win_shell::ForegroundSurface::SystemOverlay | win_shell::ForegroundSurface::None => {
            currently_minimized
                && (has_visible_mymacos_app_window(app)
                    || win_shell::has_visible_external_app_window())
        }
    }
}

fn apply_dock_minimized_state(app: &AppHandle, state: &AppState, minimize: bool) {
    let prev = state.dock_minimized.swap(minimize, Ordering::SeqCst);
    if prev == minimize {
        return;
    }

    let seq = state.dock_anim_seq.fetch_add(1, Ordering::SeqCst) + 1;

    if minimize {
        if let Some(dock) = app.get_webview_window("dock") {
            let _ = dock.emit("dock-visibility", false);
        }
        let app_clone = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(190));
            let h2 = app_clone.clone();
            let _ = app_clone.run_on_main_thread(move || {
                let st = h2.state::<AppState>();
                if st.dock_anim_seq.load(Ordering::SeqCst) == seq
                    && st.dock_minimized.load(Ordering::SeqCst)
                {
                    if let Some(dock) = h2.get_webview_window("dock") {
                        #[cfg(target_os = "windows")]
                        if let Ok(hwnd) = dock.hwnd() {
                            win_shell::set_window_visible_no_activate(hwnd.0 as isize, false);
                        }
                        #[cfg(not(target_os = "windows"))]
                        {
                            let _ = dock.hide();
                        }
                    }
                    // Show the sleek, unobtrusive bottom pill so the user can pull up the Dock anytime
                    position_dock_pill_window(&h2, true);
                }
            });
        });
    } else {
        let app_clone = app.clone();
        let _ = app.run_on_main_thread(move || {
            let st = app_clone.state::<AppState>();
            if st.dock_anim_seq.load(Ordering::SeqCst) != seq
                || st.dock_minimized.load(Ordering::SeqCst)
            {
                return;
            }
            position_dock_pill_window(&app_clone, false);
            position_dock_window(&app_clone, true);
            if let Some(dock) = app_clone.get_webview_window("dock") {
                let _ = dock.emit("dock-visibility", true);
            }
        });
    }
}

fn apply_glass_backdrops(app: &AppHandle, dark: bool) {
    let bg = messages_bg_color(dark);
    if let Some(msg_win) = app.get_window("messages") {
        let _ = msg_win.set_background_color(Some(bg));
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = msg_win.hwnd() {
            win_shell::apply_windows_rounded_frame(hwnd.0 as isize, dark);
        }
    }
    if let Some(sb) = app.get_webview("messages-sidebar") {
        let _ = sb.set_background_color(Some(bg));
    }
    if let Some(pane) = app.get_webview("messages-pane") {
        let _ = pane.set_background_color(Some(bg));
    }

    #[cfg(target_os = "windows")]
    {
        if let Some(win) = app.get_webview_window("menubar") {
            if let Ok(hwnd) = win.hwnd() {
                win_shell::apply_windows_glass_backdrop(hwnd.0 as isize, dark, false);
            }
        }
        for label in ["settings"] {
            if let Some(win) = app.get_webview_window(label) {
                if let Ok(hwnd) = win.hwnd() {
                    win_shell::apply_windows_glass_backdrop(hwnd.0 as isize, dark, true);
                }
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, dark);
    }
}

fn position_shell_windows(app: &AppHandle, state: &AppState) {
    let Some(menubar) = app.get_webview_window("menubar") else {
        return;
    };
    let monitor = menubar
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| menubar.current_monitor().ok().flatten());

    let (mon_x, mon_y, phys_w, phys_h, scale) = match monitor {
        Some(m) => {
            let pos = m.position();
            let size = m.size();
            (
                pos.x,
                pos.y,
                size.width as i32,
                size.height as i32,
                m.scale_factor(),
            )
        }
        None => (0, 0, 1920, 1080, 1.0),
    };

    let logical_w = phys_w as f64 / scale;
    let logical_h = phys_h as f64 / scale;
    let bar_h_logical = 32.0;
    let phys_bar_h = (bar_h_logical * scale).round() as i32;

    let _ = menubar.set_size(LogicalSize::new(logical_w, bar_h_logical));
    let _ = menubar.set_position(LogicalPosition::new(mon_x as f64 / scale, mon_y as f64 / scale));

    if let Ok(mut w_guard) = state.menubar_width.lock() {
        *w_guard = phys_w;
    }

    let reserve_appbar = state
        .config
        .lock()
        .map(|c| c.appbar_reserved)
        .unwrap_or(true);

    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = menubar.hwnd() {
            let raw = hwnd.0 as isize;
            if let Ok(mut guard) = state.menubar_hwnd.lock() {
                *guard = raw;
            }
            if reserve_appbar {
                if win_shell::register_top_appbar(raw, mon_x, mon_y, phys_w, phys_bar_h) {
                    state.appbar_active.store(true, Ordering::SeqCst);
                }
            } else {
                win_shell::unregister_top_appbar(raw);
                state.appbar_active.store(false, Ordering::SeqCst);
                win_shell::pin_window_physical(raw, mon_x, mon_y, phys_w, phys_bar_h, 1);
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = reserve_appbar;

    let splash_up = state.splash_active.load(Ordering::SeqCst);
    let minimized = state.dock_minimized.load(Ordering::SeqCst);
    position_dock_window(app, !splash_up && !minimized);
    position_dock_pill_window(app, !splash_up && minimized);

    if let Some(cc) = app.get_webview_window("control-center") {
        let cc_w = 356.0;
        let cc_h = (logical_h - bar_h_logical - 24.0).clamp(480.0, 580.0);
        let _ = cc.set_size(LogicalSize::new(cc_w, cc_h));
        let _ = cc.set_position(LogicalPosition::new(
            (mon_x as f64 / scale) + (logical_w - cc_w - 8.0).max(0.0),
            (mon_y as f64 / scale) + bar_h_logical + 6.0,
        ));
    }

    position_app_fan_window(app);

    if let Some(spot) = app.get_webview_window("spotlight") {
        let spot_w = 640.0;
        let spot_h = 440.0;
        let _ = spot.set_size(LogicalSize::new(spot_w, spot_h));
        let _ = spot.set_position(LogicalPosition::new(
            (mon_x as f64 / scale) + (logical_w - spot_w) / 2.0,
            (mon_y as f64 / scale) + (logical_h * 0.16).max(60.0),
        ));
    }

    if let Some(widgets) = app.get_webview_window("widgets") {
        let wid_w = (logical_w * 0.44).clamp(440.0, 760.0);
        let wid_h = (logical_h - 156.0).max(400.0);
        let wid_x_px = mon_x + (18.0 * scale).round() as i32;
        let wid_y_px = mon_y + phys_bar_h + (18.0 * scale).round() as i32;
        let wid_w_px = (wid_w * scale).round() as i32;
        let wid_h_px = (wid_h * scale).round() as i32;
        let _ = widgets.set_size(LogicalSize::new(wid_w, wid_h));
        let _ = widgets.set_position(LogicalPosition::new(
            wid_x_px as f64 / scale,
            wid_y_px as f64 / scale,
        ));
        // Always lock widgets below the top Menu Bar and at desktop Z-order
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = widgets.hwnd() {
            win_shell::pin_window_physical(hwnd.0 as isize, wid_x_px, wid_y_px, wid_w_px, wid_h_px, -1);
        }
    }

    if let Some(nc) = app.get_webview_window("notification-center") {
        let nc_w = 352.0;
        let nc_h = (logical_h - 110.0).clamp(480.0, 740.0);
        let _ = nc.set_size(LogicalSize::new(nc_w, nc_h));
        let _ = nc.set_position(LogicalPosition::new(
            (mon_x as f64 / scale) + (logical_w - nc_w - 8.0).max(0.0),
            (mon_y as f64 / scale) + bar_h_logical + 6.0,
        ));
    }

    sync_secondary_menubars(app, state);

    if state.splash_active.load(Ordering::SeqCst) {
        position_splash_window(app, true);
    }
}

fn handle_web_message_alert(app: &AppHandle, raw_json: &str) {
    let Ok(alert) = serde_json::from_str::<WebMessageAlert>(raw_json) else {
        return;
    };
    let st = app.state::<AppState>();
    let now_ms = now_epoch_ms();
    let now_sec = (now_ms / 1000) as i64;
    let id = 900_000_000i64 + st.web_notif_seq.fetch_add(1, Ordering::SeqCst) as i64;

    let sender = if alert.sender.trim().is_empty() {
        alert.platform.clone()
    } else {
        alert.sender.trim().to_string()
    };
    let platform = if alert.platform.trim().is_empty() {
        "Google Messages".to_string()
    } else {
        alert.platform.trim().to_string()
    };
    let kind = if alert.kind.trim().is_empty() {
        "text".to_string()
    } else {
        alert.kind.trim().to_string()
    };
    let single_format = if alert.format.trim().is_empty() {
        "1 Text Message".to_string()
    } else {
        alert.format.trim().to_string()
    };
    let accent = if alert.accent.trim().is_empty() {
        "#0a84ff".to_string()
    } else {
        alert.accent.trim().to_string()
    };

    let notif = WindowsNotification {
        id,
        app: platform.clone(),
        title: sender.clone(),
        // Privacy guarantee: never expose message body text
        body: String::new(),
        arrival_unix_sec: now_sec,
        accent: accent.clone(),
        is_message: true,
        sender: sender.clone(),
        message_format: single_format.clone(),
        message_kind: kind,
    };

    // Merge rapid bursts from the same sender + platform within 15s (e.g. "3 Text Messages")
    let prev_ms = st.web_msg_last_ms.swap(now_ms, Ordering::SeqCst);
    let format_label = if let Ok(mut burst) = st.web_msg_burst.lock() {
        let same_thread = now_ms.saturating_sub(prev_ms) <= 15_000
            && burst
                .first()
                .map(|b| b.sender == sender && b.app == platform)
                .unwrap_or(false);
        if same_thread {
            burst.push(notif.clone());
        } else {
            burst.clear();
            burst.push(notif.clone());
        }
        let refs: Vec<&WindowsNotification> = burst.iter().collect();
        summarize_message_batch(&refs)
    } else {
        single_format
    };

    // Record in in-memory feed so Notification Center & Dock unread badge update immediately
    if let Ok(mut list) = st.web_notifications.lock() {
        list.insert(0, notif);
        if list.len() > 30 {
            list.truncate(30);
        }
    }

    show_incoming_message_banner(
        app,
        &st,
        IncomingMessageBannerPayload {
            sender,
            platform,
            format_label,
            accent,
            is_message: true,
        },
    );
}

fn ensure_messages_window(
    app: &AppHandle,
    toggle_if_visible: bool,
    start_hidden: bool,
) -> Result<(), String> {
    if let Some(win) = app.get_window("messages") {
        if start_hidden {
            return Ok(());
        }
        let visible = win.is_visible().unwrap_or(false);
        if toggle_if_visible && visible {
            let _ = win.hide();
            let _ = win.set_skip_taskbar(true);
        } else {
            let _ = win.set_skip_taskbar(false);
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
            sync_messages_layout(app);
        }
        return Ok(());
    }

    let (is_dark, initial_channel) = {
        let st = app.state::<AppState>();
        let cfg = st.config.lock().unwrap();
        (cfg.glass_theme != "light", cfg.default_message_channel.clone())
    };
    let bg = messages_bg_color(is_dark);
    let init_w = 1080.0;
    let init_h = 680.0;

    let win = WindowBuilder::new(app, "messages")
        .title("Messages — mymacOS")
        .inner_size(init_w, init_h)
        .min_inner_size(760.0, 500.0)
        .decorations(false)
        .transparent(false)
        .resizable(true)
        .center()
        .visible(!start_hidden)
        .skip_taskbar(start_hidden)
        .background_color(bg)
        .build()
        .map_err(|e| format!("Failed to create Messages window: {e}"))?;

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = win.hwnd() {
        win_shell::apply_windows_rounded_frame(hwnd.0 as isize, is_dark);
    }

    let sidebar_builder = WebviewBuilder::new(
        "messages-sidebar",
        WebviewUrl::App("index.html?view=messages-sidebar".into()),
    )
    .background_color(bg);

    win.add_child(
        sidebar_builder,
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(MESSAGES_SIDEBAR_W, init_h),
    )
    .map_err(|e| format!("Failed to attach Messages sidebar: {e}"))?;

    // Share the warm default WebView2 environment so child creation never stalls and
    // login sessions (Google Messages, WhatsApp, Discord) persist cleanly.
    let pane_url = if initial_channel == "imessage" {
        WebviewUrl::App("index.html?view=imessage-pane".into())
    } else {
        let parsed = message_provider_url(&initial_channel)
            .parse::<tauri::Url>()
            .map_err(|e| format!("Invalid default Messages URL: {e}"))?;
        WebviewUrl::External(parsed)
    };
    let title_app = app.clone();
    let pane_builder = WebviewBuilder::new("messages-pane", pane_url)
        .user_agent(DESKTOP_USER_AGENT)
        .background_color(bg)
        .initialization_script(MESSAGES_NOTIFICATION_BRIDGE_JS)
        .on_document_title_changed(move |_webview, title| {
            if let Some(payload) = title.strip_prefix("__MYMACOS_NOTIFY__:") {
                handle_web_message_alert(&title_app, payload);
            }
        });

    win.add_child(
        pane_builder,
        LogicalPosition::new(MESSAGES_SIDEBAR_W, 0.0),
        LogicalSize::new((init_w - MESSAGES_SIDEBAR_W).max(320.0), init_h),
    )
    .map_err(|e| format!("Failed to attach live Messages inbox: {e}"))?;

    let resize_app = app.clone();
    let close_win = win.clone();
    win.on_window_event(move |event| match event {
        WindowEvent::Resized(_) => {
            sync_messages_layout(&resize_app);
        }
        WindowEvent::CloseRequested { api, .. } => {
            // Hide instead of destroying so live synced Google Messages stays connected in the background
            api.prevent_close();
            let _ = close_win.hide();
            let _ = close_win.set_skip_taskbar(true);
        }
        _ => {}
    });

    if !start_hidden {
        let _ = win.show();
        let _ = win.set_focus();
    }
    sync_messages_layout(app);
    Ok(())
}

fn open_or_toggle_messages_window(
    app: &AppHandle,
    toggle_if_visible: bool,
) -> Result<(), String> {
    ensure_messages_window(app, toggle_if_visible, false)
}

fn toggle_window_by_label(app: &AppHandle, label: &str) {
    if label == "messages" {
        let handle = app.clone();
        tauri::async_runtime::spawn(async move {
            let _ = open_or_toggle_messages_window(&handle, true);
        });
        return;
    }
    if let Some(win) = app.get_webview_window(label) {
        let minimized = win.is_minimized().unwrap_or(false);
        if minimized {
            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = win.hwnd() {
                let st = app.state::<AppState>();
                restore_hwnd_with_genie(app, &st, hwnd.0 as isize);
                return;
            }
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
            return;
        }
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
            if label == "app-fan" {
                if let Some(dock) = app.get_webview_window("dock") {
                    let _ = dock.emit("app-fan-state", false);
                }
            }
        } else {
            if label == "app-fan" {
                position_app_fan_window(app);
            }
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
            if label == "app-fan" {
                let _ = win.emit("app-fan-opened", true);
                if let Some(dock) = app.get_webview_window("dock") {
                    let _ = dock.emit("app-fan-state", true);
                }
            }
        }
    }
}

fn restore_windows_shell_defaults(state: &AppState) {
    win_shell::set_taskbar_hidden(false);
    if state.appbar_active.swap(false, Ordering::SeqCst) {
        if let Ok(hwnd) = state.menubar_hwnd.lock() {
            win_shell::unregister_top_appbar(*hwnd);
        }
    }
    if let Ok(mut cfg) = state.config.lock() {
        cfg.taskbar_hidden = false;
        cfg.appbar_reserved = false;
    }
}

#[tauri::command]
fn get_system_telemetry(state: tauri::State<'_, AppState>) -> SystemTelemetry {
    let (cpu_percent, ram_used_gb, ram_total_gb, sysinfo_cpu_brand) = {
        let mut sys = state.sys.lock().unwrap();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let cpu = sys.global_cpu_usage();
        let used = sys.used_memory() as f32 / (1024.0 * 1024.0 * 1024.0);
        let total = sys.total_memory() as f32 / (1024.0 * 1024.0 * 1024.0);
        let brand = sys
            .cpus()
            .first()
            .map(|c| c.brand().to_string())
            .unwrap_or_default();
        (cpu, used, total, brand)
    };

    let hw = state.hardware.lock().unwrap().clone();

    let disks_list = Disks::new_with_refreshed_list();
    let disks: Vec<DiskInfo> = disks_list
        .iter()
        .filter(|d| d.total_space() > 0)
        .take(4)
        .map(|d| {
            let total_gb = d.total_space() as f32 / (1024.0 * 1024.0 * 1024.0);
            let avail_gb = d.available_space() as f32 / (1024.0 * 1024.0 * 1024.0);
            let mount = d.mount_point().to_string_lossy().to_string();
            let raw_name = d.name().to_string_lossy().to_string();
            let name = if raw_name.is_empty() {
                format!("Local Disk ({mount})")
            } else {
                raw_name
            };
            DiskInfo {
                name,
                mount_point: mount,
                used_gb: (total_gb - avail_gb).max(0.0),
                total_gb,
            }
        })
        .collect();

    let gpu = if hw.has_nvidia_gpu {
        win_shell::get_nvidia_gpu_stats()
    } else {
        None
    };
    let batt = win_shell::get_battery_telemetry();
    let battery_percent = batt.percent;
    let is_charging = batt.is_charging;
    let (active_app_name, active_window_title) = win_shell::get_active_window_info();
    let volume_percent = if let Some(live_vol) = win_shell::get_master_volume_native() {
        if let Ok(mut guard) = state.volume_percent.lock() {
            *guard = live_vol;
        }
        live_vol
    } else {
        *state.volume_percent.lock().unwrap()
    };
    let brightness_percent = *state.brightness_percent.lock().unwrap();
    let dark_mode = state.config.lock().unwrap().glass_theme == "dark";

    let (cpu_brand, cpu_short) = if !hw.cpu_brand.is_empty() && hw.cpu_brand != "Processor" {
        (hw.cpu_brand.clone(), hw.cpu_short.clone())
    } else {
        win_shell::clean_cpu_names(&sysinfo_cpu_brand)
    };

    let (gpu_name, gpu_short) = match gpu.as_ref() {
        Some(g) if !g.name.trim().is_empty() => (g.name.clone(), win_shell::shorten_gpu_name(&g.name)),
        _ => (hw.gpu_name.clone(), hw.gpu_short.clone()),
    };

    let (wifi_connected, wifi_ssid) = win_shell::get_wifi_quick_summary();
    let wifi_name = if wifi_connected && !wifi_ssid.is_empty() {
        wifi_ssid
    } else if wifi_connected {
        "Wi-Fi".into()
    } else {
        "Not Connected".into()
    };

    SystemTelemetry {
        cpu_percent,
        ram_used_gb,
        ram_total_gb,
        gpu_name,
        gpu_percent: gpu.as_ref().map(|g| g.util_percent).unwrap_or(0.0),
        gpu_temp_c: gpu.as_ref().map(|g| g.temp_c).unwrap_or(0.0),
        gpu_vram_used_mb: gpu.as_ref().map(|g| g.vram_used_mb).unwrap_or(0.0),
        gpu_vram_total_mb: gpu.as_ref().map(|g| g.vram_total_mb).unwrap_or(0.0),
        battery_percent,
        is_charging,
        battery_health_percent: batt.health_percent,
        battery_design_mwh: batt.design_capacity_mwh,
        battery_full_charge_mwh: batt.full_charge_capacity_mwh,
        battery_remaining_mwh: batt.remaining_capacity_mwh,
        battery_cycle_count: batt.cycle_count,
        battery_power_watts: batt.power_watts,
        battery_full_charge_minutes: batt.full_charge_minutes,
        battery_remaining_minutes: batt.remaining_minutes,
        battery_time_to_full_minutes: batt.time_to_full_minutes,
        battery_estimate_short: batt.estimate_short,
        battery_estimate_detail: batt.estimate_detail,
        battery_estimate_source: batt.estimate_source,
        volume_percent,
        brightness_percent,
        wifi_connected,
        wifi_name,
        bluetooth_enabled: true,
        dark_mode,
        active_app_name,
        active_window_title,
        os_version: hw.os_version,
        cpu_brand,
        cpu_short,
        gpu_short,
        gpu_vendor: hw.gpu_vendor,
        manufacturer: hw.manufacturer,
        device_name: hw.device_name,
        device_short_name: hw.device_short_name,
        system_name: resolve_system_name(),
        disks,
    }
}

#[tauri::command]
fn get_system_name() -> String {
    resolve_system_name()
}

#[tauri::command]
fn dismiss_splash(app: AppHandle, state: tauri::State<'_, AppState>) {
    state.splash_active.store(false, Ordering::SeqCst);
    let app_clone = app.clone();
    let _ = app.run_on_main_thread(move || {
        position_splash_window(&app_clone, false);
        if let Some(splash) = app_clone.get_webview_window("splash") {
            let _ = splash.hide();
        }
        let st = app_clone.state::<AppState>();
        let should_min = evaluate_should_minimize_dock(&app_clone, &st);
        st.dock_minimized.store(should_min, Ordering::SeqCst);
        position_dock_window(&app_clone, !should_min);
        position_dock_pill_window(&app_clone, should_min);
        if let Some(dock) = app_clone.get_webview_window("dock") {
            let _ = dock.emit("dock-visibility", !should_min);
        }
    });
}

#[tauri::command]
fn replay_splash(app: AppHandle, state: tauri::State<'_, AppState>) {
    state.splash_active.store(true, Ordering::SeqCst);
    let app_clone = app.clone();
    let _ = app.run_on_main_thread(move || {
        position_splash_window(&app_clone, true);
        if let Some(splash) = app_clone.get_webview_window("splash") {
            let _ = splash.show();
            let _ = splash.set_focus();
            let _ = splash.emit("splash-replay", ());
        }
    });
}

#[tauri::command]
fn list_open_windows() -> Vec<RunningWindow> {
    win_shell::enumerate_open_windows()
}

#[tauri::command]
fn focus_window(app: AppHandle, state: tauri::State<'_, AppState>, hwnd: isize) {
    restore_hwnd_with_genie(&app, &state, hwnd);
}

#[tauri::command]
fn minimize_window(app: AppHandle, state: tauri::State<'_, AppState>, hwnd: isize) {
    minimize_hwnd_with_genie(&app, &state, hwnd);
}

#[tauri::command]
fn launch_app(target: String) {
    win_shell::launch_target(&target);
}

#[tauri::command]
async fn list_installed_apps() -> Vec<InstalledApp> {
    tauri::async_runtime::spawn_blocking(win_shell::scan_start_menu_apps)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn get_now_playing_media() -> NowPlayingMedia {
    tauri::async_runtime::spawn_blocking(win_shell::get_now_playing_media)
        .await
        .unwrap_or_default()
}

#[tauri::command]
fn media_control(action: String) {
    win_shell::send_media_control(&action);
}

#[tauri::command]
fn set_system_volume(percent: u8, state: tauri::State<'_, AppState>) {
    *state.volume_percent.lock().unwrap() = percent.min(100);
    win_shell::set_volume_ps(percent);
}

#[tauri::command]
fn set_system_brightness(percent: u8, state: tauri::State<'_, AppState>) {
    *state.brightness_percent.lock().unwrap() = percent.clamp(5, 100);
    win_shell::set_brightness_wmi(percent);
}

#[tauri::command]
fn set_windows_taskbar_hidden(
    hidden: bool,
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> bool {
    let actual = win_shell::set_taskbar_hidden(hidden);
    {
        let mut cfg = state.config.lock().unwrap();
        cfg.taskbar_hidden = actual;
        save_persisted_config(&cfg);
    }
    position_shell_windows(&app, &state);
    actual
}

#[tauri::command]
fn set_appbar_reserved(
    reserved: bool,
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> bool {
    {
        let mut cfg = state.config.lock().unwrap();
        cfg.appbar_reserved = reserved;
        save_persisted_config(&cfg);
    }
    position_shell_windows(&app, &state);
    state.appbar_active.load(Ordering::SeqCst)
}

#[tauri::command]
fn get_shell_config(state: tauri::State<'_, AppState>) -> ShellConfig {
    state.config.lock().unwrap().clone()
}

#[tauri::command]
fn update_shell_config(
    config: ShellConfig,
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) {
    let is_dark = config.glass_theme != "light";
    save_persisted_config(&config);
    *state.config.lock().unwrap() = config;
    apply_glass_backdrops(&app, is_dark);
    sync_secondary_menubars(&app, &state);
    position_app_fan_window(&app);
    let should_min = evaluate_should_minimize_dock(&app, &state);
    apply_dock_minimized_state(&app, &state, should_min);
}

#[tauri::command]
fn get_dock_visible(state: tauri::State<'_, AppState>) -> bool {
    !state.dock_minimized.load(Ordering::SeqCst)
}

#[tauri::command]
fn peek_dock(app: AppHandle, state: tauri::State<'_, AppState>, open: bool) {
    if open {
        state.dock_peeking.store(true, Ordering::SeqCst);
        state
            .dock_peek_until_ms
            .store(now_epoch_ms().saturating_add(700), Ordering::SeqCst);
        apply_dock_minimized_state(&app, &state, false);
    } else if state.dock_peeking.swap(false, Ordering::SeqCst) {
        let should_min = evaluate_should_minimize_dock(&app, &state);
        apply_dock_minimized_state(&app, &state, should_min);
    }
}

#[tauri::command]
async fn toggle_shell_window(app: AppHandle, label: String) -> Result<(), String> {
    if label == "messages" {
        return open_or_toggle_messages_window(&app, true);
    }
    toggle_window_by_label(&app, &label);
    Ok(())
}

#[tauri::command]
fn hide_current_window(app: AppHandle, window: tauri::WebviewWindow) {
    let is_fan = window.label() == "app-fan";
    let _ = window.hide();
    if is_fan {
        if let Some(dock) = app.get_webview_window("dock") {
            let _ = dock.emit("app-fan-state", false);
        }
    }
}

#[tauri::command]
fn current_window_action(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    window: tauri::WebviewWindow,
    action: String,
) {
    match action.as_str() {
        "close" => {
            let _ = window.hide();
        }
        "minimize" => {
            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = window.hwnd() {
                let raw = hwnd.0 as isize;
                let rect = win_shell::get_window_rect_physical(raw).unwrap_or_else(|| {
                    let (mx, my, pw, ph, _) = resolve_dock_monitor(&app);
                    (mx + pw / 5, my + ph / 7, (pw * 3) / 5, (ph * 5) / 7)
                });
                let title = window.title().unwrap_or_else(|_| "mymacOS".into());
                let thumb = win_shell::capture_window_thumbnail_data_url(raw, 360);
                if let Ok(mut map) = state.genie_snapshots.lock() {
                    map.insert(
                        raw,
                        CachedWindowGenie {
                            left: rect.0,
                            top: rect.1,
                            width: rect.2,
                            height: rect.3,
                            title: title.clone(),
                            process_name: "mymacos.exe".into(),
                            icon_data_url: None,
                            thumbnail_data_url: thumb.clone(),
                            suppressed_until_ms: now_epoch_ms().saturating_add(950),
                        },
                    );
                }
                let _ = window.minimize();
                trigger_genie_fx(&app, &state, "minimize", rect, title, None, thumb);
                return;
            }
            let _ = (&app, &state);
            let _ = window.minimize();
        }
        "maximize" => {
            if window.is_maximized().unwrap_or(false) {
                let _ = window.unmaximize();
            } else {
                let _ = window.maximize();
            }
        }
        "drag" => {
            let _ = window.start_dragging();
        }
        _ => {}
    }
}

#[tauri::command]
async fn messages_navigate(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    channel_id: String,
    url: String,
) -> Result<(), String> {
    open_or_toggle_messages_window(&app, false)?;

    {
        let mut cfg = state.config.lock().unwrap();
        cfg.default_message_channel = channel_id;
        save_persisted_config(&cfg);
    }

    let parsed = url
        .parse::<tauri::Url>()
        .map_err(|e| format!("Invalid messaging URL: {e}"))?;

    if let Some(pane) = app.get_webview("messages-pane") {
        pane.navigate(parsed)
            .map_err(|e| format!("Failed to load messaging inbox: {e}"))?;
        let _ = pane.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn messages_reload(app: AppHandle) {
    if let Some(pane) = app.get_webview("messages-pane") {
        let _ = pane.eval("window.location.reload()");
    }
}

#[tauri::command]
fn messages_go_back(app: AppHandle) {
    if let Some(pane) = app.get_webview("messages-pane") {
        let _ = pane.eval("window.history.back()");
    }
}

#[tauri::command]
fn get_messages_mini_mode(state: tauri::State<'_, AppState>) -> bool {
    state.messages_mini_mode.load(Ordering::SeqCst)
}

#[tauri::command]
fn messages_window_action(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    action: String,
) {
    let Some(win) = app.get_window("messages") else {
        return;
    };
    match action.as_str() {
        "close" => {
            let _ = win.hide();
            let _ = win.set_skip_taskbar(true);
        }
        "minimize" => {
            // Minimizing Messages turns it into a compact, movable always-on-top floating widget
            set_messages_mini_mode(&app, &state, true);
        }
        "minimize_taskbar" => {
            let _ = win.minimize();
        }
        "expand" => {
            set_messages_mini_mode(&app, &state, false);
        }
        "toggle_mini" => {
            let next = !state.messages_mini_mode.load(Ordering::SeqCst);
            set_messages_mini_mode(&app, &state, next);
        }
        "maximize" => {
            if state.messages_mini_mode.load(Ordering::SeqCst) {
                set_messages_mini_mode(&app, &state, false);
                return;
            }
            if win.is_maximized().unwrap_or(false) {
                let _ = win.unmaximize();
            } else {
                let _ = win.maximize();
            }
            sync_messages_layout(&app);
        }
        "drag" => {
            let _ = win.start_dragging();
        }
        _ => {}
    }
}

#[tauri::command]
async fn open_message_channel(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    channel_id: String,
    url: String,
    _title: String,
) -> Result<(), String> {
    messages_navigate(app, state, channel_id, url).await
}

#[tauri::command]
async fn open_browser(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    browser: Option<String>,
    url: Option<String>,
) -> Result<(), String> {
    let selected = browser.unwrap_or_else(|| state.config.lock().unwrap().default_browser.clone());
    let target_url = url.unwrap_or_else(|| "https://www.google.com".into());

    if selected != "builtin"
        && win_shell::launch_external_browser_if_installed(&selected, Some(&target_url))
    {
        return Ok(());
    }

    // Async WebView2 browser creation prevents Windows STA white-screen deadlocks
    let label = "mymacos-browser";
    if let Some(existing) = app.get_webview_window(label) {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let parsed = target_url
        .parse::<tauri::Url>()
        .map_err(|e| format!("Invalid browser URL: {e}"))?;

    let win_title = "mymacOS Browser";

    let mut builder = WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed))
        .title(win_title)
        .user_agent(DESKTOP_USER_AGENT)
        .inner_size(1240.0, 820.0)
        .center()
        .resizable(true);
    if let Some(dir) = webview_data_dir("browser-session") {
        builder = builder.data_directory(dir);
    }

    builder
        .build()
        .map_err(|e| format!("Failed to open baked-in browser: {e}"))?;

    Ok(())
}

#[tauri::command]
async fn store_search_apps(query: String) -> Vec<StoreApp> {
    tauri::async_runtime::spawn_blocking(move || win_shell::store_search_winget(&query))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn store_list_installed() -> Vec<StoreApp> {
    tauri::async_runtime::spawn_blocking(win_shell::store_list_installed_winget)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn store_install_app(id: String, source: Option<String>) -> StoreActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_shell::store_install_winget(&id, source.as_deref())
    })
    .await
    .unwrap_or(StoreActionResult {
        ok: false,
        message: "Background install task failed.".into(),
    })
}

#[tauri::command]
async fn store_uninstall_app(id: String) -> StoreActionResult {
    tauri::async_runtime::spawn_blocking(move || win_shell::store_uninstall_winget(&id))
        .await
        .unwrap_or(StoreActionResult {
            ok: false,
            message: "Background uninstall task failed.".into(),
        })
}

#[tauri::command]
async fn store_upgrade_all() -> StoreActionResult {
    tauri::async_runtime::spawn_blocking(win_shell::store_upgrade_all_winget)
        .await
        .unwrap_or(StoreActionResult {
            ok: false,
            message: "Background upgrade task failed.".into(),
        })
}

#[tauri::command]
fn store_open_ms_page(product_id: Option<String>) {
    win_shell::open_microsoft_store_uri(product_id.as_deref());
}

#[tauri::command]
async fn list_windows_notifications(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<WindowsNotification>, String> {
    let mut combined = tauri::async_runtime::spawn_blocking(win_shell::list_windows_notifications)
        .await
        .unwrap_or_default();
    if let Ok(web) = state.web_notifications.lock() {
        combined.extend(web.iter().cloned());
    }
    combined.sort_by(|a, b| {
        b.arrival_unix_sec
            .cmp(&a.arrival_unix_sec)
            .then_with(|| b.id.cmp(&a.id))
    });
    combined.truncate(36);
    Ok(combined)
}

#[tauri::command]
fn dismiss_message_banner(app: AppHandle, state: tauri::State<'_, AppState>) {
    hide_message_banner(&app, &state);
}

#[tauri::command]
async fn open_messages_from_banner(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    is_message: Option<bool>,
) -> Result<(), String> {
    hide_message_banner(&app, &state);
    if is_message.unwrap_or(true) {
        open_or_toggle_messages_window(&app, false)
    } else {
        toggle_window_by_label(&app, "notification-center");
        Ok(())
    }
}

#[tauri::command]
fn preview_message_banner(app: AppHandle, state: tauri::State<'_, AppState>) {
    show_incoming_message_banner(
        &app,
        &state,
        IncomingMessageBannerPayload {
            sender: "Snuffy".into(),
            platform: "Google Messages".into(),
            format_label: "1 Image".into(),
            accent: "#0a84ff".into(),
            is_message: true,
        },
    );
}

#[tauri::command]
async fn exit_app_window(
    app: AppHandle,
    hwnd: isize,
    process_name: Option<String>,
) -> bool {
    // Handle mymacOS internal windows gracefully if targeted from top Menu Bar
    if let Some(ref pn) = process_name {
        if pn.to_lowercase().contains("mymacos") {
            for label in ["messages", "settings"] {
                if let Some(win) = app.get_window(label) {
                    #[cfg(target_os = "windows")]
                    if let Ok(h) = win.hwnd() {
                        if (h.0 as isize) == hwnd {
                            let _ = win.hide();
                            return true;
                        }
                    }
                }
            }
        }
    }
    tauri::async_runtime::spawn_blocking(move || {
        win_shell::exit_app_by_hwnd_or_process(hwnd, process_name.as_deref())
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
async fn force_stop_app(hwnd: isize, process_name: Option<String>) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        win_shell::force_stop_by_hwnd_or_process(hwnd, process_name.as_deref())
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
fn get_active_app_target(state: tauri::State<'_, AppState>) -> Option<ActiveAppTarget> {
    if let Some(live) = win_shell::get_foreground_app_target() {
        if let Ok(mut guard) = state.last_active_app.lock() {
            *guard = Some(live.clone());
        }
        return Some(live);
    }
    state.last_active_app.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
fn open_active_app_menu(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    x: Option<f64>,
) {
    let target = win_shell::get_foreground_app_target()
        .map(|live| {
            if let Ok(mut guard) = state.last_active_app.lock() {
                *guard = Some(live.clone());
            }
            live
        })
        .or_else(|| state.last_active_app.lock().ok().and_then(|g| g.clone()));

    let Some(menu_win) = app.get_webview_window("app-menu") else {
        return;
    };

    let monitor = menu_win
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| menu_win.current_monitor().ok().flatten());
    let (mon_x, mon_y, logical_w) = match monitor {
        Some(m) => {
            let s = m.scale_factor();
            (
                m.position().x as f64 / s,
                m.position().y as f64 / s,
                m.size().width as f64 / s,
            )
        }
        None => (0.0, 0.0, 1920.0),
    };

    let menu_w = 236.0;
    let menu_h = 152.0;
    let click_x = x.unwrap_or(96.0);
    let pos_x = (mon_x + click_x).clamp(mon_x + 6.0, mon_x + (logical_w - menu_w - 6.0).max(6.0));
    let pos_y = mon_y + 34.0;

    let _ = menu_win.set_size(LogicalSize::new(menu_w, menu_h));
    let _ = menu_win.set_position(LogicalPosition::new(pos_x, pos_y));
    let _ = menu_win.emit("active-app-menu-target", &target);
    let _ = menu_win.show();
    let _ = menu_win.set_focus();
}

#[derive(Debug, Clone, Serialize)]
struct MenuBarDropdownPayload {
    menu: String,
    app_name: String,
    hwnd: isize,
}

#[tauri::command]
fn open_menubar_dropdown(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    menu: String,
    x: Option<f64>,
) {
    let target = win_shell::get_foreground_app_target()
        .map(|live| {
            if let Ok(mut guard) = state.last_active_app.lock() {
                *guard = Some(live.clone());
            }
            live
        })
        .or_else(|| state.last_active_app.lock().ok().and_then(|g| g.clone()));

    let Some(drop_win) = app.get_webview_window("menubar-dropdown") else {
        return;
    };

    let monitor = drop_win
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| drop_win.current_monitor().ok().flatten());
    let (mon_x, mon_y, logical_w) = match monitor {
        Some(m) => {
            let s = m.scale_factor();
            (
                m.position().x as f64 / s,
                m.position().y as f64 / s,
                m.size().width as f64 / s,
            )
        }
        None => (0.0, 0.0, 1920.0),
    };

    let menu_w = 248.0;
    let menu_h = match menu.as_str() {
        "File" => 282.0,
        "Edit" => 282.0,
        "View" => 228.0,
        "Go" => 282.0,
        "Window" => 296.0,
        "Help" => 196.0,
        _ => 260.0,
    };
    let click_x = x.unwrap_or(180.0);
    let pos_x = (mon_x + click_x).clamp(mon_x + 6.0, mon_x + (logical_w - menu_w - 6.0).max(6.0));
    let pos_y = mon_y + 34.0;

    let payload = MenuBarDropdownPayload {
        menu,
        app_name: target
            .as_ref()
            .map(|t| t.app_name.clone())
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "Active App".into()),
        hwnd: target.as_ref().map(|t| t.hwnd).unwrap_or(0),
    };

    let _ = drop_win.set_size(LogicalSize::new(menu_w, menu_h));
    let _ = drop_win.set_position(LogicalPosition::new(pos_x, pos_y));
    let _ = drop_win.emit("menubar-dropdown-open", &payload);
    let _ = drop_win.show();
    let _ = drop_win.set_focus();
}

#[tauri::command]
fn run_app_menu_command(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    command: String,
    hwnd: Option<isize>,
) {
    if let Some(drop_win) = app.get_webview_window("menubar-dropdown") {
        let _ = drop_win.hide();
    }
    let target_hwnd = hwnd.filter(|h| *h != 0).unwrap_or_else(|| {
        state
            .last_active_app
            .lock()
            .ok()
            .and_then(|g| g.as_ref().map(|t| t.hwnd))
            .unwrap_or(0)
    });
    if command == "minimize" && target_hwnd != 0 {
        minimize_hwnd_with_genie(&app, &state, target_hwnd);
        return;
    }
    win_shell::send_app_menu_command(target_hwnd, &command);
}

#[tauri::command]
fn get_display_count(app: AppHandle) -> usize {
    app.get_webview_window("menubar")
        .and_then(|w| w.available_monitors().ok())
        .map(|m| m.len().max(1))
        .unwrap_or(1)
}

#[tauri::command]
async fn check_for_updates() -> UpdateCheckResult {
    tauri::async_runtime::spawn_blocking(win_shell::check_for_updates)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn download_and_run_update(url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || win_shell::download_and_run_update(&url))
        .await
        .unwrap_or_else(|_| Err("Updater task failed.".into()))
}

#[tauri::command]
fn open_shell_menu(app: AppHandle) {
    let Some(menu_win) = app.get_webview_window("shell-menu") else {
        return;
    };
    if menu_win.is_visible().unwrap_or(false) {
        let _ = menu_win.hide();
        return;
    }

    let monitor = menu_win
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| menu_win.current_monitor().ok().flatten());
    let (mon_x, mon_y) = match monitor {
        Some(m) => {
            let s = m.scale_factor();
            (m.position().x as f64 / s, m.position().y as f64 / s)
        }
        None => (0.0, 0.0),
    };

    let _ = menu_win.set_size(LogicalSize::new(268.0, 384.0));
    let _ = menu_win.set_position(LogicalPosition::new(mon_x + 8.0, mon_y + 34.0));
    let _ = menu_win.show();
    let _ = menu_win.set_focus();
}

#[tauri::command]
fn open_wifi_menu(app: AppHandle, x: Option<f64>) {
    let Some(wifi_win) = app.get_webview_window("wifi-menu") else {
        return;
    };
    if wifi_win.is_visible().unwrap_or(false) {
        let _ = wifi_win.hide();
        return;
    }

    for other in ["shell-menu", "app-menu", "control-center", "notification-center"] {
        if let Some(w) = app.get_webview_window(other) {
            let _ = w.hide();
        }
    }

    let monitor = wifi_win
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| wifi_win.current_monitor().ok().flatten());
    let (mon_x, mon_y, logical_w) = match monitor {
        Some(m) => {
            let s = m.scale_factor();
            (
                m.position().x as f64 / s,
                m.position().y as f64 / s,
                m.size().width as f64 / s,
            )
        }
        None => (0.0, 0.0, 1920.0),
    };

    let menu_w = 340.0;
    let menu_h = 478.0;
    let desired_x = match x {
        Some(anchor_right) => mon_x + anchor_right - menu_w + 18.0,
        None => mon_x + logical_w - menu_w - 8.0,
    };
    let pos_x = desired_x.clamp(mon_x + 8.0, mon_x + (logical_w - menu_w - 8.0).max(8.0));
    let pos_y = mon_y + 36.0;

    let _ = wifi_win.set_size(LogicalSize::new(menu_w, menu_h));
    let _ = wifi_win.set_position(LogicalPosition::new(pos_x, pos_y));
    let _ = wifi_win.emit("wifi-menu-open", ());
    let _ = wifi_win.show();
    let _ = wifi_win.set_focus();
}

#[tauri::command]
async fn wifi_scan_networks() -> WifiStatus {
    tauri::async_runtime::spawn_blocking(win_shell::scan_wifi_status)
        .await
        .unwrap_or(WifiStatus {
            interface_name: "Wi-Fi".into(),
            connected: false,
            current_ssid: String::new(),
            signal_percent: 0,
            band: String::new(),
            auto_connect: false,
            networks: Vec::new(),
        })
}

#[tauri::command]
async fn wifi_connect_network(
    ssid: String,
    password: Option<String>,
    auth: Option<String>,
    auto_connect: bool,
) -> WifiActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_shell::wifi_connect(
            &ssid,
            password.as_deref(),
            auth.as_deref(),
            auto_connect,
        )
    })
    .await
    .unwrap_or(WifiActionResult {
        ok: false,
        message: "Wi-Fi connection request was interrupted.".into(),
    })
}

#[tauri::command]
async fn wifi_disconnect_network() -> WifiActionResult {
    tauri::async_runtime::spawn_blocking(win_shell::wifi_disconnect)
        .await
        .unwrap_or(WifiActionResult {
            ok: false,
            message: "Wi-Fi disconnect request was interrupted.".into(),
        })
}

#[tauri::command]
async fn wifi_forget_network(ssid: String) -> WifiActionResult {
    tauri::async_runtime::spawn_blocking(move || win_shell::wifi_forget_profile(&ssid))
        .await
        .unwrap_or(WifiActionResult {
            ok: false,
            message: "Could not remove saved Wi-Fi profile.".into(),
        })
}

#[tauri::command]
async fn wifi_set_auto_connect(ssid: String, auto_connect: bool) -> WifiActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_shell::wifi_set_auto_connect(&ssid, auto_connect)
    })
    .await
    .unwrap_or(WifiActionResult {
        ok: false,
        message: "Could not update auto-connect preference.".into(),
    })
}

#[tauri::command]
fn set_low_battery_mode(
    enabled: bool,
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> bool {
    {
        let mut cfg = state.config.lock().unwrap();
        cfg.low_battery_mode = enabled;
        save_persisted_config(&cfg);
    }
    win_shell::set_low_battery_mode_windows(enabled);
    let _ = app.emit("low-battery-mode", enabled);
    enabled
}

#[tauri::command]
fn set_dock_menu_open(app: AppHandle, state: tauri::State<'_, AppState>, open: bool) {
    state.dock_menu_open.store(open, Ordering::SeqCst);
    if open {
        state.dock_peeking.store(true, Ordering::SeqCst);
        state
            .dock_peek_until_ms
            .store(now_epoch_ms().saturating_add(1500), Ordering::SeqCst);
        position_dock_window(&app, true);
    } else {
        position_dock_window(&app, !state.dock_minimized.load(Ordering::SeqCst));
    }
}

#[tauri::command]
fn run_system_action(action: String) {
    win_shell::execute_system_action(&action);
}

fn hide_all_shell_windows(app: &AppHandle) {
    for (_, win) in app.windows() {
        let _ = win.hide();
    }
}

#[tauri::command]
fn quit_shell(app: AppHandle, state: tauri::State<'_, AppState>) {
    hide_all_shell_windows(&app);
    restore_windows_shell_defaults(&state);
    app.exit(0);
}

#[tauri::command]
fn force_stop_shell(app: AppHandle, state: tauri::State<'_, AppState>) {
    hide_all_shell_windows(&app);
    restore_windows_shell_defaults(&state);
    std::process::exit(0);
}

pub fn run() {
    let mut sys = System::new_all();
    sys.refresh_all();

    let initial_cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().to_string())
        .unwrap_or_default();
    let initial_os_ver = System::long_os_version().unwrap_or_else(|| "Windows".into());
    let initial_hw = win_shell::seed_hardware_profile(&initial_cpu_brand, &initial_os_ver);

    let initial_cfg = load_persisted_config();

    let state = AppState {
        config: Mutex::new(initial_cfg),
        sys: Mutex::new(sys),
        hardware: Mutex::new(initial_hw),
        menubar_hwnd: Mutex::new(0),
        menubar_width: Mutex::new(1920),
        appbar_active: AtomicBool::new(false),
        dock_minimized: AtomicBool::new(false),
        dock_peeking: AtomicBool::new(false),
        dock_menu_open: AtomicBool::new(false),
        uac_active: AtomicBool::new(false),
        fullscreen_active: AtomicBool::new(false),
        splash_active: AtomicBool::new(true),
        dock_peek_until_ms: AtomicU64::new(0),
        dock_anim_seq: AtomicU64::new(0),
        banner_seq: AtomicU64::new(0),
        genie_seq: AtomicU64::new(0),
        genie_snapshots: Mutex::new(HashMap::new()),
        messages_mini_mode: AtomicBool::new(false),
        messages_saved_bounds: Mutex::new(None),
        last_active_app: Mutex::new(None),
        last_dock_monitor_key: Mutex::new((0, 0)),
        secondary_menubar_labels: Mutex::new(Vec::new()),
        web_notifications: Mutex::new(Vec::new()),
        web_notif_seq: AtomicU64::new(1),
        web_msg_burst: Mutex::new(Vec::new()),
        web_msg_last_ms: AtomicU64::new(0),
        volume_percent: Mutex::new(win_shell::get_master_volume_native().unwrap_or(68)),
        brightness_percent: Mutex::new(84),
        active_msg_embed: Mutex::new(None),
        msg_embed_labels: Mutex::new(Vec::new()),
    };

    let app = tauri::Builder::default()
        .manage(state)
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            let app_state = app.state::<AppState>();

            let (hide_tb, is_dark) = {
                let cfg = app_state.config.lock().unwrap();
                (cfg.taskbar_hidden, cfg.glass_theme != "light")
            };

            #[cfg(not(target_os = "windows"))]
            {
                let _ = (hide_tb, is_dark);
                // ChromeOS (Crostini / Wayland / Sommelier) & Linux optimal mode:
                // Hide Windows-only split overlay windows and present one unified, GPU-accelerated
                // Liquid Glass workspace window tailored for 15-inch Chromebook / ChromeOS displays.
                app_state.splash_active.store(false, Ordering::SeqCst);
                for lbl in [
                    "menubar",
                    "dock",
                    "dock-pill",
                    "message-banner",
                    "shell-menu",
                    "app-menu",
                    "menubar-dropdown",
                    "wifi-menu",
                    "app-fan",
                    "control-center",
                    "notification-center",
                    "spotlight",
                    "genie-fx",
                    "widgets",
                    "splash",
                ] {
                    if let Some(w) = handle.get_webview_window(lbl) {
                        let _ = w.hide();
                    }
                }

                let workspace_win = WebviewWindowBuilder::new(
                    app,
                    "chromeos-workspace",
                    WebviewUrl::App("index.html?view=workspace".into()),
                )
                .title("mymacOS — Liquid Glass Desktop")
                .inner_size(1440.0, 900.0)
                .min_inner_size(960.0, 600.0)
                .decorations(true)
                .resizable(true)
                .maximized(true)
                .visible(true)
                .build();

                if let Ok(win) = workspace_win {
                    let close_handle = handle.clone();
                    win.on_window_event(move |event| {
                        if let WindowEvent::CloseRequested { .. } = event {
                            close_handle.exit(0);
                        }
                    });
                    let _ = win.set_focus();
                }
            }

            #[cfg(target_os = "windows")]
            {
            // Hide Windows taskbar FIRST so a top-docked taskbar never pushes the Menu Bar down
            if hide_tb {
                win_shell::set_taskbar_hidden(true);
            }

            position_shell_windows(&handle, &app_state);
            if hide_tb {
                win_shell::enforce_taskbar_hidden();
            }
            apply_glass_backdrops(&handle, is_dark);

            // Re-lock Menu Bar & Widgets after Explorer finishes releasing top taskbar work area
            let settle_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(280));
                let h2 = settle_handle.clone();
                let _ = settle_handle.run_on_main_thread(move || {
                    let st = h2.state::<AppState>();
                    position_shell_windows(&h2, &st);
                    if st.config.lock().map(|c| c.taskbar_hidden).unwrap_or(true) {
                        win_shell::set_taskbar_hidden(true);
                    }
                });
            });

            // Silently pre-warm Messages WebView completely hidden in the background so live
            // Google Messages / WhatsApp / Discord alerts arrive immediately without ever popping up on startup
            let prewarm_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(3800));
                let h_pw = prewarm_handle.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = ensure_messages_window(&h_pw, false, true);
                });
            });

            // Failsafe auto-dismiss for startup splash so it can never remain stuck on screen
            let splash_guard_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(10));
                let st = splash_guard_handle.state::<AppState>();
                if st.splash_active.swap(false, Ordering::SeqCst) {
                    let h2 = splash_guard_handle.clone();
                    let _ = splash_guard_handle.run_on_main_thread(move || {
                        position_splash_window(&h2, false);
                        if let Some(splash) = h2.get_webview_window("splash") {
                            let _ = splash.hide();
                        }
                    });
                }
            });
            }

            // Detect real host hardware (manufacturer, Chromebook/Google Book/Surface/OEM model, CPU, primary GPU, OS) on startup
            let hw_handle = handle.clone();
            let (hw_fallback_cpu, hw_fallback_os) = app_state
                .hardware
                .lock()
                .map(|h| (h.cpu_brand.clone(), h.os_version.clone()))
                .unwrap_or_else(|_| (String::new(), "Linux".into()));
            std::thread::spawn(move || {
                let detected =
                    win_shell::detect_hardware_profile(&hw_fallback_cpu, &hw_fallback_os);
                let st = hw_handle.state::<AppState>();
                if let Ok(mut guard) = st.hardware.lock() {
                    *guard = detected;
                };
            });

            // Pre-warm installed desktop + Store apps cache so Application Search & App Fan open instantaneously
            std::thread::spawn(|| {
                let _ = win_shell::scan_start_menu_apps();
            });

            // Pre-warm real battery health, capacity, cycle count, and rated runtime report in the background
            std::thread::spawn(|| {
                win_shell::prewarm_battery_telemetry();
            });

            #[cfg(target_os = "windows")]
            {
            // Background shell watcher:
            // 1. Detects Windows User Account Control (UAC) prompts (e.g., installer downloads) and
            //    immediately restores the native Windows taskbar + yields all topmost overlays.
            // 2. Detects fullscreen games & fullscreen videos and automatically hides the Menu Bar,
            //    Dock, and banners until fullscreen exits.
            // 3. Auto-minimizes bottom Dock whenever an app is open, moves Dock/Pill across displays
            //    when Multi-Monitor Dock Follow is enabled, and tracks the active foreground app.
            let dock_watch_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(450));
                let mut outside_ticks: u8 = 0;
                let mut mon_sync_ticks: u8 = 0;
                let mut tracked_windows: HashMap<isize, WindowTrackSnapshot> = HashMap::new();
                loop {
                    let st = dock_watch_handle.state::<AppState>();

                    let uac_now = win_shell::is_uac_prompt_active();
                    let was_uac = st.uac_active.swap(uac_now, Ordering::SeqCst);
                    if uac_now {
                        if !was_uac {
                            // Immediately unhide native Windows taskbar so flashing UAC shield is visible
                            win_shell::set_taskbar_hidden(false);
                            let h_uac = dock_watch_handle.clone();
                            let _ = dock_watch_handle.run_on_main_thread(move || {
                                for lbl in [
                                    "dock",
                                    "dock-pill",
                                    "message-banner",
                                    "shell-menu",
                                    "app-menu",
                                    "menubar-dropdown",
                                    "wifi-menu",
                                    "app-fan",
                                    "control-center",
                                    "notification-center",
                                    "spotlight",
                                    "genie-fx",
                                    "splash",
                                ] {
                                    if let Some(w) = h_uac.get_webview_window(lbl) {
                                        let _ = w.hide();
                                    }
                                }
                                let st_uac = h_uac.state::<AppState>();
                                if let Ok(sec) = st_uac.secondary_menubar_labels.lock() {
                                    for lbl in sec.iter() {
                                        if let Some(w) = h_uac.get_webview_window(lbl) {
                                            let _ = w.hide();
                                        }
                                    }
                                }
                                #[cfg(target_os = "windows")]
                                if let Some(mb) = h_uac.get_webview_window("menubar") {
                                    if let Ok(hwnd) = mb.hwnd() {
                                        win_shell::set_window_topmost(hwnd.0 as isize, false);
                                    }
                                }
                            });
                        }
                        std::thread::sleep(std::time::Duration::from_millis(180));
                        continue;
                    } else if was_uac {
                        // UAC prompt closed — wait briefly for desktop switch, then resume mymacOS cleanly
                        std::thread::sleep(std::time::Duration::from_millis(240));
                        let hide_tb = st.config.lock().map(|c| c.taskbar_hidden).unwrap_or(true);
                        if hide_tb {
                            win_shell::set_taskbar_hidden(true);
                        }
                        let h_resume = dock_watch_handle.clone();
                        let _ = dock_watch_handle.run_on_main_thread(move || {
                            #[cfg(target_os = "windows")]
                            if let Some(mb) = h_resume.get_webview_window("menubar") {
                                if let Ok(hwnd) = mb.hwnd() {
                                    win_shell::set_window_topmost(hwnd.0 as isize, true);
                                }
                            }
                            let st_inner = h_resume.state::<AppState>();
                            sync_secondary_menubars(&h_resume, &st_inner);
                            let minimized = st_inner.dock_minimized.load(Ordering::SeqCst);
                            position_dock_window(&h_resume, !minimized);
                            position_dock_pill_window(&h_resume, minimized);
                        });
                    }

                    if st.config.lock().map(|c| c.taskbar_hidden).unwrap_or(true) {
                        win_shell::enforce_taskbar_hidden();
                    }

                    // Fullscreen Game / Fullscreen Video Auto-Hide
                    let fs_enabled = st
                        .config
                        .lock()
                        .map(|c| c.fullscreen_auto_hide)
                        .unwrap_or(true);
                    let fs_now = fs_enabled
                        && !st.splash_active.load(Ordering::SeqCst)
                        && win_shell::is_fullscreen_app_active();
                    let was_fs = st.fullscreen_active.swap(fs_now, Ordering::SeqCst);
                    if fs_now {
                        if !was_fs {
                            let h_fs = dock_watch_handle.clone();
                            let _ = dock_watch_handle.run_on_main_thread(move || {
                                for lbl in [
                                    "dock",
                                    "dock-pill",
                                    "message-banner",
                                    "shell-menu",
                                    "app-menu",
                                    "menubar-dropdown",
                                    "wifi-menu",
                                    "app-fan",
                                    "control-center",
                                    "notification-center",
                                    "spotlight",
                                    "genie-fx",
                                ] {
                                    if let Some(w) = h_fs.get_webview_window(lbl) {
                                        let _ = w.hide();
                                    }
                                }
                                let st_fs = h_fs.state::<AppState>();
                                if let Ok(sec) = st_fs.secondary_menubar_labels.lock() {
                                    for lbl in sec.iter() {
                                        if let Some(w) = h_fs.get_webview_window(lbl) {
                                            let _ = w.hide();
                                        }
                                    }
                                }
                                if let Some(mb) = h_fs.get_webview_window("menubar") {
                                    #[cfg(target_os = "windows")]
                                    if let Ok(hwnd) = mb.hwnd() {
                                        win_shell::set_window_topmost(hwnd.0 as isize, false);
                                        win_shell::set_window_visible_no_activate(
                                            hwnd.0 as isize,
                                            false,
                                        );
                                    }
                                    #[cfg(not(target_os = "windows"))]
                                    let _ = mb.hide();
                                }
                            });
                        }
                        std::thread::sleep(std::time::Duration::from_millis(220));
                        continue;
                    } else if was_fs {
                        let h_fs_exit = dock_watch_handle.clone();
                        let _ = dock_watch_handle.run_on_main_thread(move || {
                            if let Some(mb) = h_fs_exit.get_webview_window("menubar") {
                                #[cfg(target_os = "windows")]
                                if let Ok(hwnd) = mb.hwnd() {
                                    win_shell::set_window_visible_no_activate(
                                        hwnd.0 as isize,
                                        true,
                                    );
                                    win_shell::set_window_topmost(hwnd.0 as isize, true);
                                }
                                #[cfg(not(target_os = "windows"))]
                                let _ = mb.show();
                            }
                            let st_inner = h_fs_exit.state::<AppState>();
                            sync_secondary_menubars(&h_fs_exit, &st_inner);
                            let minimized = st_inner.dock_minimized.load(Ordering::SeqCst);
                            position_dock_window(&h_fs_exit, !minimized);
                            position_dock_pill_window(&h_fs_exit, minimized);
                        });
                    }

                    if let Some(fg_app) = win_shell::get_foreground_app_target() {
                        if let Ok(mut guard) = st.last_active_app.lock() {
                            *guard = Some(fg_app);
                        }
                    }

                    // macOS Genie Minimize / Restore Automatic Transition Tracker
                    let genie_enabled = st
                        .config
                        .lock()
                        .map(|c| c.genie_animations)
                        .unwrap_or(true);
                    if genie_enabled && !st.splash_active.load(Ordering::SeqCst) {
                        let current_snaps = win_shell::snapshot_trackable_windows();
                        let now_ms = now_epoch_ms();
                        let mut next_map: HashMap<isize, WindowTrackSnapshot> =
                            HashMap::with_capacity(current_snaps.len());

                        for snap in current_snaps {
                            let hwnd = snap.hwnd;
                            if let Some(prev) = tracked_windows.get(&hwnd) {
                                let suppressed = st
                                    .genie_snapshots
                                    .lock()
                                    .ok()
                                    .and_then(|m| m.get(&hwnd).map(|c| c.suppressed_until_ms))
                                    .unwrap_or(0)
                                    > now_ms;

                                if !prev.is_minimized && snap.is_minimized && !suppressed {
                                    let rect = if prev.width >= 80 && prev.height >= 60 {
                                        (prev.left, prev.top, prev.width, prev.height)
                                    } else {
                                        let (mx, my, pw, ph, _) =
                                            resolve_dock_monitor(&dock_watch_handle);
                                        (mx + pw / 6, my + ph / 8, (pw * 2) / 3, (ph * 3) / 4)
                                    };
                                    let (_, _, _, icon) = win_shell::get_window_basic_meta(hwnd);
                                    if let Ok(mut cache) = st.genie_snapshots.lock() {
                                        cache.insert(
                                            hwnd,
                                            CachedWindowGenie {
                                                left: rect.0,
                                                top: rect.1,
                                                width: rect.2,
                                                height: rect.3,
                                                title: prev.title.clone(),
                                                process_name: prev.process_name.clone(),
                                                icon_data_url: icon.clone(),
                                                thumbnail_data_url: None,
                                                suppressed_until_ms: now_ms.saturating_add(500),
                                            },
                                        );
                                    }
                                    trigger_genie_fx(
                                        &dock_watch_handle,
                                        &st,
                                        "minimize",
                                        rect,
                                        prev.title.clone(),
                                        icon,
                                        None,
                                    );
                                } else if prev.is_minimized && !snap.is_minimized && !suppressed {
                                    let rect = if snap.width >= 80 && snap.height >= 60 {
                                        (snap.left, snap.top, snap.width, snap.height)
                                    } else {
                                        let (mx, my, pw, ph, _) =
                                            resolve_dock_monitor(&dock_watch_handle);
                                        (mx + pw / 6, my + ph / 8, (pw * 2) / 3, (ph * 3) / 4)
                                    };
                                    let cached_thumb = st
                                        .genie_snapshots
                                        .lock()
                                        .ok()
                                        .and_then(|m| {
                                            m.get(&hwnd).and_then(|c| c.thumbnail_data_url.clone())
                                        });
                                    let (_, _, _, icon) = win_shell::get_window_basic_meta(hwnd);
                                    trigger_genie_fx(
                                        &dock_watch_handle,
                                        &st,
                                        "restore",
                                        rect,
                                        snap.title.clone(),
                                        icon,
                                        cached_thumb,
                                    );
                                }
                            }
                            next_map.insert(hwnd, snap);
                        }
                        tracked_windows = next_map;
                    }

                    // Multi-Monitor Dock Follow: move Dock/Pill cleanly when cursor crosses monitors
                    mon_sync_ticks = mon_sync_ticks.wrapping_add(1);
                    if mon_sync_ticks % 3 == 0 {
                        let follow = st
                            .config
                            .lock()
                            .map(|c| c.dock_follow_cursor_monitor)
                            .unwrap_or(true);
                        if follow && !st.splash_active.load(Ordering::SeqCst) {
                            let (mx, my, _, _, _) = resolve_dock_monitor(&dock_watch_handle);
                            let prev_key = st
                                .last_dock_monitor_key
                                .lock()
                                .map(|g| *g)
                                .unwrap_or((0, 0));
                            if (mx, my) != prev_key {
                                let h_mon = dock_watch_handle.clone();
                                let _ = dock_watch_handle.run_on_main_thread(move || {
                                    let st_m = h_mon.state::<AppState>();
                                    let minimized = st_m.dock_minimized.load(Ordering::SeqCst);
                                    position_dock_window(&h_mon, !minimized);
                                    position_dock_pill_window(&h_mon, minimized);
                                    position_app_fan_window(&h_mon);
                                });
                            }
                        }
                    }
                    // Periodically reconcile secondary monitor hot-plug/unplug (~every 4 seconds)
                    if mon_sync_ticks % 25 == 0 {
                        let h_sec = dock_watch_handle.clone();
                        let _ = dock_watch_handle.run_on_main_thread(move || {
                            let st_s = h_sec.state::<AppState>();
                            sync_secondary_menubars(&h_sec, &st_s);
                        });
                    }

                    if st.dock_peeking.load(Ordering::SeqCst)
                        && !st.dock_menu_open.load(Ordering::SeqCst)
                    {
                        let grace_until = st.dock_peek_until_ms.load(Ordering::SeqCst);
                        if now_epoch_ms() > grace_until {
                            #[cfg(target_os = "windows")]
                            let cursor_near = dock_watch_handle
                                .get_webview_window("dock")
                                .and_then(|d| d.hwnd().ok())
                                .map(|h| win_shell::is_cursor_near_window(h.0 as isize, 24, 18, 24))
                                .unwrap_or(false);
                            #[cfg(not(target_os = "windows"))]
                            let cursor_near = true;

                            if cursor_near {
                                outside_ticks = 0;
                            } else {
                                outside_ticks = outside_ticks.saturating_add(1);
                                if outside_ticks >= 2 {
                                    outside_ticks = 0;
                                    st.dock_peeking.store(false, Ordering::SeqCst);
                                }
                            }
                        } else {
                            outside_ticks = 0;
                        }
                    } else {
                        outside_ticks = 0;
                    }

                    if st.splash_active.load(Ordering::SeqCst) {
                        std::thread::sleep(std::time::Duration::from_millis(160));
                        continue;
                    }

                    let should_min = evaluate_should_minimize_dock(&dock_watch_handle, &st);
                    apply_dock_minimized_state(&dock_watch_handle, &st, should_min);
                    std::thread::sleep(std::time::Duration::from_millis(160));
                }
            });

            // Real-time top-middle notification watcher:
            // - Messages: privacy-safe "Sender — Platform — Format" (never shows message text)
            // - General Windows 11 notifications: "App — Summary"
            let msg_watch_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(900));
                let initial = win_shell::list_windows_notifications();
                let mut last_seen_id: i64 = initial.iter().map(|n| n.id).max().unwrap_or(0);
                let mut recent_burst: Vec<WindowsNotification> = Vec::new();
                let mut last_burst_ms: u64 = 0;

                loop {
                    std::thread::sleep(std::time::Duration::from_millis(1800));
                    let list = win_shell::list_windows_notifications();
                    let max_id = list.iter().map(|n| n.id).max().unwrap_or(last_seen_id);
                    let mut fresh: Vec<WindowsNotification> = list
                        .into_iter()
                        .filter(|n| n.id > last_seen_id)
                        .collect();
                    if max_id > last_seen_id {
                        last_seen_id = max_id;
                    }

                    if fresh.is_empty() {
                        continue;
                    }

                    fresh.sort_by_key(|n| n.id);
                    let latest = fresh.last().unwrap().clone();
                    let now_ms = now_epoch_ms();

                    let payload = if latest.is_message {
                        let fresh_msgs: Vec<WindowsNotification> =
                            fresh.into_iter().filter(|n| n.is_message).collect();
                        if now_ms.saturating_sub(last_burst_ms) <= 15_000
                            && recent_burst
                                .first()
                                .map(|b| b.sender == latest.sender && b.app == latest.app)
                                .unwrap_or(false)
                        {
                            for m in fresh_msgs {
                                if m.sender == latest.sender && m.app == latest.app {
                                    recent_burst.push(m);
                                }
                            }
                        } else {
                            recent_burst = fresh_msgs
                                .into_iter()
                                .filter(|m| m.sender == latest.sender && m.app == latest.app)
                                .collect();
                        }
                        last_burst_ms = now_ms;

                        let refs: Vec<&WindowsNotification> = recent_burst.iter().collect();
                        let format_label = summarize_message_batch(&refs);
                        IncomingMessageBannerPayload {
                            sender: latest.sender,
                            platform: latest.app,
                            format_label,
                            accent: latest.accent,
                            is_message: true,
                        }
                    } else {
                        recent_burst.clear();
                        let title_clean = latest.title.trim();
                        let body_clean = latest.body.trim();
                        let same_as_app =
                            title_clean.eq_ignore_ascii_case(latest.app.trim());
                        let summary = if !same_as_app && !title_clean.is_empty() && !body_clean.is_empty() {
                            format!("{title_clean} · {body_clean}")
                        } else if !body_clean.is_empty() {
                            body_clean.to_string()
                        } else if !same_as_app && !title_clean.is_empty() {
                            title_clean.to_string()
                        } else {
                            "New notification".to_string()
                        };
                        IncomingMessageBannerPayload {
                            sender: latest.app.clone(),
                            platform: latest.app,
                            format_label: summary,
                            accent: latest.accent,
                            is_message: false,
                        }
                    };
                    let st = msg_watch_handle.state::<AppState>();
                    show_incoming_message_banner(&msg_watch_handle, &st, payload);
                }
            });
            }

            // Auto-hide Shell Menu, Active App Menu, Menu Bar Dropdown, Wi-Fi Menu, Applications Fan, Control Center, Notification Center & Spotlight when they lose focus
            for label in [
                "shell-menu",
                "app-menu",
                "menubar-dropdown",
                "wifi-menu",
                "app-fan",
                "control-center",
                "notification-center",
                "spotlight",
            ] {
                if let Some(win) = app.get_webview_window(label) {
                    let win_clone = win.clone();
                    let app_clone = handle.clone();
                    let is_fan = label == "app-fan";
                    win.on_window_event(move |event| {
                        if let tauri::WindowEvent::Focused(false) = event {
                            let _ = win_clone.hide();
                            if is_fan {
                                if let Some(dock) = app_clone.get_webview_window("dock") {
                                    let _ = dock.emit("app-fan-state", false);
                                }
                            }
                        }
                    });
                }
            }

            // Global Hotkeys:
            // - Alt+Space: Spotlight
            // - Alt+M: Messages
            // - Ctrl+Alt+Shift+R: Restore Windows Taskbar (keep mymacOS running)
            // - Ctrl+Alt+Shift+Q: Force Stop mymacOS & Return to Windows 11 UI immediately
            let spotlight_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            let messages_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::KeyM);
            let restore_shortcut = Shortcut::new(
                Some(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT),
                Code::KeyR,
            );
            let force_quit_shortcut = Shortcut::new(
                Some(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT),
                Code::KeyQ,
            );

            let _ = app.global_shortcut().on_shortcuts(
                [
                    spotlight_shortcut,
                    messages_shortcut,
                    restore_shortcut,
                    force_quit_shortcut,
                ],
                move |app_handle, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if shortcut == &spotlight_shortcut {
                        toggle_window_by_label(app_handle, "spotlight");
                    } else if shortcut == &messages_shortcut {
                        toggle_window_by_label(app_handle, "messages");
                    } else if shortcut == &restore_shortcut {
                        let st = app_handle.state::<AppState>();
                        restore_windows_shell_defaults(&st);
                    } else if shortcut == &force_quit_shortcut {
                        hide_all_shell_windows(app_handle);
                        let st = app_handle.state::<AppState>();
                        restore_windows_shell_defaults(&st);
                        std::process::exit(0);
                    }
                },
            );

            // Native Windows System Tray Menu with Exit & Force Stop Failsafes
            let open_messages =
                MenuItem::with_id(app, "messages", "Open Messages", true, None::<&str>)?;
            let open_spotlight =
                MenuItem::with_id(app, "spotlight", "Application Search (Alt+Space)", true, None::<&str>)?;
            let open_settings =
                MenuItem::with_id(app, "settings", "mymacOS System Settings", true, None::<&str>)?;
            let restore_tb = MenuItem::with_id(
                app,
                "restore_taskbar",
                "Restore Windows Taskbar (Failsafe)",
                true,
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(
                app,
                "quit",
                "Exit mymacOS & Return to Windows UI",
                true,
                None::<&str>,
            )?;
            let force_stop_item = MenuItem::with_id(
                app,
                "force_stop",
                "Force Stop mymacOS (Instant Restore)",
                true,
                None::<&str>,
            )?;

            let tray_menu = Menu::with_items(
                app,
                &[
                    &open_messages,
                    &open_spotlight,
                    &open_settings,
                    &restore_tb,
                    &quit_item,
                    &force_stop_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("mymacOS — Liquid Glass Shell")
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "messages" => toggle_window_by_label(app_handle, "messages"),
                    "spotlight" => toggle_window_by_label(app_handle, "spotlight"),
                    "settings" => toggle_window_by_label(app_handle, "settings"),
                    "restore_taskbar" => {
                        let st = app_handle.state::<AppState>();
                        restore_windows_shell_defaults(&st);
                    }
                    "quit" => {
                        hide_all_shell_windows(app_handle);
                        let st = app_handle.state::<AppState>();
                        restore_windows_shell_defaults(&st);
                        app_handle.exit(0);
                    }
                    "force_stop" => {
                        hide_all_shell_windows(app_handle);
                        let st = app_handle.state::<AppState>();
                        restore_windows_shell_defaults(&st);
                        std::process::exit(0);
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_telemetry,
            get_system_name,
            dismiss_splash,
            replay_splash,
            list_open_windows,
            focus_window,
            minimize_window,
            exit_app_window,
            force_stop_app,
            get_active_app_target,
            open_active_app_menu,
            open_menubar_dropdown,
            run_app_menu_command,
            get_display_count,
            check_for_updates,
            download_and_run_update,
            open_shell_menu,
            open_wifi_menu,
            wifi_scan_networks,
            wifi_connect_network,
            wifi_disconnect_network,
            wifi_forget_network,
            wifi_set_auto_connect,
            set_low_battery_mode,
            set_dock_menu_open,
            launch_app,
            list_installed_apps,
            get_now_playing_media,
            media_control,
            set_system_volume,
            set_system_brightness,
            set_windows_taskbar_hidden,
            set_appbar_reserved,
            get_shell_config,
            update_shell_config,
            get_dock_visible,
            peek_dock,
            toggle_shell_window,
            hide_current_window,
            current_window_action,
            messages_navigate,
            messages_reload,
            messages_go_back,
            messages_window_action,
            get_messages_mini_mode,
            open_message_channel,
            open_browser,
            store_search_apps,
            store_list_installed,
            store_install_app,
            store_uninstall_app,
            store_upgrade_all,
            store_open_ms_page,
            list_windows_notifications,
            dismiss_message_banner,
            open_messages_from_banner,
            preview_message_banner,
            run_system_action,
            quit_shell,
            force_stop_shell,
        ])
        .build(tauri::generate_context!())
        .expect("error while building mymacOS application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let st = app_handle.state::<AppState>();
            restore_windows_shell_defaults(&st);
        }
    });
}
