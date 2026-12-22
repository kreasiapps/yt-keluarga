package com.kreasiapps.ytkeluarga.tv

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.zip.GZIPInputStream

data class Channel(val id: String, val name: String, val handle: String)

data class Video(
    val videoId: String,
    val title: String,
    val thumbnail: String,
    val channelId: String,
    val channelName: String,
    val duration: String,
    val publishedText: String,
    val views: String
) {
    fun meta(): String = listOf(channelName, views, publishedText)
        .filter { it.isNotBlank() }
        .joinToString(" • ")

    fun toJson(): JSONObject = JSONObject().apply {
        put("videoId", videoId)
        put("title", title)
        put("thumbnail", thumbnail)
        put("channelId", channelId)
        put("channelName", channelName)
        put("duration", duration)
        put("publishedText", publishedText)
        put("views", views)
    }

    companion object {
        fun fromJson(o: JSONObject, fallbackChannelName: String = ""): Video? {
            val id = o.optString("videoId").trim()
            if (id.isEmpty()) return null
            return Video(
                videoId = id,
                title = o.optString("title").ifBlank { "Tanpa judul" },
                thumbnail = o.optString("thumbnail"),
                channelId = o.optString("channelId"),
                channelName = o.optString("channelName").ifBlank { fallbackChannelName },
                duration = o.optString("duration"),
                publishedText = o.optString("publishedText"),
                views = o.optString("views")
            )
        }
    }
}

data class Row(val title: String, val videos: List<Video>, val channelId: String = "")

object Channels {
    val DEFAULT = listOf(
        Channel("UCHzkGRP2y-3QJQWzVkHNGgg", "Riko The Series", "@rikotheseries"),
        Channel("UCUaZwCnn6Z-16BmkKngSs0g", "Tayo Bus Kecil", "@tayobahasaindonesia"),
        Channel("UC5Tg_aUYKBtpnGipTVqDDuQ", "BaLiTa", "@babalilitata"),
        Channel("UC6aqjgudZf5zpVx9-58SvDg", "Kepala Polisi Labrador", "@sherifflabradorid"),
        Channel("UCm3hAp1m1xlAz0ve_EKAo4g", "Talking Tom", "@talkingtom"),
        Channel("UCJ9v-fDARn2Vyl1TX9PfVyA", "Dunia Budi Roblox", "@duniabudiroblox"),
        Channel("UCqjySA1xjDeJXXFrFgOiihQ", "Bing Bahasa Indonesia", "@bingindonesia"),
        Channel("UCIOO268dRFA8Gae-ksXrpvw", "Blippi Bahasa Indonesia", "@blippiindonesia"),
        Channel("UCmvt6nTpB0nOEtfZY1Jgp2g", "CoComelon Bahasa Indonesia", "@cocomelonindonesia"),
        Channel("UC5v3gjCQLFeg8eBXO7ShdpQ", "BabyBus Bahasa Indonesia", "@babybusid"),
        Channel("UCquOMvfK0_hglTuZPQE41Wg", "Bebefinn Bahasa Indonesia", "@bebefinn_indonesian"),
        Channel("UC60XwJDq4DYtJR8CkAEeHkQ", "Chibi Maruko-chan Bahasa Indonesia", "@chibimarukochanbahasaindonesia"),
        Channel("UCWcQVPJRhv-DQgcbe7KPYig", "Hello Jadoo Bahasa Indonesia", "@HelloJadooBahasaIndonesia"),
        Channel("UCDRCl6JTjDKjyquagRWrkgA", "My Little Pony Bahasa Indonesia", "@MyLittlePonybahasaIndonesia"),
        Channel("UC_xQFGYS4Z2XBZWyxpCEhRQ", "Morphle Bahasa Indonesia", "@MorphleIndonesia"),
        Channel("UCspf01JoMIh7EhM8csz8I8w", "Smurf Bahasa Indonesia", "@SmurfIndonesia"),
        Channel("UCkhrIdBSuQCNSZxIqdLl_lA", "PAW Patrol Bahasa Indonesia", "@PAWPatrolBahasaIndonesia"),
        Channel("UCwUIUzXUI8wN1TA1cER_SLw", "Super Truck Bahasa Indonesia", "@SuperTruck_Indonesia"),
        Channel("UCpKXcNQAoM_j4hlt4dDvDdQ", "Teletubbies Bahasa Indonesia", "@TeletubbiesIndonesiaWildBrain"),
        Channel("UC4aA3ynqA-96tIFzyx3SRZg", "Robocar POLI Bahasa Indonesia", "@robocarpoli_indonesia"),
        Channel("UCeTiv6LoXfTgnzrIzsIXZvA", "MNC Animation", "@MNCAnimation"),
        Channel("UC0hukdG_9v876cFbk_bMNZA", "ARPO Bahasa Indonesia", "@ARPOIndonesia")
    )
}

object CatalogParser {
    const val MAX_PER_CHANNEL = 30

    /** Kelompokkan respons /api/videos menjadi baris per channel, urutan channel bawaan. */
    fun parse(json: String, channels: List<Channel> = Channels.DEFAULT): List<Row> {
        val root = JSONObject(json)
        val arr = root.optJSONArray("videos") ?: JSONArray()
        val byChannel = LinkedHashMap<String, MutableList<Video>>()
        val seen = HashSet<String>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val channelId = o.optString("channelId")
            val channelName = channels.firstOrNull { it.id == channelId }?.name ?: ""
            val video = Video.fromJson(o, channelName) ?: continue
            if (!seen.add(video.videoId)) continue
            val list = byChannel.getOrPut(channelId) { mutableListOf() }
            if (list.size < MAX_PER_CHANNEL) list.add(video)
        }
        return channels.mapNotNull { ch ->
            byChannel[ch.id]?.takeIf { it.isNotEmpty() }?.let { Row(ch.name, it, ch.id) }
        }
    }
}

