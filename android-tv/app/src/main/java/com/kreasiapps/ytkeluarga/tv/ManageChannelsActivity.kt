package com.kreasiapps.ytkeluarga.tv

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

class ManageChannelsActivity : Activity() {
    private lateinit var input: EditText
    private lateinit var status: TextView
    private lateinit var list: LinearLayout
    private lateinit var addButton: Button
    private val executor = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_manage_channels)
        input = findViewById(R.id.channelInput)
        status = findViewById(R.id.manageStatus)
        list = findViewById(R.id.channelList)
        addButton = findViewById(R.id.addChannelButton)
        addButton.setOnClickListener { addChannel() }
        findViewById<Button>(R.id.resetChannelsButton).setOnClickListener {
            ChannelStore.save(this, Channels.DEFAULT)
            status.text = "Daftar channel direset ke 11 channel bawaan."
            renderList()
        }
        renderList()
        input.requestFocus()
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun renderList() {
        list.removeAllViews()
        val channels = ChannelStore.load(this)
        status.text = if (status.text.isNullOrBlank()) {
            "${channels.size} channel terdaftar. Tekan channel untuk menghapusnya."
        } else status.text
        channels.forEach { channel ->
            val button = Button(this).apply {
                text = "${channel.name}   ${channel.handle}      Hapus"
                isAllCaps = false
                textSize = 18f
                setTextColor(0xFFF7F3FF.toInt())
                setBackgroundResource(R.drawable.button_background)
                isFocusable = true
                gravity = android.view.Gravity.CENTER_VERTICAL or android.view.Gravity.START
                setPadding(24, 0, 24, 0)
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, 62
                ).apply { bottomMargin = 10 }
                setOnClickListener {
                    val updated = ChannelStore.load(this@ManageChannelsActivity)
                        .filter { it.id != channel.id }
                    ChannelStore.save(this@ManageChannelsActivity, updated)
                    status.text = "Channel ${channel.name} dihapus."
                    renderList()
                }
            }
            list.addView(button)
        }
    }

    private fun addChannel() {
        val raw = input.text.toString().trim()
        if (raw.isEmpty()) {
            status.text = "Isi @handle atau tautan channel terlebih dahulu."
            return
        }
        val query = when {
            raw.contains("youtube.com/channel/") -> {
                val id = raw.substringAfter("youtube.com/channel/").substringBefore("/")
                    .substringBefore("?")
                "channelId=" + URLEncoder.encode(id, "UTF-8")
            }
            raw.startsWith("UC") && raw.length >= 24 ->
                "channelId=" + URLEncoder.encode(raw, "UTF-8")
            else -> {
                val handle = raw.substringAfterLast("youtube.com/").substringBefore("/")
                    .substringBefore("?")
                val normalized = if (handle.startsWith("@")) handle else "@$handle"
                "handle=" + URLEncoder.encode(normalized, "UTF-8")
            }
        }
        addButton.isEnabled = false
        status.text = "Memeriksa channel…"
        executor.execute {
            try {
                val conn = URL("https://yt.budijoi.biz.id/api/resolve?$query")
                    .openConnection() as HttpURLConnection
                conn.connectTimeout = 8_000
                conn.readTimeout = 20_000
                conn.setRequestProperty("Accept", "application/json")
                conn.setRequestProperty("User-Agent", "YTKeluargaTV/0.3 (Android TV)")
                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                conn.disconnect()
                val data = JSONObject(text)
                if (code !in 200..299 || data.has("error")) {
                    throw IllegalStateException(
                        data.optString("error").ifBlank { "Channel tidak ditemukan." }
                    )
                }
                val channelId = data.optString("channelId")
                val name = data.optString("name").ifBlank { channelId }
                val handle = if (raw.contains("@")) {
                    "@" + raw.substringAfter("@").substringBefore("/").substringBefore("?")
                } else channelId
                main.post {
                    addButton.isEnabled = true
                    val channels = ChannelStore.load(this)
                    if (channels.any { it.id == channelId }) {
                        status.text = "Channel sudah terdaftar."
                    } else {
                        ChannelStore.save(this, channels + Channel(channelId, name, handle))
                        input.text.clear()
                        status.text = "Channel $name berhasil ditambahkan."
                        renderList()
                    }
                }
            } catch (e: Exception) {
                main.post {
                    addButton.isEnabled = true
                    status.text = e.message ?: "Gagal menambahkan channel."
                }
            }
        }
    }
}
