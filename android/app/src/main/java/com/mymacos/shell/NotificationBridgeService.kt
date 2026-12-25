package com.mymacos.shell

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Optional Android NotificationListenerService.
 * When the user grants Notification Access in Android Settings, this service streams
 * live Android notifications into mymacOS's Notification Center and enables
 * MediaSessionManager to read active Now Playing metadata + album art.
 */
class NotificationBridgeService : NotificationListenerService() {

    data class CapturedNotification(
        val id: Int,
        val app: String,
        val title: String,
        val body: String,
        val arrivalUnixSec: Long,
        val accent: String,
        val isMessage: Boolean,
        val sender: String,
        val messageFormat: String,
        val messageKind: String
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("id", id)
            put("app", app)
            put("title", title)
            put("body", body)
            put("arrival_unix_sec", arrivalUnixSec)
            put("accent", accent)
            put("is_message", isMessage)
            put("sender", sender)
            put("message_format", messageFormat)
            put("message_kind", messageKind)
        }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        isConnected = true
        refreshSnapshot()
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        isConnected = false
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        refreshSnapshot()
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        refreshSnapshot()
    }

    private fun refreshSnapshot() {
        val list = try {
            activeNotifications ?: emptyArray()
        } catch (_: Throwable) {
            emptyArray()
        }
        val pm = packageManager
        val items = mutableListOf<CapturedNotification>()
        val seenKeys = mutableSetOf<String>()

        for (sbn in list.sortedByDescending { it.postTime }) {
            val pkg = sbn.packageName ?: continue
            if (pkg == packageName) continue
            val notif = sbn.notification ?: continue

            // Skip silent ongoing system transport/foreground service clutter unless messaging
            val flags = notif.flags
            val isGroupSummary = (flags and Notification.FLAG_GROUP_SUMMARY) != 0
            val isOngoing = (flags and Notification.FLAG_ONGOING_EVENT) != 0
            if (isGroupSummary || isOngoing) continue

            val extras = notif.extras ?: continue
            val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
            val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
            val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
            val bodyText = if (bigText.isNotEmpty()) bigText else text
            if (title.isEmpty() && bodyText.isEmpty()) continue

            val dedupeKey = "$pkg|$title|$bodyText"
            if (!seenKeys.add(dedupeKey)) continue

            val appLabel = resolveAppLabel(pm, pkg)
            val isMsg = isMessagingNotification(pkg, notif)
            val accent = accentForPackage(pkg, isMsg)
            val msgKind = detectMessageKind(bodyText)
            val msgFormat = if (isMsg) {
                when (msgKind) {
                    "image" -> "1 Image"
                    "video" -> "1 Video"
                    "audio" -> "1 Audio Message"
                    else -> "1 Text Message"
                }
            } else {
                ""
            }

            items.add(
                CapturedNotification(
                    id = sbn.key.hashCode(),
                    app = appLabel,
                    title = if (title.isNotEmpty()) title else appLabel,
                    // Privacy-friendly summary for messaging apps matching mymacOS desktop behavior
                    body = if (isMsg) "" else bodyText.take(240),
                    arrivalUnixSec = sbn.postTime / 1000L,
                    accent = accent,
                    isMessage = isMsg,
                    sender = if (title.isNotEmpty()) title else appLabel,
                    messageFormat = msgFormat,
                    messageKind = msgKind
                )
            )

            if (items.size >= 30) break
        }

        cachedNotifications.clear()
        cachedNotifications.addAll(items)
    }

    private fun resolveAppLabel(pm: PackageManager, pkg: String): String {
        return try {
            val info = pm.getApplicationInfo(pkg, 0)
            pm.getApplicationLabel(info)?.toString()?.trim().orEmpty().ifEmpty { pkg }
        } catch (_: Throwable) {
            pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }
        }
    }

    private fun isMessagingNotification(pkg: String, notif: Notification): Boolean {
        if (notif.category == Notification.CATEGORY_MESSAGE) return true
        val lower = pkg.lowercase()
        return lower.contains("messaging") ||
            lower.contains("whatsapp") ||
            lower.contains("discord") ||
            lower.contains("slack") ||
            lower.contains("telegram") ||
            lower.contains("signal") ||
            lower.contains("messenger") ||
            lower.contains("orca") ||
            lower.contains("viber") ||
            lower.contains("chat")
    }

    private fun detectMessageKind(text: String): String {
        val lower = text.lowercase()
        return when {
            lower.contains("photo") || lower.contains("image") || lower.contains("picture") || lower.contains("gif") -> "image"
            lower.contains("video") -> "video"
            lower.contains("voice") || lower.contains("audio") -> "audio"
            else -> "text"
        }
    }

    private fun accentForPackage(pkg: String, isMsg: Boolean): String {
        val lower = pkg.lowercase()
        return when {
            lower.contains("whatsapp") -> "#25d366"
            lower.contains("discord") -> "#5865f2"
            lower.contains("spotify") -> "#1db954"
            lower.contains("youtube") -> "#ff0033"
            lower.contains("slack") -> "#e01e5a"
            lower.contains("gmail") || lower.contains("mail") -> "#ea4335"
            isMsg -> "#0a84ff"
            else -> "#30d158"
        }
    }

    companion object {
        @Volatile
        var isConnected: Boolean = false
            private set

        private val cachedNotifications = CopyOnWriteArrayList<CapturedNotification>()

        fun getComponentName(context: Context): ComponentName =
            ComponentName(context.applicationContext, NotificationBridgeService::class.java)

        fun isPermissionGranted(context: Context): Boolean {
            return try {
                val enabled = Settings.Secure.getString(
                    context.contentResolver,
                    "enabled_notification_listeners"
                ) ?: return false
                val flat = getComponentName(context).flattenToString()
                enabled.split(':').any { it.equals(flat, ignoreCase = true) }
            } catch (_: Throwable) {
                false
            }
        }

        fun getCachedNotificationsJson(): String {
            val arr = JSONArray()
            for (item in cachedNotifications) {
                arr.put(item.toJson())
            }
            return arr.toString()
        }
    }
}
