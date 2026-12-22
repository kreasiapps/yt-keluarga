package com.kreasiapps.ytkeluarga.tv

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.widget.ImageView
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * Pemuat thumbnail hemat memori untuk TV RAM kecil:
 * - URL diturunkan ke mqdefault (320x180) bila memungkinkan
 * - decode dengan inSampleSize + RGB_565
 * - cache memori kecil (8 MB), cache disk terbatas (24 MB)
 * - hanya 3 thread unduhan
 */
class ImageLoader(context: Context) {
    private val cacheDir = File(context.cacheDir, "thumbs").apply { mkdirs() }
    private val executor = Executors.newFixedThreadPool(3)
    private val main = Handler(Looper.getMainLooper())
    private val memory = object : LruCache<String, Bitmap>(MEMORY_BYTES) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    fun load(url: String, target: ImageView) {
        val smallUrl = smallThumbnail(url)
        target.tag = smallUrl
        target.setImageBitmap(null)
        if (smallUrl.isBlank()) return
        memory.get(smallUrl)?.let {
            target.setImageBitmap(it)
            return
        }
        executor.execute {
            val bitmap = loadBitmap(smallUrl)
            if (bitmap != null) {
                memory.put(smallUrl, bitmap)
                main.post {
                    if (target.tag == smallUrl) target.setImageBitmap(bitmap)
                }
            }
        }
    }

    private fun loadBitmap(url: String): Bitmap? {
        val file = File(cacheDir, hash(url) + ".img")
        if (file.exists() && file.length() > 0) {
            decode(file)?.let { return it }
            file.delete()
        }
        return try {
            val conn = URL(url).openConnection() as HttpURLConnection
            try {
                conn.connectTimeout = 6_000
                conn.readTimeout = 10_000
                conn.instanceFollowRedirects = true
                conn.setRequestProperty("User-Agent", "YTKeluargaTV/0.1 (Android TV)")
                if (conn.responseCode !in 200..299) return null
                val tmp = File(cacheDir, hash(url) + ".tmp")
                conn.inputStream.use { input ->
                    tmp.outputStream().use { output -> input.copyTo(output, 16 * 1024) }
                }
                if (!tmp.renameTo(file)) {
                    tmp.copyTo(file, overwrite = true)
                    tmp.delete()
                }
                pruneDiskCache()
                decode(file)
            } finally {
                conn.disconnect()
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun decode(file: File): Bitmap? {
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
            var sample = 1
            while (bounds.outWidth / (sample * 2) >= TARGET_W &&
                bounds.outHeight / (sample * 2) >= TARGET_H
            ) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            BitmapFactory.decodeFile(file.absolutePath, opts)
        } catch (_: Exception) {
            null
        }
    }

    private fun pruneDiskCache() {
        try {
            val files = cacheDir.listFiles()?.filter { it.isFile } ?: return
            var total = files.sumOf { it.length() }
            if (total <= DISK_BYTES) return
            for (f in files.sortedBy { it.lastModified() }) {
                if (total <= DISK_BYTES) break
                total -= f.length()
                f.delete()
            }
        } catch (_: Exception) {
            // Abaikan; cache disk bukan fitur kritis.
        }
    }

    companion object {
        private const val TARGET_W = 320
        private const val TARGET_H = 180
        private const val MEMORY_BYTES = 8 * 1024 * 1024
        private const val DISK_BYTES = 24L * 1024 * 1024

        fun smallThumbnail(url: String): String {
            if (url.isBlank()) return url
            return url
                .replace("maxresdefault.jpg", "mqdefault.jpg")
                .replace("sddefault.jpg", "mqdefault.jpg")
                .replace("hqdefault.jpg", "mqdefault.jpg")
        }

        private fun hash(value: String): String {
            val digest = MessageDigest.getInstance("SHA-256")
                .digest(value.toByteArray(Charsets.UTF_8))
            return digest.joinToString("") { "%02x".format(it) }.take(32)
        }
    }
}
