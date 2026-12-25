use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareProfile {
    pub manufacturer: String,
    pub device_name: String,
    pub device_short_name: String,
    pub cpu_brand: String,
    pub cpu_short: String,
    pub gpu_name: String,
    pub gpu_short: String,
    pub gpu_vendor: String,
    pub os_version: String,
    pub has_nvidia_gpu: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct WifiNetwork {
    pub ssid: String,
    pub signal_percent: u8,
    pub auth: String,
    pub encryption: String,
    pub secured: bool,
    pub connected: bool,
    pub saved: bool,
    pub auto_connect: bool,
    pub band: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct WifiStatus {
    pub interface_name: String,
    pub connected: bool,
    pub current_ssid: String,
    pub signal_percent: u8,
    pub band: String,
    pub auto_connect: bool,
    pub networks: Vec<WifiNetwork>,
}

#[derive(Debug, Clone, Serialize)]
pub struct WifiActionResult {
    pub ok: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct BatteryTelemetry {
    pub percent: u8,
    pub is_charging: bool,
    pub has_battery: bool,
    pub health_percent: f32,
    pub design_capacity_mwh: u32,
    pub full_charge_capacity_mwh: u32,
    pub remaining_capacity_mwh: u32,
    pub cycle_count: u32,
    pub power_watts: f32,
    pub full_charge_minutes: u32,
    pub remaining_minutes: Option<u32>,
    pub time_to_full_minutes: Option<u32>,
    pub estimate_short: String,
    pub estimate_detail: String,
    pub estimate_source: String,
}

pub fn format_battery_duration_hm(total_minutes: u32) -> String {
    let mins = total_minutes.max(1);
    let h = mins / 60;
    let m = mins % 60;
    if h == 0 {
        format!("{m}m")
    } else if m == 0 {
        format!("{h}h")
    } else {
        format!("{h}h {m}m")
    }
}

fn parse_iso8601_duration_minutes(raw: &str) -> Option<u32> {
    let s = raw.trim();
    if !s.starts_with('P') {
        return None;
    }
    let mut days: u64 = 0;
    let mut hours: u64 = 0;
    let mut mins: u64 = 0;
    let mut secs: u64 = 0;
    let mut in_time = false;
    let mut num: u64 = 0;
    let mut has_num = false;

    for ch in s[1..].chars() {
        if ch == 'T' {
            in_time = true;
            num = 0;
            has_num = false;
        } else if ch.is_ascii_digit() {
            num = num.saturating_mul(10).saturating_add((ch as u8 - b'0') as u64);
            has_num = true;
        } else if has_num {
            match (in_time, ch) {
                (false, 'D') => days = num,
                (true, 'H') => hours = num,
                (true, 'M') => mins = num,
                (true, 'S') => secs = num,
                _ => {}
            }
            num = 0;
            has_num = false;
        }
    }

    let total_secs = days
        .saturating_mul(86_400)
        .saturating_add(hours.saturating_mul(3600))
        .saturating_add(mins.saturating_mul(60))
        .saturating_add(secs);
    if total_secs < 60 {
        None
    } else {
        Some(((total_secs + 30) / 60).min(2400) as u32)
    }
}

fn is_placeholder_hw_str(s: &str) -> bool {
    let lower = s.trim().to_lowercase();
    lower.is_empty()
        || lower == "none"
        || lower == "invalid"
        || lower == "n/a"
        || lower == "unknown"
        || lower.contains("to be filled by o.e.m")
        || lower.contains("default string")
        || lower.contains("system product name")
        || lower.contains("system manufacturer")
        || lower == "o.e.m."
        || lower == "oem"
}

fn clean_manufacturer(raw: &str) -> String {
    if is_placeholder_hw_str(raw) {
        return String::new();
    }
    let t = raw.trim();
    let lower = t.to_lowercase();
    if lower.contains("lenovo") {
        "Lenovo".into()
    } else if lower.contains("microsoft") {
        "Microsoft".into()
    } else if lower.contains("dell") {
        "Dell".into()
    } else if lower.contains("hewlett-packard") || lower == "hp" || lower.starts_with("hp ") {
        "HP".into()
    } else if lower.contains("asus") {
        "ASUS".into()
    } else if lower.contains("micro-star") || lower == "msi" || lower.starts_with("msi ") {
        "MSI".into()
    } else if lower.contains("acer") {
        "Acer".into()
    } else if lower.contains("razer") {
        "Razer".into()
    } else if lower.contains("samsung") {
        "Samsung".into()
    } else if lower.contains("gigabyte") {
        "Gigabyte".into()
    } else if lower.contains("lg electronics") {
        "LG".into()
    } else if lower.contains("framework") {
        "Framework".into()
    } else {
        t.to_string()
    }
}

fn looks_like_sku(s: &str) -> bool {
    let t = s.trim();
    if t.is_empty() || t.contains(' ') || t.len() > 14 {
        return false;
    }
    let has_digit = t.chars().any(|c| c.is_ascii_digit());
    let has_alpha = t.chars().any(|c| c.is_ascii_alphabetic());
    has_digit && has_alpha
}

fn trim_trailing_oem_code(name: &str) -> String {
    let words: Vec<&str> = name.split_whitespace().collect();
    if words.len() >= 3 {
        if let Some(last) = words.last() {
            let has_digit = last.chars().any(|c| c.is_ascii_digit());
            let has_upper = last.chars().any(|c| c.is_ascii_uppercase());
            let all_alnum = last.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
            if all_alnum && last.len() >= 4 && has_digit && (has_upper || last.chars().all(|c| c.is_ascii_digit())) {
                let candidate = words[..words.len() - 1].join(" ");
                if candidate.len() >= 6 {
                    return candidate;
                }
            }
        }
    }
    name.to_string()
}

pub fn build_device_names(manufacturer_raw: &str, model_raw: &str, family_raw: &str) -> (String, String, String) {
    let mfr = clean_manufacturer(manufacturer_raw);
    let model = if is_placeholder_hw_str(model_raw) {
        ""
    } else {
        model_raw.trim()
    };
    let family = if is_placeholder_hw_str(family_raw) {
        ""
    } else {
        family_raw.trim()
    };

    let chosen_model = if !model.is_empty() && looks_like_sku(model) && !family.is_empty() {
        family
    } else if !model.is_empty() {
        model
    } else if !family.is_empty() {
        family
    } else {
        ""
    };

    let full_name = if chosen_model.is_empty() {
        if !mfr.is_empty() {
            format!("{mfr} PC")
        } else {
            "Windows PC".into()
        }
    } else if chosen_model.to_lowercase().starts_with("surface") {
        chosen_model.to_string()
    } else if !mfr.is_empty()
        && !chosen_model.to_lowercase().starts_with(&mfr.to_lowercase())
    {
        format!("{mfr} {chosen_model}")
    } else {
        chosen_model.to_string()
    };

    let mut short_name = trim_trailing_oem_code(&full_name);
    if short_name.ends_with(" Edition") {
        short_name = short_name.trim_end_matches(" Edition").trim().to_string();
    }
    if short_name.len() > 26 {
        short_name = short_name.chars().take(26).collect::<String>().trim().to_string();
    }

    (
        if mfr.is_empty() { "Windows".into() } else { mfr },
        full_name,
        short_name,
    )
}

pub fn clean_cpu_names(raw: &str) -> (String, String) {
    let mut cleaned = raw
        .replace("(R)", "")
        .replace("(TM)", "")
        .replace("(tm)", "")
        .replace("(r)", "")
        .replace("(C)", "");
    if let Some(idx) = cleaned.find(" @ ") {
        cleaned.truncate(idx);
    }
    if let Some(idx) = cleaned.to_lowercase().find(" with radeon") {
        cleaned.truncate(idx);
    }
    if let Some(idx) = cleaned.to_lowercase().find(" - qualcomm") {
        cleaned.truncate(idx);
    }
    let cleaned = cleaned
        .split_whitespace()
        .filter(|w| !w.eq_ignore_ascii_case("cpu") && !w.eq_ignore_ascii_case("processor"))
        .collect::<Vec<_>>()
        .join(" ");

    if cleaned.is_empty() {
        return ("Processor".into(), "CPU".into());
    }

    let lower = cleaned.to_lowercase();
    let words: Vec<&str> = cleaned.split_whitespace().collect();
    let short = if lower.contains("intel core ultra") && words.len() >= 4 {
        words[..4].join(" ")
    } else if lower.contains("intel core i") && words.len() >= 3 {
        let tier = words[2].split('-').next().unwrap_or(words[2]);
        format!("Intel Core {tier}")
    } else if lower.contains("snapdragon x elite") {
        "Snapdragon X Elite".into()
    } else if lower.contains("snapdragon x plus") {
        "Snapdragon X Plus".into()
    } else if lower.starts_with("amd ryzen ai ") && words.len() >= 4 {
        words[..4].join(" ")
    } else if lower.starts_with("amd ryzen ") && words.len() >= 3 {
        words[..3].join(" ")
    } else if words.len() > 4 {
        words[..4].join(" ")
    } else {
        cleaned.clone()
    };

    (cleaned, short)
}

pub fn pick_primary_gpu(gpus: &[String]) -> (String, String, String, bool) {
    let mut best_score: i32 = -1;
    let mut best_raw = String::new();
    let mut best_vendor = "other".to_string();
    let mut has_nvidia = false;

    for g in gpus {
        let cleaned = g
            .replace("(R)", "")
            .replace("(TM)", "")
            .replace("(tm)", "")
            .replace("(r)", "")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        if cleaned.is_empty() {
            continue;
        }
        let lower = cleaned.to_lowercase();
        if lower.contains("microsoft basic")
            || lower.contains("remote display")
            || lower.contains("parsec")
            || lower.contains("virtual display")
            || lower.contains("meta virtual")
            || lower.contains("citrix")
        {
            continue;
        }

        let (score, vendor) = if lower.contains("nvidia") {
            has_nvidia = true;
            if lower.contains("rtx") || lower.contains("gtx") || lower.contains("quadro") {
                (100, "nvidia")
            } else {
                (92, "nvidia")
            }
        } else if lower.contains("radeon rx") || lower.contains("radeon pro") {
            (90, "amd")
        } else if lower.contains("intel") && lower.contains("arc") {
            (80, "intel")
        } else if lower.contains("adreno") || lower.contains("qualcomm") {
            (65, "qualcomm")
        } else if lower.contains("iris") {
            (58, "intel")
        } else if lower.contains("radeon") || lower.contains("amd") {
            (55, "amd")
        } else if lower.contains("intel") {
            (50, "intel")
        } else {
            (40, "other")
        };

        if score > best_score {
            best_score = score;
            best_raw = cleaned;
            best_vendor = vendor.to_string();
        }
    }

    if best_raw.is_empty() {
        return ("Integrated Graphics".into(), "GPU".into(), "other".into(), false);
    }

    let short = shorten_gpu_name(&best_raw);
    (best_raw, short, best_vendor, has_nvidia)
}

pub fn shorten_gpu_name(raw: &str) -> String {
    let cleaned = raw
        .replace("(R)", "")
        .replace("(TM)", "")
        .replace("Laptop GPU", "")
        .replace("Desktop GPU", "")
        .replace("Series", "")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");

    let lower = cleaned.to_lowercase();
    if let Some(pos) = lower.find("rtx ") {
        let tail = cleaned[pos..].trim();
        let parts: Vec<&str> = tail.split_whitespace().take(3).collect();
        return parts.join(" ");
    }
    if let Some(pos) = lower.find("gtx ") {
        let tail = cleaned[pos..].trim();
        let parts: Vec<&str> = tail.split_whitespace().take(3).collect();
        return parts.join(" ");
    }
    if let Some(pos) = lower.find("rx ") {
        let tail = cleaned[pos..].trim();
        let parts: Vec<&str> = tail.split_whitespace().take(3).collect();
        return format!("Radeon {}", parts.join(" "));
    }
    if let Some(pos) = lower.find("adreno") {
        let tail = cleaned[pos..]
            .replace("GPU", "")
            .split_whitespace()
            .take(2)
            .collect::<Vec<_>>()
            .join(" ");
        if !tail.is_empty() {
            return tail;
        }
    }
    if lower.contains("intel") && lower.contains("arc") {
        return "Intel Arc".into();
    }
    if lower.contains("iris") && lower.contains("xe") {
        return "Intel Iris Xe".into();
    }
    if lower.contains("uhd graphics") {
        return "Intel UHD".into();
    }
    if lower.contains("intel") && lower.contains("graphics") {
        return "Intel Graphics".into();
    }
    if lower.contains("radeon") && lower.contains("graphics") {
        return "AMD Radeon".into();
    }

    let compact = cleaned
        .replace("NVIDIA GeForce ", "")
        .replace("NVIDIA ", "")
        .replace("Qualcomm ", "")
        .replace(" GPU", "")
        .trim()
        .to_string();
    let words: Vec<&str> = compact.split_whitespace().take(3).collect();
    if words.is_empty() {
        "GPU".into()
    } else {
        words.join(" ")
    }
}

pub fn seed_hardware_profile(raw_cpu: &str, raw_os: &str) -> HardwareProfile {
    let (cpu_brand, cpu_short) = clean_cpu_names(raw_cpu);
    let os_clean = raw_os.trim().trim_start_matches("Microsoft ").trim();
    let os_version = if os_clean.is_empty() {
        "Windows".into()
    } else {
        os_clean.to_string()
    };
    HardwareProfile {
        manufacturer: "Windows".into(),
        device_name: "Windows PC".into(),
        device_short_name: "This PC".into(),
        cpu_brand,
        cpu_short,
        gpu_name: "Graphics".into(),
        gpu_short: "GPU".into(),
        gpu_vendor: "other".into(),
        os_version,
        has_nvidia_gpu: false,
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct RunningWindow {
    pub hwnd: isize,
    pub title: String,
    pub process_name: String,
    pub exe_path: String,
    pub icon_data_url: Option<String>,
    pub is_minimized: bool,
    pub is_focused: bool,
}

#[derive(Debug, Clone)]
pub struct WindowTrackSnapshot {
    pub hwnd: isize,
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
    pub title: String,
    pub process_name: String,
    pub exe_path: String,
    pub is_minimized: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstalledApp {
    pub name: String,
    pub path: String,
    pub category: String,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct NowPlayingMedia {
    pub has_session: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub source_app: String,
    pub source_id: String,
    pub source_accent: String,
    pub is_playing: bool,
    pub thumbnail_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_title: String,
    pub release_notes: String,
    pub download_url: String,
    pub has_direct_installer: bool,
    pub published_at: String,
    pub source_kind: String,
}

#[derive(Debug, Clone)]
pub struct GpuTelemetry {
    pub name: String,
    pub util_percent: f32,
    pub temp_c: f32,
    pub vram_used_mb: f32,
    pub vram_total_mb: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct StoreApp {
    pub id: String,
    pub name: String,
    pub version: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StoreActionResult {
    pub ok: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct WindowsNotification {
    pub id: i64,
    pub app: String,
    pub title: String,
    pub body: String,
    pub arrival_unix_sec: i64,
    pub accent: String,
    pub is_message: bool,
    pub sender: String,
    pub message_format: String,
    pub message_kind: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ActiveAppTarget {
    pub hwnd: isize,
    pub pid: u32,
    pub app_name: String,
    pub process_name: String,
    pub window_title: String,
    pub is_system_shell: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ForegroundSurface {
    Desktop,
    SystemOverlay,
    ExternalApp,
    OwnProcess(isize),
    None,
}

#[cfg(target_os = "windows")]
mod platform {
    use super::{
        build_device_names, clean_cpu_names, format_battery_duration_hm,
        parse_iso8601_duration_minutes, pick_primary_gpu, seed_hardware_profile, ActiveAppTarget,
        BatteryTelemetry, ForegroundSurface, GpuTelemetry, HardwareProfile, InstalledApp,
        NowPlayingMedia, RunningWindow, StoreActionResult, StoreApp, UpdateCheckResult,
        WifiActionResult, WifiNetwork, WifiStatus, WindowTrackSnapshot, WindowsNotification,
    };
    use std::collections::HashMap;
    use std::ffi::{CStr, CString, OsStr};
    use std::os::raw::{c_char, c_int, c_void};
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::Command;
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use windows_sys::Win32::Foundation::{
        CloseHandle, FreeLibrary, BOOL, HWND, INVALID_HANDLE_VALUE, LPARAM, POINT, RECT,
    };
    use windows_sys::Win32::Graphics::Dwm::{
        DwmGetWindowAttribute, DwmSetWindowAttribute, DWMSBT_TRANSIENTWINDOW, DWMWA_BORDER_COLOR,
        DWMWA_CLOAKED, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DWMWCP_ROUND,
    };
    use windows_sys::Win32::Graphics::Gdi::{
        ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, CreateRoundRectRgn, DeleteDC,
        DeleteObject, GetDC, GetDIBits, GetMonitorInfoW, MonitorFromWindow, ReleaseDC,
        SelectObject, SetStretchBltMode, SetWindowRgn, StretchBlt, BITMAPINFO, BITMAPINFOHEADER,
        BI_RGB, DIB_RGB_COLORS, HALFTONE, MONITORINFO, MONITOR_DEFAULTTONEAREST, SRCCOPY,
    };
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows_sys::Win32::System::Shutdown::LockWorkStation;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, TerminateProcess,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
    };
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        EnableWindow, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
        VK_CONTROL, VK_DOWN, VK_F1, VK_F11, VK_F4, VK_LEFT, VK_LWIN, VK_MEDIA_NEXT_TRACK,
        VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK, VK_MENU, VK_N, VK_OEM_MINUS, VK_OEM_PLUS,
        VK_RIGHT, VK_TAB, VK_UP,
    };
    use windows_sys::Win32::UI::Shell::{
        ExtractIconExW, SHAppBarMessage, SHGetFileInfoW, SHQueryUserNotificationState, ABE_TOP,
        ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, APPBARDATA, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        DestroyIcon, EnumWindows, FindWindowExW, FindWindowW, GetClassNameW, GetClientRect,
        GetCursorPos, GetForegroundWindow, GetIconInfo, GetWindowLongW, GetWindowRect,
        GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
        IsZoomed, PostMessageW, SetForegroundWindow, SetWindowLongW, SetWindowPos, ShowWindow,
        GWL_EXSTYLE, HICON, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST, ICONINFO, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, SW_MAXIMIZE, SW_MINIMIZE,
        SW_RESTORE, SW_SHOW, SW_SHOWNOACTIVATE, WM_CLOSE, WS_EX_LAYERED, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();
    static START_MENU_CACHE: OnceLock<Mutex<Option<(Instant, Vec<InstalledApp>)>>> =
        OnceLock::new();
    static SMTC_CACHE: OnceLock<Mutex<Option<(Instant, NowPlayingMedia)>>> = OnceLock::new();

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    fn base64_encode(input: &[u8]) -> String {
        const TABLE: &[u8; 64] =
            b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = String::with_capacity((input.len() + 2) / 3 * 4);
        for chunk in input.chunks(3) {
            let b0 = chunk[0] as u32;
            let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
            let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
            let n = (b0 << 16) | (b1 << 8) | b2;
            out.push(TABLE[((n >> 18) & 63) as usize] as char);
            out.push(TABLE[((n >> 12) & 63) as usize] as char);
            out.push(if chunk.len() > 1 {
                TABLE[((n >> 6) & 63) as usize] as char
            } else {
                '='
            });
            out.push(if chunk.len() > 2 {
                TABLE[(n & 63) as usize] as char
            } else {
                '='
            });
        }
        out
    }

    fn crc32(data: &[u8]) -> u32 {
        let mut crc: u32 = 0xffff_ffff;
        for &b in data {
            crc ^= b as u32;
            for _ in 0..8 {
                let mask = (crc & 1).wrapping_neg();
                crc = (crc >> 1) ^ (0xedb8_8320 & mask);
            }
        }
        !crc
    }

    fn adler32(data: &[u8]) -> u32 {
        let mut s1: u32 = 1;
        let mut s2: u32 = 0;
        for &b in data {
            s1 = (s1 + b as u32) % 65521;
            s2 = (s2 + s1) % 65521;
        }
        (s2 << 16) | s1
    }

    fn encode_rgba_png_data_url(width: u32, height: u32, rgba: &[u8]) -> String {
        let stride = (width * 4) as usize;
        let mut raw = Vec::with_capacity((stride + 1) * height as usize);
        for y in 0..height as usize {
            raw.push(0); // filter type None
            raw.extend_from_slice(&rgba[y * stride..(y + 1) * stride]);
        }

        // Uncompressed zlib stream (stored block) for 32x32 icon (~4.1 KB)
        let mut z = Vec::with_capacity(raw.len() + 16);
        z.push(0x78);
        z.push(0x01);
        let len = raw.len() as u16;
        let nlen = !len;
        z.push(0x01); // final stored block
        z.extend_from_slice(&len.to_le_bytes());
        z.extend_from_slice(&nlen.to_le_bytes());
        z.extend_from_slice(&raw);
        z.extend_from_slice(&adler32(&raw).to_be_bytes());

        fn push_chunk(out: &mut Vec<u8>, tag: &[u8; 4], payload: &[u8]) {
            out.extend_from_slice(&(payload.len() as u32).to_be_bytes());
            let start = out.len();
            out.extend_from_slice(tag);
            out.extend_from_slice(payload);
            let crc = crc32(&out[start..]);
            out.extend_from_slice(&crc.to_be_bytes());
        }

        let mut png = Vec::with_capacity(z.len() + 64);
        png.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        let mut ihdr = Vec::with_capacity(13);
        ihdr.extend_from_slice(&width.to_be_bytes());
        ihdr.extend_from_slice(&height.to_be_bytes());
        ihdr.extend_from_slice(&[8, 6, 0, 0, 0]); // 8-bit RGBA
        push_chunk(&mut png, b"IHDR", &ihdr);
        push_chunk(&mut png, b"IDAT", &z);
        push_chunk(&mut png, b"IEND", &[]);
        format!("data:image/png;base64,{}", base64_encode(&png))
    }

    unsafe fn hicon_to_png_data_url(hicon: HICON) -> Option<String> {
        if hicon.is_null() {
            return None;
        }
        let mut info: ICONINFO = std::mem::zeroed();
        let mut result = None;
        if GetIconInfo(hicon, &mut info) != 0 {
            let hdc = CreateCompatibleDC(std::ptr::null_mut());
            if !hdc.is_null() && !info.hbmColor.is_null() {
                let size: i32 = 32;
                let mut bmi: BITMAPINFO = std::mem::zeroed();
                bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
                bmi.bmiHeader.biWidth = size;
                bmi.bmiHeader.biHeight = -size; // top-down DIB
                bmi.bmiHeader.biPlanes = 1;
                bmi.bmiHeader.biBitCount = 32;
                bmi.bmiHeader.biCompression = BI_RGB;

                let mut bgra = vec![0u8; (size * size * 4) as usize];
                let lines = GetDIBits(
                    hdc,
                    info.hbmColor,
                    0,
                    size as u32,
                    bgra.as_mut_ptr() as *mut core::ffi::c_void,
                    &mut bmi,
                    DIB_RGB_COLORS,
                );
                if lines > 0 {
                    let mut has_alpha = false;
                    for px in bgra.chunks_exact_mut(4) {
                        px.swap(0, 2); // BGRA -> RGBA
                        if px[3] != 0 {
                            has_alpha = true;
                        }
                    }
                    if !has_alpha {
                        for px in bgra.chunks_exact_mut(4) {
                            px[3] = 255;
                        }
                    }
                    result = Some(encode_rgba_png_data_url(size as u32, size as u32, &bgra));
                }
            }
            if !hdc.is_null() {
                DeleteDC(hdc);
            }
            if !info.hbmColor.is_null() {
                DeleteObject(info.hbmColor);
            }
            if !info.hbmMask.is_null() {
                DeleteObject(info.hbmMask);
            }
        }
        result
    }

    /// Extracts the real 32x32 Windows executable icon as an inline PNG data URL (cached per exe path).
    pub fn extract_exe_icon_data_url(exe_path: &str) -> Option<String> {
        if exe_path.is_empty() {
            return None;
        }
        let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some(cached) = guard.get(exe_path) {
                return cached.clone();
            }
        }

        let extracted = unsafe {
            let mut large_icon: HICON = std::ptr::null_mut();
            let count = ExtractIconExW(
                wide(exe_path).as_ptr(),
                0,
                &mut large_icon,
                std::ptr::null_mut(),
                1,
            );
            if count == 0 || large_icon.is_null() {
                None
            } else {
                let res = hicon_to_png_data_url(large_icon);
                DestroyIcon(large_icon);
                res
            }
        };

        if let Ok(mut guard) = cache.lock() {
            guard.insert(exe_path.to_string(), extracted.clone());
        }
        extracted
    }

    /// Extracts a 32x32 icon for any file or .lnk shortcut via SHGetFileInfoW (cached per path).
    pub fn extract_file_icon_data_url(file_path: &str) -> Option<String> {
        if file_path.is_empty() {
            return None;
        }
        let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some(cached) = guard.get(file_path) {
                return cached.clone();
            }
        }

        let extracted = unsafe {
            let mut sfi: SHFILEINFOW = std::mem::zeroed();
            let ok = SHGetFileInfoW(
                wide(file_path).as_ptr(),
                0,
                &mut sfi,
                std::mem::size_of::<SHFILEINFOW>() as u32,
                SHGFI_ICON | SHGFI_LARGEICON,
            );
            if ok != 0 && !sfi.hIcon.is_null() {
                let res = hicon_to_png_data_url(sfi.hIcon);
                DestroyIcon(sfi.hIcon);
                res
            } else {
                None
            }
        }
        .or_else(|| extract_exe_icon_data_url(file_path));

        if let Ok(mut guard) = cache.lock() {
            guard.insert(file_path.to_string(), extracted.clone());
        }
        extracted
    }

    /// Triggers Windows 11 Task View (Mission Control equivalent) via Win+Tab.
    pub fn trigger_mission_control() {
        unsafe {
            let make_key = |vk: u16, flags: u32| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: flags,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            };
            let inputs = [
                make_key(VK_LWIN, 0),
                make_key(VK_TAB, 0),
                make_key(VK_TAB, KEYEVENTF_KEYUP),
                make_key(VK_LWIN, KEYEVENTF_KEYUP),
            ];
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            );
        }
    }

    unsafe fn for_each_taskbar_hwnd(mut f: impl FnMut(HWND)) {
        let primary = FindWindowW(wide("Shell_TrayWnd").as_ptr(), std::ptr::null());
        if !primary.is_null() {
            f(primary);
        }
        let secondary_cls = wide("Shell_SecondaryTrayWnd");
        let mut prev: HWND = std::ptr::null_mut();
        loop {
            let next = FindWindowExW(
                std::ptr::null_mut(),
                prev,
                secondary_cls.as_ptr(),
                std::ptr::null(),
            );
            if next.is_null() {
                break;
            }
            f(next);
            prev = next;
        }
    }

    pub fn set_taskbar_hidden(hidden: bool) -> bool {
        unsafe {
            for_each_taskbar_hwnd(|hwnd| {
                if hidden {
                    EnableWindow(hwnd, 0);
                    ShowWindow(hwnd, SW_HIDE);
                } else {
                    EnableWindow(hwnd, 1);
                    ShowWindow(hwnd, SW_SHOW);
                }
            });
        }
        hidden
    }

    pub fn enforce_taskbar_hidden() {
        unsafe {
            for_each_taskbar_hwnd(|hwnd| {
                if IsWindowVisible(hwnd) != 0 {
                    EnableWindow(hwnd, 0);
                    ShowWindow(hwnd, SW_HIDE);
                }
            });
        }
    }

    pub fn pin_window_physical(
        hwnd_val: isize,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        z_mode: i32,
    ) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let (insert_after, flags) = if z_mode > 0 {
                (HWND_TOPMOST, SWP_NOACTIVATE | SWP_SHOWWINDOW)
            } else if z_mode < 0 {
                (HWND_BOTTOM, SWP_NOACTIVATE | SWP_SHOWWINDOW)
            } else {
                (std::ptr::null_mut(), SWP_NOZORDER | SWP_NOACTIVATE)
            };
            SetWindowPos(hwnd, insert_after, x, y, width, height, flags);
        }
    }

    pub fn set_window_visible_no_activate(hwnd_val: isize, visible: bool) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            ShowWindow(hwnd, if visible { SW_SHOWNOACTIVATE } else { SW_HIDE });
        }
    }

    pub fn set_window_topmost(hwnd_val: isize, topmost: bool) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            SetWindowPos(
                hwnd,
                if topmost { HWND_TOPMOST } else { HWND_NOTOPMOST },
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }

    fn is_process_running_by_name(target_exe: &str) -> bool {
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap.is_null() || snap == INVALID_HANDLE_VALUE {
                return false;
            }
            let mut entry: PROCESSENTRY32W = std::mem::zeroed();
            entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            let mut found = false;
            if Process32FirstW(snap, &mut entry) != 0 {
                loop {
                    let end = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    let name = String::from_utf16_lossy(&entry.szExeFile[..end]);
                    if name.eq_ignore_ascii_case(target_exe) {
                        found = true;
                        break;
                    }
                    if Process32NextW(snap, &mut entry) == 0 {
                        break;
                    }
                }
            }
            CloseHandle(snap);
            found
        }
    }

    unsafe extern "system" fn find_uac_window_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let cls = window_class_name(hwnd);
        if cls == "Credential Dialog Xaml Host" || cls == "UAC_Host" {
            let found = &mut *(lparam as *mut bool);
            *found = true;
            return 0;
        }
        let title = window_title(hwnd);
        if title.eq_ignore_ascii_case("User Account Control") {
            let found = &mut *(lparam as *mut bool);
            *found = true;
            return 0;
        }
        1
    }

    /// Detects active or pending Windows User Account Control (UAC) & Credential prompts
    /// (both Secure Desktop consent.exe and minimized/flashing taskbar UAC dialogs).
    pub fn is_uac_prompt_active() -> bool {
        if is_process_running_by_name("consent.exe") {
            return true;
        }
        unsafe {
            let mut found = false;
            EnumWindows(
                Some(find_uac_window_proc),
                &mut found as *mut bool as LPARAM,
            );
            found
        }
    }

    pub fn is_cursor_near_window(
        hwnd_val: isize,
        pad_x: i32,
        pad_top: i32,
        pad_bottom: i32,
    ) -> bool {
        if hwnd_val == 0 {
            return false;
        }
        unsafe {
            let mut pt = POINT { x: 0, y: 0 };
            if GetCursorPos(&mut pt) == 0 {
                return false;
            }
            let mut rect = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };
            if GetWindowRect(hwnd_val as HWND, &mut rect) == 0 {
                return false;
            }
            pt.x >= (rect.left - pad_x)
                && pt.x <= (rect.right + pad_x)
                && pt.y >= (rect.top - pad_top)
                && pt.y <= (rect.bottom + pad_bottom)
        }
    }

    pub fn apply_windows_glass_backdrop(hwnd_val: isize, dark: bool, rounded: bool) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let dark_val: i32 = if dark { 1 } else { 0 };
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE as u32,
                &dark_val as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            let corner_val: i32 = if rounded {
                DWMWCP_ROUND
            } else {
                DWMWCP_DONOTROUND
            };
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                &corner_val as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            // Windows 11 22H2+/24H2 hardware-accelerated real-time Acrylic backdrop blur
            let backdrop: i32 = DWMSBT_TRANSIENTWINDOW;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE as u32,
                &backdrop as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
        }
    }

    pub fn apply_windows_rounded_frame(hwnd_val: isize, dark: bool) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let dark_val: i32 = if dark { 1 } else { 0 };
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE as u32,
                &dark_val as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            let corner_val: i32 = DWMWCP_ROUND;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                &corner_val as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            // Suppress Windows 11 colored accent border (DWMWA_COLOR_NONE = 0xFFFFFFFE)
            let no_border: u32 = 0xFFFF_FFFE;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_BORDER_COLOR as u32,
                &no_border as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }

    /// Applies soft macOS-style rounded outer corners tightly to the exact client WebView rectangle
    /// (clipping away Windows' white non-client resize frame and red accent border cleanly in Dark & Light modes).
    /// Passing radius_px <= 0 clears the region (e.g. when maximized).
    pub fn apply_window_soft_rounded_corners(
        hwnd_val: isize,
        width_px: i32,
        height_px: i32,
        radius_px: i32,
    ) {
        if hwnd_val == 0 || width_px <= 0 || height_px <= 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let no_border: u32 = 0xFFFF_FFFE;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_BORDER_COLOR as u32,
                &no_border as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
            if radius_px <= 0 {
                SetWindowRgn(hwnd, std::ptr::null_mut(), 1);
                return;
            }

            let mut win_rc: RECT = std::mem::zeroed();
            let mut cli_rc: RECT = std::mem::zeroed();
            let mut cli_origin = POINT { x: 0, y: 0 };

            let (x1, y1, x2, y2) = if GetWindowRect(hwnd, &mut win_rc) != 0
                && GetClientRect(hwnd, &mut cli_rc) != 0
                && ClientToScreen(hwnd, &mut cli_origin) != 0
            {
                let left = (cli_origin.x - win_rc.left).max(0);
                let top = (cli_origin.y - win_rc.top).max(0);
                let cw = (cli_rc.right - cli_rc.left).max(1);
                let ch = (cli_rc.bottom - cli_rc.top).max(1);
                (left, top, left + cw, top + ch)
            } else {
                (0, 0, width_px, height_px)
            };

            let rw = (x2 - x1).max(1);
            let rh = (y2 - y1).max(1);
            let diam = (radius_px * 2).min(rw).min(rh);
            let hrgn = CreateRoundRectRgn(x1, y1, x2 + 1, y2 + 1, diam, diam);
            if !hrgn.is_null() {
                if SetWindowRgn(hwnd, hrgn, 1) == 0 {
                    DeleteObject(hrgn as *mut _);
                }
            }
        }
    }

    pub fn register_top_appbar(
        hwnd_val: isize,
        left: i32,
        top: i32,
        width: i32,
        height: i32,
    ) -> bool {
        if hwnd_val == 0 {
            return false;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let mut abd: APPBARDATA = std::mem::zeroed();
            abd.cbSize = std::mem::size_of::<APPBARDATA>() as u32;
            abd.hWnd = hwnd;
            // Remove any prior registration so re-positioning never stacks offsets
            SHAppBarMessage(ABM_REMOVE, &mut abd);

            abd.uEdge = ABE_TOP;
            abd.rc = RECT {
                left,
                top,
                right: left + width,
                bottom: top + height,
            };
            SHAppBarMessage(ABM_NEW, &mut abd);
            SHAppBarMessage(ABM_QUERYPOS, &mut abd);
            // Always lock pixel-flush to the monitor's exact top edge (never pushed below a top taskbar!)
            abd.rc.left = left;
            abd.rc.right = left + width;
            abd.rc.top = top;
            abd.rc.bottom = top + height;
            SHAppBarMessage(ABM_SETPOS, &mut abd);
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                left,
                top,
                width,
                height,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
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
            return "Files".to_string();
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

    fn window_class_name(hwnd: HWND) -> String {
        unsafe {
            let mut buf = [0u16; 256];
            let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if len > 0 {
                String::from_utf16_lossy(&buf[..len as usize])
            } else {
                String::new()
            }
        }
    }

    pub fn classify_foreground_window() -> ForegroundSurface {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return ForegroundSurface::None;
            }

            let mut fg_pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut fg_pid);
            if fg_pid != 0 && fg_pid == std::process::id() {
                return ForegroundSurface::OwnProcess(fg as isize);
            }

            let cls = window_class_name(fg);
            if cls == "Progman" || cls == "SHELLDLL_DefView" {
                return ForegroundSurface::Desktop;
            }
            if cls == "WorkerW" {
                let (proc_name, _) = process_info_from_hwnd(fg);
                if proc_name.eq_ignore_ascii_case("explorer.exe") {
                    return ForegroundSurface::Desktop;
                }
            }

            if matches!(
                cls.as_str(),
                "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "MultitaskingViewFrame"
                    | "XamlExplorerHostIslandWindow"
                    | "NotifyIconOverflowWindow"
                    | "TopLevelWindowForOverflowXamlIsland"
            ) {
                return ForegroundSurface::SystemOverlay;
            }

            if cls == "Windows.UI.Core.CoreWindow" {
                let (proc_name, _) = process_info_from_hwnd(fg);
                let lower = proc_name.to_lowercase();
                if lower.contains("startmenuexperiencehost")
                    || lower.contains("searchhost")
                    || lower.contains("shellexperiencehost")
                    || lower.contains("lockapp")
                {
                    return ForegroundSurface::SystemOverlay;
                }
            }

            if IsWindowVisible(fg) == 0 || IsIconic(fg) != 0 {
                return ForegroundSurface::None;
            }

            let ex_style = GetWindowLongW(fg, GWL_EXSTYLE) as u32;
            if (ex_style & WS_EX_TOOLWINDOW) != 0 {
                return ForegroundSurface::SystemOverlay;
            }

            let mut rect: RECT = std::mem::zeroed();
            if GetWindowRect(fg, &mut rect) != 0 {
                let w = rect.right - rect.left;
                let h = rect.bottom - rect.top;
                if w < 80 || h < 50 {
                    return ForegroundSurface::SystemOverlay;
                }
            }

            ForegroundSurface::ExternalApp
        }
    }

    unsafe extern "system" fn has_app_window_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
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

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != 0 && pid == std::process::id() {
            return 1;
        }

        let cls = window_class_name(hwnd);
        if matches!(
            cls.as_str(),
            "Progman"
                | "WorkerW"
                | "SHELLDLL_DefView"
                | "Shell_TrayWnd"
                | "Shell_SecondaryTrayWnd"
                | "MultitaskingViewFrame"
                | "XamlExplorerHostIslandWindow"
                | "NotifyIconOverflowWindow"
                | "TopLevelWindowForOverflowXamlIsland"
        ) {
            return 1;
        }

        if cls == "Windows.UI.Core.CoreWindow" {
            let (proc_name, _) = process_info_from_hwnd(hwnd);
            let lower = proc_name.to_lowercase();
            if lower.contains("startmenuexperiencehost")
                || lower.contains("searchhost")
                || lower.contains("shellexperiencehost")
                || lower.contains("lockapp")
            {
                return 1;
            }
        }

        let title = window_title(hwnd);
        if title.is_empty()
            || title == "Program Manager"
            || title == "Windows Input Experience"
            || title == "Microsoft Text Input Application"
            || title.starts_with("mymacOS ")
        {
            return 1;
        }

        let mut rect: RECT = std::mem::zeroed();
        if GetWindowRect(hwnd, &mut rect) != 0 {
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            if w < 80 || h < 50 {
                return 1;
            }
        }

        let found = &mut *(lparam as *mut bool);
        *found = true;
        0 // stop enumeration on first visible non-minimized app window
    }

    pub fn has_visible_external_app_window() -> bool {
        unsafe {
            let mut found = false;
            EnumWindows(
                Some(has_app_window_proc),
                &mut found as *mut bool as LPARAM,
            );
            found
        }
    }

    pub fn get_active_window_info() -> (String, String) {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return ("Files".to_string(), "Desktop".to_string());
            }
            let title = window_title(fg);
            let (proc_name, _) = process_info_from_hwnd(fg);
            let app_name = if proc_name.to_lowercase().contains("mymacos") {
                let tl = title.to_lowercase();
                if tl.contains("messages") {
                    "Messages".to_string()
                } else if tl.contains("settings") {
                    "mymacOS System Settings".to_string()
                } else if tl.contains("browser") {
                    "Browser".to_string()
                } else {
                    "Files".to_string()
                }
            } else {
                friendly_app_name(&proc_name)
            };
            (app_name, title)
        }
    }

    fn is_protected_system_process(process_name: &str) -> bool {
        let lower = process_name.trim().to_lowercase();
        matches!(
            lower.as_str(),
            "" | "explorer.exe"
                | "dwm.exe"
                | "csrss.exe"
                | "lsass.exe"
                | "winlogon.exe"
                | "svchost.exe"
                | "smss.exe"
                | "wininit.exe"
                | "services.exe"
                | "system"
                | "mymacos.exe"
                | "applicationframehost.exe"
        )
    }

    /// Captures the currently focused real application window (ignoring mymacOS chrome overlays & Desktop).
    pub fn get_foreground_app_target() -> Option<ActiveAppTarget> {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return None;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut pid);
            if pid == 0 {
                return None;
            }

            let cls = window_class_name(fg);
            if cls == "Progman"
                || cls == "SHELLDLL_DefView"
                || cls == "Shell_TrayWnd"
                || cls == "Shell_SecondaryTrayWnd"
            {
                return None;
            }

            let title = window_title(fg);
            let (proc_name, _) = process_info_from_hwnd(fg);

            if cls == "WorkerW" && proc_name.eq_ignore_ascii_case("explorer.exe") {
                return None;
            }

            // Ignore mymacOS chrome windows so clicking the Menu Bar / Dock never overwrites the target app
            if pid == std::process::id() {
                let tl = title.to_lowercase();
                if tl.contains("menu bar")
                    || tl.contains("dock")
                    || tl.contains("control center")
                    || tl.contains("notification center")
                    || tl.contains("spotlight")
                    || tl.contains("desktop widgets")
                    || tl.contains("message banner")
                    || tl.contains("active app menu")
                    || tl.contains("shell menu")
                    || title.is_empty()
                {
                    return None;
                }
            }

            let app_name = if proc_name.to_lowercase().contains("mymacos") {
                let tl = title.to_lowercase();
                if tl.contains("messages") {
                    "Messages".to_string()
                } else if tl.contains("settings") {
                    "mymacOS System Settings".to_string()
                } else if tl.contains("browser") {
                    "Browser".to_string()
                } else {
                    "mymacOS".to_string()
                }
            } else {
                friendly_app_name(&proc_name)
            };

            Some(ActiveAppTarget {
                hwnd: fg as isize,
                pid,
                app_name,
                is_system_shell: is_protected_system_process(&proc_name),
                process_name: proc_name,
                window_title: title,
            })
        }
    }

    /// Gracefully exits an application window (WM_CLOSE) by HWND or matching running windows by process token.
    pub fn exit_app_by_hwnd_or_process(hwnd_val: isize, process_hint: Option<&str>) -> bool {
        if hwnd_val != 0 {
            unsafe {
                let hwnd = hwnd_val as HWND;
                let mut pid: u32 = 0;
                GetWindowThreadProcessId(hwnd, &mut pid);
                if pid != 0 && pid != std::process::id() {
                    PostMessageW(hwnd, WM_CLOSE, 0, 0);
                    return true;
                }
            }
        }
        if let Some(hint) = process_hint {
            let needle = hint.trim().to_lowercase();
            if !needle.is_empty() && !needle.contains("mymacos") {
                let wins = enumerate_open_windows();
                let mut sent = false;
                for w in wins {
                    if w.process_name.to_lowercase().contains(&needle) {
                        unsafe {
                            PostMessageW(w.hwnd as HWND, WM_CLOSE, 0, 0);
                        }
                        sent = true;
                    }
                }
                if sent {
                    return true;
                }
            }
        }
        false
    }

    /// Force stops an external application immediately via TerminateProcess + taskkill /F /T (blocks core Windows shell processes).
    pub fn force_stop_by_hwnd_or_process(hwnd_val: isize, process_hint: Option<&str>) -> bool {
        let mut target_pid: u32 = 0;
        let mut resolved_proc = process_hint.unwrap_or("").trim().to_string();

        if hwnd_val != 0 {
            unsafe {
                let hwnd = hwnd_val as HWND;
                GetWindowThreadProcessId(hwnd, &mut target_pid);
                if resolved_proc.is_empty() {
                    let (pn, _) = process_info_from_hwnd(hwnd);
                    resolved_proc = pn;
                }
            }
        }

        if target_pid == std::process::id() {
            return false;
        }
        if !resolved_proc.is_empty() && is_protected_system_process(&resolved_proc) {
            return false;
        }

        let mut stopped = false;

        if target_pid != 0 {
            unsafe {
                let handle = OpenProcess(PROCESS_TERMINATE, 0, target_pid);
                if !handle.is_null() {
                    if TerminateProcess(handle, 1) != 0 {
                        stopped = true;
                    }
                    CloseHandle(handle);
                }
            }
            // Also terminate child tree for multi-process Chromium/Electron apps
            let _ = Command::new("taskkill")
                .args(["/F", "/T", "/PID", &target_pid.to_string()])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }

        // If a real executable name (e.g. msedge.exe, chrome.exe, Code.exe, Discord.exe) is known, ensure all remaining instances stop cleanly
        let clean_im = resolved_proc.trim();
        if !clean_im.is_empty()
            && clean_im.to_lowercase().ends_with(".exe")
            && !is_protected_system_process(clean_im)
        {
            if let Ok(out) = Command::new("taskkill")
                .args(["/F", "/T", "/IM", clean_im])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                if out.status.success() {
                    stopped = true;
                }
            }
        } else if !clean_im.is_empty() && !stopped {
            // Fallback when only a token like "msedge" or "code" was passed from a pinned Dock item
            let wins = enumerate_open_windows();
            let needle = clean_im.to_lowercase();
            let mut ims: Vec<String> = Vec::new();
            for w in wins {
                if w.process_name.to_lowercase().contains(&needle)
                    && !is_protected_system_process(&w.process_name)
                    && !ims.iter().any(|x| x.eq_ignore_ascii_case(&w.process_name))
                {
                    ims.push(w.process_name);
                }
            }
            for im in ims {
                if let Ok(out) = Command::new("taskkill")
                    .args(["/F", "/T", "/IM", &im])
                    .creation_flags(CREATE_NO_WINDOW)
                    .output()
                {
                    if out.status.success() {
                        stopped = true;
                    }
                }
            }
        }

        stopped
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
        // Only treat real File Explorer folder windows as running Files Management apps;
        // exclude Windows desktop/taskbar shell windows owned by explorer.exe (Progman, WorkerW, Shell_TrayWnd, etc.).
        if process_name.eq_ignore_ascii_case("explorer.exe") {
            let cls = window_class_name(hwnd);
            if cls != "CabinetWClass" && cls != "ExploreWClass" {
                return 1;
            }
        }

        let icon_data_url = extract_exe_icon_data_url(&exe_path);

        let ctx = &mut *(lparam as *mut EnumContext);
        ctx.windows.push(RunningWindow {
            hwnd: hwnd as isize,
            title,
            process_name,
            exe_path,
            icon_data_url,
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

    pub fn minimize_window_by_hwnd(hwnd_val: isize) {
        if hwnd_val == 0 {
            return;
        }
        unsafe {
            ShowWindow(hwnd_val as HWND, SW_MINIMIZE);
        }
    }

    pub fn is_window_minimized_by_hwnd(hwnd_val: isize) -> bool {
        if hwnd_val == 0 {
            return false;
        }
        unsafe { IsIconic(hwnd_val as HWND) != 0 }
    }

    /// Configures a frameless overlay window (e.g. genie-fx) to be 100% click-through and non-activating.
    pub fn set_window_click_through_overlay(hwnd_val: isize) {
        if hwnd_val == 0 {
            return;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            let next = ex | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
            SetWindowLongW(hwnd, GWL_EXSTYLE, next as i32);
        }
    }

    /// Returns physical pixel bounds `(left, top, width, height)` for a visible non-iconic window.
    pub fn get_window_rect_physical(hwnd_val: isize) -> Option<(i32, i32, i32, i32)> {
        if hwnd_val == 0 {
            return None;
        }
        let hwnd = hwnd_val as HWND;
        unsafe {
            if IsIconic(hwnd) != 0 {
                return None;
            }
            let mut r: RECT = std::mem::zeroed();
            if GetWindowRect(hwnd, &mut r) == 0 {
                return None;
            }
            let w = r.right - r.left;
            let h = r.bottom - r.top;
            if w < 80 || h < 60 || r.left < -16000 || r.top < -16000 {
                return None;
            }
            Some((r.left, r.top, w, h))
        }
    }

    /// Returns `(title, process_name, exe_path, icon_data_url)` for any window handle.
    pub fn get_window_basic_meta(hwnd_val: isize) -> (String, String, String, Option<String>) {
        if hwnd_val == 0 {
            return (String::new(), String::new(), String::new(), None);
        }
        let hwnd = hwnd_val as HWND;
        let title = window_title(hwnd);
        let (proc_name, exe_path) = process_info_from_hwnd(hwnd);
        let icon = extract_exe_icon_data_url(&exe_path);
        (title, proc_name, exe_path, icon)
    }

    /// Captures a downscaled live PNG data URL of a window using Win32 PrintWindow(PW_RENDERFULLCONTENT)
    /// so the macOS Genie Funnel animation warps the actual application window into the Dock Pill.
    pub fn capture_window_thumbnail_data_url(hwnd_val: isize, max_w: i32) -> Option<String> {
        if hwnd_val == 0 {
            return None;
        }
        type PrintWindowFn = unsafe extern "system" fn(HWND, *mut c_void, u32) -> BOOL;
        let hwnd = hwnd_val as HWND;
        unsafe {
            if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
                return None;
            }
            let mut r: RECT = std::mem::zeroed();
            if GetWindowRect(hwnd, &mut r) == 0 {
                return None;
            }
            let src_w = r.right - r.left;
            let src_h = r.bottom - r.top;
            if src_w < 80 || src_h < 60 || src_w > 7680 || src_h > 4320 {
                return None;
            }

            let user32 = LoadLibraryW(wide("user32.dll").as_ptr());
            if user32.is_null() {
                return None;
            }
            let print_win: Option<PrintWindowFn> =
                GetProcAddress(user32, b"PrintWindow\0".as_ptr()).map(|p| std::mem::transmute(p));
            let Some(print_win) = print_win else {
                FreeLibrary(user32);
                return None;
            };

            let screen_dc = GetDC(std::ptr::null_mut());
            if screen_dc.is_null() {
                FreeLibrary(user32);
                return None;
            }
            let src_dc = CreateCompatibleDC(screen_dc);
            let src_bmp = CreateCompatibleBitmap(screen_dc, src_w, src_h);
            if src_dc.is_null() || src_bmp.is_null() {
                if !src_bmp.is_null() {
                    DeleteObject(src_bmp);
                }
                if !src_dc.is_null() {
                    DeleteDC(src_dc);
                }
                ReleaseDC(std::ptr::null_mut(), screen_dc);
                FreeLibrary(user32);
                return None;
            }

            let old_src = SelectObject(src_dc, src_bmp);
            // PW_RENDERFULLCONTENT = 0x2 captures hardware-accelerated DWM/Chromium/WebView2 windows cleanly
            let ok = print_win(hwnd, src_dc, 0x0000_0002) != 0 || print_win(hwnd, src_dc, 0) != 0;

            let mut encoded: Option<String> = None;
            if ok {
                let target_w = src_w.min(max_w.max(120));
                let target_h = ((src_h as f64 * (target_w as f64 / src_w as f64)).round() as i32)
                    .clamp(72, 360);

                let dst_dc = CreateCompatibleDC(screen_dc);
                let dst_bmp = CreateCompatibleBitmap(screen_dc, target_w, target_h);
                if !dst_dc.is_null() && !dst_bmp.is_null() {
                    let old_dst = SelectObject(dst_dc, dst_bmp);
                    SetStretchBltMode(dst_dc, HALFTONE as i32);
                    let _ = StretchBlt(
                        dst_dc,
                        0,
                        0,
                        target_w,
                        target_h,
                        src_dc,
                        0,
                        0,
                        src_w,
                        src_h,
                        SRCCOPY,
                    );

                    let mut bmi: BITMAPINFO = std::mem::zeroed();
                    bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
                    bmi.bmiHeader.biWidth = target_w;
                    bmi.bmiHeader.biHeight = -target_h; // top-down
                    bmi.bmiHeader.biPlanes = 1;
                    bmi.bmiHeader.biBitCount = 32;
                    bmi.bmiHeader.biCompression = BI_RGB;

                    let mut bgra = vec![0u8; (target_w * target_h * 4) as usize];
                    let lines = GetDIBits(
                        dst_dc,
                        dst_bmp,
                        0,
                        target_h as u32,
                        bgra.as_mut_ptr() as *mut core::ffi::c_void,
                        &mut bmi,
                        DIB_RGB_COLORS,
                    );
                    if lines > 0 {
                        let mut non_black: usize = 0;
                        for px in bgra.chunks_exact_mut(4) {
                            px.swap(0, 2); // BGRA -> RGBA
                            px[3] = 255;
                            if px[0] > 8 || px[1] > 8 || px[2] > 8 {
                                non_black += 1;
                            }
                        }
                        // Reject empty/DRM all-black frames so UI falls back to crisp Liquid Glass card
                        if non_black > (target_w * target_h) as usize / 60 {
                            encoded = Some(encode_rgba_png_data_url(
                                target_w as u32,
                                target_h as u32,
                                &bgra,
                            ));
                        }
                    }

                    SelectObject(dst_dc, old_dst);
                }
                if !dst_bmp.is_null() {
                    DeleteObject(dst_bmp);
                }
                if !dst_dc.is_null() {
                    DeleteDC(dst_dc);
                }
            }

            SelectObject(src_dc, old_src);
            DeleteObject(src_bmp);
            DeleteDC(src_dc);
            ReleaseDC(std::ptr::null_mut(), screen_dc);
            FreeLibrary(user32);
            encoded
        }
    }

    unsafe extern "system" fn enum_trackable_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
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
        if process_name.eq_ignore_ascii_case("explorer.exe") {
            let cls = window_class_name(hwnd);
            if cls != "CabinetWClass" && cls != "ExploreWClass" {
                return 1;
            }
        }
        let is_minimized = IsIconic(hwnd) != 0;
        let mut r: RECT = std::mem::zeroed();
        let (left, top, width, height) = if !is_minimized && GetWindowRect(hwnd, &mut r) != 0 {
            (r.left, r.top, r.right - r.left, r.bottom - r.top)
        } else {
            (0, 0, 0, 0)
        };
        let list = &mut *(lparam as *mut Vec<WindowTrackSnapshot>);
        list.push(WindowTrackSnapshot {
            hwnd: hwnd as isize,
            left,
            top,
            width,
            height,
            title,
            process_name,
            exe_path,
            is_minimized,
        });
        1
    }

    /// Lightweight ~0.3ms window-state snapshot (no icon extraction) used to detect user minimize/restore events.
    pub fn snapshot_trackable_windows() -> Vec<WindowTrackSnapshot> {
        unsafe {
            let mut list: Vec<WindowTrackSnapshot> = Vec::with_capacity(24);
            EnumWindows(
                Some(enum_trackable_proc),
                &mut list as *mut Vec<WindowTrackSnapshot> as LPARAM,
            );
            list
        }
    }

    #[derive(Clone, Default)]
    struct BatteryStaticReport {
        design_capacity_mwh: u32,
        full_charge_capacity_mwh: u32,
        cycle_count: u32,
        full_charge_active_minutes: Option<u32>,
        design_active_minutes: Option<u32>,
    }

    #[derive(Clone, Default)]
    struct BatteryLiveSample {
        full_charge_capacity_mwh: u32,
        remaining_capacity_mwh: u32,
        discharge_rate_mw: u32,
        charge_rate_mw: u32,
        ema_discharge_mw: f64,
    }

    static BATTERY_STATIC_CACHE: OnceLock<Mutex<Option<(Instant, BatteryStaticReport)>>> =
        OnceLock::new();
    static BATTERY_STATIC_INFLIGHT: OnceLock<std::sync::atomic::AtomicBool> = OnceLock::new();
    static BATTERY_LIVE_CACHE: OnceLock<Mutex<Option<(Instant, BatteryLiveSample)>>> =
        OnceLock::new();
    static BATTERY_LIVE_INFLIGHT: OnceLock<std::sync::atomic::AtomicBool> = OnceLock::new();

    fn extract_xml_tag_value(xml: &str, tag: &str) -> Option<String> {
        let open = format!("<{tag}>");
        let close = format!("</{tag}>");
        let start = xml.find(&open)? + open.len();
        let rest = &xml[start..];
        let end = rest.find(&close)?;
        let val = rest[..end].trim();
        if val.is_empty() {
            None
        } else {
            Some(val.to_string())
        }
    }

    fn query_windows_battery_static_report() -> BatteryStaticReport {
        let mut rep = BatteryStaticReport::default();
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let tmp_path = std::env::temp_dir().join(format!("mymacos_batrep_{ts}.xml"));
        let out_arg = tmp_path.to_string_lossy().to_string();

        let ok = Command::new("powercfg")
            .args(["/batteryreport", "/xml", "/output", &out_arg])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);

        let xml_raw = if ok {
            std::fs::read_to_string(&tmp_path).ok()
        } else {
            None
        };
        let _ = std::fs::remove_file(&tmp_path);

        let Some(xml) = xml_raw else {
            return rep;
        };

        if let Some(bat_start) = xml.find("<Batteries") {
            let bat_slice = &xml[bat_start..];
            let bat_end = bat_slice.find("</Batteries>").unwrap_or(bat_slice.len());
            let bat_block = &bat_slice[..bat_end];
            if let Some(v) = extract_xml_tag_value(bat_block, "DesignCapacity")
                .and_then(|s| s.parse::<u32>().ok())
            {
                rep.design_capacity_mwh = v;
            }
            if let Some(v) = extract_xml_tag_value(bat_block, "FullChargeCapacity")
                .and_then(|s| s.parse::<u32>().ok())
            {
                rep.full_charge_capacity_mwh = v;
            }
            if let Some(v) = extract_xml_tag_value(bat_block, "CycleCount")
                .and_then(|s| s.parse::<u32>().ok())
            {
                rep.cycle_count = v;
            }
        }

        if let Some(re_start) = xml.find("<RuntimeEstimates") {
            let re_slice = &xml[re_start..];
            let re_end = re_slice
                .find("</RuntimeEstimates>")
                .unwrap_or(re_slice.len());
            let re_block = &re_slice[..re_end];

            if let Some(fc_start) = re_block.find("<FullChargeCapacity>") {
                let fc_slice = &re_block[fc_start..];
                let fc_end = fc_slice
                    .find("</FullChargeCapacity>")
                    .unwrap_or(fc_slice.len());
                if let Some(dur) = extract_xml_tag_value(&fc_slice[..fc_end], "ActiveRuntime") {
                    rep.full_charge_active_minutes = parse_iso8601_duration_minutes(&dur);
                }
            }
            if let Some(dc_start) = re_block.find("<DesignCapacity>") {
                let dc_slice = &re_block[dc_start..];
                let dc_end = dc_slice
                    .find("</DesignCapacity>")
                    .unwrap_or(dc_slice.len());
                if let Some(dur) = extract_xml_tag_value(&dc_slice[..dc_end], "ActiveRuntime") {
                    rep.design_active_minutes = parse_iso8601_duration_minutes(&dur);
                }
            }
        }

        rep
    }

    fn query_windows_battery_live_sample(prev_ema: f64) -> BatteryLiveSample {
        let script = r#"
$fc = (Get-CimInstance -Namespace root\WMI -ClassName BatteryFullChargedCapacity -ErrorAction SilentlyContinue | Select-Object -First 1).FullChargedCapacity
$st = Get-CimInstance -Namespace root\WMI -ClassName BatteryStatus -ErrorAction SilentlyContinue | Select-Object -First 1
[PSCustomObject]@{
  fc = if ($fc) { [uint32]$fc } else { 0 }
  rem = if ($st -and $st.RemainingCapacity) { [uint32]$st.RemainingCapacity } else { 0 }
  dr = if ($st -and $st.DischargeRate) { [uint32]$st.DischargeRate } else { 0 }
  cr = if ($st -and $st.ChargeRate) { [uint32]$st.ChargeRate } else { 0 }
} | ConvertTo-Json -Compress
"#;
        let mut sample = BatteryLiveSample {
            ema_discharge_mw: prev_ema,
            ..Default::default()
        };
        let Ok(out) = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return sample;
        };
        if !out.status.success() {
            return sample;
        }
        let raw = String::from_utf8_lossy(&out.stdout);
        let Ok(val) = serde_json::from_str::<serde_json::Value>(raw.trim()) else {
            return sample;
        };
        sample.full_charge_capacity_mwh =
            val.get("fc").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        sample.remaining_capacity_mwh =
            val.get("rem").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        sample.discharge_rate_mw = val.get("dr").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        sample.charge_rate_mw = val.get("cr").and_then(|v| v.as_u64()).unwrap_or(0) as u32;

        if (1000..=180_000).contains(&sample.discharge_rate_mw) {
            let cur = sample.discharge_rate_mw as f64;
            sample.ema_discharge_mw = if prev_ema > 500.0 {
                prev_ema * 0.65 + cur * 0.35
            } else {
                cur
            };
        }
        sample
    }

    pub fn prewarm_battery_telemetry() {
        let static_cache = BATTERY_STATIC_CACHE.get_or_init(|| Mutex::new(None));
        let rep = query_windows_battery_static_report();
        if let Ok(mut guard) = static_cache.lock() {
            *guard = Some((Instant::now(), rep));
        }
        let live_cache = BATTERY_LIVE_CACHE.get_or_init(|| Mutex::new(None));
        let sample = query_windows_battery_live_sample(0.0);
        if let Ok(mut guard) = live_cache.lock() {
            *guard = Some((Instant::now(), sample));
        }
    }

    fn trigger_battery_refresh_if_needed() {
        let static_cache = BATTERY_STATIC_CACHE.get_or_init(|| Mutex::new(None));
        let static_stale = static_cache
            .lock()
            .ok()
            .map(|g| {
                g.as_ref()
                    .map(|(ts, _)| ts.elapsed() > Duration::from_secs(900))
                    .unwrap_or(true)
            })
            .unwrap_or(true);

        if static_stale {
            let inflight = BATTERY_STATIC_INFLIGHT
                .get_or_init(|| std::sync::atomic::AtomicBool::new(false));
            if !inflight.swap(true, std::sync::atomic::Ordering::SeqCst) {
                std::thread::spawn(move || {
                    let rep = query_windows_battery_static_report();
                    let cache = BATTERY_STATIC_CACHE.get_or_init(|| Mutex::new(None));
                    if let Ok(mut guard) = cache.lock() {
                        *guard = Some((Instant::now(), rep));
                    }
                    if let Some(flag) = BATTERY_STATIC_INFLIGHT.get() {
                        flag.store(false, std::sync::atomic::Ordering::SeqCst);
                    }
                });
            }
        }

        let live_cache = BATTERY_LIVE_CACHE.get_or_init(|| Mutex::new(None));
        let (live_stale, prev_ema) = live_cache
            .lock()
            .ok()
            .map(|g| match g.as_ref() {
                Some((ts, s)) => (ts.elapsed() > Duration::from_secs(10), s.ema_discharge_mw),
                None => (true, 0.0),
            })
            .unwrap_or((true, 0.0));

        if live_stale {
            let inflight = BATTERY_LIVE_INFLIGHT
                .get_or_init(|| std::sync::atomic::AtomicBool::new(false));
            if !inflight.swap(true, std::sync::atomic::Ordering::SeqCst) {
                std::thread::spawn(move || {
                    let sample = query_windows_battery_live_sample(prev_ema);
                    let cache = BATTERY_LIVE_CACHE.get_or_init(|| Mutex::new(None));
                    if let Ok(mut guard) = cache.lock() {
                        *guard = Some((Instant::now(), sample));
                    }
                    if let Some(flag) = BATTERY_LIVE_INFLIGHT.get() {
                        flag.store(false, std::sync::atomic::Ordering::SeqCst);
                    }
                });
            }
        }
    }

    pub fn get_battery_telemetry() -> BatteryTelemetry {
        trigger_battery_refresh_if_needed();

        let mut pct: u8 = 100;
        let mut is_charging = true;
        let mut has_battery = true;
        let mut kernel_life_secs: Option<u32> = None;

        unsafe {
            let mut status: SYSTEM_POWER_STATUS = std::mem::zeroed();
            if GetSystemPowerStatus(&mut status) != 0 {
                if status.BatteryFlag == 128 {
                    has_battery = false;
                }
                pct = if status.BatteryLifePercent <= 100 {
                    status.BatteryLifePercent
                } else {
                    100
                };
                is_charging = status.ACLineStatus == 1;
                if status.BatteryLifeTime != u32::MAX && status.BatteryLifeTime >= 60 {
                    kernel_life_secs = Some(status.BatteryLifeTime);
                }
            }
        }

        if !has_battery {
            return BatteryTelemetry {
                percent: 100,
                is_charging: true,
                has_battery: false,
                health_percent: 100.0,
                estimate_short: "AC Power".into(),
                estimate_detail: "Desktop / AC Power (No Battery)".into(),
                estimate_source: "ac_only".into(),
                ..Default::default()
            };
        }

        let static_rep = BATTERY_STATIC_CACHE
            .get()
            .and_then(|c| c.lock().ok())
            .and_then(|g| g.as_ref().map(|(_, r)| r.clone()))
            .unwrap_or_default();

        let live = BATTERY_LIVE_CACHE
            .get()
            .and_then(|c| c.lock().ok())
            .and_then(|g| g.as_ref().map(|(_, s)| s.clone()))
            .unwrap_or_default();

        let design_mwh = static_rep.design_capacity_mwh;
        let full_mwh = if live.full_charge_capacity_mwh > 0 {
            live.full_charge_capacity_mwh
        } else {
            static_rep.full_charge_capacity_mwh
        };
        let remaining_mwh = if live.remaining_capacity_mwh > 0 {
            live.remaining_capacity_mwh
        } else if full_mwh > 0 {
            ((full_mwh as f64) * (pct as f64 / 100.0)).round() as u32
        } else {
            0
        };

        let health_percent = if design_mwh > 0 && full_mwh > 0 {
            ((full_mwh as f32 / design_mwh as f32) * 100.0).clamp(1.0, 100.0)
        } else {
            100.0
        };

        let full_charge_minutes: u32 = if let Some(fc_mins) = static_rep.full_charge_active_minutes
        {
            fc_mins.clamp(25, 2400)
        } else if let Some(dc_mins) = static_rep.design_active_minutes {
            ((dc_mins as f32) * (health_percent / 100.0))
                .round()
                .clamp(25.0, 2400.0) as u32
        } else if live.ema_discharge_mw >= 1500.0 && full_mwh > 0 {
            ((full_mwh as f64 / live.ema_discharge_mw) * 60.0)
                .round()
                .clamp(25.0, 2400.0) as u32
        } else {
            let full_wh = if full_mwh > 0 {
                full_mwh as f32 / 1000.0
            } else {
                60.0
            };
            ((full_wh / 8.5) * 60.0).round().clamp(45.0, 1440.0) as u32
        };

        let charge_ratio = if full_mwh > 0 && remaining_mwh > 0 {
            (remaining_mwh as f64 / full_mwh as f64).clamp(0.01, 1.0)
        } else {
            (pct as f64 / 100.0).clamp(0.01, 1.0)
        };
        let health_scaled_remaining = ((full_charge_minutes as f64) * charge_ratio)
            .round()
            .clamp(1.0, 2400.0) as u32;

        let mut remaining_minutes = Some(health_scaled_remaining);
        let mut time_to_full_minutes: Option<u32> = None;
        let mut power_watts: f32 = 0.0;
        let estimate_short: String;
        let estimate_detail: String;
        let estimate_source: String;

        if !is_charging {
            if (1000..=180_000).contains(&live.discharge_rate_mw) && remaining_mwh > 0 {
                let smooth_mw = if live.ema_discharge_mw >= 1000.0 {
                    live.ema_discharge_mw
                } else {
                    live.discharge_rate_mw as f64
                };
                power_watts = (live.discharge_rate_mw as f32) / 1000.0;
                let mut mins = ((remaining_mwh as f64 / smooth_mw) * 60.0)
                    .round()
                    .clamp(1.0, 2400.0) as u32;
                if let Some(k_secs) = kernel_life_secs {
                    let k_mins = (k_secs / 60).clamp(1, 2400);
                    mins = ((mins as f64 * 0.7) + (k_mins as f64 * 0.3)).round() as u32;
                }
                remaining_minutes = Some(mins);
                let hm = format_battery_duration_hm(mins);
                estimate_short = hm.clone();
                estimate_detail = format!("{hm} remaining ({power_watts:.1}W live draw)");
                estimate_source = "live_sensor".into();
            } else if let Some(k_secs) = kernel_life_secs {
                let mins = (k_secs / 60).clamp(1, 2400);
                remaining_minutes = Some(mins);
                let hm = format_battery_duration_hm(mins);
                estimate_short = hm.clone();
                estimate_detail = format!("{hm} remaining");
                estimate_source = "os_kernel".into();
            } else {
                let hm = format_battery_duration_hm(health_scaled_remaining);
                estimate_short = format!("~{hm}");
                estimate_detail = format!(
                    "~{hm} remaining ({:.1}% battery health)",
                    health_percent
                );
                estimate_source = "health_rated".into();
            }
        } else {
            let on_batt_hm = format_battery_duration_hm(health_scaled_remaining);
            if (1000..=250_000).contains(&live.charge_rate_mw)
                && full_mwh > remaining_mwh
                && pct < 99
            {
                power_watts = (live.charge_rate_mw as f32) / 1000.0;
                let deficit_mwh = (full_mwh - remaining_mwh) as f64;
                let ttf = ((deficit_mwh / live.charge_rate_mw as f64) * 60.0)
                    .round()
                    .clamp(1.0, 720.0) as u32;
                time_to_full_minutes = Some(ttf);
                let ttf_hm = format_battery_duration_hm(ttf);
                estimate_short = format!("{ttf_hm} to full");
                estimate_detail = format!(
                    "{ttf_hm} until full ({power_watts:.1}W) · ~{on_batt_hm} on battery"
                );
                estimate_source = "charging".into();
            } else {
                estimate_short = format!("~{on_batt_hm}");
                estimate_detail = format!(
                    "Plugged in · ~{on_batt_hm} est. on battery ({:.1}% health)",
                    health_percent
                );
                estimate_source = "health_rated".into();
            }
        }

        BatteryTelemetry {
            percent: pct,
            is_charging,
            has_battery: true,
            health_percent: (health_percent * 10.0).round() / 10.0,
            design_capacity_mwh: design_mwh,
            full_charge_capacity_mwh: full_mwh,
            remaining_capacity_mwh: remaining_mwh,
            cycle_count: static_rep.cycle_count,
            power_watts: (power_watts * 10.0).round() / 10.0,
            full_charge_minutes,
            remaining_minutes,
            time_to_full_minutes,
            estimate_short,
            estimate_detail,
            estimate_source,
        }
    }

    pub fn get_battery_info() -> (u8, bool) {
        let bt = get_battery_telemetry();
        (bt.percent, bt.is_charging)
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

    pub fn set_low_battery_mode_windows(enabled: bool) {
        let threshold = if enabled { "100" } else { "20" };
        std::thread::spawn(move || {
            let _ = Command::new("powercfg")
                .args([
                    "/setdcvalueindex",
                    "SCHEME_CURRENT",
                    "SUB_ENERGYSAVER",
                    "ESBATTTHRESHOLD",
                    threshold,
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            let _ = Command::new("powercfg")
                .args(["/setactive", "SCHEME_CURRENT"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        });
    }

    pub fn launch_target(target: &str) {
        let trimmed = target.trim();
        if trimmed.is_empty() {
            return;
        }
        if trimmed.to_lowercase().starts_with("shell:appsfolder\\") {
            let _ = Command::new("explorer.exe")
                .arg(trimmed)
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
            return;
        }
        let _ = Command::new("cmd")
            .args(["/C", "start", "", trimmed])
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

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct ComGuid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }

    const CLSID_MM_DEVICE_ENUMERATOR: ComGuid = ComGuid {
        data1: 0xBCDE0395,
        data2: 0xE52F,
        data3: 0x467C,
        data4: [0x8E, 0x3D, 0xC4, 0x57, 0x92, 0x91, 0x69, 0x2E],
    };
    const IID_IMM_DEVICE_ENUMERATOR: ComGuid = ComGuid {
        data1: 0xA95664D2,
        data2: 0x9614,
        data3: 0x4F35,
        data4: [0xA7, 0x46, 0xDE, 0x8D, 0xB6, 0x36, 0x17, 0xE6],
    };
    const IID_IAUDIO_ENDPOINT_VOLUME: ComGuid = ComGuid {
        data1: 0x5CDF2C82,
        data2: 0x841E,
        data3: 0x4546,
        data4: [0x97, 0x22, 0x0C, 0xF7, 0x40, 0x78, 0x22, 0x9A],
    };
    const GUID_NULL: ComGuid = ComGuid {
        data1: 0,
        data2: 0,
        data3: 0,
        data4: [0; 8],
    };

    /// Pure native Windows Core Audio COM access via ole32.dll (zero PowerShell overhead).
    unsafe fn with_audio_endpoint_volume<T, F: FnOnce(*mut c_void, *const *const c_void) -> T>(
        f: F,
    ) -> Option<T> {
        type CoInitExFn = unsafe extern "system" fn(*mut c_void, u32) -> i32;
        type CoUninitFn = unsafe extern "system" fn();
        type CoCreateFn = unsafe extern "system" fn(
            *const ComGuid,
            *mut c_void,
            u32,
            *const ComGuid,
            *mut *mut c_void,
        ) -> i32;
        type ReleaseFn = unsafe extern "system" fn(*mut c_void) -> u32;
        type GetDefaultEndpointFn =
            unsafe extern "system" fn(*mut c_void, u32, u32, *mut *mut c_void) -> i32;
        type ActivateFn = unsafe extern "system" fn(
            *mut c_void,
            *const ComGuid,
            u32,
            *mut c_void,
            *mut *mut c_void,
        ) -> i32;

        let ole32 = LoadLibraryW(wide("ole32.dll").as_ptr());
        if ole32.is_null() {
            return None;
        }
        let co_init: Option<CoInitExFn> = GetProcAddress(ole32, b"CoInitializeEx\0".as_ptr())
            .map(|p| std::mem::transmute(p));
        let co_uninit: Option<CoUninitFn> = GetProcAddress(ole32, b"CoUninitialize\0".as_ptr())
            .map(|p| std::mem::transmute(p));
        let co_create: Option<CoCreateFn> = GetProcAddress(ole32, b"CoCreateInstance\0".as_ptr())
            .map(|p| std::mem::transmute(p));

        let (Some(co_init), Some(co_uninit), Some(co_create)) = (co_init, co_uninit, co_create)
        else {
            FreeLibrary(ole32);
            return None;
        };

        // COINIT_MULTITHREADED = 0x0; S_OK (0) or S_FALSE (1) means we should CoUninitialize
        let hr_init = co_init(std::ptr::null_mut(), 0);
        let should_uninit = hr_init == 0 || hr_init == 1;

        let mut enumerator: *mut c_void = std::ptr::null_mut();
        // CLSCTX_ALL = 23
        let hr_enum = co_create(
            &CLSID_MM_DEVICE_ENUMERATOR,
            std::ptr::null_mut(),
            23,
            &IID_IMM_DEVICE_ENUMERATOR,
            &mut enumerator,
        );
        if hr_enum < 0 || enumerator.is_null() {
            if should_uninit {
                co_uninit();
            }
            FreeLibrary(ole32);
            return None;
        }

        let mut result = None;
        let enum_vtbl = *(enumerator as *const *const *const c_void);
        let get_default: GetDefaultEndpointFn = std::mem::transmute(*enum_vtbl.add(4));
        let mut device: *mut c_void = std::ptr::null_mut();
        // eRender = 0, eMultimedia = 1
        if get_default(enumerator, 0, 1, &mut device) >= 0 && !device.is_null() {
            let dev_vtbl = *(device as *const *const *const c_void);
            let activate: ActivateFn = std::mem::transmute(*dev_vtbl.add(3));
            let mut aev: *mut c_void = std::ptr::null_mut();
            if activate(
                device,
                &IID_IAUDIO_ENDPOINT_VOLUME,
                23,
                std::ptr::null_mut(),
                &mut aev,
            ) >= 0
                && !aev.is_null()
            {
                let aev_vtbl = *(aev as *const *const *const c_void);
                result = Some(f(aev, aev_vtbl));
                let rel_aev: ReleaseFn = std::mem::transmute(*aev_vtbl.add(2));
                rel_aev(aev);
            }
            let rel_dev: ReleaseFn = std::mem::transmute(*dev_vtbl.add(2));
            rel_dev(device);
        }

        let rel_enum: ReleaseFn = std::mem::transmute(*enum_vtbl.add(2));
        rel_enum(enumerator);
        if should_uninit {
            co_uninit();
        }
        FreeLibrary(ole32);
        result
    }

    /// Reads the live Windows master audio volume (0–100) via native Core Audio COM (<1ms).
    pub fn get_master_volume_native() -> Option<u8> {
        type GetScalarFn = unsafe extern "system" fn(*mut c_void, *mut f32) -> i32;
        unsafe {
            with_audio_endpoint_volume(|aev, vtbl| {
                let get_scalar: GetScalarFn = std::mem::transmute(*vtbl.add(9));
                let mut level: f32 = 0.0;
                if get_scalar(aev, &mut level) >= 0 {
                    Some((level.clamp(0.0, 1.0) * 100.0).round() as u8)
                } else {
                    None
                }
            })
            .flatten()
        }
    }

    /// Sets the Windows master audio volume (0–100) via native Core Audio COM (<1ms, zero PowerShell).
    pub fn set_volume_ps(percent: u8) {
        type SetScalarFn = unsafe extern "system" fn(*mut c_void, f32, *const ComGuid) -> i32;
        let scalar = (percent.clamp(0, 100) as f32) / 100.0;
        unsafe {
            let _ = with_audio_endpoint_volume(|aev, vtbl| {
                let set_scalar: SetScalarFn = std::mem::transmute(*vtbl.add(7));
                set_scalar(aev, scalar, &GUID_NULL)
            });
        }
    }

    static BRIGHTNESS_THROTTLE: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();

    /// Sets laptop/display brightness via WMI (throttled so fast slider drags never spawn extra processes).
    pub fn set_brightness_wmi(percent: u8) {
        let lock = BRIGHTNESS_THROTTLE.get_or_init(|| Mutex::new(None));
        if let Ok(mut guard) = lock.lock() {
            if let Some(last) = *guard {
                if last.elapsed() < Duration::from_millis(90) {
                    return;
                }
            }
            *guard = Some(Instant::now());
        }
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

    /// Toggles Windows 11 Dark/Light theme directly via native advapi32.dll Registry APIs (zero PowerShell).
    fn toggle_windows_dark_mode_native() {
        type RegOpenKeyExWFn = unsafe extern "system" fn(
            isize,
            *const u16,
            u32,
            u32,
            *mut isize,
        ) -> i32;
        type RegQueryValueExWFn = unsafe extern "system" fn(
            isize,
            *const u16,
            *mut u32,
            *mut u32,
            *mut u8,
            *mut u32,
        ) -> i32;
        type RegSetValueExWFn = unsafe extern "system" fn(
            isize,
            *const u16,
            u32,
            u32,
            *const u8,
            u32,
        ) -> i32;
        type RegCloseKeyFn = unsafe extern "system" fn(isize) -> i32;

        unsafe {
            let adv = LoadLibraryW(wide("advapi32.dll").as_ptr());
            if adv.is_null() {
                return;
            }
            let open_key: Option<RegOpenKeyExWFn> =
                GetProcAddress(adv, b"RegOpenKeyExW\0".as_ptr()).map(|p| std::mem::transmute(p));
            let query_val: Option<RegQueryValueExWFn> =
                GetProcAddress(adv, b"RegQueryValueExW\0".as_ptr()).map(|p| std::mem::transmute(p));
            let set_val: Option<RegSetValueExWFn> =
                GetProcAddress(adv, b"RegSetValueExW\0".as_ptr()).map(|p| std::mem::transmute(p));
            let close_key: Option<RegCloseKeyFn> =
                GetProcAddress(adv, b"RegCloseKey\0".as_ptr()).map(|p| std::mem::transmute(p));

            if let (Some(open_key), Some(query_val), Some(set_val), Some(close_key)) =
                (open_key, query_val, set_val, close_key)
            {
                const HKEY_CURRENT_USER: isize = -2147483647isize; // 0x80000001
                const KEY_READ_WRITE: u32 = 0x20019 | 0x20006;
                const REG_DWORD: u32 = 4;
                let subkey = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize");
                let mut hkey: isize = 0;
                if open_key(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ_WRITE, &mut hkey) == 0 {
                    let apps_name = wide("AppsUseLightTheme");
                    let sys_name = wide("SystemUsesLightTheme");
                    let mut cur: u32 = 0;
                    let mut sz: u32 = std::mem::size_of::<u32>() as u32;
                    let mut ty: u32 = 0;
                    let _ = query_val(
                        hkey,
                        apps_name.as_ptr(),
                        std::ptr::null_mut(),
                        &mut ty,
                        &mut cur as *mut u32 as *mut u8,
                        &mut sz,
                    );
                    let next: u32 = if cur == 1 { 0 } else { 1 };
                    let _ = set_val(
                        hkey,
                        apps_name.as_ptr(),
                        0,
                        REG_DWORD,
                        &next as *const u32 as *const u8,
                        std::mem::size_of::<u32>() as u32,
                    );
                    let _ = set_val(
                        hkey,
                        sys_name.as_ptr(),
                        0,
                        REG_DWORD,
                        &next as *const u32 as *const u8,
                        std::mem::size_of::<u32>() as u32,
                    );
                    close_key(hkey);
                }
            }
            FreeLibrary(adv);
        }
    }

    /// Returns the physical screen coordinates of the mouse cursor (for multi-monitor Dock follow).
    pub fn get_cursor_pos_physical() -> Option<(i32, i32)> {
        unsafe {
            let mut pt: POINT = std::mem::zeroed();
            if GetCursorPos(&mut pt) != 0 {
                Some((pt.x, pt.y))
            } else {
                None
            }
        }
    }

    /// Detects whether an exclusive DirectX/Vulkan fullscreen game or borderless fullscreen video/app is active.
    pub fn is_fullscreen_app_active() -> bool {
        unsafe {
            let mut quns: i32 = 0;
            if SHQueryUserNotificationState(&mut quns) == 0 {
                if quns == QUNS_RUNNING_D3D_FULL_SCREEN || quns == QUNS_PRESENTATION_MODE {
                    return true;
                }
            }

            let fg = GetForegroundWindow();
            if fg.is_null() || IsWindowVisible(fg) == 0 || IsIconic(fg) != 0 {
                return false;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut pid);
            if pid == 0 || pid == std::process::id() {
                return false;
            }
            let cls = window_class_name(fg);
            if matches!(
                cls.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
                    | "NotifyIconOverflowWindow"
                    | "TopLevelWindowForOverflowXamlIsland"
            ) {
                return false;
            }

            let mut win_rect: RECT = std::mem::zeroed();
            if GetWindowRect(fg, &mut win_rect) == 0 {
                return false;
            }
            let mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
            if mon.is_null() {
                return false;
            }
            let mut mi: MONITORINFO = std::mem::zeroed();
            mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
            if GetMonitorInfoW(mon, &mut mi) == 0 {
                return false;
            }
            let m = mi.rcMonitor;
            let mon_w = m.right - m.left;
            let mon_h = m.bottom - m.top;
            if mon_w < 640 || mon_h < 400 {
                return false;
            }
            // Borderless fullscreen or fullscreen browser video covers the full monitor bounds
            // (including the top 32px AppBar edge, whereas normal maximized windows stop below AppBar)
            let covers_full_monitor = win_rect.left <= m.left + 2
                && win_rect.top <= m.top + 2
                && win_rect.right >= m.right - 2
                && win_rect.bottom >= m.bottom - 2;
            covers_full_monitor
        }
    }

    unsafe fn send_key_chord(modifiers: &[u16], key: u16) {
        let make = |vk: u16, flags: u32| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let mut inputs = Vec::with_capacity(modifiers.len() * 2 + 2);
        for &m in modifiers {
            inputs.push(make(m, 0));
        }
        inputs.push(make(key, 0));
        inputs.push(make(key, KEYEVENTF_KEYUP));
        for &m in modifiers.iter().rev() {
            inputs.push(make(m, KEYEVENTF_KEYUP));
        }
        SendInput(
            inputs.len() as u32,
            inputs.as_ptr(),
            std::mem::size_of::<INPUT>() as i32,
        );
    }

    /// Executes a macOS-style File/Edit/View/Go/Window/Help command against the user's active Windows app.
    pub fn send_app_menu_command(hwnd_val: isize, command: &str) {
        let cmd = command.to_string();
        std::thread::spawn(move || {
            if hwnd_val != 0 {
                let hwnd = hwnd_val as HWND;
                unsafe {
                    if IsWindowVisible(hwnd) != 0 {
                        if cmd == "minimize" {
                            ShowWindow(hwnd, SW_MINIMIZE);
                            return;
                        }
                        if cmd == "maximize" {
                            if IsZoomed(hwnd) != 0 {
                                ShowWindow(hwnd, SW_RESTORE);
                            } else {
                                ShowWindow(hwnd, SW_MAXIMIZE);
                            }
                            SetForegroundWindow(hwnd);
                            return;
                        }
                        if cmd == "close_window" {
                            PostMessageW(hwnd, WM_CLOSE, 0, 0);
                            return;
                        }
                        if IsIconic(hwnd) != 0 {
                            ShowWindow(hwnd, SW_RESTORE);
                        }
                        SetForegroundWindow(hwnd);
                    }
                }
                // Brief settle so Windows routes SendInput straight into the refocused app
                std::thread::sleep(Duration::from_millis(55));
            }

            unsafe {
                match cmd.as_str() {
                    "new_window" => send_key_chord(&[VK_CONTROL], b'N' as u16),
                    "new_tab" => send_key_chord(&[VK_CONTROL], b'T' as u16),
                    "open_file" => send_key_chord(&[VK_CONTROL], b'O' as u16),
                    "save" => send_key_chord(&[VK_CONTROL], b'S' as u16),
                    "print" => send_key_chord(&[VK_CONTROL], b'P' as u16),
                    "close_tab" => send_key_chord(&[VK_CONTROL], b'W' as u16),
                    "close_window" => send_key_chord(&[VK_MENU], VK_F4),
                    "undo" => send_key_chord(&[VK_CONTROL], b'Z' as u16),
                    "redo" => send_key_chord(&[VK_CONTROL], b'Y' as u16),
                    "cut" => send_key_chord(&[VK_CONTROL], b'X' as u16),
                    "copy" => send_key_chord(&[VK_CONTROL], b'C' as u16),
                    "paste" => send_key_chord(&[VK_CONTROL], b'V' as u16),
                    "select_all" => send_key_chord(&[VK_CONTROL], b'A' as u16),
                    "find" => send_key_chord(&[VK_CONTROL], b'F' as u16),
                    "reload" => send_key_chord(&[VK_CONTROL], b'R' as u16),
                    "zoom_in" => send_key_chord(&[VK_CONTROL], VK_OEM_PLUS),
                    "zoom_out" => send_key_chord(&[VK_CONTROL], VK_OEM_MINUS),
                    "zoom_reset" => send_key_chord(&[VK_CONTROL], b'0' as u16),
                    "fullscreen" => send_key_chord(&[], VK_F11),
                    "go_back" => send_key_chord(&[VK_MENU], VK_LEFT),
                    "go_forward" => send_key_chord(&[VK_MENU], VK_RIGHT),
                    "snap_left" => send_key_chord(&[VK_LWIN], VK_LEFT),
                    "snap_right" => send_key_chord(&[VK_LWIN], VK_RIGHT),
                    "snap_top" => send_key_chord(&[VK_LWIN], VK_UP),
                    "snap_bottom" => send_key_chord(&[VK_LWIN], VK_DOWN),
                    "mission_control" => trigger_mission_control(),
                    "app_help" => send_key_chord(&[], VK_F1),
                    _ => {}
                }
            }
        });
    }

    fn compare_semver_newer(latest: &str, current: &str) -> bool {
        let parse = |s: &str| -> Vec<u32> {
            s.trim()
                .trim_start_matches(['v', 'V'])
                .split('.')
                .map(|p| {
                    p.chars()
                        .take_while(|c| c.is_ascii_digit())
                        .collect::<String>()
                        .parse::<u32>()
                        .unwrap_or(0)
                })
                .collect()
        };
        let a = parse(latest);
        let b = parse(current);
        let max_len = a.len().max(b.len());
        for i in 0..max_len {
            let av = *a.get(i).unwrap_or(&0);
            let bv = *b.get(i).unwrap_or(&0);
            if av != bv {
                return av > bv;
            }
        }
        false
    }

    /// Checks GitHub Releases (and latest successful Actions build) via Windows 11 built-in curl.exe.
    pub fn check_for_updates() -> UpdateCheckResult {
        let current_version = env!("CARGO_PKG_VERSION").to_string();
        let fallback_url = "https://github.com/SilentHunter629/mymacOS/actions".to_string();

        // 1. Check latest GitHub Release first (supports direct 1-click .exe/.msi download)
        if let Ok(out) = Command::new("curl.exe")
            .args([
                "-sL",
                "--max-time",
                "8",
                "-H",
                "Accept: application/vnd.github+json",
                "-H",
                "User-Agent: mymacOS-Updater",
                "https://api.github.com/repos/SilentHunter629/mymacOS/releases/latest",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if out.status.success() {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                    if let Some(tag) = val.get("tag_name").and_then(|v| v.as_str()) {
                        let clean_latest = tag.trim().trim_start_matches(['v', 'V']).to_string();
                        let title = val
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or(tag)
                            .to_string();
                        let notes = val
                            .get("body")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .chars()
                            .take(600)
                            .collect::<String>();
                        let html_url = val
                            .get("html_url")
                            .and_then(|v| v.as_str())
                            .unwrap_or(&fallback_url)
                            .to_string();
                        let published_at = val
                            .get("published_at")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();

                        let mut direct_asset: Option<String> = None;
                        if let Some(assets) = val.get("assets").and_then(|v| v.as_array()) {
                            for asset in assets {
                                let name = asset
                                    .get("name")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_lowercase();
                                let dl = asset
                                    .get("browser_download_url")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("");
                                if name.ends_with(".exe") && !dl.is_empty() {
                                    direct_asset = Some(dl.to_string());
                                    break;
                                }
                                if direct_asset.is_none() && name.ends_with(".msi") && !dl.is_empty() {
                                    direct_asset = Some(dl.to_string());
                                }
                            }
                        }

                        let update_available = compare_semver_newer(&clean_latest, &current_version);
                        return UpdateCheckResult {
                            current_version,
                            latest_version: clean_latest,
                            update_available,
                            release_title: title,
                            release_notes: notes,
                            download_url: direct_asset.clone().unwrap_or(html_url),
                            has_direct_installer: direct_asset.is_some(),
                            published_at,
                            source_kind: "release".into(),
                        };
                    }
                }
            }
        }

        // 2. Fallback: query latest successful Windows Installer CI build on main
        if let Ok(out) = Command::new("curl.exe")
            .args([
                "-sL",
                "--max-time",
                "8",
                "-H",
                "Accept: application/vnd.github+json",
                "-H",
                "User-Agent: mymacOS-Updater",
                "https://api.github.com/repos/SilentHunter629/mymacOS/actions/workflows/build-windows.yml/runs?branch=main&status=success&per_page=1",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if out.status.success() {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                    if let Some(run) = val
                        .get("workflow_runs")
                        .and_then(|v| v.as_array())
                        .and_then(|arr| arr.first())
                    {
                        let sha = run
                            .get("head_sha")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .chars()
                            .take(7)
                            .collect::<String>();
                        let title = run
                            .get("display_title")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Latest Windows Build")
                            .to_string();
                        let run_url = run
                            .get("html_url")
                            .and_then(|v| v.as_str())
                            .unwrap_or(&fallback_url)
                            .to_string();
                        let updated_at = run
                            .get("updated_at")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        return UpdateCheckResult {
                            current_version: current_version.clone(),
                            latest_version: if sha.is_empty() {
                                current_version
                            } else {
                                format!("main-{sha}")
                            },
                            update_available: true,
                            release_title: title,
                            release_notes: "Latest verified Windows 11 installer build is ready on GitHub Actions. Tag a release (e.g. v0.2.0) for 1-click direct .exe updates.".into(),
                            download_url: run_url,
                            has_direct_installer: false,
                            published_at: updated_at,
                            source_kind: "actions".into(),
                        };
                    }
                }
            }
        }

        UpdateCheckResult {
            current_version: current_version.clone(),
            latest_version: current_version,
            update_available: false,
            release_title: "Up to Date".into(),
            release_notes: "Could not reach GitHub right now. Check your internet connection or open GitHub Releases manually.".into(),
            download_url: fallback_url,
            has_direct_installer: false,
            published_at: String::new(),
            source_kind: "offline".into(),
        }
    }

    /// Downloads a direct GitHub Release .exe/.msi installer into %TEMP% and launches it,
    /// or opens the release/Actions page in the browser if no direct installer asset URL was given.
    pub fn download_and_run_update(url: &str) -> Result<String, String> {
        let trimmed = url.trim();
        let allowed = trimmed.starts_with("https://github.com/SilentHunter629/mymacOS/")
            || trimmed.starts_with("https://objects.githubusercontent.com/");
        if !allowed {
            return Err("Update URL is not from SilentHunter629/mymacOS.".into());
        }
        let lower = trimmed.to_lowercase();
        if lower.ends_with(".exe") || lower.ends_with(".msi") {
            let ext = if lower.ends_with(".msi") { "msi" } else { "exe" };
            let dest = std::env::temp_dir().join(format!("mymacOS-Update-Installer.{ext}"));
            let dest_str = dest.to_string_lossy().to_string();
            let out = Command::new("curl.exe")
                .args(["-fL", "--max-time", "120", "-o", &dest_str, trimmed])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map_err(|e| format!("Failed to start download: {e}"))?;
            if !out.status.success() {
                return Err("Failed to download installer from GitHub Release.".into());
            }
            launch_target(&dest_str);
            Ok("Installer downloaded and launched.".into())
        } else {
            launch_target(trimmed);
            Ok("Opened latest build page in your browser.".into())
        }
    }

    pub fn execute_system_action(action: &str) {
        match action {
            "lock" => unsafe {
                LockWorkStation();
            },
            "mission_control" => trigger_mission_control(),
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
            "explorer_desktop" => {
                if let Ok(profile) = std::env::var("USERPROFILE") {
                    launch_target(&format!("{profile}\\Desktop"));
                } else {
                    launch_target("explorer.exe");
                }
            }
            "explorer_downloads" => {
                if let Ok(profile) = std::env::var("USERPROFILE") {
                    launch_target(&format!("{profile}\\Downloads"));
                } else {
                    launch_target("explorer.exe");
                }
            }
            "explorer_documents" => {
                if let Ok(profile) = std::env::var("USERPROFILE") {
                    launch_target(&format!("{profile}\\Documents"));
                } else {
                    launch_target("explorer.exe");
                }
            }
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
            "windows_notifications" => {
                unsafe {
                    send_key_chord(&[VK_LWIN], VK_N);
                }
            }
            "toggle_windows_dark_mode" => toggle_windows_dark_mode_native(),
            _ => {}
        }
    }

    fn classify_app_category(name: &str, parent_folder: &str) -> String {
        let n = name.to_lowercase();
        let f = parent_folder.to_lowercase();
        let combined = format!("{n} {f}");

        if combined.contains("edge")
            || combined.contains("chrome")
            || combined.contains("firefox")
            || combined.contains("brave")
            || combined.contains("opera")
            || combined.contains("vivaldi")
            || combined.contains("arc ")
            || n == "arc"
            || combined.contains("browser")
        {
            return "Browsers".into();
        }
        if combined.contains("discord")
            || combined.contains("slack")
            || combined.contains("teams")
            || combined.contains("zoom")
            || combined.contains("whatsapp")
            || combined.contains("phone link")
            || combined.contains("outlook")
            || combined.contains("mail")
            || combined.contains("skype")
            || combined.contains("telegram")
            || combined.contains("signal")
            || combined.contains("messages")
            || combined.contains("messenger")
        {
            return "Communication".into();
        }
        if combined.contains("steam")
            || combined.contains("epic games")
            || combined.contains("xbox")
            || combined.contains("battle.net")
            || combined.contains("riot")
            || combined.contains("ubisoft")
            || combined.contains("ea app")
            || combined.contains("gog galaxy")
            || combined.contains("minecraft")
            || combined.contains("roblox")
            || combined.contains("geforce")
            || combined.contains("nvidia app")
            || combined.contains("razer")
            || combined.contains("logitech g")
            || combined.contains("steelseries")
            || combined.contains("game")
        {
            return "Games".into();
        }
        if combined.contains("photoshop")
            || combined.contains("illustrator")
            || combined.contains("premiere")
            || combined.contains("after effects")
            || combined.contains("lightroom")
            || combined.contains("adobe")
            || combined.contains("blender")
            || combined.contains("figma")
            || combined.contains("gimp")
            || combined.contains("canva")
            || combined.contains("obs")
            || combined.contains("davinci")
            || combined.contains("audacity")
            || combined.contains("clipchamp")
            || combined.contains("paint")
            || combined.contains("snipping")
            || combined.contains("krita")
            || combined.contains("inkscape")
        {
            return "Creative".into();
        }
        if combined.contains("visual studio")
            || combined.contains("vs code")
            || combined.contains("cursor")
            || combined.contains("jetbrains")
            || combined.contains("pycharm")
            || combined.contains("intellij")
            || combined.contains("webstorm")
            || combined.contains("android studio")
            || combined.contains("git")
            || combined.contains("terminal")
            || combined.contains("powershell")
            || combined.contains("command prompt")
            || combined.contains("docker")
            || combined.contains("python")
            || combined.contains("node")
            || combined.contains("postman")
            || combined.contains("wsl")
            || combined.contains("ubuntu")
            || combined.contains("developer")
            || combined.contains("sdk")
        {
            return "Developer".into();
        }
        if combined.contains("spotify")
            || combined.contains("apple music")
            || combined.contains("itunes")
            || combined.contains("vlc")
            || combined.contains("media player")
            || combined.contains("music")
            || combined.contains("netflix")
            || combined.contains("prime video")
            || combined.contains("hulu")
            || combined.contains("disney")
            || combined.contains("photos")
            || combined.contains("camera")
            || combined.contains("sound recorder")
            || combined.contains("dolby")
            || combined.contains("tidal")
            || combined.contains("youtube")
        {
            return "Media".into();
        }
        if combined.contains("word")
            || combined.contains("excel")
            || combined.contains("powerpoint")
            || combined.contains("onenote")
            || combined.contains("office")
            || combined.contains("microsoft 365")
            || combined.contains("notion")
            || combined.contains("obsidian")
            || combined.contains("acrobat")
            || combined.contains("pdf")
            || combined.contains("notepad")
            || combined.contains("calendar")
            || combined.contains("clock")
            || combined.contains("calculator")
            || combined.contains("todo")
            || combined.contains("libreoffice")
            || combined.contains("sticky notes")
        {
            return "Productivity".into();
        }
        if combined.contains("explorer")
            || combined.contains("task manager")
            || combined.contains("settings")
            || combined.contains("control panel")
            || combined.contains("lenovo")
            || combined.contains("nvidia control")
            || combined.contains("device manager")
            || combined.contains("disk")
            || combined.contains("registry")
            || combined.contains("security")
            || combined.contains("defender")
            || combined.contains("administrative")
            || combined.contains("windows tools")
            || combined.contains("system")
        {
            return "System".into();
        }
        "Utilities".into()
    }

    fn collect_shortcuts(dir: &Path, parent_folder: &str, out: &mut Vec<InstalledApp>, depth: u8) {
        if depth > 3 {
            return;
        }
        let Ok(entries) = std::fs::read_dir(dir) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let folder_name = path
                    .file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or(parent_folder);
                collect_shortcuts(&path, folder_name, out, depth + 1);
            } else if path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("lnk"))
                .unwrap_or(false)
            {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    let lower = stem.to_lowercase();
                    if !lower.contains("uninstall")
                        && !lower.contains("readme")
                        && !lower.contains("help")
                        && !lower.contains("documentation")
                        && !lower.contains("release notes")
                    {
                        let path_str = path.to_string_lossy().to_string();
                        let category = classify_app_category(stem, parent_folder);
                        let icon_data_url = extract_file_icon_data_url(&path_str);
                        out.push(InstalledApp {
                            name: stem.to_string(),
                            path: path_str,
                            category,
                            icon_data_url,
                        });
                    }
                }
            }
        }
    }

    fn extract_xml_attr(xml: &str, attr_name: &str) -> Option<String> {
        let needle = format!("{attr_name}=\"");
        let start = xml.find(&needle)? + needle.len();
        let rest = &xml[start..];
        let end = rest.find('"')?;
        let val = rest[..end].trim();
        if val.is_empty() {
            None
        } else {
            Some(val.to_string())
        }
    }

    fn extract_xml_tag_text(xml: &str, tag: &str) -> Option<String> {
        let open = format!("<{tag}>");
        let close = format!("</{tag}>");
        let start = xml.find(&open)? + open.len();
        let rest = &xml[start..];
        let end = rest.find(&close)?;
        let val = rest[..end].trim();
        if val.is_empty() {
            None
        } else {
            Some(val.to_string())
        }
    }

    fn resolve_appx_logo_file(install_root: &Path, rel_logo: &str) -> Option<std::path::PathBuf> {
        let normalized = rel_logo.replace('/', "\\");
        let direct = install_root.join(&normalized);
        if direct.is_file() {
            return Some(direct);
        }
        let parent = direct.parent()?;
        let stem = direct.file_stem()?.to_string_lossy().to_lowercase();
        let Ok(entries) = std::fs::read_dir(parent) else {
            return None;
        };

        let mut best: Option<(i32, std::path::PathBuf)> = None;
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_default();
            if ext != "png" && ext != "jpg" && ext != "jpeg" {
                continue;
            }
            let fname = path
                .file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.to_lowercase())
                .unwrap_or_default();
            if !fname.starts_with(&stem) {
                continue;
            }
            // Ensure stem boundary (exact match or followed by '.' / '_' / '-')
            if let Some(next_ch) = fname.as_bytes().get(stem.len()) {
                if !matches!(*next_ch, b'.' | b'_' | b'-') {
                    continue;
                }
            }

            let mut score = 50;
            if fname.contains("contrast-") {
                score -= 60;
            }
            if fname.contains("lightunplated") {
                score -= 15;
            }
            if fname.contains("altform-unplated") {
                score += 18;
            }
            if fname.contains("targetsize-48") || fname.contains("targetsize-64") {
                score += 24;
            } else if fname.contains("targetsize-32") || fname.contains("targetsize-40") {
                score += 16;
            } else if fname.contains("targetsize-16") || fname.contains("targetsize-20") {
                score -= 20;
            } else if fname.contains("scale-200") {
                score += 22;
            } else if fname.contains("scale-150") {
                score += 18;
            } else if fname.contains("scale-125") {
                score += 14;
            } else if fname.contains("scale-100") {
                score += 10;
            }

            match &best {
                Some((best_score, _)) if score <= *best_score => {}
                _ => best = Some((score, path)),
            }
        }
        best.map(|(_, p)| p)
    }

    fn extract_appx_icon_data_url(install_location: &str) -> Option<String> {
        let loc = install_location.trim();
        if loc.is_empty() {
            return None;
        }
        let cache_key = format!("appx:{}", loc.to_lowercase());
        let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some(hit) = guard.get(&cache_key) {
                return hit.clone();
            }
        }

        let root = Path::new(loc);
        let manifest_path = root.join("AppxManifest.xml");
        let result = std::fs::read_to_string(&manifest_path).ok().and_then(|xml| {
            let candidates = [
                extract_xml_attr(&xml, "Square44x44Logo"),
                extract_xml_attr(&xml, "Square150x150Logo"),
                extract_xml_tag_text(&xml, "Logo"),
            ];
            for rel in candidates.into_iter().flatten() {
                if let Some(img_path) = resolve_appx_logo_file(root, &rel) {
                    if let Ok(bytes) = std::fs::read(&img_path) {
                        if !bytes.is_empty() && bytes.len() <= 262_144 {
                            let mime = if bytes.starts_with(b"\x89PNG") {
                                "image/png"
                            } else if bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] == 0xD8 {
                                "image/jpeg"
                            } else {
                                continue;
                            };
                            return Some(format!("data:{mime};base64,{}", base64_encode(&bytes)));
                        }
                    }
                }
            }
            None
        });

        if let Ok(mut guard) = cache.lock() {
            guard.insert(cache_key, result.clone());
        }
        result
    }

    fn collect_windows_start_apps(apps: &mut Vec<InstalledApp>) {
        let script = r#"
$apps = @(Get-StartApps -ErrorAction SilentlyContinue | ForEach-Object {
  [PSCustomObject]@{ n = [string]$_.Name; id = [string]$_.AppID }
})
$pkgs = @{}
Get-AppxPackage -ErrorAction SilentlyContinue | ForEach-Object {
  if ($_.PackageFamilyName -and $_.InstallLocation) {
    $pkgs[$_.PackageFamilyName] = [string]$_.InstallLocation
  }
}
[PSCustomObject]@{ apps = $apps; pkgs = $pkgs } | ConvertTo-Json -Compress -Depth 3
"#;

        let Ok(out) = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return;
        };
        if !out.status.success() {
            return;
        }
        let raw = String::from_utf8_lossy(&out.stdout);
        let Ok(val) = serde_json::from_str::<serde_json::Value>(raw.trim()) else {
            return;
        };

        let mut pkg_map: HashMap<String, String> = HashMap::new();
        if let Some(obj) = val.get("pkgs").and_then(|v| v.as_object()) {
            for (k, v) in obj {
                if let Some(loc) = v.as_str() {
                    pkg_map.insert(k.to_lowercase(), loc.to_string());
                }
            }
        }

        let mut name_to_idx: HashMap<String, usize> = HashMap::new();
        for (idx, existing) in apps.iter().enumerate() {
            name_to_idx.insert(existing.name.to_lowercase(), idx);
        }

        let Some(arr) = val.get("apps").and_then(|v| v.as_array()) else {
            return;
        };

        for item in arr {
            let name = item
                .get("n")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let app_id = item
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if name.is_empty() || app_id.is_empty() {
                continue;
            }

            let lower = name.to_lowercase();
            if lower.contains("uninstall")
                || lower.contains("readme")
                || lower.contains("help")
                || lower.contains("documentation")
                || lower.contains("release notes")
                || lower.contains("setup wizard")
            {
                continue;
            }

            let appx_icon = app_id
                .split_once('!')
                .and_then(|(family, _)| pkg_map.get(&family.to_lowercase()))
                .and_then(|loc| extract_appx_icon_data_url(loc));

            if let Some(&existing_idx) = name_to_idx.get(&lower) {
                if apps[existing_idx].icon_data_url.is_none() && appx_icon.is_some() {
                    apps[existing_idx].icon_data_url = appx_icon;
                }
                continue;
            }

            let id_lower = app_id.to_lowercase();
            let launch_path = if id_lower.starts_with("http://")
                || id_lower.starts_with("https://")
                || id_lower.starts_with("steam://")
                || id_lower.starts_with("ms-")
            {
                app_id.to_string()
            } else {
                format!("shell:AppsFolder\\{app_id}")
            };

            let icon_data_url = appx_icon.or_else(|| {
                if Path::new(app_id).is_file() {
                    extract_file_icon_data_url(app_id)
                } else {
                    None
                }
            });

            let category = classify_app_category(name, app_id);
            name_to_idx.insert(lower, apps.len());
            apps.push(InstalledApp {
                name: name.to_string(),
                path: launch_path,
                category,
                icon_data_url,
            });
        }
    }

    pub fn scan_start_menu_apps() -> Vec<InstalledApp> {
        let cache = START_MENU_CACHE.get_or_init(|| Mutex::new(None));
        if let Ok(guard) = cache.lock() {
            if let Some((ts, cached)) = guard.as_ref() {
                if ts.elapsed() < Duration::from_secs(90) {
                    return cached.clone();
                }
            }
        }

        let mut apps = vec![
            InstalledApp {
                name: "File Explorer".into(),
                path: "explorer.exe".into(),
                category: "System".into(),
                icon_data_url: extract_file_icon_data_url("C:\\Windows\\explorer.exe"),
            },
            InstalledApp {
                name: "Windows Terminal".into(),
                path: "wt.exe".into(),
                category: "Developer".into(),
                icon_data_url: None,
            },
            InstalledApp {
                name: "Task Manager".into(),
                path: "taskmgr.exe".into(),
                category: "System".into(),
                icon_data_url: extract_file_icon_data_url("C:\\Windows\\System32\\Taskmgr.exe"),
            },
            InstalledApp {
                name: "Windows Settings".into(),
                path: "ms-settings:".into(),
                category: "System".into(),
                icon_data_url: None,
            },
            InstalledApp {
                name: "Calculator".into(),
                path: "calc.exe".into(),
                category: "Productivity".into(),
                icon_data_url: extract_file_icon_data_url("C:\\Windows\\System32\\calc.exe"),
            },
            InstalledApp {
                name: "Notepad".into(),
                path: "notepad.exe".into(),
                category: "Productivity".into(),
                icon_data_url: extract_file_icon_data_url("C:\\Windows\\System32\\notepad.exe"),
            },
            InstalledApp {
                name: "Paint".into(),
                path: "mspaint.exe".into(),
                category: "Creative".into(),
                icon_data_url: extract_file_icon_data_url("C:\\Windows\\System32\\mspaint.exe"),
            },
            InstalledApp {
                name: "Snipping Tool".into(),
                path: "ms-screenclip:".into(),
                category: "Creative".into(),
                icon_data_url: None,
            },
            InstalledApp {
                name: "Microsoft Store".into(),
                path: "ms-windows-store:".into(),
                category: "System".into(),
                icon_data_url: None,
            },
        ];

        if let Ok(program_data) = std::env::var("ProgramData") {
            let p = Path::new(&program_data).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, "", &mut apps, 0);
        }
        if let Ok(app_data) = std::env::var("APPDATA") {
            let p = Path::new(&app_data).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, "", &mut apps, 0);
        }

        // Also index all Windows 11 StartApps (Microsoft Store / MSIX / UWP apps like Apple Music & Spotify)
        collect_windows_start_apps(&mut apps);

        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        apps.dedup_by(|a, b| a.name.eq_ignore_ascii_case(&b.name));

        if let Ok(mut guard) = cache.lock() {
            *guard = Some((Instant::now(), apps.clone()));
        }
        apps
    }

    fn friendly_media_source(aumid: &str) -> (String, String) {
        let lower = aumid.to_lowercase();
        if lower.contains("spotify") {
            return ("Spotify".into(), "#1db954".into());
        }
        if lower.contains("applemusic") || lower.contains("apple music") || lower.contains("itunes") {
            return ("Apple Music".into(), "#fa233b".into());
        }
        if lower.contains("msedge") || lower.contains("edge") {
            return ("Microsoft Edge".into(), "#0a84ff".into());
        }
        if lower.contains("chrome") {
            return ("Google Chrome".into(), "#4285f4".into());
        }
        if lower.contains("firefox") {
            return ("Firefox".into(), "#ff7139".into());
        }
        if lower.contains("brave") {
            return ("Brave".into(), "#fb542b".into());
        }
        if lower.contains("opera") {
            return ("Opera".into(), "#ff1b2d".into());
        }
        if lower.contains("zunemusic") || lower.contains("mediaplayer") {
            return ("Media Player".into(), "#0a84ff".into());
        }
        if lower.contains("vlc") {
            return ("VLC".into(), "#ff8800".into());
        }
        if lower.contains("tidal") {
            return ("TIDAL".into(), "#38bdf8".into());
        }
        if lower.contains("soundcloud") {
            return ("SoundCloud".into(), "#ff5500".into());
        }
        if lower.contains("amazon") {
            return ("Amazon Music".into(), "#00a8e1".into());
        }
        if lower.contains("youtube") {
            return ("YouTube Music".into(), "#ff0033".into());
        }
        if lower.contains("discord") {
            return ("Discord".into(), "#5865f2".into());
        }
        // Fallback: clean executable / package prefix
        let clean = aumid
            .split('!')
            .next()
            .unwrap_or(aumid)
            .split('_')
            .next()
            .unwrap_or(aumid)
            .rsplit(['\\', '/', '.'])
            .find(|seg| !seg.is_empty() && !seg.eq_ignore_ascii_case("exe"))
            .unwrap_or("Media");
        (clean.to_string(), "#0a84ff".into())
    }

    /// Queries Windows 11 GlobalSystemMediaTransportControls (SMTC) for the live Now Playing track,
    /// source app (Spotify, Apple Music, Edge, Chrome, etc.), playback state, and album artwork.
    pub fn get_now_playing_media() -> NowPlayingMedia {
        let cache = SMTC_CACHE.get_or_init(|| Mutex::new(None));
        if let Ok(guard) = cache.lock() {
            if let Some((ts, cached)) = guard.as_ref() {
                if ts.elapsed() < Duration::from_millis(1600) {
                    return cached.clone();
                }
            }
        }
        let script = r#"
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function AwaitWinRT($op, $resultType) {
  $task = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
  if ($task.Wait(1400)) { return $task.Result }
  return $null
}
$mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$inputStreamType = [Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$asStreamMethod = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@($inputStreamType))
$mgr = AwaitWinRT ($mgrType::RequestAsync()) $mgrType
if ($null -eq $mgr) { Write-Output '{}'; exit 0 }
$session = $mgr.GetCurrentSession()
if ($null -eq $session) {
  $sessions = $mgr.GetSessions()
  foreach ($s in $sessions) {
    $pb = $s.GetPlaybackInfo()
    if ($pb -and [int]$pb.PlaybackStatus -eq 4) { $session = $s; break }
    if ($null -eq $session) { $session = $s }
  }
}
if ($null -eq $session) { Write-Output '{}'; exit 0 }
$props = AwaitWinRT ($session.TryGetMediaPropertiesAsync()) $propsType
$pbInfo = $session.GetPlaybackInfo()
$status = if ($pbInfo) { [int]$pbInfo.PlaybackStatus } else { 0 }
$title = if ($props -and $props.Title) { [string]$props.Title } else { '' }
$artist = if ($props -and $props.Artist) { [string]$props.Artist } else { '' }
$album = if ($props -and $props.AlbumTitle) { [string]$props.AlbumTitle } else { '' }
$src = [string]$session.SourceAppUserModelId
$thumbUrl = $null
if ($props -and $props.Thumbnail -and $asStreamMethod) {
  try {
    $st = AwaitWinRT ($props.Thumbnail.OpenReadAsync()) $streamType
    if ($null -ne $st) {
      $netStream = $asStreamMethod.Invoke($null, @($st))
      $ms = New-Object System.IO.MemoryStream
      $netStream.CopyTo($ms)
      $rawBytes = $ms.ToArray()
      if ($rawBytes -and $rawBytes.Length -gt 0 -and $rawBytes.Length -lt 6000000) {
        $encoded = $null
        try {
          Add-Type -AssemblyName System.Drawing
          $ms.Position = 0
          $img = [System.Drawing.Image]::FromStream($ms)
          $side = [Math]::Min($img.Width, $img.Height)
          $srcX = [int](($img.Width - $side) / 2)
          $srcY = [int](($img.Height - $side) / 2)
          $dstSize = 180
          $bmp = New-Object System.Drawing.Bitmap($dstSize, $dstSize)
          $g = [System.Drawing.Graphics]::FromImage($bmp)
          $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
          $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
          $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
          $dstRect = New-Object System.Drawing.Rectangle(0, 0, $dstSize, $dstSize)
          $srcRect = New-Object System.Drawing.Rectangle($srcX, $srcY, $side, $side)
          $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
          $outMs = New-Object System.IO.MemoryStream
          $bmp.Save($outMs, [System.Drawing.Imaging.ImageFormat]::Jpeg)
          $outBytes = $outMs.ToArray()
          if ($outBytes.Length -gt 0) {
            $encoded = 'data:image/jpeg;base64,' + [Convert]::ToBase64String($outBytes)
          }
          $outMs.Dispose(); $g.Dispose(); $bmp.Dispose(); $img.Dispose()
        } catch {
          if ($rawBytes.Length -lt 600000) {
            $mime = if ($rawBytes.Length -ge 4 -and $rawBytes[0] -eq 0x89 -and $rawBytes[1] -eq 0x50) { 'image/png' } elseif ($rawBytes.Length -ge 12 -and $rawBytes[0] -eq 0x52 -and $rawBytes[1] -eq 0x49 -and $rawBytes[8] -eq 0x57 -and $rawBytes[9] -eq 0x45) { 'image/webp' } else { 'image/jpeg' }
            $encoded = 'data:' + $mime + ';base64,' + [Convert]::ToBase64String($rawBytes)
          }
        }
        $thumbUrl = $encoded
      }
      $ms.Dispose()
      $netStream.Dispose()
    }
  } catch {}
}
$obj = [PSCustomObject]@{
  has_session = ($title.Length -gt 0 -or $src.Length -gt 0)
  title = $title
  artist = $artist
  album = $album
  source_id = $src
  is_playing = ($status -eq 4)
  thumbnail_data_url = $thumbUrl
}
$obj | ConvertTo-Json -Compress
"#;

        let Ok(out) = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return NowPlayingMedia::default();
        };
        if !out.status.success() {
            return NowPlayingMedia::default();
        }
        let stdout = String::from_utf8_lossy(&out.stdout);
        let trimmed = stdout.trim();
        if trimmed.is_empty() || trimmed == "{}" {
            return NowPlayingMedia::default();
        }
        let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) else {
            return NowPlayingMedia::default();
        };
        let has_session = val
            .get("has_session")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let title = val
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let artist = val
            .get("artist")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let album = val
            .get("album")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let source_id = val
            .get("source_id")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let is_playing = val
            .get("is_playing")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let thumbnail_data_url = val
            .get("thumbnail_data_url")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());

        if !has_session || (title.is_empty() && source_id.is_empty()) {
            return NowPlayingMedia::default();
        }
        let (source_app, source_accent) = friendly_media_source(&source_id);
        let media = NowPlayingMedia {
            has_session: true,
            title: if title.is_empty() {
                source_app.clone()
            } else {
                title
            },
            artist,
            album,
            source_app,
            source_id,
            source_accent,
            is_playing,
            thumbnail_data_url,
        };
        if let Ok(mut guard) = cache.lock() {
            *guard = Some((Instant::now(), media.clone()));
        }
        media
    }

    /// Sends native Windows media transport keys (previous, play_pause, next) with <1ms latency.
    pub fn send_media_control(action: &str) {
        if let Some(cache) = SMTC_CACHE.get() {
            if let Ok(mut guard) = cache.lock() {
                *guard = None;
            }
        }
        let vk = match action {
            "previous" | "prev" | "back" => VK_MEDIA_PREV_TRACK,
            "next" | "skip" => VK_MEDIA_NEXT_TRACK,
            "play_pause" | "toggle" => VK_MEDIA_PLAY_PAUSE,
            _ => return,
        };
        unsafe {
            let make_key = |code: u16, flags: u32| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: code,
                        wScan: 0,
                        dwFlags: flags,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            };
            let inputs = [make_key(vk, 0), make_key(vk, KEYEVENTF_KEYUP)];
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            );
        }
    }

    fn parse_winget_table(stdout: &str, default_source: &str) -> Vec<StoreApp> {
        let mut results = Vec::new();
        let mut started = false;
        for line in stdout.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            if trimmed.starts_with("---") || trimmed.starts_with("───") {
                started = true;
                continue;
            }
            if !started {
                continue;
            }
            // Split on runs of 2+ spaces (winget column alignment)
            let cols: Vec<&str> = trimmed
                .split("  ")
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if cols.len() >= 2 {
                let name = cols[0].to_string();
                let id = cols[1].to_string();
                let version = cols.get(2).copied().unwrap_or("Latest").to_string();
                let source = cols
                    .last()
                    .copied()
                    .filter(|s| *s == "msstore" || *s == "winget")
                    .unwrap_or(default_source)
                    .to_string();
                if !id.is_empty() && !id.contains(' ') {
                    results.push(StoreApp {
                        id,
                        name,
                        version,
                        source,
                    });
                }
            }
            if results.len() >= 24 {
                break;
            }
        }
        results
    }

    pub fn store_search_winget(query: &str) -> Vec<StoreApp> {
        let q = query.trim();
        if q.is_empty() {
            return Vec::new();
        }
        let Ok(output) = Command::new("winget")
            .args(["search", q, "--accept-source-agreements"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return Vec::new();
        };
        let text = String::from_utf8_lossy(&output.stdout);
        parse_winget_table(&text, "msstore")
    }

    pub fn store_list_installed_winget() -> Vec<StoreApp> {
        let Ok(output) = Command::new("winget")
            .args(["list", "--accept-source-agreements"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return Vec::new();
        };
        let text = String::from_utf8_lossy(&output.stdout);
        parse_winget_table(&text, "winget")
    }

    pub fn store_install_winget(id: &str, source: Option<&str>) -> StoreActionResult {
        let mut args = vec![
            "install",
            "--id",
            id,
            "--exact",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ];
        if let Some(src) = source {
            if src == "msstore" || src == "winget" {
                args.push("--source");
                args.push(src);
            }
        }
        match Command::new("winget")
            .args(&args)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            Ok(out) if out.status.success() => StoreActionResult {
                ok: true,
                message: format!("Installed {id} successfully."),
            },
            Ok(out) => {
                let msg = String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .rev()
                    .find(|l| !l.trim().is_empty())
                    .unwrap_or("Installation did not complete.")
                    .trim()
                    .to_string();
                StoreActionResult { ok: false, message: msg }
            }
            Err(e) => StoreActionResult {
                ok: false,
                message: format!("Could not launch winget: {e}"),
            },
        }
    }

    pub fn store_uninstall_winget(id: &str) -> StoreActionResult {
        match Command::new("winget")
            .args(["uninstall", "--id", id, "--exact", "--silent"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            Ok(out) if out.status.success() => StoreActionResult {
                ok: true,
                message: format!("Uninstalled {id}."),
            },
            Ok(_) => StoreActionResult {
                ok: false,
                message: format!("Could not silently uninstall {id}."),
            },
            Err(e) => StoreActionResult {
                ok: false,
                message: format!("winget error: {e}"),
            },
        }
    }

    pub fn store_upgrade_all_winget() -> StoreActionResult {
        match Command::new("winget")
            .args([
                "upgrade",
                "--all",
                "--accept-package-agreements",
                "--accept-source-agreements",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            Ok(out) if out.status.success() => StoreActionResult {
                ok: true,
                message: "Checked and upgraded installed Store & Windows apps.".into(),
            },
            Ok(_) => StoreActionResult {
                ok: true,
                message: "Upgrade check finished (some apps may require manual update).".into(),
            },
            Err(e) => StoreActionResult {
                ok: false,
                message: format!("Could not run winget upgrade: {e}"),
            },
        }
    }

    pub fn open_microsoft_store_uri(product_id: Option<&str>) {
        match product_id {
            Some(pid) if !pid.trim().is_empty() => {
                launch_target(&format!("ms-windows-store://pdp/?ProductId={}", pid.trim()));
            }
            _ => launch_target("ms-windows-store://home"),
        }
    }

    fn unescape_xml(s: &str) -> String {
        s.replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&apos;", "'")
            .trim()
            .to_string()
    }

    fn extract_toast_texts(xml: &str) -> Vec<String> {
        let mut texts = Vec::new();
        let mut rest = xml;
        while let Some(start_tag) = rest.find("<text") {
            rest = &rest[start_tag + 5..];
            let Some(gt) = rest.find('>') else {
                break;
            };
            let after_open = &rest[gt + 1..];
            if rest[..gt].ends_with('/') {
                rest = after_open;
                continue;
            }
            let Some(end_tag) = after_open.find("</text>") else {
                break;
            };
            let cleaned = unescape_xml(&after_open[..end_tag]);
            if !cleaned.is_empty() {
                texts.push(cleaned);
            }
            rest = &after_open[end_tag + 7..];
        }
        texts
    }

    fn friendly_notification_app(primary_id: &str) -> (String, String) {
        let lower = primary_id.to_lowercase();
        if lower.contains("yourphone") || lower.contains("phoneexperience") {
            return ("iMessage".into(), "#30d158".into());
        }
        if lower.contains("whatsapp") {
            return ("WhatsApp".into(), "#25d366".into());
        }
        if lower.contains("discord") {
            return ("Discord".into(), "#5865f2".into());
        }
        if lower.contains("telegram") {
            return ("Telegram".into(), "#2aabee".into());
        }
        if lower.contains("chrome") {
            return ("Google Chrome".into(), "#0a84ff".into());
        }
        if lower.contains("msedge") || lower.contains("edge") {
            return ("Microsoft Edge".into(), "#0ea5e9".into());
        }
        if lower.contains("firefox") {
            return ("Firefox".into(), "#f97316".into());
        }
        if lower.contains("outlook") || lower.contains("windowscommunicationsapps") {
            return ("Mail & Calendar".into(), "#0a84ff".into());
        }
        if lower.contains("teams") {
            return ("Microsoft Teams".into(), "#6366f1".into());
        }
        if lower.contains("windowsstore") {
            return ("Microsoft Store".into(), "#0a84ff".into());
        }
        if lower.contains("security") || lower.contains("defender") {
            return ("Windows Security".into(), "#30d158".into());
        }
        if lower.contains("windowsupdate") {
            return ("Windows Update".into(), "#0a84ff".into());
        }
        if lower.contains("steam") {
            return ("Steam".into(), "#38bdf8".into());
        }
        if lower.contains("spotify") {
            return ("Spotify".into(), "#22c55e".into());
        }
        if lower.contains("nvidia") {
            return ("NVIDIA RTX".into(), "#30d158".into());
        }
        if lower.contains("explorer") || lower.contains("windows.systemtoast") {
            return ("Windows System".into(), "#64748b".into());
        }

        // Fallback: extract readable token from AppUserModelId / package family name
        let before_bang = primary_id.split('!').next().unwrap_or(primary_id);
        let before_under = before_bang.split('_').next().unwrap_or(before_bang);
        let seg = before_under
            .rsplit(|c| c == '.' || c == '\\' || c == '/')
            .find(|s| !s.is_empty() && !s.eq_ignore_ascii_case("exe") && !s.eq_ignore_ascii_case("app"))
            .unwrap_or("Windows");
        // Never display raw Windows COM GUIDs like {8528E8AC-FD9F-4019-...} as an app name
        let trimmed_seg = seg.trim();
        let looks_like_guid = trimmed_seg.starts_with('{')
            || (trimmed_seg.len() >= 20
                && trimmed_seg.matches('-').count() >= 3
                && trimmed_seg.chars().all(|c| c.is_ascii_hexdigit() || c == '-' || c == '{' || c == '}'));
        if looks_like_guid {
            return ("Windows".into(), "#0a84ff".into());
        }
        (trimmed_seg.to_string(), "#0a84ff".into())
    }

    pub fn list_windows_notifications() -> Vec<WindowsNotification> {
        let Some(local_appdata) = std::env::var_os("LOCALAPPDATA") else {
            return Vec::new();
        };
        let wpn_dir = Path::new(&local_appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Notifications");
        let src_db = wpn_dir.join("wpndatabase.db");
        if !src_db.exists() {
            return Vec::new();
        }

        // Copy live WAL database files to a private temp snapshot so we never lock WpnUserService
        let snap_dir = std::env::temp_dir().join("mymacos_wpn_snap");
        let _ = std::fs::create_dir_all(&snap_dir);
        let snap_db = snap_dir.join("wpndatabase.db");
        if std::fs::copy(&src_db, &snap_db).is_err() {
            return Vec::new();
        }
        for suffix in ["-wal", "-shm"] {
            let src = wpn_dir.join(format!("wpndatabase.db{suffix}"));
            let dst = snap_dir.join(format!("wpndatabase.db{suffix}"));
            if src.exists() {
                let _ = std::fs::copy(&src, &dst);
            } else {
                let _ = std::fs::remove_file(&dst);
            }
        }

        // Load Windows 11's built-in winsqlite3.dll dynamically (zero external C build deps)
        type Sqlite3OpenV2 =
            unsafe extern "C" fn(*const c_char, *mut *mut c_void, c_int, *const c_char) -> c_int;
        type Sqlite3PrepareV2 = unsafe extern "C" fn(
            *mut c_void,
            *const c_char,
            c_int,
            *mut *mut c_void,
            *mut *const c_char,
        ) -> c_int;
        type Sqlite3Step = unsafe extern "C" fn(*mut c_void) -> c_int;
        type Sqlite3ColumnInt64 = unsafe extern "C" fn(*mut c_void, c_int) -> i64;
        type Sqlite3ColumnText = unsafe extern "C" fn(*mut c_void, c_int) -> *const u8;
        type Sqlite3ColumnBlob = unsafe extern "C" fn(*mut c_void, c_int) -> *const u8;
        type Sqlite3ColumnBytes = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
        type Sqlite3Finalize = unsafe extern "C" fn(*mut c_void) -> c_int;
        type Sqlite3Close = unsafe extern "C" fn(*mut c_void) -> c_int;

        let mut results = Vec::new();
        unsafe {
            let lib = LoadLibraryW(wide("winsqlite3.dll").as_ptr());
            if lib.is_null() {
                return results;
            }

            let open_v2: Option<Sqlite3OpenV2> =
                GetProcAddress(lib, b"sqlite3_open_v2\0".as_ptr()).map(|f| std::mem::transmute(f));
            let prepare_v2: Option<Sqlite3PrepareV2> =
                GetProcAddress(lib, b"sqlite3_prepare_v2\0".as_ptr())
                    .map(|f| std::mem::transmute(f));
            let step: Option<Sqlite3Step> =
                GetProcAddress(lib, b"sqlite3_step\0".as_ptr()).map(|f| std::mem::transmute(f));
            let col_int64: Option<Sqlite3ColumnInt64> =
                GetProcAddress(lib, b"sqlite3_column_int64\0".as_ptr())
                    .map(|f| std::mem::transmute(f));
            let col_text: Option<Sqlite3ColumnText> =
                GetProcAddress(lib, b"sqlite3_column_text\0".as_ptr())
                    .map(|f| std::mem::transmute(f));
            let col_blob: Option<Sqlite3ColumnBlob> =
                GetProcAddress(lib, b"sqlite3_column_blob\0".as_ptr())
                    .map(|f| std::mem::transmute(f));
            let col_bytes: Option<Sqlite3ColumnBytes> =
                GetProcAddress(lib, b"sqlite3_column_bytes\0".as_ptr())
                    .map(|f| std::mem::transmute(f));
            let finalize: Option<Sqlite3Finalize> =
                GetProcAddress(lib, b"sqlite3_finalize\0".as_ptr())
                    .map(|f| std::mem::transmute(f));
            let close: Option<Sqlite3Close> =
                GetProcAddress(lib, b"sqlite3_close\0".as_ptr()).map(|f| std::mem::transmute(f));

            let (
                Some(open_v2),
                Some(prepare_v2),
                Some(step),
                Some(col_int64),
                Some(col_text),
                Some(col_blob),
                Some(col_bytes),
                Some(finalize),
                Some(close),
            ) = (
                open_v2, prepare_v2, step, col_int64, col_text, col_blob, col_bytes, finalize,
                close,
            )
            else {
                FreeLibrary(lib);
                return results;
            };

            let Ok(c_path) = CString::new(snap_db.to_string_lossy().as_ref()) else {
                FreeLibrary(lib);
                return results;
            };

            let mut db: *mut c_void = std::ptr::null_mut();
            // SQLITE_OPEN_READONLY = 1
            if open_v2(c_path.as_ptr(), &mut db, 1, std::ptr::null()) == 0 && !db.is_null() {
                let sql = b"SELECT n.Id, COALESCE(h.PrimaryId, ''), n.Payload, n.ArrivalTime FROM Notification n LEFT JOIN NotificationHandler h ON n.HandlerId = h.RecordId WHERE n.Type = 'toast' ORDER BY n.ArrivalTime DESC LIMIT 30\0";
                let mut stmt: *mut c_void = std::ptr::null_mut();
                if prepare_v2(
                    db,
                    sql.as_ptr() as *const c_char,
                    -1,
                    &mut stmt,
                    std::ptr::null_mut(),
                ) == 0
                    && !stmt.is_null()
                {
                    // SQLITE_ROW = 100
                    while step(stmt) == 100 {
                        let id = col_int64(stmt, 0);
                        let primary_ptr = col_text(stmt, 1);
                        let primary_id = if !primary_ptr.is_null() {
                            CStr::from_ptr(primary_ptr as *const c_char)
                                .to_string_lossy()
                                .to_string()
                        } else {
                            String::new()
                        };

                        let blob_ptr = col_blob(stmt, 2);
                        let blob_len = col_bytes(stmt, 2);
                        let payload_xml = if !blob_ptr.is_null() && blob_len > 0 {
                            let slice = std::slice::from_raw_parts(blob_ptr, blob_len as usize);
                            String::from_utf8_lossy(slice).to_string()
                        } else {
                            String::new()
                        };

                        let filetime = col_int64(stmt, 3);
                        let arrival_unix_sec = if filetime > 116_444_736_000_000_000 {
                            (filetime / 10_000_000) - 11_644_473_600
                        } else {
                            0
                        };

                        let texts = extract_toast_texts(&payload_xml);
                        if texts.is_empty() {
                            continue;
                        }
                        let (mut app_name, mut accent) = friendly_notification_app(&primary_id);
                        let raw_title = texts[0].clone();
                        let raw_body = if texts.len() > 1 {
                            texts[1..].join(" · ")
                        } else {
                            String::new()
                        };

                        // Detect web-push messaging notifications coming via Edge, Chrome, Firefox, or mymacOS
                        let combined_hint = format!(
                            "{} {} {} {}",
                            primary_id, payload_xml, raw_title, raw_body
                        )
                        .to_lowercase();
                        let mut is_message = matches!(
                            app_name.as_str(),
                            "iMessage" | "Phone Link" | "WhatsApp" | "Discord" | "Google Messages" | "Messenger" | "Signal"
                        );
                        if combined_hint.contains("messages.google.com")
                            || combined_hint.contains("google messages")
                        {
                            app_name = "Google Messages".into();
                            accent = "#0a84ff".into();
                            is_message = true;
                        } else if combined_hint.contains("web.whatsapp.com")
                            || combined_hint.contains("whatsapp")
                        {
                            app_name = "WhatsApp".into();
                            accent = "#25d366".into();
                            is_message = true;
                        } else if combined_hint.contains("discord.com")
                            || primary_id.to_lowercase().contains("discord")
                        {
                            app_name = "Discord".into();
                            accent = "#5865f2".into();
                            is_message = true;
                        } else if primary_id.to_lowercase().contains("messenger")
                            || combined_hint.contains("messenger.com")
                        {
                            app_name = "Messenger".into();
                            accent = "#0a84ff".into();
                            is_message = true;
                        } else if primary_id.to_lowercase().contains("signal") {
                            app_name = "Signal".into();
                            accent = "#3a76f0".into();
                            is_message = true;
                        } else if primary_id.to_lowercase().contains("mymacos") {
                            app_name = "Messages".into();
                            accent = "#0a84ff".into();
                            is_message = true;
                        }

                        // Clean sender name (strip "New message from ", trailing counts like "(3 messages)", etc.)
                        let mut sender = raw_title.trim().to_string();
                        for prefix in ["New message from ", "Message from ", "Messages from "] {
                            if let Some(rest) = sender.strip_prefix(prefix) {
                                sender = rest.trim().to_string();
                            }
                        }
                        if let Some(idx) = sender.rfind(" (") {
                            let tail = &sender[idx..];
                            if tail.to_lowercase().contains("message")
                                || tail.to_lowercase().contains("unread")
                                || tail.chars().any(|c| c.is_ascii_digit())
                            {
                                let candidate = sender[..idx].trim();
                                if !candidate.is_empty() {
                                    sender = candidate.to_string();
                                }
                            }
                        }
                        if sender.is_empty() {
                            sender = app_name.clone();
                        }

                        // Classify media format strictly in memory — NEVER expose private message body text!
                        let (message_kind, message_format) = if is_message {
                            let body_low = raw_body.to_lowercase();
                            let xml_low = payload_xml.to_lowercase();

                            // Extract explicit numeric count if Windows/app summarized multiple messages (e.g., "3 new messages", "2 photos")
                            let mut parsed_count: u32 = 1;
                            for token in body_low.split_whitespace() {
                                if let Ok(n) = token.trim_matches(|c: char| !c.is_ascii_digit()).parse::<u32>() {
                                    if (2..=99).contains(&n)
                                        && (body_low.contains("message")
                                            || body_low.contains("photo")
                                            || body_low.contains("image")
                                            || body_low.contains("video")
                                            || body_low.contains("attachment"))
                                    {
                                        parsed_count = n;
                                        break;
                                    }
                                }
                            }

                            let has_hero_img = xml_low.contains("placement=\"hero\"")
                                || xml_low.contains("placement='hero'")
                                || xml_low.contains("hint-crop=\"none\"");

                            if body_low.contains("gif") {
                                (
                                    "gif".to_string(),
                                    if parsed_count == 1 {
                                        "1 GIF".to_string()
                                    } else {
                                        format!("{parsed_count} GIFs")
                                    },
                                )
                            } else if body_low.contains("sticker") {
                                (
                                    "sticker".to_string(),
                                    if parsed_count == 1 {
                                        "1 Sticker".to_string()
                                    } else {
                                        format!("{parsed_count} Stickers")
                                    },
                                )
                            } else if body_low.contains("video")
                                || body_low.contains("🎥")
                                || body_low.contains("📹")
                                || body_low.contains(".mp4")
                                || body_low.contains(".mov")
                            {
                                (
                                    "video".to_string(),
                                    if parsed_count == 1 {
                                        "1 Video".to_string()
                                    } else {
                                        format!("{parsed_count} Videos")
                                    },
                                )
                            } else if body_low.contains("voice message")
                                || body_low.contains("audio")
                                || body_low.contains("🎤")
                                || body_low.contains("🎙")
                            {
                                (
                                    "audio".to_string(),
                                    if parsed_count == 1 {
                                        "1 Voice Message".to_string()
                                    } else {
                                        format!("{parsed_count} Voice Messages")
                                    },
                                )
                            } else if has_hero_img
                                || body_low.contains("photo")
                                || body_low.contains("image")
                                || body_low.contains("picture")
                                || body_low.contains("📷")
                                || body_low.contains("🖼")
                                || body_low.contains(".jpg")
                                || body_low.contains(".jpeg")
                                || body_low.contains(".png")
                                || body_low.contains(".webp")
                            {
                                (
                                    "image".to_string(),
                                    if parsed_count == 1 {
                                        "1 Image".to_string()
                                    } else {
                                        format!("{parsed_count} Images")
                                    },
                                )
                            } else if body_low.contains("attachment")
                                || body_low.contains("document")
                                || body_low.contains(".pdf")
                            {
                                (
                                    "file".to_string(),
                                    if parsed_count == 1 {
                                        "1 Attachment".to_string()
                                    } else {
                                        format!("{parsed_count} Attachments")
                                    },
                                )
                            } else {
                                (
                                    "text".to_string(),
                                    if parsed_count == 1 {
                                        "1 Text Message".to_string()
                                    } else {
                                        format!("{parsed_count} Text Messages")
                                    },
                                )
                            }
                        } else {
                            (String::new(), String::new())
                        };

                        results.push(WindowsNotification {
                            id,
                            app: app_name,
                            title: if is_message { sender.clone() } else { raw_title },
                            // Privacy guarantee: never expose actual message content for messaging notifications
                            body: if is_message { String::new() } else { raw_body },
                            arrival_unix_sec,
                            accent,
                            is_message,
                            sender,
                            message_format,
                            message_kind,
                        });
                    }
                    finalize(stmt);
                }
                close(db);
            }
            FreeLibrary(lib);
        }
        results
    }

    pub fn detect_hardware_profile(fallback_cpu: &str, fallback_os: &str) -> HardwareProfile {
        let mut profile = seed_hardware_profile(fallback_cpu, fallback_os);

        let script = r#"
$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
$bios = Get-ItemProperty 'HKLM:\HARDWARE\DESCRIPTION\System\BIOS' -ErrorAction SilentlyContinue
$cpu = (Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1).Name
$gpus = @((Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }) | Where-Object { $_ })
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
$dv = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -Name DisplayVersion -ErrorAction SilentlyContinue).DisplayVersion
$mfr = if ($cs -and $cs.Manufacturer) { $cs.Manufacturer } elseif ($bios) { $bios.SystemManufacturer } else { '' }
$mod = if ($cs -and $cs.Model) { $cs.Model } elseif ($bios) { $bios.SystemProductName } else { '' }
$fam = if ($cs -and $cs.SystemFamily) { $cs.SystemFamily } elseif ($bios) { $bios.SystemFamily } else { '' }
[PSCustomObject]@{
  manufacturer = [string]$mfr
  model = [string]$mod
  family = [string]$fam
  cpu = [string]$cpu
  gpus = $gpus
  os_caption = if ($os) { [string]$os.Caption } else { '' }
  os_display_version = [string]$dv
} | ConvertTo-Json -Compress -Depth 3
"#;

        let output = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        let Ok(out) = output else {
            return profile;
        };
        if !out.status.success() {
            return profile;
        }
        let raw_json = String::from_utf8_lossy(&out.stdout);
        let trimmed = raw_json.trim();
        let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) else {
            return profile;
        };

        let mfr_str = val.get("manufacturer").and_then(|v| v.as_str()).unwrap_or("");
        let model_str = val.get("model").and_then(|v| v.as_str()).unwrap_or("");
        let family_str = val.get("family").and_then(|v| v.as_str()).unwrap_or("");
        let (manufacturer, device_name, device_short_name) =
            build_device_names(mfr_str, model_str, family_str);
        profile.manufacturer = manufacturer;
        profile.device_name = device_name;
        profile.device_short_name = device_short_name;

        if let Some(cpu_str) = val.get("cpu").and_then(|v| v.as_str()) {
            if !cpu_str.trim().is_empty() {
                let (brand, short) = clean_cpu_names(cpu_str);
                profile.cpu_brand = brand;
                profile.cpu_short = short;
            }
        }

        let mut gpus: Vec<String> = Vec::new();
        match val.get("gpus") {
            Some(serde_json::Value::Array(arr)) => {
                for item in arr {
                    if let Some(s) = item.as_str() {
                        gpus.push(s.to_string());
                    }
                }
            }
            Some(serde_json::Value::String(s)) => {
                if !s.trim().is_empty() {
                    gpus.push(s.to_string());
                }
            }
            _ => {}
        }
        if !gpus.is_empty() {
            let (gpu_name, gpu_short, gpu_vendor, has_nvidia) = pick_primary_gpu(&gpus);
            profile.gpu_name = gpu_name;
            profile.gpu_short = gpu_short;
            profile.gpu_vendor = gpu_vendor;
            profile.has_nvidia_gpu = has_nvidia;
        }

        let os_caption = val
            .get("os_caption")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .trim_start_matches("Microsoft ")
            .trim()
            .to_string();
        let os_dv = val
            .get("os_display_version")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if !os_caption.is_empty() {
            profile.os_version = if !os_dv.is_empty() && !os_caption.contains(&os_dv) {
                format!("{os_caption} ({os_dv})")
            } else {
                os_caption
            };
        }

        profile
    }

    static WIFI_SUMMARY_CACHE: OnceLock<Mutex<(std::time::Instant, bool, String)>> =
        OnceLock::new();

    fn xml_escape(input: &str) -> String {
        input
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
            .replace('"', "&quot;")
            .replace('\'', "&apos;")
    }

    fn ssid_to_hex(ssid: &str) -> String {
        let mut out = String::with_capacity(ssid.len() * 2);
        for b in ssid.as_bytes() {
            out.push_str(&format!("{:02X}", b));
        }
        out
    }

    fn parse_kv_line(line: &str) -> Option<(&str, &str)> {
        let (k, v) = line.split_once(':')?;
        Some((k.trim(), v.trim()))
    }

    fn parse_wifi_interface_output(stdout: &str) -> (String, bool, String, u8, String, bool) {
        let mut iface = "Wi-Fi".to_string();
        let mut connected = false;
        let mut ssid = String::new();
        let mut signal: u8 = 0;
        let mut band = String::new();
        let mut auto_connect = false;

        for line in stdout.lines() {
            let Some((k, v)) = parse_kv_line(line) else {
                continue;
            };
            if k.eq_ignore_ascii_case("Name") && !v.is_empty() {
                iface = v.to_string();
            } else if k.eq_ignore_ascii_case("State") {
                connected = v.eq_ignore_ascii_case("connected");
            } else if k.eq_ignore_ascii_case("SSID") && !v.is_empty() {
                ssid = v.to_string();
            } else if k.eq_ignore_ascii_case("Signal") {
                let num = v.trim_end_matches('%').trim();
                if let Ok(p) = num.parse::<u8>() {
                    signal = p.min(100);
                }
            } else if k.eq_ignore_ascii_case("Band") && !v.is_empty() {
                band = v.to_string();
            } else if k.eq_ignore_ascii_case("Connection mode") {
                auto_connect = v.to_lowercase().contains("auto");
            }
        }

        if !connected {
            ssid.clear();
            signal = 0;
            band.clear();
            auto_connect = false;
        }
        (iface, connected, ssid, signal, band, auto_connect)
    }

    pub fn invalidate_wifi_cache() {
        if let Some(cache) = WIFI_SUMMARY_CACHE.get() {
            if let Ok(mut guard) = cache.lock() {
                if let Some(past) = std::time::Instant::now()
                    .checked_sub(std::time::Duration::from_secs(60))
                {
                    guard.0 = past;
                }
            }
        }
    }

    pub fn get_wifi_quick_summary() -> (bool, String) {
        let cache = WIFI_SUMMARY_CACHE.get_or_init(|| {
            let past = std::time::Instant::now()
                .checked_sub(std::time::Duration::from_secs(60))
                .unwrap_or_else(std::time::Instant::now);
            Mutex::new((past, false, String::new()))
        });
        if let Ok(guard) = cache.lock() {
            if guard.0.elapsed() < std::time::Duration::from_secs(4) {
                return (guard.1, guard.2.clone());
            }
        }

        let mut connected = false;
        let mut ssid = String::new();
        if let Ok(out) = Command::new("netsh")
            .args(["wlan", "show", "interfaces"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            let (_, c, s, _, _, _) = parse_wifi_interface_output(&text);
            connected = c;
            ssid = s;
        }

        if let Ok(mut guard) = cache.lock() {
            *guard = (std::time::Instant::now(), connected, ssid.clone());
        }
        (connected, ssid)
    }

    fn saved_wifi_profiles() -> std::collections::HashSet<String> {
        let mut set = std::collections::HashSet::new();
        let Ok(out) = Command::new("netsh")
            .args(["wlan", "show", "profiles"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return set;
        };
        let text = String::from_utf8_lossy(&out.stdout);
        for line in text.lines() {
            let Some((k, v)) = parse_kv_line(line) else {
                continue;
            };
            if k.to_lowercase().contains("profile") && !v.is_empty() {
                set.insert(v.to_string());
            }
        }
        set
    }

    fn profile_auto_connect_flag(ssid: &str) -> bool {
        let Ok(out) = Command::new("netsh")
            .args(["wlan", "show", "profile", &format!("name={ssid}")])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return true;
        };
        let text = String::from_utf8_lossy(&out.stdout);
        for line in text.lines() {
            let Some((k, v)) = parse_kv_line(line) else {
                continue;
            };
            if k.eq_ignore_ascii_case("Connection mode") {
                return v.to_lowercase().contains("auto");
            }
        }
        true
    }

    pub fn scan_wifi_status() -> WifiStatus {
        let (interface_name, connected, current_ssid, current_signal, current_band, current_auto) =
            Command::new("netsh")
                .args(["wlan", "show", "interfaces"])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map(|o| parse_wifi_interface_output(&String::from_utf8_lossy(&o.stdout)))
                .unwrap_or_else(|_| ("Wi-Fi".into(), false, String::new(), 0, String::new(), false));

        if let Some(cache) = WIFI_SUMMARY_CACHE.get() {
            if let Ok(mut guard) = cache.lock() {
                *guard = (std::time::Instant::now(), connected, current_ssid.clone());
            }
        }

        let saved_profiles = saved_wifi_profiles();
        let mut by_ssid: HashMap<String, WifiNetwork> = HashMap::new();

        if let Ok(out) = Command::new("netsh")
            .args(["wlan", "show", "networks", "mode=bssid"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            let mut cur_ssid: Option<String> = None;
            let mut cur_auth = "WPA2-Personal".to_string();
            let mut cur_enc = "CCMP".to_string();
            let mut cur_sig: u8 = 0;
            let mut cur_band = String::new();

            let flush = |map: &mut HashMap<String, WifiNetwork>,
                         ssid_opt: &Option<String>,
                         auth: &str,
                         enc: &str,
                         sig: u8,
                         band: &str| {
                let Some(ssid) = ssid_opt.as_ref() else {
                    return;
                };
                if ssid.is_empty() {
                    return;
                }
                let is_conn = connected && ssid.eq_ignore_ascii_case(&current_ssid);
                let is_saved = saved_profiles.contains(ssid);
                let secured = !auth.to_lowercase().contains("open");
                let entry = map.entry(ssid.clone()).or_insert_with(|| WifiNetwork {
                    ssid: ssid.clone(),
                    signal_percent: sig,
                    auth: auth.to_string(),
                    encryption: enc.to_string(),
                    secured,
                    connected: is_conn,
                    saved: is_saved,
                    auto_connect: if is_conn { current_auto } else { is_saved },
                    band: band.to_string(),
                });
                if sig > entry.signal_percent {
                    entry.signal_percent = sig;
                    if !band.is_empty() {
                        entry.band = band.to_string();
                    }
                }
            };

            for line in text.lines() {
                let Some((k, v)) = parse_kv_line(line) else {
                    continue;
                };
                if k.starts_with("SSID ") {
                    flush(&mut by_ssid, &cur_ssid, &cur_auth, &cur_enc, cur_sig, &cur_band);
                    cur_ssid = if v.is_empty() { None } else { Some(v.to_string()) };
                    cur_auth = "WPA2-Personal".to_string();
                    cur_enc = "CCMP".to_string();
                    cur_sig = 0;
                    cur_band.clear();
                } else if cur_ssid.is_some() {
                    if k.eq_ignore_ascii_case("Authentication") && !v.is_empty() {
                        cur_auth = v.to_string();
                    } else if k.eq_ignore_ascii_case("Encryption") && !v.is_empty() {
                        cur_enc = v.to_string();
                    } else if k.eq_ignore_ascii_case("Signal") {
                        let num = v.trim_end_matches('%').trim();
                        if let Ok(p) = num.parse::<u8>() {
                            if p > cur_sig {
                                cur_sig = p.min(100);
                            }
                        }
                    } else if k.eq_ignore_ascii_case("Band") && !v.is_empty() && cur_band.is_empty()
                    {
                        cur_band = v.to_string();
                    }
                }
            }
            flush(&mut by_ssid, &cur_ssid, &cur_auth, &cur_enc, cur_sig, &cur_band);
        }

        if connected && !current_ssid.is_empty() {
            let entry = by_ssid.entry(current_ssid.clone()).or_insert_with(|| WifiNetwork {
                ssid: current_ssid.clone(),
                signal_percent: current_signal,
                auth: "WPA2-Personal".into(),
                encryption: "CCMP".into(),
                secured: true,
                connected: true,
                saved: saved_profiles.contains(&current_ssid),
                auto_connect: current_auto,
                band: current_band.clone(),
            });
            entry.connected = true;
            entry.auto_connect = current_auto;
            if current_signal > entry.signal_percent {
                entry.signal_percent = current_signal;
            }
            if !current_band.is_empty() {
                entry.band = current_band.clone();
            }
        }

        // Populate accurate auto_connect flag for saved nearby networks
        for net in by_ssid.values_mut() {
            if net.saved && !net.connected {
                net.auto_connect = profile_auto_connect_flag(&net.ssid);
            }
        }

        let mut networks: Vec<WifiNetwork> = by_ssid.into_values().collect();
        networks.sort_by(|a, b| {
            b.connected
                .cmp(&a.connected)
                .then_with(|| b.saved.cmp(&a.saved))
                .then_with(|| b.signal_percent.cmp(&a.signal_percent))
                .then_with(|| a.ssid.to_lowercase().cmp(&b.ssid.to_lowercase()))
        });

        WifiStatus {
            interface_name,
            connected,
            current_ssid,
            signal_percent: current_signal,
            band: current_band,
            auto_connect: current_auto,
            networks,
        }
    }

    fn build_wlan_profile_xml(
        ssid: &str,
        password: Option<&str>,
        auth_mode: &str,
        encryption: &str,
        auto_connect: bool,
    ) -> String {
        let escaped_ssid = xml_escape(ssid);
        let hex_ssid = ssid_to_hex(ssid);
        let conn_mode = if auto_connect { "auto" } else { "manual" };
        let shared_key_xml = match password {
            Some(pw) if !pw.is_empty() && auth_mode != "open" => format!(
                "<sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>{}</keyMaterial></sharedKey>",
                xml_escape(pw)
            ),
            _ => String::new(),
        };

        format!(
            r#"<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>{escaped_ssid}</name>
  <SSIDConfig>
    <SSID>
      <hex>{hex_ssid}</hex>
      <name>{escaped_ssid}</name>
    </SSID>
  </SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>{conn_mode}</connectionMode>
  <MSM>
    <security>
      <authEncryption>
        <authentication>{auth_mode}</authentication>
        <encryption>{encryption}</encryption>
        <useOneX>false</useOneX>
      </authEncryption>
      {shared_key_xml}
    </security>
  </MSM>
</WLANProfile>"#
        )
    }

    fn add_wlan_profile_xml(xml: &str) -> Result<(), String> {
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let tmp_path = std::env::temp_dir().join(format!("mymacos_wlan_{ts}.xml"));
        std::fs::write(&tmp_path, xml)
            .map_err(|e| format!("Failed to prepare Wi-Fi profile: {e}"))?;

        let arg = format!("filename={}", tmp_path.to_string_lossy());
        let out = Command::new("netsh")
            .args(["wlan", "add", "profile", &arg, "user=current"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        // Always wipe temporary XML immediately so password never remains on disk
        let _ = std::fs::remove_file(&tmp_path);

        match out {
            Ok(res) if res.status.success() => Ok(()),
            Ok(res) => {
                let msg = String::from_utf8_lossy(&res.stdout).trim().to_string();
                Err(if msg.is_empty() {
                    "Windows rejected the Wi-Fi profile.".into()
                } else {
                    msg
                })
            }
            Err(e) => Err(format!("Could not run netsh: {e}")),
        }
    }

    pub fn wifi_connect(
        ssid: &str,
        password: Option<&str>,
        auth_hint: Option<&str>,
        auto_connect: bool,
    ) -> WifiActionResult {
        let clean_ssid = ssid.trim();
        if clean_ssid.is_empty() {
            return WifiActionResult {
                ok: false,
                message: "Network name cannot be empty.".into(),
            };
        }

        let saved = saved_wifi_profiles().contains(clean_ssid);
        let has_new_password = password.map(|p| !p.is_empty()).unwrap_or(false);
        let auth_lower = auth_hint.unwrap_or("").to_lowercase();
        let is_open = auth_lower.contains("open");

        if !saved || has_new_password {
            if !is_open && !has_new_password {
                return WifiActionResult {
                    ok: false,
                    message: "Enter the Wi-Fi password to join this network.".into(),
                };
            }

            let primary_auth = if is_open {
                ("open", "none")
            } else if auth_lower.contains("wpa3") {
                ("WPA3SAE", "AES")
            } else {
                ("WPA2PSK", "AES")
            };

            let xml = build_wlan_profile_xml(
                clean_ssid,
                password,
                primary_auth.0,
                primary_auth.1,
                auto_connect,
            );
            if let Err(err) = add_wlan_profile_xml(&xml) {
                // Fallback to WPA2PSK if WPA3SAE profile rejected by adapter/AP
                if primary_auth.0 == "WPA3SAE" {
                    let fallback_xml = build_wlan_profile_xml(
                        clean_ssid,
                        password,
                        "WPA2PSK",
                        "AES",
                        auto_connect,
                    );
                    if let Err(err2) = add_wlan_profile_xml(&fallback_xml) {
                        return WifiActionResult {
                            ok: false,
                            message: err2,
                        };
                    }
                } else {
                    return WifiActionResult {
                        ok: false,
                        message: err,
                    };
                }
            }
        } else {
            let mode = if auto_connect {
                "connectionmode=auto"
            } else {
                "connectionmode=manual"
            };
            let _ = Command::new("netsh")
                .args([
                    "wlan",
                    "set",
                    "profileparameter",
                    &format!("name={clean_ssid}"),
                    mode,
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }

        let connect_out = Command::new("netsh")
            .args([
                "wlan",
                "connect",
                &format!("name={clean_ssid}"),
                &format!("ssid={clean_ssid}"),
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        invalidate_wifi_cache();

        match connect_out {
            Ok(res) if res.status.success() => {
                // Brief wait for Windows WLAN association
                std::thread::sleep(std::time::Duration::from_millis(1200));
                invalidate_wifi_cache();
                WifiActionResult {
                    ok: true,
                    message: if auto_connect {
                        format!("Connecting to {clean_ssid} (saved for auto-connect).")
                    } else {
                        format!("Connecting to {clean_ssid} (manual connect).")
                    },
                }
            }
            Ok(res) => {
                let msg = String::from_utf8_lossy(&res.stdout).trim().to_string();
                WifiActionResult {
                    ok: false,
                    message: if msg.is_empty() {
                        format!("Could not connect to {clean_ssid}.")
                    } else {
                        msg
                    },
                }
            }
            Err(e) => WifiActionResult {
                ok: false,
                message: format!("Failed to invoke Wi-Fi connect: {e}"),
            },
        }
    }

    pub fn wifi_disconnect() -> WifiActionResult {
        let out = Command::new("netsh")
            .args(["wlan", "disconnect"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        invalidate_wifi_cache();
        match out {
            Ok(res) if res.status.success() => WifiActionResult {
                ok: true,
                message: "Disconnected from Wi-Fi.".into(),
            },
            Ok(res) => WifiActionResult {
                ok: false,
                message: String::from_utf8_lossy(&res.stdout).trim().to_string(),
            },
            Err(e) => WifiActionResult {
                ok: false,
                message: format!("Failed to disconnect Wi-Fi: {e}"),
            },
        }
    }

    pub fn wifi_forget_profile(ssid: &str) -> WifiActionResult {
        let clean = ssid.trim();
        let out = Command::new("netsh")
            .args(["wlan", "delete", "profile", &format!("name={clean}")])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        invalidate_wifi_cache();
        match out {
            Ok(res) if res.status.success() => WifiActionResult {
                ok: true,
                message: format!("Forgot saved network {clean}."),
            },
            Ok(res) => WifiActionResult {
                ok: false,
                message: String::from_utf8_lossy(&res.stdout).trim().to_string(),
            },
            Err(e) => WifiActionResult {
                ok: false,
                message: format!("Could not forget {clean}: {e}"),
            },
        }
    }

    pub fn wifi_set_auto_connect(ssid: &str, auto_connect: bool) -> WifiActionResult {
        let clean = ssid.trim();
        let mode = if auto_connect {
            "connectionmode=auto"
        } else {
            "connectionmode=manual"
        };
        let out = Command::new("netsh")
            .args([
                "wlan",
                "set",
                "profileparameter",
                &format!("name={clean}"),
                mode,
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        match out {
            Ok(res) if res.status.success() => WifiActionResult {
                ok: true,
                message: if auto_connect {
                    format!("{clean} will connect automatically.")
                } else {
                    format!("Auto-connect disabled for {clean}.")
                },
            },
            Ok(res) => WifiActionResult {
                ok: false,
                message: String::from_utf8_lossy(&res.stdout).trim().to_string(),
            },
            Err(e) => WifiActionResult {
                ok: false,
                message: format!("Could not update auto-connect: {e}"),
            },
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::{
        build_device_names, clean_cpu_names, format_battery_duration_hm, pick_primary_gpu,
        seed_hardware_profile, ActiveAppTarget, BatteryTelemetry, ForegroundSurface, GpuTelemetry,
        HardwareProfile, InstalledApp, NowPlayingMedia, RunningWindow, StoreActionResult,
        StoreApp, UpdateCheckResult, WifiActionResult, WifiNetwork, WifiStatus,
        WindowTrackSnapshot, WindowsNotification,
    };
    use std::collections::HashSet;
    use std::path::Path;
    use std::process::Command;

    fn is_chromeos_env() -> bool {
        Path::new("/dev/.cros_milestone").exists()
            || std::env::var_os("SOMMELIER_VERSION").is_some()
            || std::env::var("XDG_CURRENT_DESKTOP")
                .map(|v| v.to_lowercase().contains("cros"))
                .unwrap_or(false)
    }

    fn read_trimmed(path: &str) -> String {
        std::fs::read_to_string(path)
            .map(|s| s.trim().to_string())
            .unwrap_or_default()
    }

    fn open_url_linux_or_chromeos(url: &str) -> bool {
        // On ChromeOS Crostini, garcon-url-handler hands URLs natively to the ChromeOS Chrome browser
        if is_chromeos_env() {
            if Command::new("garcon-url-handler").arg(url).spawn().is_ok() {
                return true;
            }
        }
        Command::new("xdg-open").arg(url).spawn().is_ok()
    }

    fn classify_linux_category(name: &str, categories: &str) -> String {
        let combined = format!("{} {}", name.to_lowercase(), categories.to_lowercase());
        if combined.contains("webbrowser")
            || combined.contains("chrome")
            || combined.contains("firefox")
            || combined.contains("edge")
            || combined.contains("brave")
            || combined.contains("browser")
        {
            return "Browsers".into();
        }
        if combined.contains("instantmessaging")
            || combined.contains("chat")
            || combined.contains("discord")
            || combined.contains("slack")
            || combined.contains("telegram")
            || combined.contains("messages")
            || combined.contains("whatsapp")
        {
            return "Communication".into();
        }
        if combined.contains("development")
            || combined.contains("ide")
            || combined.contains("terminal")
            || combined.contains("code")
            || combined.contains("git")
        {
            return "Developer".into();
        }
        if combined.contains("game") || combined.contains("steam") {
            return "Games".into();
        }
        if combined.contains("audiovideo")
            || combined.contains("music")
            || combined.contains("spotify")
            || combined.contains("vlc")
            || combined.contains("player")
        {
            return "Media".into();
        }
        if combined.contains("graphics")
            || combined.contains("gimp")
            || combined.contains("blender")
            || combined.contains("inkscape")
        {
            return "Creative".into();
        }
        if combined.contains("office")
            || combined.contains("calendar")
            || combined.contains("calculator")
            || combined.contains("editor")
        {
            return "Productivity".into();
        }
        if combined.contains("system") || combined.contains("settings") || combined.contains("files")
        {
            return "System".into();
        }
        "Utilities".into()
    }

    pub fn set_taskbar_hidden(hidden: bool) -> bool {
        hidden
    }
    pub fn enforce_taskbar_hidden() {}
    pub fn pin_window_physical(
        _hwnd_val: isize,
        _x: i32,
        _y: i32,
        _width: i32,
        _height: i32,
        _z_mode: i32,
    ) {
    }
    pub fn set_window_visible_no_activate(_hwnd_val: isize, _visible: bool) {}
    pub fn set_window_topmost(_hwnd_val: isize, _topmost: bool) {}
    pub fn is_uac_prompt_active() -> bool {
        false
    }
    pub fn get_cursor_pos_physical() -> Option<(i32, i32)> {
        None
    }
    pub fn is_fullscreen_app_active() -> bool {
        false
    }
    pub fn is_cursor_near_window(
        _hwnd_val: isize,
        _pad_x: i32,
        _pad_top: i32,
        _pad_bottom: i32,
    ) -> bool {
        false
    }
    pub fn classify_foreground_window() -> ForegroundSurface {
        ForegroundSurface::Desktop
    }
    pub fn has_visible_external_app_window() -> bool {
        false
    }
    pub fn apply_windows_glass_backdrop(_hwnd_val: isize, _dark: bool, _rounded: bool) {}
    pub fn apply_windows_rounded_frame(_hwnd_val: isize, _dark: bool) {}
    pub fn apply_window_soft_rounded_corners(
        _hwnd_val: isize,
        _width_px: i32,
        _height_px: i32,
        _radius_px: i32,
    ) {
    }
    pub fn register_top_appbar(
        _hwnd_val: isize,
        _left: i32,
        _top: i32,
        _width: i32,
        _height: i32,
    ) -> bool {
        true
    }
    pub fn unregister_top_appbar(_hwnd_val: isize) {}
    pub fn get_active_window_info() -> (String, String) {
        if is_chromeos_env() {
            ("mymacOS".into(), "ChromeOS Workspace".into())
        } else {
            ("Files".into(), "mymacOS Desktop".into())
        }
    }
    pub fn get_foreground_app_target() -> Option<ActiveAppTarget> {
        None
    }
    pub fn exit_app_by_hwnd_or_process(_hwnd_val: isize, _process_hint: Option<&str>) -> bool {
        false
    }
    pub fn force_stop_by_hwnd_or_process(_hwnd_val: isize, _process_hint: Option<&str>) -> bool {
        false
    }
    pub fn enumerate_open_windows() -> Vec<RunningWindow> {
        Vec::new()
    }
    pub fn focus_window_by_hwnd(_hwnd_val: isize) {}
    pub fn minimize_window_by_hwnd(_hwnd_val: isize) {}
    pub fn is_window_minimized_by_hwnd(_hwnd_val: isize) -> bool {
        false
    }
    pub fn set_window_click_through_overlay(_hwnd_val: isize) {}
    pub fn get_window_rect_physical(_hwnd_val: isize) -> Option<(i32, i32, i32, i32)> {
        None
    }
    pub fn get_window_basic_meta(_hwnd_val: isize) -> (String, String, String, Option<String>) {
        (String::new(), String::new(), String::new(), None)
    }
    pub fn capture_window_thumbnail_data_url(_hwnd_val: isize, _max_w: i32) -> Option<String> {
        None
    }
    pub fn snapshot_trackable_windows() -> Vec<WindowTrackSnapshot> {
        Vec::new()
    }

    pub fn prewarm_battery_telemetry() {}

    pub fn get_battery_telemetry() -> BatteryTelemetry {
        let read_u64 = |p: &Path, name: &str| -> u64 {
            std::fs::read_to_string(p.join(name))
                .ok()
                .and_then(|s| s.trim().parse::<u64>().ok())
                .unwrap_or(0)
        };

        if let Ok(entries) = std::fs::read_dir("/sys/class/power_supply") {
            for entry in entries.flatten() {
                let p = entry.path();
                let kind = std::fs::read_to_string(p.join("type"))
                    .unwrap_or_default()
                    .trim()
                    .to_lowercase();
                if kind != "battery" {
                    continue;
                }
                let pct = (read_u64(&p, "capacity").min(100)) as u8;
                let status = std::fs::read_to_string(p.join("status"))
                    .unwrap_or_default()
                    .trim()
                    .to_lowercase();
                let is_charging = status == "charging" || status == "full";
                let cycle_count = read_u64(&p, "cycle_count") as u32;

                let voltage_uv = read_u64(&p, "voltage_now");
                let mut design_mwh = (read_u64(&p, "energy_full_design") / 1000) as u32;
                let mut full_mwh = (read_u64(&p, "energy_full") / 1000) as u32;
                let mut rem_mwh = (read_u64(&p, "energy_now") / 1000) as u32;
                if full_mwh == 0 && voltage_uv > 0 {
                    let cf_d = read_u64(&p, "charge_full_design");
                    let cf = read_u64(&p, "charge_full");
                    let cn = read_u64(&p, "charge_now");
                    design_mwh = ((cf_d.saturating_mul(voltage_uv)) / 1_000_000_000) as u32;
                    full_mwh = ((cf.saturating_mul(voltage_uv)) / 1_000_000_000) as u32;
                    rem_mwh = ((cn.saturating_mul(voltage_uv)) / 1_000_000_000) as u32;
                }

                let mut power_mw = (read_u64(&p, "power_now") / 1000) as u32;
                if power_mw == 0 && voltage_uv > 0 {
                    let cur_ua = read_u64(&p, "current_now");
                    power_mw = ((cur_ua.saturating_mul(voltage_uv)) / 1_000_000_000) as u32;
                }

                let health_percent = if design_mwh > 0 && full_mwh > 0 {
                    ((full_mwh as f32 / design_mwh as f32) * 100.0).clamp(1.0, 100.0)
                } else {
                    100.0
                };

                let full_wh = if full_mwh > 0 {
                    full_mwh as f32 / 1000.0
                } else {
                    55.0
                };
                let full_charge_minutes = ((full_wh / 5.5) * 60.0)
                    .round()
                    .clamp(60.0, 1440.0) as u32;
                let charge_ratio = if full_mwh > 0 && rem_mwh > 0 {
                    (rem_mwh as f64 / full_mwh as f64).clamp(0.01, 1.0)
                } else {
                    (pct as f64 / 100.0).clamp(0.01, 1.0)
                };
                let health_mins = ((full_charge_minutes as f64) * charge_ratio)
                    .round()
                    .clamp(1.0, 2400.0) as u32;

                let power_watts = (power_mw as f32) / 1000.0;
                let (
                    remaining_minutes,
                    time_to_full_minutes,
                    estimate_short,
                    estimate_detail,
                    estimate_source,
                ) = if !is_charging && power_mw >= 500 && rem_mwh > 0 {
                    let mins = ((rem_mwh as f64 / power_mw as f64) * 60.0)
                        .round()
                        .clamp(1.0, 2400.0) as u32;
                    let hm = format_battery_duration_hm(mins);
                    (
                        Some(mins),
                        None,
                        hm.clone(),
                        format!("{hm} remaining ({power_watts:.1}W live draw)"),
                        "live_sensor".into(),
                    )
                } else if is_charging && power_mw >= 500 && full_mwh > rem_mwh && pct < 99 {
                    let ttf = (((full_mwh - rem_mwh) as f64 / power_mw as f64) * 60.0)
                        .round()
                        .clamp(1.0, 720.0) as u32;
                    let ttf_hm = format_battery_duration_hm(ttf);
                    let on_batt_hm = format_battery_duration_hm(health_mins);
                    (
                        Some(health_mins),
                        Some(ttf),
                        format!("{ttf_hm} to full"),
                        format!(
                            "{ttf_hm} until full ({power_watts:.1}W) · ~{on_batt_hm} on battery"
                        ),
                        "charging".into(),
                    )
                } else {
                    let hm = format_battery_duration_hm(health_mins);
                    (
                        Some(health_mins),
                        None,
                        format!("~{hm}"),
                        if is_charging {
                            format!(
                                "Plugged in · ~{hm} est. on battery ({health_percent:.1}% health)"
                            )
                        } else {
                            format!("~{hm} remaining ({health_percent:.1}% health)")
                        },
                        "health_rated".into(),
                    )
                };

                return BatteryTelemetry {
                    percent: pct,
                    is_charging,
                    has_battery: true,
                    health_percent: (health_percent * 10.0).round() / 10.0,
                    design_capacity_mwh: design_mwh,
                    full_charge_capacity_mwh: full_mwh,
                    remaining_capacity_mwh: rem_mwh,
                    cycle_count,
                    power_watts: (power_watts * 10.0).round() / 10.0,
                    full_charge_minutes,
                    remaining_minutes,
                    time_to_full_minutes,
                    estimate_short,
                    estimate_detail,
                    estimate_source,
                };
            }
        }

        let full_charge_minutes = 720;
        let hm = format_battery_duration_hm(full_charge_minutes);
        BatteryTelemetry {
            percent: 100,
            is_charging: true,
            has_battery: true,
            health_percent: 100.0,
            full_charge_minutes,
            remaining_minutes: Some(full_charge_minutes),
            estimate_short: format!("~{hm}"),
            estimate_detail: format!("ChromeOS Battery · ~{hm} est."),
            estimate_source: "health_rated".into(),
            ..Default::default()
        }
    }

    pub fn get_battery_info() -> (u8, bool) {
        let bt = get_battery_telemetry();
        (bt.percent, bt.is_charging)
    }

    pub fn get_nvidia_gpu_stats() -> Option<GpuTelemetry> {
        None
    }

    pub fn set_low_battery_mode_windows(_enabled: bool) {}

    pub fn launch_target(target: &str) {
        let trimmed = target.trim();
        if trimmed.is_empty() {
            return;
        }
        let lower = trimmed.to_lowercase();
        if lower.starts_with("http://")
            || lower.starts_with("https://")
            || lower.starts_with("chrome://")
        {
            let _ = open_url_linux_or_chromeos(trimmed);
            return;
        }
        if let Some(desktop_id) = trimmed.strip_prefix("desktop:") {
            let _ = Command::new("gtk-launch").arg(desktop_id.trim()).spawn();
            return;
        }
        match lower.as_str() {
            "explorer.exe" => {
                let home = std::env::var("HOME").unwrap_or_else(|_| "/".into());
                let _ = Command::new("xdg-open").arg(home).spawn();
            }
            "wt.exe" => {
                for term in ["x-terminal-emulator", "gnome-terminal", "konsole", "xterm"] {
                    if Command::new(term).spawn().is_ok() {
                        return;
                    }
                }
            }
            "ms-settings:" | "ms-settings:network-wifi" => {
                let _ = open_url_linux_or_chromeos("chrome://os-settings");
            }
            "ms-phone:" => {
                let _ = open_url_linux_or_chromeos("https://messages.google.com/web");
            }
            "ms-windows-store:" => {
                let _ = open_url_linux_or_chromeos("https://play.google.com/store");
            }
            "taskmgr.exe" => {
                for monitor in ["gnome-system-monitor", "htop", "top"] {
                    if Command::new(monitor).spawn().is_ok() {
                        return;
                    }
                }
            }
            _ => {
                let _ = Command::new("sh")
                    .args(["-c", &format!("{trimmed} >/dev/null 2>&1 &")])
                    .spawn();
            }
        }
    }

    pub fn launch_external_browser_if_installed(browser: &str, url: Option<&str>) -> bool {
        let target_url = url.unwrap_or("https://www.google.com");
        if is_chromeos_env() && open_url_linux_or_chromeos(target_url) {
            return true;
        }
        let candidates: Vec<&str> = match browser {
            "firefox" => vec!["firefox", "firefox-esr"],
            "edge" => vec!["microsoft-edge", "microsoft-edge-stable", "google-chrome"],
            _ => vec!["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"],
        };
        for bin in candidates {
            if Command::new(bin).arg(target_url).spawn().is_ok() {
                return true;
            }
        }
        open_url_linux_or_chromeos(target_url)
    }

    pub fn get_master_volume_native() -> Option<u8> {
        if let Ok(out) = Command::new("wpctl")
            .args(["get-volume", "@DEFAULT_AUDIO_SINK@"])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout);
                for tok in s.split_whitespace() {
                    if let Ok(f) = tok.parse::<f32>() {
                        return Some((f * 100.0).round().clamp(0.0, 100.0) as u8);
                    }
                }
            }
        }
        if let Ok(out) = Command::new("pactl")
            .args(["get-sink-volume", "@DEFAULT_SINK@"])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout);
                for tok in s.split_whitespace() {
                    if let Some(num) = tok.strip_suffix('%') {
                        if let Ok(v) = num.parse::<u8>() {
                            return Some(v.min(100));
                        }
                    }
                }
            }
        }
        None
    }

    pub fn set_brightness_wmi(_percent: u8) {}

    pub fn set_volume_ps(percent: u8) {
        let clamped = percent.min(100);
        let frac = format!("{:.2}", clamped as f32 / 100.0);
        if Command::new("wpctl")
            .args(["set-volume", "@DEFAULT_AUDIO_SINK@", &frac])
            .spawn()
            .is_ok()
        {
            return;
        }
        let _ = Command::new("pactl")
            .args(["set-sink-volume", "@DEFAULT_SINK@", &format!("{clamped}%")])
            .spawn();
    }

    pub fn send_app_menu_command(_hwnd_val: isize, _command: &str) {}

    pub fn check_for_updates() -> UpdateCheckResult {
        UpdateCheckResult {
            current_version: env!("CARGO_PKG_VERSION").into(),
            latest_version: env!("CARGO_PKG_VERSION").into(),
            update_available: false,
            release_title: "Up to Date".into(),
            release_notes: "Download the latest .deb or AppImage from GitHub Releases or Actions."
                .into(),
            download_url: "https://github.com/SilentHunter629/mymacOS/releases".into(),
            has_direct_installer: false,
            published_at: String::new(),
            source_kind: if is_chromeos_env() {
                "chromeos".into()
            } else {
                "linux".into()
            },
        }
    }

    pub fn download_and_run_update(url: &str) -> Result<String, String> {
        let target = if url.trim().is_empty() {
            "https://github.com/SilentHunter629/mymacOS/releases"
        } else {
            url.trim()
        };
        let _ = open_url_linux_or_chromeos(target);
        Ok("Opened GitHub Releases in Chrome.".into())
    }

    pub fn execute_system_action(action: &str) {
        match action {
            "explorer" => launch_target("explorer.exe"),
            "phone_link" => {
                let _ = open_url_linux_or_chromeos("https://messages.google.com/web");
            }
            "wifi_settings"
            | "bluetooth_settings"
            | "display_settings"
            | "sound_settings"
            | "power_settings"
            | "touchpad_settings"
            | "storage_settings"
            | "windows_update"
            | "personalization_settings" => {
                let _ = open_url_linux_or_chromeos("chrome://os-settings");
            }
            "task_manager" => launch_target("taskmgr.exe"),
            _ => {}
        }
    }

    pub fn scan_start_menu_apps() -> Vec<InstalledApp> {
        let mut apps: Vec<InstalledApp> = vec![
            InstalledApp {
                name: "Chrome Browser".into(),
                path: "https://www.google.com".into(),
                category: "Browsers".into(),
                icon_data_url: None,
            },
            InstalledApp {
                name: "Files".into(),
                path: "explorer.exe".into(),
                category: "System".into(),
                icon_data_url: None,
            },
            InstalledApp {
                name: "Linux Terminal".into(),
                path: "wt.exe".into(),
                category: "Developer".into(),
                icon_data_url: None,
            },
            InstalledApp {
                name: "ChromeOS Settings".into(),
                path: "chrome://os-settings".into(),
                category: "System".into(),
                icon_data_url: None,
            },
        ];
        let mut seen: HashSet<String> = apps.iter().map(|a| a.name.to_lowercase()).collect();

        let mut dirs: Vec<std::path::PathBuf> =
            vec![std::path::PathBuf::from("/usr/share/applications")];
        if let Ok(home) = std::env::var("HOME") {
            dirs.push(Path::new(&home).join(".local/share/applications"));
        }

        for dir in dirs {
            let Ok(entries) = std::fs::read_dir(&dir) else {
                continue;
            };
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) != Some("desktop") {
                    continue;
                }
                let Ok(content) = std::fs::read_to_string(&path) else {
                    continue;
                };
                let mut in_entry = false;
                let mut name = String::new();
                let mut exec_cmd = String::new();
                let mut cats = String::new();
                let mut no_display = false;
                let mut is_app = true;

                for line in content.lines() {
                    let t = line.trim();
                    if t.starts_with('[') {
                        in_entry = t == "[Desktop Entry]";
                        continue;
                    }
                    if !in_entry {
                        continue;
                    }
                    if let Some(v) = t.strip_prefix("Name=") {
                        if name.is_empty() {
                            name = v.trim().to_string();
                        }
                    } else if let Some(v) = t.strip_prefix("Exec=") {
                        if exec_cmd.is_empty() {
                            exec_cmd = v.trim().to_string();
                        }
                    } else if let Some(v) = t.strip_prefix("Categories=") {
                        cats = v.trim().to_string();
                    } else if t.eq_ignore_ascii_case("NoDisplay=true")
                        || t.eq_ignore_ascii_case("Hidden=true")
                    {
                        no_display = true;
                    } else if let Some(v) = t.strip_prefix("Type=") {
                        is_app = v.trim().eq_ignore_ascii_case("Application");
                    }
                }

                if !is_app || no_display || name.is_empty() || exec_cmd.is_empty() {
                    continue;
                }
                let lower = name.to_lowercase();
                if seen.contains(&lower) {
                    continue;
                }
                seen.insert(lower);

                let desktop_id = path
                    .file_name()
                    .and_then(|s| s.to_str())
                    .map(|s| format!("desktop:{s}"))
                    .unwrap_or(exec_cmd);
                let category = classify_linux_category(&name, &cats);
                apps.push(InstalledApp {
                    name,
                    path: desktop_id,
                    category,
                    icon_data_url: None,
                });
            }
        }

        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        apps
    }

    pub fn get_now_playing_media() -> NowPlayingMedia {
        let Ok(out) = Command::new("playerctl")
            .args([
                "metadata",
                "--format",
                "{{status}}\t{{playerName}}\t{{title}}\t{{artist}}\t{{album}}",
            ])
            .output()
        else {
            return NowPlayingMedia::default();
        };
        if !out.status.success() {
            return NowPlayingMedia::default();
        }
        let line = String::from_utf8_lossy(&out.stdout);
        let parts: Vec<&str> = line.trim().split('\t').collect();
        if parts.len() < 3 {
            return NowPlayingMedia::default();
        }
        let status = parts[0].trim();
        let player = parts[1].trim();
        let title = parts[2].trim();
        let artist = parts.get(3).copied().unwrap_or("").trim();
        let album = parts.get(4).copied().unwrap_or("").trim();
        if title.is_empty() {
            return NowPlayingMedia::default();
        }
        let accent = if player.to_lowercase().contains("spotify") {
            "#1db954"
        } else if player.to_lowercase().contains("music") {
            "#fa233b"
        } else {
            "#0a84ff"
        };
        NowPlayingMedia {
            has_session: true,
            title: title.to_string(),
            artist: artist.to_string(),
            album: album.to_string(),
            source_app: if player.is_empty() {
                "Media".into()
            } else {
                player.to_string()
            },
            source_id: player.to_string(),
            source_accent: accent.into(),
            is_playing: status.eq_ignore_ascii_case("Playing"),
            thumbnail_data_url: None,
        }
    }

    pub fn send_media_control(action: &str) {
        let cmd = match action {
            "previous" | "prev" | "back" => "previous",
            "next" | "skip" => "next",
            "play_pause" | "toggle" => "play-pause",
            _ => return,
        };
        let _ = Command::new("playerctl").arg(cmd).spawn();
    }

    pub fn store_search_winget(_query: &str) -> Vec<StoreApp> {
        Vec::new()
    }
    pub fn store_list_installed_winget() -> Vec<StoreApp> {
        Vec::new()
    }
    pub fn store_install_winget(id: &str, _source: Option<&str>) -> StoreActionResult {
        StoreActionResult {
            ok: false,
            message: format!("Use ChromeOS Play Store or apt to install {id}."),
        }
    }
    pub fn store_uninstall_winget(id: &str) -> StoreActionResult {
        StoreActionResult {
            ok: false,
            message: format!("Use ChromeOS Settings or apt to remove {id}."),
        }
    }
    pub fn store_upgrade_all_winget() -> StoreActionResult {
        StoreActionResult {
            ok: true,
            message: "ChromeOS updates are managed automatically by ChromeOS.".into(),
        }
    }
    pub fn open_microsoft_store_uri(_product_id: Option<&str>) {
        let _ = open_url_linux_or_chromeos("https://play.google.com/store");
    }
    pub fn list_windows_notifications() -> Vec<WindowsNotification> {
        Vec::new()
    }

    pub fn detect_hardware_profile(fallback_cpu: &str, fallback_os: &str) -> HardwareProfile {
        let mut profile = seed_hardware_profile(fallback_cpu, fallback_os);
        let cros = is_chromeos_env();

        let vendor = read_trimmed("/sys/devices/virtual/dmi/id/sys_vendor");
        let product = read_trimmed("/sys/devices/virtual/dmi/id/product_name");
        let family = read_trimmed("/sys/devices/virtual/dmi/id/product_family");

        if !vendor.is_empty() || !product.is_empty() {
            let (mfr, dev_name, dev_short) = build_device_names(&vendor, &product, &family);
            if !mfr.is_empty() {
                profile.manufacturer = mfr;
            }
            if !dev_name.is_empty() {
                profile.device_name = dev_name;
                profile.device_short_name = dev_short;
            }
        }
        if cros
            && (profile.device_short_name.is_empty()
                || profile.device_short_name == "PC"
                || profile.device_name.to_lowercase().contains("crosvm"))
        {
            profile.manufacturer = "Google".into();
            profile.device_name = "Google Chromebook (ChromeOS)".into();
            profile.device_short_name = "Chromebook".into();
        }

        // Read CPU from /proc/cpuinfo if sysinfo fallback was generic
        if profile.cpu_brand.is_empty() || profile.cpu_brand == "Processor" {
            if let Ok(cpuinfo) = std::fs::read_to_string("/proc/cpuinfo") {
                for line in cpuinfo.lines() {
                    if let Some((_, val)) = line.split_once(':') {
                        if line.to_lowercase().starts_with("model name") {
                            let (brand, short) = clean_cpu_names(val.trim());
                            profile.cpu_brand = brand;
                            profile.cpu_short = short;
                            break;
                        }
                    }
                }
            }
        }

        // Read GPU from lspci if available
        if let Ok(out) = Command::new("lspci").output() {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                let gpus: Vec<String> = text
                    .lines()
                    .filter(|l| {
                        l.contains("VGA compatible controller")
                            || l.contains("3D controller")
                            || l.contains("Display controller")
                    })
                    .filter_map(|l| l.split(": ").nth(1))
                    .map(|s| s.trim().to_string())
                    .collect();
                if !gpus.is_empty() {
                    let (gpu_name, gpu_short, gpu_vendor, has_nvidia) = pick_primary_gpu(&gpus);
                    profile.gpu_name = gpu_name;
                    profile.gpu_short = gpu_short;
                    profile.gpu_vendor = gpu_vendor;
                    profile.has_nvidia_gpu = has_nvidia;
                }
            }
        }
        if cros
            && (profile.gpu_name.is_empty()
                || profile.gpu_name.to_lowercase().contains("virtio")
                || profile.gpu_name == "Integrated Graphics")
        {
            profile.gpu_name = "ChromeOS GPU (Accelerated)".into();
            profile.gpu_short = "ChromeOS GPU".into();
            profile.gpu_vendor = "google".into();
        }

        // OS version: detect ChromeOS milestone cleanly
        if cros {
            let milestone = read_trimmed("/dev/.cros_milestone");
            profile.os_version = if !milestone.is_empty() {
                format!("ChromeOS M{milestone} (Linux)")
            } else {
                "ChromeOS (Linux)".into()
            };
        } else if let Ok(os_rel) = std::fs::read_to_string("/etc/os-release") {
            for line in os_rel.lines() {
                if let Some(val) = line.strip_prefix("PRETTY_NAME=") {
                    let clean = val.trim().trim_matches('"');
                    if !clean.is_empty() {
                        profile.os_version = clean.to_string();
                        break;
                    }
                }
            }
        }

        profile
    }

    fn linux_has_active_network() -> bool {
        if let Ok(entries) = std::fs::read_dir("/sys/class/net") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name == "lo" {
                    continue;
                }
                let state = std::fs::read_to_string(entry.path().join("operstate"))
                    .unwrap_or_default()
                    .trim()
                    .to_lowercase();
                if state == "up" {
                    return true;
                }
            }
        }
        true
    }

    pub fn get_wifi_quick_summary() -> (bool, String) {
        if let Ok(out) = Command::new("nmcli")
            .args(["-t", "-f", "ACTIVE,SSID", "dev", "wifi"])
            .output()
        {
            if out.status.success() {
                for line in String::from_utf8_lossy(&out.stdout).lines() {
                    if let Some(ssid) = line.strip_prefix("yes:") {
                        if !ssid.trim().is_empty() {
                            return (true, ssid.trim().to_string());
                        }
                    }
                }
                return (false, String::new());
            }
        }
        let online = linux_has_active_network();
        (
            online,
            if online {
                if is_chromeos_env() {
                    "ChromeOS Wi-Fi".into()
                } else {
                    "Connected".into()
                }
            } else {
                String::new()
            },
        )
    }

    pub fn scan_wifi_status() -> WifiStatus {
        if let Ok(out) = Command::new("nmcli")
            .args(["-t", "-f", "ACTIVE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list"])
            .output()
        {
            if out.status.success() {
                let mut networks = Vec::new();
                let mut current_ssid = String::new();
                let mut current_signal = 0u8;
                let mut connected = false;
                let mut seen = HashSet::new();

                for line in String::from_utf8_lossy(&out.stdout).lines() {
                    let parts: Vec<&str> = line.split(':').collect();
                    if parts.len() < 4 {
                        continue;
                    }
                    let is_active = parts[0] == "yes";
                    let ssid = parts[1].trim();
                    if ssid.is_empty() || !seen.insert(ssid.to_string()) {
                        continue;
                    }
                    let sig = parts[2].trim().parse::<u8>().unwrap_or(50).min(100);
                    let sec = parts[3].trim();
                    let secured = !sec.is_empty() && sec != "--";
                    if is_active {
                        connected = true;
                        current_ssid = ssid.to_string();
                        current_signal = sig;
                    }
                    networks.push(WifiNetwork {
                        ssid: ssid.to_string(),
                        signal_percent: sig,
                        auth: if secured { sec.to_string() } else { "Open".into() },
                        encryption: if secured { "AES".into() } else { "None".into() },
                        secured,
                        connected: is_active,
                        saved: is_active,
                        auto_connect: is_active,
                        band: String::new(),
                    });
                }

                return WifiStatus {
                    interface_name: "Wi-Fi".into(),
                    connected,
                    current_ssid,
                    signal_percent: current_signal,
                    band: String::new(),
                    auto_connect: connected,
                    networks,
                };
            }
        }

        let online = linux_has_active_network();
        let label = if is_chromeos_env() {
            "ChromeOS Wi-Fi"
        } else {
            "Network"
        };
        WifiStatus {
            interface_name: "Wi-Fi".into(),
            connected: online,
            current_ssid: if online { label.into() } else { String::new() },
            signal_percent: if online { 95 } else { 0 },
            band: if is_chromeos_env() {
                "Managed by ChromeOS".into()
            } else {
                String::new()
            },
            auto_connect: true,
            networks: if online {
                vec![WifiNetwork {
                    ssid: label.into(),
                    signal_percent: 95,
                    auth: "WPA2/WPA3".into(),
                    encryption: "AES".into(),
                    secured: true,
                    connected: true,
                    saved: true,
                    auto_connect: true,
                    band: if is_chromeos_env() {
                        "Managed by ChromeOS".into()
                    } else {
                        String::new()
                    },
                }]
            } else {
                Vec::new()
            },
        }
    }

    pub fn wifi_connect(
        ssid: &str,
        password: Option<&str>,
        _auth_hint: Option<&str>,
        _auto_connect: bool,
    ) -> WifiActionResult {
        let mut args = vec!["dev", "wifi", "connect", ssid];
        if let Some(pw) = password {
            if !pw.is_empty() {
                args.push("password");
                args.push(pw);
            }
        }
        match Command::new("nmcli").args(&args).output() {
            Ok(out) if out.status.success() => WifiActionResult {
                ok: true,
                message: format!("Connected to {ssid}."),
            },
            Ok(out) => WifiActionResult {
                ok: false,
                message: String::from_utf8_lossy(&out.stdout).trim().to_string(),
            },
            Err(_) => {
                let _ = open_url_linux_or_chromeos("chrome://os-settings/internet");
                WifiActionResult {
                    ok: true,
                    message: "Opened ChromeOS Wi-Fi Settings (host manages Wi-Fi).".into(),
                }
            }
        }
    }

    pub fn wifi_disconnect() -> WifiActionResult {
        if let Ok(out) = Command::new("nmcli")
            .args(["radio", "wifi", "off"])
            .output()
        {
            if out.status.success() {
                return WifiActionResult {
                    ok: true,
                    message: "Disconnected Wi-Fi.".into(),
                };
            }
        }
        let _ = open_url_linux_or_chromeos("chrome://os-settings/internet");
        WifiActionResult {
            ok: true,
            message: "Opened ChromeOS Wi-Fi Settings.".into(),
        }
    }

    pub fn wifi_forget_profile(ssid: &str) -> WifiActionResult {
        if let Ok(out) = Command::new("nmcli")
            .args(["connection", "delete", "id", ssid])
            .output()
        {
            if out.status.success() {
                return WifiActionResult {
                    ok: true,
                    message: format!("Forgot {ssid}."),
                };
            }
        }
        WifiActionResult {
            ok: false,
            message: "Manage saved networks in ChromeOS Quick Settings.".into(),
        }
    }

    pub fn wifi_set_auto_connect(ssid: &str, auto_connect: bool) -> WifiActionResult {
        let val = if auto_connect { "yes" } else { "no" };
        if let Ok(out) = Command::new("nmcli")
            .args(["connection", "modify", ssid, "connection.autoconnect", val])
            .output()
        {
            if out.status.success() {
                return WifiActionResult {
                    ok: true,
                    message: format!("Updated auto-connect for {ssid}."),
                };
            }
        }
        WifiActionResult {
            ok: false,
            message: "Auto-connect is managed by ChromeOS Settings.".into(),
        }
    }
}

pub use platform::*;
