package com.anitamedical.fieldvisit.data

import java.nio.file.Files
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MaterialImageCacheTest {
    @Test
    fun storesReadsEtagsAndClears() {
        val directory = Files.createTempDirectory("material-image-cache").toFile()
        try {
            val cache = MaterialImageCache(directory)
            assertNull(cache.read("m-1"))
            assertNull(cache.etag("m-1"))

            cache.store("m-1", byteArrayOf(1, 2, 3), "\"sha-1\"")
            assertArrayEquals(byteArrayOf(1, 2, 3), cache.read("m-1"))
            assertEquals("\"sha-1\"", cache.etag("m-1"))

            // Replacing without an ETag drops the old validator.
            cache.store("m-1", byteArrayOf(9), null)
            assertArrayEquals(byteArrayOf(9), cache.read("m-1"))
            assertNull(cache.etag("m-1"))

            cache.clear("m-1")
            assertNull(cache.read("m-1"))
            assertNull(cache.etag("m-1"))
        } finally {
            directory.deleteRecursively()
        }
    }

    @Test
    fun sanitisesIdsBeforeUsingThemAsFileNames() {
        val directory = Files.createTempDirectory("material-image-cache").toFile()
        try {
            val cache = MaterialImageCache(directory)
            cache.store("../../escape", byteArrayOf(7), "\"x\"")

            assertArrayEquals(byteArrayOf(7), cache.read("../../escape"))
            assertEquals(1, directory.listFiles()?.count { it.name.endsWith(".img") })
        } finally {
            directory.deleteRecursively()
        }
    }
}
