mod win_shell;

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use sysinfo::{Disks, System};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::window::{Color, WindowBuilder};
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, RunEvent, WebviewBuilder, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use win_shell::{InstalledApp, RunningWindow, StoreActionResult, StoreApp, WindowsNotification};

fn default_browser_name() -> String {
    "edge".into()
}

fn default_glass_tint() -> String {
    "clear".into()
}

fn default_glass_clarity() -> u8 {
    78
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
    std::fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<ShellConfig>(&raw).ok())
        .unwrap_or_default()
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
    pub disks: Vec<DiskInfo>,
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

pub struct AppState {
    pub config: Mutex<ShellConfig>,
    pub sys: Mutex<System>,
    pub menubar_hwnd: Mutex<isize>,
    pub menubar_width: Mutex<i32>,
    pub appbar_active: AtomicBool,
    pub volume_percent: Mutex<u8>,
    pub brightness_percent: Mutex<u8>,
    pub active_msg_embed: Mutex<Option<String>>,
    pub msg_embed_labels: Mutex<Vec<String>>,
}

const MESSAGES_SIDEBAR_W: f64 = 248.0;

fn messages_bg_color(is_dark: bool) -> Color {
    if is_dark {
        Color(16, 18, 24, 255)
    } else {
        Color(244, 246, 250, 255)
    }
}

fn message_provider_url(channel_id: &str) -> &'static str {
    match channel_id {
        "whatsapp" => "https://web.whatsapp.com",
        "telegram" => "https://web.telegram.org/a/",
        "discord" => "https://discord.com/app",
        "beeper" => "https://chat.beeper.com",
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
        for label in ["settings", "app-store"] {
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

    if let Some(dock) = app.get_webview_window("dock") {
        let dock_w = (logical_w - 40.0).min(1040.0);
        let dock_h = 136.0;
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
            win_shell::pin_window_physical(hwnd.0 as isize, dock_x_px, dock_y_px, dock_w_px, dock_h_px, 1);
        }
    }

    if let Some(cc) = app.get_webview_window("control-center") {
        let cc_w = 356.0;
        let cc_h = 476.0;
        let _ = cc.set_size(LogicalSize::new(cc_w, cc_h));
        let _ = cc.set_position(LogicalPosition::new(
            (mon_x as f64 / scale) + (logical_w - cc_w - 8.0).max(0.0),
            (mon_y as f64 / scale) + bar_h_logical + 6.0,
        ));
    }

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
}

fn open_or_toggle_messages_window(
    app: &AppHandle,
    toggle_if_visible: bool,
) -> Result<(), String> {
    if let Some(win) = app.get_window("messages") {
        let visible = win.is_visible().unwrap_or(false);
        if toggle_if_visible && visible {
            let _ = win.hide();
        } else {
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

    let initial_url = message_provider_url(&initial_channel)
        .parse::<tauri::Url>()
        .map_err(|e| format!("Invalid default Messages URL: {e}"))?;

    // Share the warm default WebView2 environment so child creation never stalls and
    // login sessions (Google Messages, WhatsApp, Telegram, Discord, Beeper) persist cleanly.
    let pane_builder =
        WebviewBuilder::new("messages-pane", WebviewUrl::External(initial_url))
            .background_color(bg);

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
            // Hide instead of destroying so live synced messaging stays connected in the background
            api.prevent_close();
            let _ = close_win.hide();
        }
        _ => {}
    });

    let _ = win.show();
    let _ = win.set_focus();
    sync_messages_layout(app);
    Ok(())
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
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
        } else {
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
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
    let (cpu_percent, ram_used_gb, ram_total_gb, cpu_brand) = {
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
            .filter(|b| !b.is_empty())
            .unwrap_or_else(|| "Intel Core Ultra 9".into());
        (cpu, used, total, brand)
    };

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

    let gpu = win_shell::get_nvidia_gpu_stats();
    let (battery_percent, is_charging) = win_shell::get_battery_info();
    let (active_app_name, active_window_title) = win_shell::get_active_window_info();
    let volume_percent = *state.volume_percent.lock().unwrap();
    let brightness_percent = *state.brightness_percent.lock().unwrap();
    let dark_mode = state.config.lock().unwrap().glass_theme == "dark";

    SystemTelemetry {
        cpu_percent,
        ram_used_gb,
        ram_total_gb,
        gpu_name: gpu
            .as_ref()
            .map(|g| g.name.clone())
            .unwrap_or_else(|| "NVIDIA GeForce RTX 5070 Laptop".into()),
        gpu_percent: gpu.as_ref().map(|g| g.util_percent).unwrap_or(0.0),
        gpu_temp_c: gpu.as_ref().map(|g| g.temp_c).unwrap_or(42.0),
        gpu_vram_used_mb: gpu.as_ref().map(|g| g.vram_used_mb).unwrap_or(0.0),
        gpu_vram_total_mb: gpu.as_ref().map(|g| g.vram_total_mb).unwrap_or(8192.0),
        battery_percent,
        is_charging,
        volume_percent,
        brightness_percent,
        wifi_connected: true,
        wifi_name: "Wi-Fi".into(),
        bluetooth_enabled: true,
        dark_mode,
        active_app_name,
        active_window_title,
        os_version: "Windows 11 Pro".into(),
        cpu_brand,
        disks,
    }
}

