package com.kreasiapps.ytkeluarga.tv

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ProgressBar
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import org.json.JSONArray
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var rowsRecycler: RecyclerView
    private lateinit var stateContainer: View
    private lateinit var stateText: TextView
    private lateinit var loadingProgress: ProgressBar
    private lateinit var retryButton: Button
    private lateinit var refreshButton: Button
    private lateinit var statusText: TextView
    private lateinit var adapter: RowAdapter
    private lateinit var repository: CatalogRepository

    private val executor = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var loading = false
    private var lastFocusedVideoId: String? = null
    private var hasCatalog = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_main)
        hideSystemUi()

        rowsRecycler = findViewById(R.id.rowsRecycler)
        stateContainer = findViewById(R.id.stateContainer)
        stateText = findViewById(R.id.stateText)
        loadingProgress = findViewById(R.id.loadingProgress)
        retryButton = findViewById(R.id.retryButton)
        refreshButton = findViewById(R.id.refreshButton)
        statusText = findViewById(R.id.statusText)
        repository = CatalogRepository(this)

        adapter = RowAdapter(
            imageLoader = ImageLoader(this),
            onFocus = { video -> lastFocusedVideoId = video.videoId },
            onClick = { video -> openPlayer(video) },
            onSeeAll = { row ->
                startActivity(Intent(this, ChannelActivity::class.java).apply {
                    putExtra(ChannelActivity.EXTRA_CHANNEL_ID, row.channelId)
                    putExtra(ChannelActivity.EXTRA_CHANNEL_NAME, row.title)
                })
            }
        )
        rowsRecycler.layoutManager = LinearLayoutManager(this)
        rowsRecycler.adapter = adapter
        rowsRecycler.itemAnimator = null
        rowsRecycler.setHasFixedSize(true)

        refreshButton.setOnClickListener { loadCatalog(force = true) }
        findViewById<Button>(R.id.manageButton).setOnClickListener {
            startActivity(Intent(this, ManageChannelsActivity::class.java))
        }
        retryButton.setOnClickListener { loadCatalog(force = true) }

        // Tampilkan cache dulu supaya buka berikutnya cepat, lalu segarkan.
        val cached = repository.cachedJson()
        if (cached != null) {
            showCatalog(cached, fromCache = true)
        } else {
            showLoading()
        }
        loadCatalog(force = false)
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        // Riwayat mungkin berubah setelah kembali dari player.
        if (hasCatalog) refreshHistoryRow()
        // Daftar channel mungkin berubah di Atur Channel.
        if (hasCatalog) loadCatalog(force = true)
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_MENU) {
            loadCatalog(force = true)
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun loadCatalog(force: Boolean) {
        if (loading) return
        loading = true
        refreshButton.isEnabled = false
        if (!hasCatalog) showLoading()
        statusText.text = "Memuat katalog terbaru…"
        executor.execute {
            try {
                val json = repository.fetchJson()
                main.post {
                    loading = false
                    refreshButton.isEnabled = true
                    showCatalog(json, fromCache = false)
                }
            } catch (e: Exception) {
                main.post {
                    loading = false
                    refreshButton.isEnabled = true
                    if (hasCatalog) {
                        statusText.text =
                            "Gagal menyegarkan, menampilkan katalog terakhir. Tekan Segarkan untuk coba lagi."
                    } else {
                        showError("Katalog tidak bisa dimuat.\nPeriksa koneksi TV, lalu coba lagi.")
                    }
                }
            }
        }
    }

    private fun showCatalog(json: String, fromCache: Boolean) {
        val rows = try {
            CatalogParser.parse(json, ChannelStore.load(this))
        } catch (_: Exception) {
            emptyList()
        }
        if (rows.isEmpty()) {
            if (!hasCatalog) showError("Katalog kosong.\nTekan Coba Lagi untuk memuat ulang.")
            return
        }
        hasCatalog = true
        stateContainer.visibility = View.GONE
        rowsRecycler.visibility = View.VISIBLE
        adapter.submit(withHistory(rows))
        val total = rows.sumOf { it.videos.size }
        statusText.text = if (fromCache) {
            "$total video • katalog terakhir, menyegarkan…"
        } else {
            "$total video dari ${rows.size} channel • pilih dengan remote, OK untuk putar"
        }
        restoreFocus()
    }

    private fun withHistory(rows: List<Row>): List<Row> {
        val history = HistoryStore.load(this)
        return if (history.isEmpty()) rows
        else listOf(Row(getString(R.string.continue_watching), history)) + rows
    }

    private fun refreshHistoryRow() {
        val current = adapter.rows()
        if (current.isEmpty()) return
        val channelRows = current.filter { it.title != getString(R.string.continue_watching) }
        val updated = withHistory(channelRows)
        if (updated.map { it.title } != current.map { it.title } ||
            updated.firstOrNull()?.videos?.firstOrNull()?.videoId !=
            current.firstOrNull()?.videos?.firstOrNull()?.videoId
        ) {
            adapter.submit(updated)
        }
    }

    private fun restoreFocus() {
        rowsRecycler.post {
            val targetId = lastFocusedVideoId
            if (targetId != null) {
                val rows = adapter.rows()
                for ((rowIndex, row) in rows.withIndex()) {
                    val colIndex = row.videos.indexOfFirst { it.videoId == targetId }
                    if (colIndex >= 0) {
                        rowsRecycler.scrollToPosition(rowIndex)
                        rowsRecycler.post {
                            val rowHolder = rowsRecycler
                                .findViewHolderForAdapterPosition(rowIndex) as? RowAdapter.Holder
                            val inner = rowHolder?.recycler
                            inner?.scrollToPosition(colIndex)
                            inner?.post {
                                inner.findViewHolderForAdapterPosition(colIndex)
                                    ?.itemView?.requestFocus()
                            }
                        }
                        return@post
                    }
                }
            }
            if (currentFocus == null || currentFocus == refreshButton) {
                val firstRow = rowsRecycler.findViewHolderForAdapterPosition(0) as? RowAdapter.Holder
                firstRow?.recycler?.post {
                    firstRow.recycler.findViewHolderForAdapterPosition(0)
                        ?.itemView?.requestFocus()
                }
            }
        }
    }

    private fun showLoading() {
        stateContainer.visibility = View.VISIBLE
        loadingProgress.visibility = View.VISIBLE
        stateText.text = getString(R.string.loading)
        retryButton.visibility = View.GONE
        rowsRecycler.visibility = View.GONE
    }

    private fun showError(message: String) {
        stateContainer.visibility = View.VISIBLE
        loadingProgress.visibility = View.GONE
        stateText.text = message
        retryButton.visibility = View.VISIBLE
        rowsRecycler.visibility = View.GONE
        statusText.text = getString(R.string.app_subtitle)
        retryButton.post { retryButton.requestFocus() }
    }

    private fun openPlayer(video: Video) {
        HistoryStore.record(this, video)
        val rows = adapter.rows()
        val sameChannel = rows.firstOrNull { row ->
            row.videos.any { it.videoId == video.videoId && it.channelId == video.channelId }
        }?.videos.orEmpty()
        val afterCurrent = sameChannel.dropWhile { it.videoId != video.videoId }.drop(1)
        val others = rows.flatMap { it.videos }
        val queue = (afterCurrent + others)
            .filter { it.videoId != video.videoId }
            .distinctBy { it.videoId }
            .take(20)
        val queueJson = JSONArray().apply { queue.forEach { put(it.toJson()) } }.toString()
        val intent = Intent(this, PlayerActivity::class.java).apply {
            putExtra(PlayerActivity.EXTRA_VIDEO_ID, video.videoId)
            putExtra(PlayerActivity.EXTRA_TITLE, video.title)
            putExtra(PlayerActivity.EXTRA_QUEUE, queueJson)
        }
        startActivity(intent)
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
}
