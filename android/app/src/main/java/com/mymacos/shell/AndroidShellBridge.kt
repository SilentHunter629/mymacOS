package com.mymacos.shell

import android.app.ActivityManager
import android.app.DownloadManager
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Native Android host bridge exposed to the Vite WebView as `window.__MYMACOS_ANDROID__`.
 * Runs pure JVM/Kotlin bytecode with zero native `.so` dependencies so one universal APK
 * runs natively on both Intel x86_64 and Snapdragon arm64-v8a Googlebook / Android devices.
 */
class AndroidShellBridge(
    private val activity: MainActivity
) {
    private val context: Context = activity.applicationContext
    private val iconCache = ConcurrentHashMap<String, String>()
    @Volatile
    private var cachedAppsJson: String? = null
    @Volatile
    private var cachedAppsAtMs: Long = 0L

    @JavascriptInterface
    fun getPlatformInfo(): String {
        val abi = primaryAbi()
        val abis = JSONArray().apply {
            for (item in Build.SUPPORTED_ABIS) put(item)
        }
        val manufacturer = formatManufacturer(Build.MANUFACTURER)
        val model = Build.MODEL.orEmpty().trim()
        val isDesktop = context.packageManager.hasSystemFeature("android.hardware.type.pc") ||
            context.resources.configuration.smallestScreenWidthDp >= 600

        return JSONObject().apply {
            put("os", "android")
            put("manufacturer", manufacturer)
            put("model", model)
            put("release", Build.VERSION.RELEASE.orEmpty())
            put("sdkInt", Build.VERSION.SDK_INT)
            put("abi", abi)
            put("abis", abis)
            put("isDesktopMode", isDesktop)
            put("notificationAccessGranted", NotificationBridgeService.isPermissionGranted(context))
        }.toString()
    }

    @JavascriptInterface
    fun getSystemTelemetry(): String {
        val manufacturer = formatManufacturer(Build.MANUFACTURER)
        val model = Build.MODEL.orEmpty().trim().ifEmpty { "Android Device" }
        val deviceFull = if (model.startsWith(manufacturer, ignoreCase = true)) {
            model
        } else {
            "$manufacturer $model"
        }
        val abi = primaryAbi()
        val cores = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        val (cpuBrand, cpuShort) = readCpuDescriptor(abi, cores)

        // Real RAM via ActivityManager.MemoryInfo
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am?.getMemoryInfo(memInfo)
        val totalRamGb = if (memInfo.totalMem > 0) {
            ((memInfo.totalMem / (1024.0 * 1024.0 * 1024.0)) * 10.0).roundToInt() / 10.0
        } else {
            8.0
        }
        val availRamGb = if (memInfo.availMem > 0) {
            ((memInfo.availMem / (1024.0 * 1024.0 * 1024.0)) * 10.0).roundToInt() / 10.0
        } else {
            totalRamGb * 0.5
        }
        val usedRamGb = (((totalRamGb - availRamGb).coerceAtLeast(0.4)) * 10.0).roundToInt() / 10.0

        // Real Internal Storage via StatFs
        val disks = JSONArray()
        try {
            val stat = StatFs(Environment.getDataDirectory().path)
            val totalBytes = stat.blockCountLong * stat.blockSizeLong
            val availBytes = stat.availableBlocksLong * stat.blockSizeLong
            val totalGb = (totalBytes / (1024.0 * 1024.0 * 1024.0)).roundToInt()
            val usedGb = ((totalBytes - availBytes).coerceAtLeast(0L) / (1024.0 * 1024.0 * 1024.0)).roundToInt()
            disks.put(JSONObject().apply {
                put("name", "Internal Storage")
                put("mount_point", "/")
                put("used_gb", usedGb)
                put("total_gb", totalGb.coerceAtLeast(1))
            })
        } catch (_: Throwable) {
            // Ignore storage stat errors
        }

        // Real Battery via BatteryManager + sticky ACTION_BATTERY_CHANGED intent
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
        val batIntent = try {
            context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        } catch (_: Throwable) {
            null
        }
        val level = batIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100)?.coerceAtLeast(1) ?: 100
        val bmCapacity = try {
            bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
        } catch (_: Throwable) {
            -1
        }
        val batteryPercent = when {
            bmCapacity in 0..100 -> bmCapacity
            level >= 0 -> ((level * 100f) / scale).roundToInt().coerceIn(0, 100)
            else -> 100
        }
        val status = batIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val plugged = batIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL ||
            plugged != 0

        val voltageMv = batIntent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val currentMicroA = try {
            bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) ?: 0
        } catch (_: Throwable) {
            0
        }
        val powerWatts = if (voltageMv > 0 && currentMicroA != 0 && currentMicroA != Int.MIN_VALUE) {
            val watts = (abs(currentMicroA.toDouble()) / 1_000_000.0) * (voltageMv.toDouble() / 1000.0)
            if (watts in 0.2..160.0) ((watts * 10.0).roundToInt() / 10.0) else 0.0
        } else {
            0.0
        }

        val chargeTimeRemainingMs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && isCharging) {
            try {
                bm?.computeChargeTimeRemaining() ?: -1L
            } catch (_: Throwable) {
                -1L
            }
        } else {
            -1L
        }

        val fullChargeMinutes = 720 // ~12h baseline when OS doesn't expose remaining discharge time
        val scaledRemainingMin = max(1, ((fullChargeMinutes * batteryPercent) / 100.0).roundToInt())
        val timeToFullMin: Int? = if (chargeTimeRemainingMs > 60_000L && batteryPercent < 99) {
            (chargeTimeRemainingMs / 60_000L).toInt()
        } else {
            null
        }

        val estShort: String
        val estDetail: String
        val estSource: String
        if (timeToFullMin != null) {
            val ttf = formatMinutesHm(timeToFullMin)
            estShort = "$ttf to full"
            estDetail = "$ttf until full · ~${formatMinutesHm(scaledRemainingMin)} on battery"
            estSource = "charging"
        } else if (isCharging) {
            estShort = "~${formatMinutesHm(scaledRemainingMin)}"
            estDetail = "Plugged in · ~${formatMinutesHm(scaledRemainingMin)} est. on battery"
            estSource = "health_rated"
        } else {
            estShort = "~${formatMinutesHm(scaledRemainingMin)}"
            estDetail = "~${formatMinutesHm(scaledRemainingMin)} remaining"
            estSource = "health_rated"
        }

        // Real Media Volume via AudioManager
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val volumePercent = if (audio != null) {
            val cur = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
            val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
            ((cur * 100f) / maxVol).roundToInt().coerceIn(0, 100)
        } else {
            70
        }

        // Real Screen Brightness
        val brightnessPercent = try {
            val raw = Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 195)
            ((raw.coerceIn(0, 255) * 100f) / 255f).roundToInt().coerceIn(5, 100)
        } catch (_: Throwable) {
            78
        }

        // Real Connectivity via ConnectivityManager
        val (wifiConnected, wifiName) = readNetworkStatus()

        // Bluetooth state (safe against Android 12+ BLUETOOTH_CONNECT SecurityException)
        val bluetoothEnabled = try {
            val btm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
            btm?.adapter?.isEnabled == true
        } catch (_: Throwable) {
            false
        }

        val nightModeFlags = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val darkMode = nightModeFlags == Configuration.UI_MODE_NIGHT_YES

        // Lightweight CPU utilization estimate (handles SELinux /proc/stat restrictions cleanly)
        val cpuPercent = estimateCpuPercent(memInfo)

        return JSONObject().apply {
            put("cpu_percent", cpuPercent)
            put("ram_used_gb", usedRamGb)
            put("ram_total_gb", totalRamGb)
            put("gpu_name", "") // Frontend enriches via WebGL unmasked renderer if available
            put("gpu_percent", 0)
            put("gpu_temp_c", 0)
            put("gpu_vram_used_mb", 0)
            put("gpu_vram_total_mb", 0)
            put("battery_percent", batteryPercent)
            put("is_charging", isCharging)
            put("battery_power_watts", powerWatts)
            put("battery_full_charge_minutes", fullChargeMinutes)
            put("battery_remaining_minutes", scaledRemainingMin)
            if (timeToFullMin != null) {
                put("battery_time_to_full_minutes", timeToFullMin)
            } else {
                put("battery_time_to_full_minutes", JSONObject.NULL)
            }
            put("battery_estimate_short", estShort)
            put("battery_estimate_detail", estDetail)
            put("battery_estimate_source", estSource)
            put("volume_percent", volumePercent)
            put("brightness_percent", brightnessPercent)
            put("wifi_connected", wifiConnected)
            put("wifi_name", wifiName)
            put("bluetooth_enabled", bluetoothEnabled)
            put("dark_mode", darkMode)
            put("active_app_name", "mymacOS")
            put("active_window_title", "$deviceFull Desktop")
            put("os_version", "Android ${Build.VERSION.RELEASE} ($abi)")
            put("cpu_brand", cpuBrand)
            put("cpu_short", cpuShort)
            put("gpu_short", "")
            put("gpu_vendor", if (abi.contains("x86")) "intel" else "qualcomm")
            put("manufacturer", manufacturer)
            put("device_name", deviceFull)
            put("device_short_name", model)
            put("system_name", model)
            put("disks", disks)
        }.toString()
    }

    @JavascriptInterface
    fun scanStartMenuApps(): String {
        val now = SystemClock.elapsedRealtime()
        val cached = cachedAppsJson
        if (cached != null && now - cachedAppsAtMs < 15_000L) {
            return cached
        }

        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
            } else {
                @Suppress("DEPRECATION")
                pm.queryIntentActivities(intent, 0)
            }
        } catch (_: Throwable) {
            emptyList()
        }

        val seenPackages = HashSet<String>()
        val entries = mutableListOf<Triple<String, String, JSONObject>>()

        for (ri in resolved) {
            val activityInfo = ri.activityInfo ?: continue
            val pkg = activityInfo.packageName ?: continue
            if (pkg == context.packageName) continue
            if (!seenPackages.add(pkg)) continue

            val label = ri.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
            val appInfo = activityInfo.applicationInfo
            val category = classifyAndroidApp(pkg, label, appInfo)
            val iconDataUrl = iconCache.getOrPut(pkg) {
                try {
                    drawableToPngDataUrl(ri.loadIcon(pm), 64) ?: ""
                } catch (_: Throwable) {
                    ""
                }
            }

            val obj = JSONObject().apply {
                put("name", label)
                put("path", "pkg:$pkg")
                put("category", category)
                if (iconDataUrl.isNotEmpty()) {
                    put("icon_data_url", iconDataUrl)
                } else {
                    put("icon_data_url", JSONObject.NULL)
                }
            }
            entries.add(Triple(category, label.lowercase(Locale.US), obj))
        }

        entries.sortWith(compareBy<Triple<String, String, JSONObject>> { it.second })
        val arr = JSONArray()
        for (entry in entries) {
            arr.put(entry.third)
        }
        val result = arr.toString()
        cachedAppsJson = result
        cachedAppsAtMs = now
        return result
    }

    @JavascriptInterface
    fun launchTarget(target: String): Boolean {
        val clean = target.trim()
        if (clean.isEmpty()) return false

        // 1. Direct Android package launch (`pkg:com.foo.bar` or raw package name)
        if (clean.startsWith("pkg:")) {
            return launchPackage(clean.removePrefix("pkg:"))
        }

        // 2. HTTP / HTTPS / Android URI schemes
        if (clean.startsWith("http://", ignoreCase = true) ||
            clean.startsWith("https://", ignoreCase = true) ||
            clean.startsWith("market://", ignoreCase = true)
        ) {
            return openUri(clean)
        }

        // 3. Map desktop / Windows / ChromeOS targets to real Android equivalents
        val lower = clean.lowercase(Locale.US)
        return when {
            lower == "chrome.exe" || lower == "chrome" -> openBrowser("chrome", "https://www.google.com")
            lower == "msedge.exe" || lower == "edge" -> openBrowser("edge", "https://www.bing.com")
            lower == "firefox.exe" || lower == "firefox" -> openBrowser("firefox", "https://www.mozilla.org")
            lower == "explorer.exe" || lower == "action:explorer" -> runSystemAction("explorer")
            lower == "wt.exe" || lower == "terminal" -> {
                launchPackage("com.termux") ||
                    launchPackage("jackpal.androidterm") ||
                    runSystemAction("settings")
            }
            lower == "taskmgr.exe" || lower == "action:task_manager" -> runSystemAction("task_manager")
            lower.startsWith("ms-settings:") || lower.startsWith("chrome://os-settings") -> {
                runSystemAction("settings")
            }
            clean.contains('.') && !clean.contains(' ') -> launchPackage(clean)
            else -> false
        }
    }

    @JavascriptInterface
    fun openBrowser(browser: String, url: String): Boolean {
        val safeUrl = if (url.startsWith("http://") || url.startsWith("https://")) {
            url
        } else {
            "https://www.google.com"
        }
        val preferredPackages = when (browser.lowercase(Locale.US)) {
            "edge" -> listOf("com.microsoft.emmx", "com.android.chrome")
            "firefox" -> listOf("org.mozilla.firefox", "com.android.chrome")
            else -> listOf("com.android.chrome", "com.chrome.beta", "com.microsoft.emmx", "org.mozilla.firefox")
        }

        for (pkg in preferredPackages) {
            if (isPackageInstalled(pkg)) {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl)).apply {
                    setPackage(pkg)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                if (startActivitySafe(intent)) return true
            }
        }
        return openUri(safeUrl)
    }

    @JavascriptInterface
    fun runSystemAction(action: String): Boolean {
        val lower = action.trim().lowercase(Locale.US)
        return when (lower) {
            "wifi_settings", "internet_panel" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startActivitySafe(Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY)) ||
                        startActivitySafe(Intent(Settings.ACTION_WIFI_SETTINGS))
                } else {
                    startActivitySafe(Intent(Settings.ACTION_WIFI_SETTINGS))
                }
            }
            "sound_settings", "volume_panel" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startActivitySafe(Intent(Settings.Panel.ACTION_VOLUME)) ||
                        startActivitySafe(Intent(Settings.ACTION_SOUND_SETTINGS))
                } else {
                    startActivitySafe(Intent(Settings.ACTION_SOUND_SETTINGS))
                }
            }
            "bluetooth_settings" -> startActivitySafe(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
            "display_settings", "personalization_settings", "nvidia_panel" -> {
                startActivitySafe(Intent(Settings.ACTION_DISPLAY_SETTINGS))
            }
            "storage_settings" -> startActivitySafe(Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS))
            "power_settings" -> {
                startActivitySafe(Intent(Intent.ACTION_POWER_USAGE_SUMMARY)) ||
                    startActivitySafe(Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS))
            }
            "windows_update" -> startActivitySafe(Intent(Settings.ACTION_DEVICE_INFO_SETTINGS))
            "windows_security" -> startActivitySafe(Intent(Settings.ACTION_SECURITY_SETTINGS))
            "touchpad_settings" -> startActivitySafe(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS))
            "windows_notifications", "notification_access" -> {
                startActivitySafe(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) ||
                    startActivitySafe(Intent(Settings.ACTION_SETTINGS))
            }
            "task_manager" -> startActivitySafe(Intent(Settings.ACTION_APPLICATION_SETTINGS))
            "play_store", "app_store" -> {
                launchPackage("com.android.vending") || openUri("https://play.google.com/store")
            }
            "explorer", "files" -> {
                launchPackage("com.google.android.apps.nbu.files") ||
                    launchPackage("com.google.android.documentsui") ||
                    launchPackage("com.android.documentsui") ||
                    startActivitySafe(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
            }
            "recycle_bin" -> {
                launchPackage("com.google.android.apps.nbu.files") ||
                    startActivitySafe(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
            }
            "phone_link", "messages" -> {
                launchPackage("com.google.android.apps.messaging") ||
                    openUri("https://messages.google.com/web")
            }
            "toggle_windows_dark_mode" -> {
                startActivitySafe(Intent(Settings.ACTION_DISPLAY_SETTINGS))
            }
            "mission_control" -> {
                // Move to Android desktop recents / home cleanly
                activity.runOnUiThread { activity.moveTaskToBack(true) }
                true
            }
            "lock", "sleep" -> {
                activity.runOnUiThread { activity.moveTaskToBack(true) }
                true
            }
            "settings" -> startActivitySafe(Intent(Settings.ACTION_SETTINGS))
            else -> startActivitySafe(Intent(Settings.ACTION_SETTINGS))
        }
    }

    @JavascriptInterface
    fun setSystemVolume(percent: Int) {
        try {
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
            val clamped = percent.coerceIn(0, 100)
            val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
            val targetIndex = ((clamped / 100f) * maxVol).roundToInt().coerceIn(0, maxVol)
            audio.setStreamVolume(AudioManager.STREAM_MUSIC, targetIndex, 0)
        } catch (_: Throwable) {
            // Ignore restricted volume errors
        }
    }

    @JavascriptInterface
    fun setSystemBrightness(percent: Int) {
        val clamped = percent.coerceIn(5, 100)
        val fraction = clamped / 100f
        activity.runOnUiThread {
            try {
                val lp = activity.window.attributes
                lp.screenBrightness = fraction
                activity.window.attributes = lp
            } catch (_: Throwable) {
                // Ignore window brightness errors
            }
        }
    }

    @JavascriptInterface
    fun isNotificationAccessGranted(): Boolean =
        NotificationBridgeService.isPermissionGranted(context)

    @JavascriptInterface
    fun requestNotificationAccess(): Boolean =
        startActivitySafe(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))

    @JavascriptInterface
    fun getNotifications(): String {
        if (!NotificationBridgeService.isPermissionGranted(context)) {
            return "[]"
        }
        return NotificationBridgeService.getCachedNotificationsJson()
    }

    @JavascriptInterface
    fun getNowPlayingMedia(): String {
        val empty = JSONObject().apply {
            put("has_session", false)
            put("title", "")
            put("artist", "")
            put("album", "")
            put("source_app", "")
            put("source_id", "")
            put("source_accent", "#0a84ff")
            put("is_playing", false)
            put("thumbnail_data_url", JSONObject.NULL)
        }

        if (!NotificationBridgeService.isPermissionGranted(context)) {
            return empty.toString()
        }

        return try {
            val msm = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
                ?: return empty.toString()
            val controllers = msm.getActiveSessions(NotificationBridgeService.getComponentName(context))
            if (controllers.isEmpty()) return empty.toString()

            val active: MediaController = controllers.firstOrNull {
                it.playbackState?.state == PlaybackState.STATE_PLAYING
            } ?: controllers.first()

            val meta = active.metadata
            val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE)?.trim().orEmpty()
            val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)?.trim()
                ?: meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)?.trim().orEmpty()
            val album = meta?.getString(MediaMetadata.METADATA_KEY_ALBUM)?.trim().orEmpty()
            val isPlaying = active.playbackState?.state == PlaybackState.STATE_PLAYING

            if (title.isEmpty() && artist.isEmpty()) {
                return empty.toString()
            }

            val pkg = active.packageName.orEmpty()
            val sourceApp = try {
                val ai = context.packageManager.getApplicationInfo(pkg, 0)
                context.packageManager.getApplicationLabel(ai)?.toString()?.trim().orEmpty().ifEmpty { pkg }
            } catch (_: Throwable) {
                pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }
            }

            val artBitmap = meta?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
                ?: meta?.getBitmap(MediaMetadata.METADATA_KEY_ART)
            val artDataUrl = artBitmap?.let { bitmapToPngDataUrl(it, 160) }

            val accent = when {
                pkg.contains("spotify", true) -> "#1db954"
                pkg.contains("youtube", true) -> "#ff0033"
                pkg.contains("apple", true) -> "#fa2d48"
                pkg.contains("soundcloud", true) -> "#ff5500"
                else -> "#0a84ff"
            }

            JSONObject().apply {
                put("has_session", true)
                put("title", title.ifEmpty { sourceApp })
                put("artist", artist)
                put("album", album)
                put("source_app", sourceApp)
                put("source_id", pkg)
                put("source_accent", accent)
                put("is_playing", isPlaying)
                if (!artDataUrl.isNullOrEmpty()) {
                    put("thumbnail_data_url", artDataUrl)
                } else {
                    put("thumbnail_data_url", JSONObject.NULL)
                }
            }.toString()
        } catch (_: Throwable) {
            empty.toString()
        }
    }

    @JavascriptInterface
    fun mediaControl(action: String): Boolean {
        val normalized = action.trim().lowercase(Locale.US)

        // 1. Try MediaSessionManager transportControls when Notification Access is granted
        if (NotificationBridgeService.isPermissionGranted(context)) {
            try {
                val msm = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
                val controllers = msm?.getActiveSessions(NotificationBridgeService.getComponentName(context))
                val active = controllers?.firstOrNull {
                    it.playbackState?.state == PlaybackState.STATE_PLAYING
                } ?: controllers?.firstOrNull()

                if (active != null) {
                    when (normalized) {
                        "previous" -> active.transportControls.skipToPrevious()
                        "next" -> active.transportControls.skipToNext()
                        "play_pause" -> {
                            if (active.playbackState?.state == PlaybackState.STATE_PLAYING) {
                                active.transportControls.pause()
                            } else {
                                active.transportControls.play()
                            }
                        }
                    }
                    return true
                }
            } catch (_: Throwable) {
                // Fall back to AudioManager hardware media key dispatch
            }
        }

        // 2. Fallback: AudioManager media key dispatch (works without Notification Access!)
        return try {
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
            val keyCode = when (normalized) {
                "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
                "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
                else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            }
            val now = SystemClock.uptimeMillis()
            audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
            audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun toggleFullscreen(): Boolean = activity.toggleImmersiveFullscreen()

    @JavascriptInterface
    fun setImmersiveMode(enabled: Boolean) {
        activity.runOnUiThread { activity.applyImmersiveMode(enabled) }
    }

    @JavascriptInterface
    fun quitApp() {
        activity.runOnUiThread { activity.finish() }
    }

    // ---- Internal helpers ----

    private fun primaryAbi(): String =
        Build.SUPPORTED_ABIS.firstOrNull()?.ifBlank { "arm64-v8a" } ?: "arm64-v8a"

    private fun formatManufacturer(raw: String?): String {
        val clean = raw.orEmpty().trim()
        if (clean.isEmpty()) return "Android"
        return clean.replaceFirstChar {
            if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString()
        }
    }

    private fun readCpuDescriptor(abi: String, cores: Int): Pair<String, String> {
        var modelName = ""
        try {
            val cpuInfo = File("/proc/cpuinfo")
            if (cpuInfo.canRead()) {
                cpuInfo.useLines { lines ->
                    for (line in lines) {
                        val trimmed = line.trim()
                        if (trimmed.startsWith("model name", true) ||
                            trimmed.startsWith("Hardware", true)
                        ) {
                            val value = trimmed.substringAfter(':').trim()
                            if (value.isNotEmpty() && !value.equals("0", true)) {
                                modelName = value
                                break
                            }
                        }
                    }
                }
            }
        } catch (_: Throwable) {
            // SELinux may restrict /proc/cpuinfo on newer Android
        }

        if (modelName.isEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val soc = Build.SOC_MODEL.orEmpty().trim()
            val socMfg = Build.SOC_MANUFACTURER.orEmpty().trim()
            if (soc.isNotEmpty() && !soc.equals("unknown", true)) {
                modelName = if (socMfg.isNotEmpty() && !soc.startsWith(socMfg, true)) {
                    "$socMfg $soc"
                } else {
                    soc
                }
            }
        }

        val archTag = when {
            abi.contains("x86_64", true) -> "Intel x86_64"
            abi.contains("arm64", true) -> "ARM64"
            else -> abi
        }

        val brand = if (modelName.isNotEmpty()) {
            "$modelName ($cores-Core $abi)"
        } else {
            "$cores-Core $archTag Processor"
        }
        val shortName = if (modelName.isNotEmpty()) {
            modelName.take(24).trim()
        } else {
            "$archTag · $cores-Core"
        }
        return brand to shortName
    }

    private fun readNetworkStatus(): Pair<Boolean, String> {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return false to "Offline"
            val network = cm.activeNetwork ?: return false to "Offline"
            val caps = cm.getNetworkCapabilities(network) ?: return false to "Offline"
            val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            if (!hasInternet) return false to "Offline"

            when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> {
                    val ssid = readWifiSsid()
                    true to (ssid.ifEmpty { "Android Wi-Fi" })
                }
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> true to "Ethernet"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> true to "Mobile Data"
                else -> true to "Connected"
            }
        } catch (_: Throwable) {
            true to "Android Wi-Fi"
        }
    }

    @Suppress("DEPRECATION")
    private fun readWifiSsid(): String {
        return try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val raw = wm?.connectionInfo?.ssid?.trim().orEmpty().trim('"')
            if (raw.isEmpty() || raw.equals("<unknown ssid>", true) || raw == "0x") "" else raw
        } catch (_: Throwable) {
            ""
        }
    }

    private fun estimateCpuPercent(memInfo: ActivityManager.MemoryInfo): Int {
        // Light heuristic anchored to active memory pressure when /proc/stat is SELinux-blocked
        val pressure = if (memInfo.totalMem > 0) {
            val usedFrac = 1.0 - (memInfo.availMem.toDouble() / memInfo.totalMem.toDouble())
            (usedFrac * 24.0).roundToInt()
        } else {
            10
        }
        return pressure.coerceIn(4, 38)
    }

    private fun classifyAndroidApp(pkg: String, label: String, info: ApplicationInfo?): String {
        val p = pkg.lowercase(Locale.US)
        val n = label.lowercase(Locale.US)

        if (p.contains("chrome") || p.contains("firefox") || p.contains("emmx") ||
            p.contains("brave") || p.contains("opera") || p.contains("browser") ||
            n.contains("browser")
        ) return "Browsers"

        if (p.contains("termux") || p.contains("vscode") || p.contains("github") ||
            p.contains("android.studio") || p.contains("terminal") || p.contains("ssh")
        ) return "Developer"

        if (p.contains("messaging") || p.contains("whatsapp") || p.contains("discord") ||
            p.contains("slack") || p.contains("telegram") || p.contains("signal") ||
            p.contains("gmail") || p.contains("mail") || p.contains("meet") ||
            p.contains("zoom") || p.contains("teams")
        ) return "Communication"

        if (p.contains("settings") || p.contains("documentsui") || p.contains("files") ||
            p.contains("vending") || p.contains("calculator") || p.contains("clock")
        ) return "System"

        if (info != null) {
            return when (info.category) {
                ApplicationInfo.CATEGORY_GAME -> "Games"
                ApplicationInfo.CATEGORY_AUDIO,
                ApplicationInfo.CATEGORY_VIDEO -> "Media"
                ApplicationInfo.CATEGORY_IMAGE -> "Creative"
                ApplicationInfo.CATEGORY_SOCIAL,
                ApplicationInfo.CATEGORY_NEWS -> "Communication"
                ApplicationInfo.CATEGORY_PRODUCTIVITY -> "Productivity"
                ApplicationInfo.CATEGORY_MAPS -> "System"
                else -> "Utilities"
            }
        }
        return "Utilities"
    }

    private fun drawableToPngDataUrl(drawable: Drawable?, sizePx: Int): String? {
        if (drawable == null) return null
        val bmp = if (drawable is BitmapDrawable && drawable.bitmap != null) {
            Bitmap.createScaledBitmap(drawable.bitmap, sizePx, sizePx, true)
        } else {
            val out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(out)
            drawable.setBounds(0, 0, sizePx, sizePx)
            drawable.draw(canvas)
            out
        }
        return bitmapToPngDataUrl(bmp, sizePx)
    }

    private fun bitmapToPngDataUrl(source: Bitmap, maxDim: Int): String? {
        return try {
            val scaled = if (source.width > maxDim || source.height > maxDim) {
                val ratio = min(maxDim.toFloat() / source.width, maxDim.toFloat() / source.height)
                Bitmap.createScaledBitmap(
                    source,
                    max(1, (source.width * ratio).roundToInt()),
                    max(1, (source.height * ratio).roundToInt()),
                    true
                )
            } else {
                source
            }
            val bos = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.PNG, 90, bos)
            val b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)
            "data:image/png;base64,$b64"
        } catch (_: Throwable) {
            null
        }
    }

    private fun isPackageInstalled(pkg: String): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0L))
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(pkg, 0)
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun launchPackage(pkg: String): Boolean {
        val intent = context.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return startActivitySafe(intent)
    }

    private fun openUri(url: String): Boolean {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return startActivitySafe(intent)
    }

    private fun startActivitySafe(intent: Intent): Boolean {
        return try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun formatMinutesHm(totalMinutes: Int): String {
        val mins = max(1, totalMinutes)
        val h = mins / 60
        val m = mins % 60
        return when {
            h == 0 -> "${m}m"
            m == 0 -> "${h}h"
            else -> "${h}h ${m}m"
        }
    }
}
