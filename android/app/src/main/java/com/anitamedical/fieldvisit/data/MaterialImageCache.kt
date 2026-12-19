package com.anitamedical.fieldvisit.data

import java.io.File

/**
 * Disk cache for private material images.
 *
 * The sidecar ETag is the server's SHA-256; it is sent as `If-None-Match` so
 * an unchanged image is a 304 and the cached bytes are reused.
 */
class MaterialImageCache(directory: File) {
    private val root = directory.apply { mkdirs() }

    private fun safeName(materialId: String): String =
        materialId.replace(Regex("[^A-Za-z0-9-]"), "").ifBlank { "unknown" }

    private fun imageFile(materialId: String): File =
        File(root, "${safeName(materialId)}.img")

    private fun etagFile(materialId: String): File =
        File(root, "${safeName(materialId)}.etag")

    fun read(materialId: String): ByteArray? =
        imageFile(materialId).takeIf { it.isFile }?.readBytes()

    fun etag(materialId: String): String? =
        etagFile(materialId)
            .takeIf { it.isFile }
            ?.readText()
            ?.trim()
            ?.takeIf { it.isNotBlank() }

    fun store(materialId: String, bytes: ByteArray, etag: String?) {
        val target = imageFile(materialId)
        val tmp = File(root, "${safeName(materialId)}.tmp")
        tmp.writeBytes(bytes)
        if (target.exists()) target.delete()
        if (!tmp.renameTo(target)) {
            target.writeBytes(bytes)
            tmp.delete()
        }
        if (!etag.isNullOrBlank()) {
            etagFile(materialId).writeText(etag)
        } else {
            etagFile(materialId).delete()
        }
    }

    fun clear(materialId: String) {
        imageFile(materialId).delete()
        etagFile(materialId).delete()
    }
}
