package com.kreasiapps.ytkeluarga.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.JavascriptInterface
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import org.json.JSONArray

/**
 * Player fullscreen memakai YouTube IFrame Player API resmi di dalam WebView.
 * WebView hanya dibuat saat video diputar dan dihancurkan saat keluar,
 * supaya katalog native tetap ringan di TV RAM 1 GB.
 * Tidak ada ekstraksi stream; pemutaran sepenuhnya oleh player YouTube.
 */
class PlayerActivity : Activity() {
    private var webView: WebView? = null
    private var videoId: String = ""
    private var isPlaying = true
    private val queue = ArrayDeque<Video>()
    private var countdownSeconds = 0
    private var countdownRunnable: Runnable? = null
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_player)
        hideSystemUi()

        videoId = intent.getStringExtra(EXTRA_VIDEO_ID).orEmpty()
        if (videoId.isBlank()) {
            finish()
            return
        }

        findViewById<Button>(R.id.openYoutubeButton).setOnClickListener { openInYouTube() }
        findViewById<Button>(R.id.playerBackButton).setOnClickListener { finish() }
        findViewById<Button>(R.id.playNextButton).setOnClickListener { playNext() }
        findViewById<Button>(R.id.cancelNextButton).setOnClickListener { cancelNext() }
        try {
            val arr = JSONArray(intent.getStringExtra(EXTRA_QUEUE).orEmpty())
            for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { Video.fromJson(it) }?.let { queue.addLast(it) }
            }
        } catch (_: Exception) {
            queue.clear()
        }

        val hint = findViewById<TextView>(R.id.playerHint)
        main.postDelayed({ hint.animate().alpha(0f).setDuration(600).start() }, 5_000)

        createWebView()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView() {
        val container = findViewById<FrameLayout>(R.id.webContainer)
        val view = WebView(this)
        webView = view
        view.layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
        view.setBackgroundColor(0xFF000000.toInt())
        view.isFocusable = true
        view.isFocusableInTouchMode = true
        with(view.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadWithOverviewMode = true
            useWideViewPort = true
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = userAgentString + " YTKeluargaTV/0.2"
        }
        view.addJavascriptInterface(PlayerBridge(), "AndroidPlayer")
        view.webChromeClient = WebChromeClient()
        view.webViewClient = object : WebViewClient() {
            override fun onPageStarted(v: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(v, url, favicon)
            }

            override fun onReceivedError(
                v: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(v, request, error)
                // Hanya tampilkan fallback bila dokumen utama yang gagal.
                if (request?.isForMainFrame == true) showError()
            }
        }
        container.addView(view)
        view.requestFocus()

        // baseUrl memberi identitas Referer/origin aplikasi ke player YouTube.
        view.loadDataWithBaseURL(
            BASE_URL,
            playerHtml(videoId),
            "text/html",
            "UTF-8",
            null
        )
    }

    private fun playerHtml(id: String): String {
        val safeId = id.replace(Regex("[^A-Za-z0-9_-]"), "")
        return """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <style>
                html, body { margin:0; padding:0; background:#000; height:100%; overflow:hidden; }
                #player { position:absolute; top:0; left:0; width:100%; height:100%; }
              </style>
            </head>
            <body>
              <div id="player"></div>
              <script src="https://www.youtube.com/iframe_api"></script>
              <script>
                var player;
                function onYouTubeIframeAPIReady() {
                  player = new YT.Player('player', {
                    videoId: '$safeId',
                    playerVars: {
                      autoplay: 1,
                      rel: 0,
                      playsinline: 1,
                      origin: 'https://yt.budijoi.biz.id'
                    },
                    events: {
                      onReady: function(e) { try { e.target.setPlaybackQuality('medium'); } catch (_) {} e.target.playVideo(); },
                      onStateChange: function(e) {
                        if (e.data === YT.PlayerState.PLAYING) {
                          try { e.target.setPlaybackQuality('medium'); } catch (_) {}
                        }
                        if (e.data === YT.PlayerState.ENDED && window.AndroidPlayer) {
                          AndroidPlayer.onEnded();
                        }
                      }
                    }
                  });
                }
                function ytPlay() { if (player && player.playVideo) player.playVideo(); }
                function ytPause() { if (player && player.pauseVideo) player.pauseVideo(); }
                function ytLoad(id) {
                  if (player && player.loadVideoById) player.loadVideoById({videoId: id, suggestedQuality: 'medium'});
                }
                function ytSeekBy(sec) {
                  if (player && player.getCurrentTime) {
                    player.seekTo(Math.max(0, player.getCurrentTime() + sec), true);
                  }
                }
              </script>
            </body>
            </html>
        """.trimIndent()
    }

    inner class PlayerBridge {
        @JavascriptInterface
        fun onEnded() {
            main.post { showNextCountdown() }
        }
    }

    private fun showNextCountdown() {
        val next = queue.firstOrNull() ?: return
        isPlaying = false
        findViewById<TextView>(R.id.nextTitle).text = next.title
        findViewById<TextView>(R.id.nextChannel).text = next.meta()
        findViewById<View>(R.id.nextPanel).visibility = View.VISIBLE
        findViewById<Button>(R.id.playNextButton).requestFocus()
        startCountdown()
    }

    private fun startCountdown() {
        cancelCountdownTimer()
        countdownSeconds = 5
        updateCountdownText()
        val runnable = object : Runnable {
            override fun run() {
                countdownSeconds -= 1
                if (countdownSeconds <= 0) {
                    playNext()
                } else {
                    updateCountdownText()
                    main.postDelayed(this, 1_000)
                }
            }
        }
        countdownRunnable = runnable
        main.postDelayed(runnable, 1_000)
    }

    private fun updateCountdownText() {
        findViewById<TextView>(R.id.nextCountdownText).text =
            "Berikutnya dalam $countdownSeconds detik"
    }

    private fun cancelCountdownTimer() {
        countdownRunnable?.let { main.removeCallbacks(it) }
        countdownRunnable = null
    }

    private fun cancelNext() {
        cancelCountdownTimer()
        findViewById<View>(R.id.nextPanel).visibility = View.GONE
        webView?.requestFocus()
    }

    private fun playNext() {
        cancelCountdownTimer()
        val next = if (queue.isEmpty()) null else queue.removeFirst()
        findViewById<View>(R.id.nextPanel).visibility = View.GONE
        if (next == null) return
        videoId = next.videoId
        isPlaying = true
        HistoryStore.record(this, next)
        val safeId = next.videoId.replace(Regex("[^A-Za-z0-9_-]"), "")
        webView?.evaluateJavascript("ytLoad('$safeId')", null)
        webView?.requestFocus()
    }

    private fun showError() {
        val error = findViewById<View>(R.id.playerError)
        error.visibility = View.VISIBLE
        findViewById<Button>(R.id.openYoutubeButton).requestFocus()
    }

    private fun openInYouTube() {
        val uri = Uri.parse("https://www.youtube.com/watch?v=$videoId")
        val tvIntent = Intent(Intent.ACTION_VIEW, uri).apply {
            setPackage("com.google.android.youtube.tv")
        }
        try {
            startActivity(tvIntent)
            return
        } catch (_: ActivityNotFoundException) {
            // Lanjut ke intent umum.
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
            showError()
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        when (keyCode) {
            KeyEvent.KEYCODE_BACK -> {
                if (findViewById<View>(R.id.nextPanel).visibility == View.VISIBLE) {
                    cancelNext()
                } else {
                    finish()
                }
                return true
            }
            KeyEvent.KEYCODE_MENU -> {
                openInYouTube()
                return true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_MEDIA_PLAY,
            KeyEvent.KEYCODE_MEDIA_PAUSE,
            KeyEvent.KEYCODE_DPAD_CENTER,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_NUMPAD_ENTER,
            KeyEvent.KEYCODE_SPACE -> {
                if (findViewById<View>(R.id.playerError).visibility == View.VISIBLE ||
                    findViewById<View>(R.id.nextPanel).visibility == View.VISIBLE) {
                    return super.onKeyDown(keyCode, event)
                }
                togglePlayPause()
                return true
            }
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                webView?.evaluateJavascript("ytSeekBy(10)", null)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_REWIND -> {
                webView?.evaluateJavascript("ytSeekBy(-10)", null)
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun togglePlayPause() {
        isPlaying = !isPlaying
        webView?.evaluateJavascript(if (isPlaying) "ytPlay()" else "ytPause()", null)
    }

    override fun onPause() {
        cancelCountdownTimer()
        webView?.evaluateJavascript("ytPause()", null)
        webView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        webView?.onResume()
        if (findViewById<View>(R.id.nextPanel).visibility == View.VISIBLE) {
            startCountdown()
        } else if (isPlaying) {
            webView?.evaluateJavascript("ytPlay()", null)
        }
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        webView?.let { view ->
            (view.parent as? ViewGroup)?.removeView(view)
            view.stopLoading()
            view.loadUrl("about:blank")
            view.clearHistory()
            view.removeAllViews()
            view.destroy()
        }
        webView = null
        super.onDestroy()
    }

    private fun hideSystemUi() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
    }

    companion object {
        const val EXTRA_VIDEO_ID = "video_id"
        const val EXTRA_TITLE = "title"
        const val EXTRA_QUEUE = "queue"
        private const val BASE_URL = "https://yt.budijoi.biz.id/"
    }
}
