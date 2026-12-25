package com.mymacos.shell

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.view.KeyEvent
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

/**
 * Full-desktop Googlebook & Android OS host activity for mymacOS.
 * Serves the bundled Vite `dist/` assets via WebViewAssetLoader into a single GPU-accelerated
 * unified Liquid Glass workspace (`index.html?view=workspace`), supporting edge-to-edge
 * immersive fullscreen, mouse hover/right-click/scroll-wheel, freeform window resizing,
 * and hardware keyboard shortcuts (`Alt+Space`, `Alt+M`, `Alt+F`).
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var bridge: AndroidShellBridge
    private var immersiveEnabled: Boolean = true

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        applyImmersiveMode(immersiveEnabled)

        bridge = AndroidShellBridge(this)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B1322"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isFocusable = true
            isFocusableInTouchMode = true
            overScrollMode = View.OVER_SCROLL_NEVER

            // Prevent Android's default long-press copy/paste menu from blocking custom right-click menus
            isLongClickable = true
            setOnLongClickListener { true }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                mediaPlaybackRequiresUserGesture = false
                loadWithOverviewMode = true
                useWideViewPort = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                setSupportMultipleWindows(true)
                javaScriptCanOpenWindowsAutomatically = true
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }

            addJavascriptInterface(bridge, "__MYMACOS_ANDROID__")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return false
                    if (uri.host == "appassets.androidplatform.net") {
                        return false
                    }
                    openExternalUri(uri)
                    return true
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onCreateWindow(
                    view: WebView?,
                    isDialog: Boolean,
                    isUserGesture: Boolean,
                    resultMsg: Message?
                ): Boolean {
                    // Intercept window.open(..., '_blank') and route to the Android default browser
                    val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                    val tempWebView = WebView(this@MainActivity).apply {
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(
                                v: WebView,
                                req: WebResourceRequest
                            ): Boolean {
                                req.url?.let { openExternalUri(it) }
                                v.destroy()
                                return true
                            }
                        }
                    }
                    transport.webView = tempWebView
                    resultMsg.sendToTarget()
                    return true
                }
            }
        }

        setContentView(webView)
        webView.requestFocus()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Dispatch Escape into the workspace first so open overlays/popovers close cleanly
                webView.evaluateJavascript(
                    "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));",
                    null
                )
            }
        })

        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html?view=workspace")
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // Intercept hardware keyboard shortcuts reliably on Googlebook / Android Desktop
        if (event.action == KeyEvent.ACTION_DOWN && event.isAltPressed) {
            when (event.keyCode) {
                KeyEvent.KEYCODE_F -> {
                    toggleImmersiveFullscreen()
                    return true
                }
                KeyEvent.KEYCODE_SPACE -> {
                    dispatchWorkspaceShortcut("Space")
                    return true
                }
                KeyEvent.KEYCODE_M -> {
                    dispatchWorkspaceShortcut("KeyM")
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && immersiveEnabled) {
            applyImmersiveMode(true)
        }
    }

    fun toggleImmersiveFullscreen(): Boolean {
        immersiveEnabled = !immersiveEnabled
        runOnUiThread { applyImmersiveMode(immersiveEnabled) }
        return immersiveEnabled
    }

    fun applyImmersiveMode(enabled: Boolean) {
        immersiveEnabled = enabled
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        if (enabled) {
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun dispatchWorkspaceShortcut(code: String) {
        webView.evaluateJavascript(
            "window.dispatchEvent(new KeyboardEvent('keydown', { code: '$code', altKey: true, bubbles: true, cancelable: true }));",
            null
        )
    }

    private fun openExternalUri(uri: Uri) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (_: Throwable) {
            // Ignore unresolvable external URIs
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
