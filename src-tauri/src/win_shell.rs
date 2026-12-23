use serde::Serialize;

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
        ForegroundSurface, GpuTelemetry, InstalledApp, RunningWindow, StoreActionResult, StoreApp,
    };
    use std::collections::HashMap;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::Command;
    use std::sync::{Mutex, OnceLock};
    use windows_sys::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Dwm::{
        DwmGetWindowAttribute, DwmSetWindowAttribute, DWMSBT_TRANSIENTWINDOW, DWMWA_CLOAKED,
        DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DWMWCP_ROUND,
    };
    use windows_sys::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, BITMAPINFO, BITMAPINFOHEADER,
        BI_RGB, DIB_RGB_COLORS,
    };
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows_sys::Win32::System::Shutdown::LockWorkStation;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_LWIN, VK_TAB,
    };
    use windows_sys::Win32::UI::Shell::{
        ExtractIconExW, SHAppBarMessage, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS,
        APPBARDATA,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        DestroyIcon, EnumWindows, FindWindowW, GetClassNameW, GetForegroundWindow, GetIconInfo,
        GetWindowLongW, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic, IsWindowVisible, SetForegroundWindow, SetWindowPos,
        ShowWindow, GWL_EXSTYLE, HICON, HWND_BOTTOM, HWND_TOPMOST, ICONINFO, SWP_NOACTIVATE,
        SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, SW_RESTORE, SW_SHOW, SW_SHOWNOACTIVATE,
        WS_EX_TOOLWINDOW,
    };

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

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
                let mut info: ICONINFO = std::mem::zeroed();
                let mut result = None;
                if GetIconInfo(large_icon, &mut info) != 0 {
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
                DestroyIcon(large_icon);
                result
            }
        };

        if let Ok(mut guard) = cache.lock() {
            guard.insert(exe_path.to_string(), extracted.clone());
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
                    "System Settings".to_string()
                } else if tl.contains("app store") {
                    "App Store".to_string()
                } else if tl.contains("safari") {
                    "Safari".to_string()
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
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::{
        ForegroundSurface, GpuTelemetry, InstalledApp, RunningWindow, StoreActionResult, StoreApp,
    };

    pub fn set_taskbar_hidden(hidden: bool) -> bool {
        hidden
    }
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
    pub fn classify_foreground_window() -> ForegroundSurface {
        ForegroundSurface::Desktop
    }
    pub fn has_visible_external_app_window() -> bool {
        false
    }
    pub fn apply_windows_glass_backdrop(_hwnd_val: isize, _dark: bool, _rounded: bool) {}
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
        ("Files".into(), "mymacOS Desktop".into())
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
            name: "File Explorer (Files)".into(),
            path: "explorer.exe".into(),
            category: "System".into(),
        }]
    }
    pub fn store_search_winget(_query: &str) -> Vec<StoreApp> {
        Vec::new()
    }
    pub fn store_list_installed_winget() -> Vec<StoreApp> {
        Vec::new()
    }
    pub fn store_install_winget(id: &str, _source: Option<&str>) -> StoreActionResult {
        StoreActionResult {
            ok: true,
            message: format!("Installed {id} (preview)."),
        }
    }
    pub fn store_uninstall_winget(id: &str) -> StoreActionResult {
        StoreActionResult {
            ok: true,
            message: format!("Uninstalled {id} (preview)."),
        }
    }
    pub fn store_upgrade_all_winget() -> StoreActionResult {
        StoreActionResult {
            ok: true,
            message: "All apps are up to date.".into(),
        }
    }
    pub fn open_microsoft_store_uri(_product_id: Option<&str>) {}
}

pub use platform::*;
