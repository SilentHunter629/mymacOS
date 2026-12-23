mod win_shell;

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use sysinfo::{Disks, System};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use win_shell::{InstalledApp, RunningWindow, StoreActionResult, StoreApp};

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
            taskbar_hidden: false,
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

pub struct AppState {
    pub config: Mutex<ShellConfig>,
    pub sys: Mutex<System>,
    pub menubar_hwnd: Mutex<isize>,
    pub menubar_width: Mutex<i32>,
    pub appbar_active: AtomicBool,
    pub volume_percent: Mutex<u8>,
    pub brightness_percent: Mutex<u8>,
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

    let (logical_w, logical_h, phys_w, scale) = match monitor {
        Some(m) => {
            let scale = m.scale_factor();
            let size = m.size();
            (
                size.width as f64 / scale,
                size.height as f64 / scale,
                size.width as i32,
                scale,
            )
        }
        None => (1920.0, 1080.0, 1920, 1.0),
    };

    let bar_h_logical = 34.0;
    let _ = menubar.set_size(LogicalSize::new(logical_w, bar_h_logical));
    let _ = menubar.set_position(LogicalPosition::new(0.0, 0.0));

    if let Ok(mut w_guard) = state.menubar_width.lock() {
        *w_guard = phys_w;
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = menubar.hwnd() {
            let raw = hwnd.0 as isize;
            if let Ok(mut guard) = state.menubar_hwnd.lock() {
                *guard = raw;
            }
            let phys_bar_h = (bar_h_logical * scale).round() as i32;
            if win_shell::register_top_appbar(raw, phys_w, phys_bar_h) {
                state.appbar_active.store(true, Ordering::SeqCst);
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = scale;

    if let Some(dock) = app.get_webview_window("dock") {
        let dock_w = (logical_w - 40.0).min(860.0);
        let dock_h = 96.0;
        let _ = dock.set_size(LogicalSize::new(dock_w, dock_h));
        let _ = dock.set_position(LogicalPosition::new(
            (logical_w - dock_w) / 2.0,
            (logical_h - dock_h - 4.0).max(40.0),
        ));
    }

    if let Some(cc) = app.get_webview_window("control-center") {
        let cc_w = 356.0;
        let cc_h = 476.0;
        let _ = cc.set_size(LogicalSize::new(cc_w, cc_h));
        let _ = cc.set_position(LogicalPosition::new((logical_w - cc_w - 8.0).max(0.0), 38.0));
    }

    if let Some(spot) = app.get_webview_window("spotlight") {
        let spot_w = 640.0;
        let spot_h = 440.0;
        let _ = spot.set_size(LogicalSize::new(spot_w, spot_h));
        let _ = spot.set_position(LogicalPosition::new(
            (logical_w - spot_w) / 2.0,
            (logical_h * 0.16).max(60.0),
        ));
    }

    if let Some(widgets) = app.get_webview_window("widgets") {
        let wid_w = (logical_w * 0.44).clamp(440.0, 760.0);
        let wid_h = (logical_h - 148.0).max(400.0);
        let _ = widgets.set_size(LogicalSize::new(wid_w, wid_h));
        let _ = widgets.set_position(LogicalPosition::new(18.0, 48.0));
    }

    if let Some(nc) = app.get_webview_window("notification-center") {
        let nc_w = 352.0;
        let nc_h = (logical_h - 110.0).clamp(480.0, 740.0);
        let _ = nc.set_size(LogicalSize::new(nc_w, nc_h));
        let _ = nc.set_position(LogicalPosition::new((logical_w - nc_w - 8.0).max(0.0), 38.0));
    }
}

fn toggle_window_by_label(app: &AppHandle, label: &str) {
    if let Some(win) = app.get_webview_window(label) {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
        } else {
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
fn set_windows_taskbar_hidden(hidden: bool, state: tauri::State<'_, AppState>) -> bool {
    let actual = win_shell::set_taskbar_hidden(hidden);
    state.config.lock().unwrap().taskbar_hidden = actual;
    actual
}

#[tauri::command]
fn set_appbar_reserved(reserved: bool, state: tauri::State<'_, AppState>) -> bool {
    let hwnd = *state.menubar_hwnd.lock().unwrap();
    let width = *state.menubar_width.lock().unwrap();
    if reserved {
        let ok = win_shell::register_top_appbar(hwnd, width, 34);
        state.appbar_active.store(ok, Ordering::SeqCst);
        state.config.lock().unwrap().appbar_reserved = ok;
        ok
    } else {
        win_shell::unregister_top_appbar(hwnd);
        state.appbar_active.store(false, Ordering::SeqCst);
        state.config.lock().unwrap().appbar_reserved = false;
        false
    }
}

#[tauri::command]
fn get_shell_config(state: tauri::State<'_, AppState>) -> ShellConfig {
    state.config.lock().unwrap().clone()
}

#[tauri::command]
fn update_shell_config(config: ShellConfig, state: tauri::State<'_, AppState>) {
    *state.config.lock().unwrap() = config;
}

#[tauri::command]
fn toggle_shell_window(app: AppHandle, label: String) {
    toggle_window_by_label(&app, &label);
}

#[tauri::command]
fn hide_current_window(window: tauri::WebviewWindow) {
    let _ = window.hide();
}

#[tauri::command]
fn open_message_channel(
    app: AppHandle,
    channel_id: String,
    url: String,
    title: String,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window(&channel_id) {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let parsed = url
        .parse::<tauri::Url>()
        .map_err(|e| format!("Invalid messaging channel URL: {e}"))?;

    WebviewWindowBuilder::new(&app, &channel_id, WebviewUrl::External(parsed))
        .title(&title)
        .inner_size(1040.0, 720.0)
        .center()
        .resizable(true)
        .build()
        .map_err(|e| format!("Failed to open channel window: {e}"))?;

    Ok(())
}

#[tauri::command]
fn open_browser(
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

    // Baked-in Chromium (WebView2) browser — requires zero external downloads on Windows 11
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

    WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed))
        .title(win_title)
        .inner_size(1240.0, 820.0)
        .center()
        .resizable(true)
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

    let state = AppState {
        config: Mutex::new(ShellConfig::default()),
        sys: Mutex::new(sys),
        menubar_hwnd: Mutex::new(0),
        menubar_width: Mutex::new(1920),
        appbar_active: AtomicBool::new(false),
        volume_percent: Mutex::new(68),
        brightness_percent: Mutex::new(84),
    };

    let app = tauri::Builder::default()
        .manage(state)
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            let app_state = app.state::<AppState>();
            position_shell_windows(&handle, &app_state);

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
            open_message_channel,
            open_browser,
            store_search_apps,
            store_list_installed,
            store_install_app,
            store_uninstall_app,
            store_upgrade_all,
            store_open_ms_page,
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
