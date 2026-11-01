package com.anitamedical.fieldvisit.util

import android.content.Context
import android.net.Uri
import java.io.File
import java.util.UUID

fun copyEvidenceToCache(context: Context, uri: Uri): String? {
    val resolver = context.contentResolver
    val mime = resolver.getType(uri) ?: "image/jpeg"
    val extension = when (mime) {
        "image/png" -> "png"
        "image/webp" -> "webp"
        "application/pdf" -> "pdf"
        else -> "jpg"
    }
    val target = File(context.cacheDir, "evidence-${UUID.randomUUID()}.$extension")
    val copied = runCatching {
        resolver.openInputStream(uri)?.use { input ->
            target.outputStream().use { output -> input.copyTo(output) }
        }
    }.isSuccess
    return if (copied && target.length() > 0) target.absolutePath else null
}