object ChannelStore {
    private const val PREFS = "yt_keluarga_tv"
    private const val KEY = "channels"

    fun load(context: Context): List<Channel> {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY, null) ?: return Channels.DEFAULT
        return try {
            val arr = JSONArray(raw)
            val list = (0 until arr.length()).mapNotNull { i ->
                val o = arr.optJSONObject(i) ?: return@mapNotNull null
                val id = o.optString("id")
                if (id.isBlank()) null else Channel(
                    id,
                    o.optString("name").ifBlank { id },
                    o.optString("handle").ifBlank { id }
                )
            }
            if (list.isEmpty()) {
                Channels.DEFAULT
            } else if (prefs.getInt("defaults_version", 1) < 2) {
                val known = list.map { it.id }.toHashSet()
                val merged = list + Channels.DEFAULT.filter { known.add(it.id) }
                save(context, merged)
                prefs.edit().putInt("defaults_version", 2).apply()
                merged
            } else list
        } catch (_: Exception) {
            Channels.DEFAULT
        }
    }

    fun save(context: Context, channels: List<Channel>) {
        val arr = JSONArray()
        channels.forEach { ch ->
            arr.put(JSONObject().apply {
                put("id", ch.id); put("name", ch.name); put("handle", ch.handle)
            })
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, arr.toString()).apply()
        // Katalog cache lama tidak sesuai daftar baru.
        try { File(context.filesDir, "catalog-cache.json").delete() } catch (_: Exception) {}
    }
}

class CatalogRepository(private val context: Context) {
    private val cacheFile: File get() = File(context.filesDir, "catalog-cache.json")

    fun cachedJson(): String? = try {
        if (cacheFile.exists() && cacheFile.length() in 1..MAX_CACHE_BYTES) {
            cacheFile.readText(Charsets.UTF_8)
        } else null
    } catch (_: Exception) {
        null
    }

    /** Panggil dari background thread. */
    fun fetchJson(): String {
        val query = ChannelStore.load(context).joinToString("&") {
            "channelId=" + URLEncoder.encode(it.id, "UTF-8")
        }
        val conn = URL("$API_BASE?$query").openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8_000
            conn.readTimeout = 20_000
            conn.instanceFollowRedirects = true
            conn.setRequestProperty("Accept", "application/json")
            conn.setRequestProperty("Accept-Encoding", "gzip")
            conn.setRequestProperty("User-Agent", "YTKeluargaTV/0.4 (Android TV)")
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            val raw = if (conn.contentEncoding?.contains("gzip", true) == true) {
                GZIPInputStream(conn.inputStream)
            } else {
                conn.inputStream
            }
            val text = raw.bufferedReader(Charsets.UTF_8).use { it.readText() }
            if (text.length > MAX_CACHE_BYTES) throw IllegalStateException("Katalog terlalu besar")
            // Validasi sebelum disimpan sebagai cache.
            JSONObject(text)
            try {
                val tmp = File(context.filesDir, "catalog-cache.tmp")
                tmp.writeText(text, Charsets.UTF_8)
                if (!tmp.renameTo(cacheFile)) {
                    cacheFile.writeText(text, Charsets.UTF_8)
                    tmp.delete()
                }
            } catch (_: Exception) {
                // Cache gagal tidak menggagalkan katalog.
            }
            return text
        } finally {
            conn.disconnect()
        }
    }

    /** Satu halaman video channel, terbaru ke lama. Panggil dari background thread. */
    fun fetchChannelPage(channelId: String, continuation: String = ""): Pair<List<Video>, String> {
        var query = "channelId=" + URLEncoder.encode(channelId, "UTF-8")
        if (continuation.isNotBlank()) {
            query += "&continuation=" + URLEncoder.encode(continuation, "UTF-8")
        }
        val conn = URL("$API_BASE?$query").openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8_000
            conn.readTimeout = 20_000
            conn.instanceFollowRedirects = true
            conn.setRequestProperty("Accept", "application/json")
            conn.setRequestProperty("Accept-Encoding", "gzip")
            conn.setRequestProperty("User-Agent", "YTKeluargaTV/0.4 (Android TV)")
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            val raw = if (conn.contentEncoding?.contains("gzip", true) == true) {
                GZIPInputStream(conn.inputStream)
            } else conn.inputStream
            val text = raw.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val root = JSONObject(text)
            val arr = root.optJSONArray("videos") ?: JSONArray()
            val channelName = ChannelStore.load(context)
                .firstOrNull { it.id == channelId }?.name ?: ""
            val videos = (0 until arr.length()).mapNotNull { i ->
                arr.optJSONObject(i)?.let { Video.fromJson(it, channelName) }
            }
            val next = root.optJSONObject("continuations")?.optString(channelId).orEmpty()
            return videos to next
        } finally {
            conn.disconnect()
        }
    }

    companion object {
        private const val API_BASE = "https://yt.budijoi.biz.id/api/videos"
        private const val MAX_CACHE_BYTES = 4 * 1024 * 1024
    }
}

object HistoryStore {
    private const val PREFS = "yt_keluarga_tv"
    private const val KEY = "history"
    private const val MAX = 12

    fun load(context: Context): List<Video> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { i ->
                arr.optJSONObject(i)?.let { Video.fromJson(it) }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun record(context: Context, video: Video) {
        val updated = (listOf(video) + load(context).filter { it.videoId != video.videoId })
            .take(MAX)
        val arr = JSONArray()
        updated.forEach { arr.put(it.toJson()) }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, arr.toString()).apply()
    }
}
