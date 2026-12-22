package com.kreasiapps.ytkeluarga.tv

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.RecyclerView
import org.json.JSONArray
import java.util.concurrent.Executors

class ChannelActivity : Activity() {
    private lateinit var grid: RecyclerView
    private lateinit var status: TextView
    private lateinit var showMore: Button
    private lateinit var repository: CatalogRepository
    private var channelId: String = ""
    private var channelName: String = ""
    private val videos = mutableListOf<Video>()
    private var shown = 0
    private var continuation: String = ""
    private var loading = false
    private var adapter: CardAdapter? = null
    private val executor = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_channel)
        channelId = intent.getStringExtra(EXTRA_CHANNEL_ID).orEmpty()
        channelName = intent.getStringExtra(EXTRA_CHANNEL_NAME).orEmpty()
        findViewById<TextView>(R.id.channelTitle).text = channelName
        status = findViewById(R.id.channelStatus)
        grid = findViewById(R.id.channelGrid)
        showMore = findViewById(R.id.showMoreButton)
        grid.layoutManager = GridLayoutManager(this, 3)
        grid.itemAnimator = null
        repository = CatalogRepository(this)
        showMore.setOnClickListener { showMore() }
        status.text = "Memuat video terbaru…"
        loadNextPage(first = true)
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun loadNextPage(first: Boolean = false) {
        if (loading) return
        loading = true
        showMore.isEnabled = false
        if (!first) showMore.text = "Memuat…"
        val token = continuation
        executor.execute {
            try {
                val (page, next) = repository.fetchChannelPage(channelId, token)
                main.post {
                    loading = false
                    val known = videos.map { it.videoId }.toHashSet()
                    videos.addAll(page.filter { known.add(it.videoId) })
                    continuation = next
                    val previousShown = shown
                    shown = minOf(shown + PAGE_SIZE, videos.size)
                    render(focusFirst = first, focusPosition = previousShown)
                }
            } catch (_: Exception) {
                main.post {
                    loading = false
                    showMore.isEnabled = true
                    showMore.text = "Tampilkan Video Lain"
                    status.text = if (videos.isEmpty()) {
                        "Video tidak bisa dimuat. Periksa koneksi TV, lalu Back dan coba lagi."
                    } else {
                        "Gagal memuat video lain. Tekan Tampilkan Video Lain untuk coba lagi."
                    }
                }
            }
        }
    }

    private fun showMore() {
        if (shown < videos.size) {
            val previousShown = shown
            shown = minOf(shown + PAGE_SIZE, videos.size)
            render(focusFirst = false, focusPosition = previousShown)
        } else if (continuation.isNotBlank()) {
            loadNextPage()
        }
    }

    private fun render(focusFirst: Boolean, focusPosition: Int = 0) {
        status.text = "Menampilkan $shown video terbaru • OK untuk putar, Back untuk kembali"
        val current = adapter
        if (current == null) {
            adapter = CardAdapter(
                initialVideos = videos.take(shown),
                imageLoader = ImageLoader(this),
                onFocus = {},
                onClick = { video -> openPlayer(video) },
                gridMode = true
            )
            grid.adapter = adapter
        } else {
            current.appendMore(videos.subList(focusPosition, shown))
        }
        val hasMore = shown < videos.size || continuation.isNotBlank()
        showMore.visibility = if (hasMore) View.VISIBLE else View.GONE
        showMore.isEnabled = true
        showMore.text = "Tampilkan Video Lain"
        val target = if (focusFirst) 0 else focusPosition
        grid.post {
            grid.scrollToPosition(target)
            grid.post {
                grid.findViewHolderForAdapterPosition(target)?.itemView?.requestFocus()
            }
        }
    }

    private fun openPlayer(video: Video) {
        HistoryStore.record(this, video)
        val queue = videos.dropWhile { it.videoId != video.videoId }.drop(1).take(20)
        val queueJson = JSONArray().apply { queue.forEach { put(it.toJson()) } }.toString()
        startActivity(Intent(this, PlayerActivity::class.java).apply {
            putExtra(PlayerActivity.EXTRA_VIDEO_ID, video.videoId)
            putExtra(PlayerActivity.EXTRA_TITLE, video.title)
            putExtra(PlayerActivity.EXTRA_QUEUE, queueJson)
        })
    }

    companion object {
        const val EXTRA_CHANNEL_ID = "channelId"
        const val EXTRA_CHANNEL_NAME = "channelName"
        private const val PAGE_SIZE = 10
    }
}
