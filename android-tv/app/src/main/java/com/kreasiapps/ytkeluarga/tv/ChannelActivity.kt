package com.kreasiapps.ytkeluarga.tv

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.widget.TextView
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.RecyclerView
import org.json.JSONArray
import java.util.concurrent.Executors

class ChannelActivity : Activity() {
    private lateinit var grid: RecyclerView
    private lateinit var status: TextView
    private lateinit var repository: CatalogRepository
    private var channelId: String = ""
    private var channelName: String = ""
    private var videos: List<Video> = emptyList()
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
        grid.layoutManager = GridLayoutManager(this, 4)
        grid.itemAnimator = null
        repository = CatalogRepository(this)
        repository.cachedJson()?.let { show(it) }
        if (videos.isEmpty()) status.text = "Memuat video…"
        executor.execute {
            try {
                val json = repository.fetchJson()
                main.post { show(json) }
            } catch (_: Exception) {
                main.post {
                    if (videos.isEmpty()) {
                        status.text = "Video tidak bisa dimuat. Periksa koneksi TV, lalu Back dan coba lagi."
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun show(json: String) {
        val rows = try {
            CatalogParser.parse(json, ChannelStore.load(this))
        } catch (_: Exception) {
            emptyList()
        }
        videos = rows.firstOrNull { it.channelId == channelId }?.videos.orEmpty()
        status.text = "${videos.size} video • pilih dengan remote, OK untuk putar, Back untuk kembali"
        grid.adapter = CardAdapter(
            videos = videos,
            imageLoader = ImageLoader(this),
            onFocus = {},
            onClick = { video -> openPlayer(video) }
        )
        grid.post {
            grid.findViewHolderForAdapterPosition(0)?.itemView?.requestFocus()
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
    }
}
