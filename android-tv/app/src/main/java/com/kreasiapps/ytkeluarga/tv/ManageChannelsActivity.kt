package com.kreasiapps.ytkeluarga.tv

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.text.InputType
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
import java.security.MessageDigest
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
            status.text = "Daftar channel direset ke channel bawaan."
            renderList()
        }
        findViewById<Button>(R.id.refreshListsButton).setOnClickListener { refreshLists() }
        checkListUpdates()
        findViewById<Button>(R.id.changePinButton).setOnClickListener { showChangePin() }
        renderList()
        showPinGate()
    }

    private fun pinHash(pin: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest("ytsafe:$pin".toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }

    private fun storedPinHash(): String =
        getSharedPreferences("yt_keluarga_tv", Context.MODE_PRIVATE)
            .getString("manage_pin_hash", null) ?: pinHash("123456")

    private fun showPinGate() {
        val pinInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
            hint = "PIN (awal 123456)"
            textSize = 22f
        }
        AlertDialog.Builder(this)
            .setTitle("Atur Channel Terkunci")
            .setMessage("Masukkan PIN orang tua.")
            .setView(pinInput)
            .setCancelable(false)
            .setPositiveButton("Buka") { dialog, _ ->
                if (pinHash(pinInput.text.toString().trim()) == storedPinHash()) {
                    dialog.dismiss()
                    input.requestFocus()
                } else {
                    status.text = "PIN salah."
                    finish()
                }
            }
            .setNegativeButton("Batal") { _, _ -> finish() }
            .show()
        pinInput.requestFocus()
    }

    private fun showChangePin() {
        val pinInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
            hint = "PIN baru (minimal 6 angka)"
            textSize = 22f
        }
        AlertDialog.Builder(this)
            .setTitle("Ganti PIN")
            .setView(pinInput)
            .setPositiveButton("Simpan") { _, _ ->
                val pin = pinInput.text.toString().trim()
                if (pin.length >= 6 && pin.all { it.isDigit() }) {
                    getSharedPreferences("yt_keluarga_tv", Context.MODE_PRIVATE)
                        .edit().putString("manage_pin_hash", pinHash(pin)).apply()
                    status.text = "PIN Atur Channel berhasil diganti."
                } else {
                    status.text = "PIN baru minimal 6 angka."
                }
            }
            .setNegativeButton("Batal", null)
            .show()
        pinInput.requestFocus()
    }

    private fun fetchText(url: String): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 8_000
        conn.readTimeout = 20_000
        conn.setRequestProperty("User-Agent", "YTSafeTV/0.7 (Android TV)")
        val text = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        conn.disconnect()
        return text
    }

    private fun parseList(text: String): List<List<String>> = text.lines()
        .map { it.trim() }
        .filter { it.isNotEmpty() && !it.startsWith("#") }
        .map { line -> line.split("|").map { it.trim() } }

    private var pendingDefaults: List<List<String>> = emptyList()
    private var pendingBlocklist: List<List<String>> = emptyList()

    private fun listKeys(lists: List<List<String>>): Set<String> =
        lists.map { (it.getOrElse(2) { "" }.ifBlank { it.getOrElse(0) { "" } }).lowercase() }
            .filter { it.isNotBlank() }.toSet()

    private fun checkListUpdates() {
        executor.execute {
            try {
                val defaults = parseList(fetchText("https://yt.budijoi.biz.id/default-channels.txt"))
                val blocklist = parseList(fetchText("https://yt.budijoi.biz.id/blocklist-channels.txt"))
                pendingDefaults = defaults
                pendingBlocklist = blocklist
                val prefs = getSharedPreferences("yt_keluarga_tv", Context.MODE_PRIVATE)
                val snapshot = prefs.getString("lists_snapshot", null)
                val current = (defaults + blocklist).joinToString("\n") { it.joinToString("|") }
                main.post {
                    val btn = findViewById<Button>(R.id.refreshListsButton)
                    if (snapshot == null) {
                        prefs.edit().putString("lists_snapshot", current).apply()
                        btn.isEnabled = false
                        status.text = "Belum ada update pada list."
                    } else {
                        val old = parseList(snapshot)
                        val oldKeys = listKeys(old)
                        val newKeys = listKeys(defaults + blocklist)
                        val added = newKeys.count { it !in oldKeys }
                        val removed = oldKeys.count { it !in newKeys }
                        if (added == 0 && removed == 0) {
                            btn.isEnabled = false
                            status.text = "Belum ada update pada list."
                        } else {
                            btn.isEnabled = true
                            status.text = "Update list diperbaharui, klik tombol. $added list ditambahkan, $removed list dikurangi."
                        }
                    }
                }
            } catch (_: Exception) {
                main.post {
                    findViewById<Button>(R.id.refreshListsButton).isEnabled = false
                    status.text = "Belum ada update pada list."
                }
            }
        }
    }

    private fun refreshLists() {
        status.text = "Memperbarui daftar channel…"
        executor.execute {
            try {
                val defaults = pendingDefaults.ifEmpty {
                    parseList(fetchText("https://yt.budijoi.biz.id/default-channels.txt"))
                }
                val blocklistEntries = pendingBlocklist.ifEmpty {
                    parseList(fetchText("https://yt.budijoi.biz.id/blocklist-channels.txt"))
                }
                val blocklist = blocklistEntries.map { (it.firstOrNull() ?: "").lowercase() }
                var channels = ChannelStore.load(this)
                val before = channels.size
                channels = channels.filter {
                    it.handle.lowercase() !in blocklist && it.id.lowercase() !in blocklist
                }
                val removed = before - channels.size
                var added = 0
                for (parts in defaults) {
                    val handle = parts.getOrElse(0) { "" }
                    val name = parts.getOrElse(1) { "" }
                    var id = parts.getOrElse(2) { "" }
                    var displayName = name
                    if (id.isBlank() && handle.isNotBlank()) {
                        val data = JSONObject(fetchText(
                            "https://yt.budijoi.biz.id/api/resolve?handle=" +
                                URLEncoder.encode(handle, "UTF-8")
                        ))
                        id = data.optString("channelId")
                        if (displayName.isBlank()) displayName = data.optString("name")
                    }
                    if (id.isBlank() || channels.any { it.id == id }) continue
                    if (handle.lowercase() in blocklist || id.lowercase() in blocklist) continue
                    channels = channels + Channel(id, displayName.ifBlank { handle }, handle)
                    added++
                }
                val result = channels
                val snapshot = (defaults + blocklistEntries)
                    .joinToString("\n") { it.joinToString("|") }
                main.post {
                    getSharedPreferences("yt_keluarga_tv", Context.MODE_PRIVATE)
                        .edit().putString("lists_snapshot", snapshot).apply()
                    findViewById<Button>(R.id.refreshListsButton).isEnabled = false
                    ChannelStore.save(this, result)
                    status.text = "Perbaharui selesai: $added ditambahkan, $removed dihapus. Total ${result.size} channel."
                    renderList()
                }
            } catch (e: Exception) {
                main.post { status.text = "Gagal memperbarui daftar channel. Coba lagi." }
            }
        }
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