#[tauri::command]
fn list_open_windows() -> Vec<RunningWindow> {
    win_shell::enumerate_open_windows()
}

#[tauri::command]
fn focus_window(hwnd: isize) {
    win_shell::focus_window_by_hwnd(hwnd);
}

#[tauri::command]
fn launch_app(target: String) {
    win_shell::launch_target(&target);
}

#[tauri::command]
fn list_installed_apps() -> Vec<InstalledApp> {
    win_shell::scan_start_menu_apps()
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
fn hide_current_window(window: tauri::WebviewWindow) {
    let _ = window.hide();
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
fn messages_window_action(app: AppHandle, action: String) {
    let Some(win) = app.get_window("messages") else {
        return;
    };
    match action.as_str() {
        "close" => {
            let _ = win.hide();
        }
        "minimize" => {
            let _ = win.minimize();
        }
        "maximize" => {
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

    let win_title = if selected == "safari" {
        "Safari — mymacOS Browser"
    } else {
        "mymacOS Browser"
    };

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
async fn list_windows_notifications() -> Vec<WindowsNotification> {
    tauri::async_runtime::spawn_blocking(win_shell::list_windows_notifications)
        .await
        .unwrap_or_default()
}

#[tauri::command]
fn run_system_action(action: String) {
    win_shell::execute_system_action(&action);
}

#[tauri::command]
fn quit_shell(app: AppHandle, state: tauri::State<'_, AppState>) {
    restore_windows_shell_defaults(&state);
    app.exit(0);
}

pub fn run() {
    let mut sys = System::new_all();
    sys.refresh_all();

    let initial_cfg = load_persisted_config();

    let state = AppState {
        config: Mutex::new(initial_cfg),
        sys: Mutex::new(sys),
        menubar_hwnd: Mutex::new(0),
        menubar_width: Mutex::new(1920),
        appbar_active: AtomicBool::new(false),
        volume_percent: Mutex::new(68),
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

            // Hide Windows taskbar FIRST so a top-docked taskbar never pushes the Menu Bar down
            if hide_tb {
                win_shell::set_taskbar_hidden(true);
            }

            position_shell_windows(&handle, &app_state);
            apply_glass_backdrops(&handle, is_dark);

            // Re-lock Menu Bar & Widgets after Explorer finishes releasing top taskbar work area
            let settle_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(280));
                let h2 = settle_handle.clone();
                let _ = settle_handle.run_on_main_thread(move || {
                    let st = h2.state::<AppState>();
                    position_shell_windows(&h2, &st);
                });
            });

            // Auto-hide Control Center, Notification Center & Spotlight when they lose focus
            for label in ["control-center", "notification-center", "spotlight"] {
                if let Some(win) = app.get_webview_window(label) {
                    let win_clone = win.clone();
                    win.on_window_event(move |event| {
                        if let tauri::WindowEvent::Focused(false) = event {
                            let _ = win_clone.hide();
                        }
                    });
                }
            }

            // Global Hotkeys: Alt+Space (Spotlight), Alt+M (Messages), Ctrl+Alt+Shift+R (Failsafe Restore)
            let spotlight_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            let messages_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::KeyM);
            let restore_shortcut = Shortcut::new(
                Some(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT),
                Code::KeyR,
            );

            let _ = app.global_shortcut().on_shortcuts(
                [spotlight_shortcut, messages_shortcut, restore_shortcut],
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
                    }
                },
            );

            // Native Windows System Tray Menu with Failsafe Restore
            let open_messages =
                MenuItem::with_id(app, "messages", "Open Messages (SMS / RCS)", true, None::<&str>)?;
            let open_spotlight =
                MenuItem::with_id(app, "spotlight", "Spotlight Search (Alt+Space)", true, None::<&str>)?;
            let open_settings =
                MenuItem::with_id(app, "settings", "mymacOS Settings", true, None::<&str>)?;
            let restore_tb = MenuItem::with_id(
                app,
                "restore_taskbar",
                "Restore Windows Taskbar (Failsafe)",
                true,
                None::<&str>,
            )?;
            let quit_item =
                MenuItem::with_id(app, "quit", "Quit mymacOS & Restore Taskbar", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[
                    &open_messages,
                    &open_spotlight,
                    &open_settings,
                    &restore_tb,
                    &quit_item,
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
                        let st = app_handle.state::<AppState>();
                        restore_windows_shell_defaults(&st);
                        app_handle.exit(0);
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
            list_open_windows,
            focus_window,
            launch_app,
            list_installed_apps,
            set_system_volume,
            set_system_brightness,
            set_windows_taskbar_hidden,
            set_appbar_reserved,
            get_shell_config,
            update_shell_config,
            toggle_shell_window,
            hide_current_window,
            messages_navigate,
            messages_reload,
            messages_go_back,
            messages_window_action,
            open_message_channel,
            open_browser,
            store_search_apps,
            store_list_installed,
            store_install_app,
            store_uninstall_app,
            store_upgrade_all,
            store_open_ms_page,
            list_windows_notifications,
            run_system_action,
            quit_shell,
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
