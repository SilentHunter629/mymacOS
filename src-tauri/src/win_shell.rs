use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct RunningWindow {
    pub hwnd: isize,
    pub title: String,
    pub process_name: String,
    pub exe_path: String,
    pub is_minimized: bool,
    pub is_focused: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstalledApp {
    pub name: String,
    pub path: String,
    pub category: String,
}

#[derive(Debug, Clone)]
pub struct GpuTelemetry {
    pub name: String,
    pub util_percent: f32,
    pub temp_c: f32,
    pub vram_used_mb: f32,
    pub vram_total_mb: f32,
}

#[cfg(target_os = "windows")]
mod platform {
    use super::{GpuTelemetry, InstalledApp, RunningWindow};
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::Command;
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows_sys::Win32::System::Shutdown::LockWorkStation;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::Shell::{
        SHAppBarMessage, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, APPBARDATA,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowW, GetForegroundWindow, GetWindowLongW, GetWindowTextLengthW,
        GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
        SetForegroundWindow, ShowWindow, GWL_EXSTYLE, SW_HIDE, SW_RESTORE, SW_SHOW,
        WS_EX_TOOLWINDOW,
    };
    use windows_sys::Win32::Foundation::CloseHandle;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    pub fn set_taskbar_hidden(hidden: bool) -> bool {
        let cmd = if hidden { SW_HIDE } else { SW_SHOW };
        unsafe {
            let primary = FindWindowW(wide("Shell_TrayWnd").as_ptr(), std::ptr::null());
            if !primary.is_null() {
                ShowWindow(primary, cmd);
            }
            let secondary =
                FindWindowW(wide("Shell_SecondaryTrayWnd").as_ptr(), std::ptr::null());
            if !secondary.is_null() {
                ShowWindow(secondary, cmd);
            }
        }
        hidden
    }

    pub fn register_top_appbar(hwnd_val: isize, width: i32, height: i32) -> bool {
        if hwnd_val == 0 {
            return false;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let mut abd: APPBARDATA = std::mem::zeroed();
            abd.cbSize = std::mem::size_of::<APPBARDATA>() as u32;
            abd.hWnd = hwnd;
            abd.uEdge = ABE_TOP;
            abd.rc = RECT {
                left: 0,
                top: 0,
                right: width,
                bottom: height,
            };
            SHAppBarMessage(ABM_NEW, &mut abd);
            SHAppBarMessage(ABM_QUERYPOS, &mut abd);
            abd.rc.bottom = abd.rc.top + height;
            SHAppBarMessage(ABM_SETPOS, &mut abd);
        }
        true
    }

    pub fn unregister_top_appbar(hwnd_val: isize) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let mut abd: APPBARDATA = std::mem::zeroed();
            abd.cbSize = std::mem::size_of::<APPBARDATA>() as u32;
            abd.hWnd = hwnd;
            SHAppBarMessage(ABM_REMOVE, &mut abd);
        }
    }

    fn process_info_from_hwnd(hwnd: HWND) -> (String, String) {
        unsafe {
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == 0 {
                return ("Desktop".to_string(), String::new());
            }
            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if handle.is_null() {
                return ("Windows App".to_string(), String::new());
            }
            let mut buf = vec![0u16; 512];
            let mut size = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size);
            CloseHandle(handle);
            if ok != 0 && size > 0 {
                let full_path = String::from_utf16_lossy(&buf[..size as usize]);
                let name = Path::new(&full_path)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("App")
                    .to_string();
                return (name, full_path);
            }
        }
        ("Windows App".to_string(), String::new())
    }

    fn friendly_app_name(process_name: &str) -> String {
        let lower = process_name.to_lowercase();
        if lower.contains("explorer") {
            return "Files".to_string();
        }
        if lower.contains("msedge") {
            return "Microsoft Edge".to_string();
        }
        if lower.contains("chrome") {
            return "Google Chrome".to_string();
        }
        if lower.contains("firefox") {
            return "Firefox".to_string();
        }
        if lower.contains("code") {
            return "VS Code".to_string();
        }
        if lower.contains("windowsterminal") {
            return "Terminal".to_string();
        }
        if lower.contains("mymacos") {
            return "mymacOS".to_string();
        }
        if lower.contains("phoneexperiencehost") {
            return "Phone Link".to_string();
        }
        let stem = process_name.trim_end_matches(".exe").trim_end_matches(".EXE");
        let mut chars = stem.chars();
        match chars.next() {
            Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            None => "Files".to_string(),
        }
    }

    fn window_title(hwnd: HWND) -> String {
        unsafe {
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return String::new();
            }
            let mut buf = vec![0u16; (len + 1) as usize];
            let copied = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if copied > 0 {
                String::from_utf16_lossy(&buf[..copied as usize])
            } else {
                String::new()
            }
        }
    }

    pub fn get_active_window_info() -> (String, String) {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return ("Finder".to_string(), "Desktop".to_string());
            }
            let title = window_title(fg);
            let (proc_name, _) = process_info_from_hwnd(fg);
            (friendly_app_name(&proc_name), title)
        }
    }

    struct EnumContext {
        windows: Vec<RunningWindow>,
        foreground: HWND,
    }

    unsafe extern "system" fn enum_windows_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW) != 0 {
            return 1;
        }
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED as u32,
            &mut cloaked as *mut u32 as *mut core::ffi::c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return 1;
        }
        let title = window_title(hwnd);
        if title.is_empty()
            || title == "Program Manager"
            || title == "Windows Input Experience"
            || title.starts_with("mymacOS ")
        {
            return 1;
        }
        let (process_name, exe_path) = process_info_from_hwnd(hwnd);
        if process_name.to_lowercase().contains("mymacos") {
            return 1;
        }

        let ctx = &mut *(lparam as *mut EnumContext);
        ctx.windows.push(RunningWindow {
            hwnd: hwnd as isize,
            title,
            process_name,
            exe_path,
            is_minimized: IsIconic(hwnd) != 0,
            is_focused: hwnd == ctx.foreground,
        });
        1
    }

    pub fn enumerate_open_windows() -> Vec<RunningWindow> {
        unsafe {
            let mut ctx = EnumContext {
                windows: Vec::new(),
                foreground: GetForegroundWindow(),
            };
            EnumWindows(
                Some(enum_windows_proc),
                &mut ctx as *mut EnumContext as LPARAM,
            );
            ctx.windows
        }
    }

    pub fn focus_window_by_hwnd(hwnd_val: isize) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            if IsIconic(hwnd) != 0 {
                ShowWindow(hwnd, SW_RESTORE);
            }
            SetForegroundWindow(hwnd);
        }
    }

    pub fn get_battery_info() -> (u8, bool) {
        unsafe {
            let mut status: SYSTEM_POWER_STATUS = std::mem::zeroed();
            if GetSystemPowerStatus(&mut status) != 0 {
                let pct = if status.BatteryLifePercent <= 100 {
                    status.BatteryLifePercent
                } else {
                    100
                };
                let charging = status.ACLineStatus == 1;
                return (pct, charging);
            }
        }
        (100, true)
    }

    pub fn get_nvidia_gpu_stats() -> Option<GpuTelemetry> {
        let output = Command::new("nvidia-smi")
            .args([
                "--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;

        if !output.status.success() {
            return None;
        }
        let line = String::from_utf8_lossy(&output.stdout)
            .lines()
            .next()?
            .trim()
            .to_string();
        let parts: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
        if parts.len() < 5 {
            return None;
        }
        Some(GpuTelemetry {
            name: parts[0].to_string(),
            util_percent: parts[1].parse().unwrap_or(0.0),
            temp_c: parts[2].parse().unwrap_or(0.0),
            vram_used_mb: parts[3].parse().unwrap_or(0.0),
            vram_total_mb: parts[4].parse().unwrap_or(8192.0),
        })
    }

    pub fn launch_target(target: &str) {
        let _ = Command::new("cmd")
            .args(["/C", "start", "", target])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    /// Launches Edge, Chrome, or Firefox if installed on Windows 11.
    /// Returns false when "builtin" is requested or the selected browser is not installed,
    /// allowing the caller to immediately open the baked-in WebView2 Chromium browser.
    pub fn launch_external_browser_if_installed(browser: &str, url: Option<&str>) -> bool {
        let target_url = url.unwrap_or("https://www.google.com");
        let candidates: Vec<&str> = match browser {
            "chrome" => vec![
                "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
                "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
            ],
            "firefox" => vec![
                "C:\\Program Files\\Mozilla Firefox\\firefox.exe",
                "C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe",
            ],
            "edge" => vec![
                "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
                "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
            ],
            _ => return false,
        };

        for exe in candidates {
            if Path::new(exe).exists() {
                if Command::new(exe).arg(target_url).spawn().is_ok() {
                    return true;
                }
            }
        }
        false
    }

    pub fn set_brightness_wmi(percent: u8) {
        let clamped = percent.clamp(5, 100);
        let script = format!(
            "(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, {})",
            clamped
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    pub fn set_volume_ps(percent: u8) {
        let clamped = percent.clamp(0, 100) as f32 / 100.0;
        let script = format!(
            "$vol = {clamped}; Add-Type -TypeDefinition 'using System.Runtime.InteropServices; [Guid(\"5CDF2C82-841E-4546-9722-0CF74078229A\"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioEndpointVolume {{ int f(); int g(); int h(); int i(); int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext); }} [Guid(\"D666063F-1587-4E43-81F1-B948E807363F\"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMMDevice {{ int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }} [Guid(\"A95664D2-9614-4F35-A746-DE8DB63617E6\"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMMDeviceEnumerator {{ int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }} [ComImport, Guid(\"BCDE0395-E52F-467C-8E3D-C4579291692E\")] class MMDeviceEnumeratorComObject {{}} public class Audio {{ public static void SetVol(float v) {{ var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject()); IMMDevice dev; e.GetDefaultAudioEndpoint(0, 1, out dev); var g = typeof(IAudioEndpointVolume).GUID; IAudioEndpointVolume aev; dev.Activate(ref g, 23, 0, out aev); aev.SetMasterVolumeLevelScalar(v, System.Guid.Empty); }} }}'; [Audio]::SetVol($vol)"
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    pub fn execute_system_action(action: &str) {
        match action {
            "lock" => unsafe {
                LockWorkStation();
            },
            "sleep" => {
                let _ = Command::new("rundll32.exe")
                    .args(["powrprof.dll,SetSuspendState", "0,1,0"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();
            }
            "restart" => {
                let _ = Command::new("shutdown")
                    .args(["/r", "/t", "3"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();
            }
            "task_manager" => launch_target("taskmgr.exe"),
            "explorer" => launch_target("explorer.exe"),
            "recycle_bin" => launch_target("shell:RecycleBinFolder"),
            "phone_link" => launch_target("ms-phone:"),
            "wifi_settings" => launch_target("ms-settings:network-wifi"),
            "bluetooth_settings" => launch_target("ms-settings:bluetooth"),
            "display_settings" => launch_target("ms-settings:display"),
            "sound_settings" => launch_target("ms-settings:sound"),
            "power_settings" => launch_target("ms-settings:powersleep"),
            "touchpad_settings" => launch_target("ms-settings:devices-touchpad"),
            "storage_settings" => launch_target("ms-settings:storagesense"),
            "windows_update" => launch_target("ms-settings:windowsupdate"),
            "windows_security" => launch_target("windowsdefender:"),
            "personalization_settings" => launch_target("ms-settings:personalization-background"),
            "nvidia_panel" => launch_target("shell:AppsFolder\\NVIDIACorp.NVIDIAControlPanel_56jybvy8sckqj!NVIDIACorp.NVIDIAControlPanel"),
            "toggle_windows_dark_mode" => {
                let script = "$p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'; $v=(Get-ItemProperty -Path $p -Name AppsUseLightTheme).AppsUseLightTheme; $n=if($v -eq 1){0}else{1}; Set-ItemProperty -Path $p -Name AppsUseLightTheme -Value $n; Set-ItemProperty -Path $p -Name SystemUsesLightTheme -Value $n";
                let _ = Command::new("powershell")
                    .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();
            }
            _ => {}
        }
    }

    fn collect_shortcuts(dir: &Path, out: &mut Vec<InstalledApp>, depth: u8) {
        if depth > 3 {
            return;
        }
        let Ok(entries) = std::fs::read_dir(dir) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_shortcuts(&path, out, depth + 1);
            } else if path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("lnk"))
                .unwrap_or(false)
            {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    if !stem.to_lowercase().contains("uninstall") {
                        out.push(InstalledApp {
                            name: stem.to_string(),
                            path: path.to_string_lossy().to_string(),
                            category: "Installed App".to_string(),
                        });
                    }
                }
            }
        }
    }

    pub fn scan_start_menu_apps() -> Vec<InstalledApp> {
        let mut apps = vec![
            InstalledApp {
                name: "File Explorer (Finder)".into(),
                path: "explorer.exe".into(),
                category: "System".into(),
            },
            InstalledApp {
                name: "Windows Terminal".into(),
                path: "wt.exe".into(),
                category: "Developer".into(),
            },
            InstalledApp {
                name: "Phone Link (SMS / iPhone / Android)".into(),
                path: "ms-phone:".into(),
                category: "Messaging".into(),
            },
            InstalledApp {
                name: "Task Manager".into(),
                path: "taskmgr.exe".into(),
                category: "System".into(),
            },
            InstalledApp {
                name: "Windows Settings".into(),
                path: "ms-settings:".into(),
                category: "System".into(),
            },
        ];

        if let Ok(program_data) = std::env::var("ProgramData") {
            let p = Path::new(&program_data).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, &mut apps, 0);
        }
        if let Ok(app_data) = std::env::var("APPDATA") {
            let p = Path::new(&app_data).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, &mut apps, 0);
        }

        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        apps.dedup_by(|a, b| a.name.eq_ignore_ascii_case(&b.name));
        apps
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::{GpuTelemetry, InstalledApp, RunningWindow};

    pub fn set_taskbar_hidden(hidden: bool) -> bool {
        hidden
    }
    pub fn register_top_appbar(_hwnd_val: isize, _width: i32, _height: i32) -> bool {
        true
    }
    pub fn unregister_top_appbar(_hwnd_val: isize) {}
    pub fn get_active_window_info() -> (String, String) {
        ("Finder".into(), "mymacOS Desktop".into())
    }
    pub fn enumerate_open_windows() -> Vec<RunningWindow> {
        Vec::new()
    }
    pub fn focus_window_by_hwnd(_hwnd_val: isize) {}
    pub fn get_battery_info() -> (u8, bool) {
        (92, true)
    }
    pub fn get_nvidia_gpu_stats() -> Option<GpuTelemetry> {
        None
    }
    pub fn launch_target(_target: &str) {}
    pub fn launch_external_browser_if_installed(_browser: &str, _url: Option<&str>) -> bool {
        false
    }
    pub fn set_brightness_wmi(_percent: u8) {}
    pub fn set_volume_ps(_percent: u8) {}
    pub fn execute_system_action(_action: &str) {}
    pub fn scan_start_menu_apps() -> Vec<InstalledApp> {
        vec![InstalledApp {
            name: "File Explorer (Finder)".into(),
            path: "explorer.exe".into(),
            category: "System".into(),
        }]
    }
}

pub use platform::*;
