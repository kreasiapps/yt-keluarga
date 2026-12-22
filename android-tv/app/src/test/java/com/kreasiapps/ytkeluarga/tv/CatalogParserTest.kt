package com.kreasiapps.ytkeluarga.tv

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CatalogParserTest {
    @Test
    fun parse_groupsByChannelInDefaultOrder_andSkipsDuplicates() {
        val json = """
            {"videos":[
              {"videoId":"t1","title":"Tayo 1","thumbnail":"https://i.ytimg.com/vi/t1/hqdefault.jpg","channelId":"UCUaZwCnn6Z-16BmkKngSs0g","duration":"08:12","publishedText":"1 jam yang lalu","views":"20 rb x ditonton"},
              {"videoId":"r1","title":"Riko 1","thumbnail":"https://i.ytimg.com/vi/r1/hqdefault.jpg","channelId":"UCHzkGRP2y-3QJQWzVkHNGgg","duration":"10:35","publishedText":"2 hari yang lalu","views":"1,2 jt x ditonton"},
              {"videoId":"r1","title":"Riko duplikat","thumbnail":"","channelId":"UCHzkGRP2y-3QJQWzVkHNGgg"},
              {"videoId":"","title":"Tanpa ID","channelId":"UCHzkGRP2y-3QJQWzVkHNGgg"},
              {"videoId":"x1","title":"Channel lain","channelId":"UC_UNKNOWN"}
            ],"errors":[]}
        """.trimIndent()

        val rows = CatalogParser.parse(json)

        assertEquals(2, rows.size)
        assertEquals("Riko The Series", rows[0].title)
        assertEquals(1, rows[0].videos.size)
        assertEquals("Riko 1", rows[0].videos[0].title)
        assertEquals("Riko The Series", rows[0].videos[0].channelName)
        assertEquals("Tayo Bus Kecil", rows[1].title)
        assertEquals("08:12", rows[1].videos[0].duration)
    }

    @Test
    fun parse_emptyOrMissingVideos_returnsEmpty() {
        assertTrue(CatalogParser.parse("{}").isEmpty())
        assertTrue(CatalogParser.parse("""{"videos":[]}""").isEmpty())
    }

    @Test
    fun smallThumbnail_downgradesToMqdefault() {
        assertEquals(
            "https://i.ytimg.com/vi/abc/mqdefault.jpg",
            ImageLoader.smallThumbnail("https://i.ytimg.com/vi/abc/hqdefault.jpg")
        )
        assertEquals(
            "https://i.ytimg.com/vi/abc/mqdefault.jpg",
            ImageLoader.smallThumbnail("https://i.ytimg.com/vi/abc/maxresdefault.jpg")
        )
        assertEquals("", ImageLoader.smallThumbnail(""))
    }
}
