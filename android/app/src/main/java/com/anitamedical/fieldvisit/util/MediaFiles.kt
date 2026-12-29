package com.anitamedical.fieldvisit.util

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import java.security.MessageDigest
import java.util.UUID

const val MIME_JPEG = "image/jpeg"
const val MIME_PNG = "image/png"
const val MIME_WEBP = "image/webp"
const val MIME_PDF = "application/pdf"
const val MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

/** CQW/Step 5: the exact formats accepted for quotation context files. */
val QUOTATION_ALLOWED_MIMES: Set<String> = setOf(
    MIME_JPEG,
    MIME_PNG,
    MIME_WEBP,
    MIME_PDF,
    MIME_DOCX,
)

val QUOTATION_PICKER_MIME_TYPES: Array<String> = QUOTATION_ALLOWED_MIMES.toTypedArray()

data class EvidenceFileInfo(
    val displayName: String,
    val mime: String?,
    val sizeBytes: Long?,
)

data class CopiedEvidenceFile(
    val path: String,
    val displayName: String,
    val mime: String,
    val sizeBytes: Long,
)

enum class EvidenceCopyFailure { UNREADABLE, TOO_LARGE }

sealed class EvidenceCopyResult {
    data class Success(val file: CopiedEvidenceFile) : EvidenceCopyResult()
    data class Failure(
        val reason: EvidenceCopyFailure,
        /** Actual file size (or streamed lower bound) when known, e.g. on TOO_LARGE. */
        val actualBytes: Long? = null,
    ) : EvidenceCopyResult()
}

/** Canonical MIME for an allowed extension, or null when unsupported. */
fun mimeForExtension(extension: String): String? = when (extension.lowercase()) {
    "jpg", "jpeg" -> MIME_JPEG
    "png" -> MIME_PNG
    "webp" -> MIME_WEBP
    "pdf" -> MIME_PDF
    "docx" -> MIME_DOCX
    else -> null
}

fun extensionForMime(mime: String): String? = when (mime.lowercase()) {
    MIME_JPEG -> "jpg"
    MIME_PNG -> "png"
    MIME_WEBP -> "webp"
    MIME_PDF -> "pdf"
    MIME_DOCX -> "docx"
    else -> null
}

fun mimeFromFilename(fileName: String): String? =
    mimeForExtension(fileName.substringAfterLast('.', "").lowercase())

/**
 * Resolve the effective MIME for a picked quotation file. Providers often
 * report a generic type (or none) for SAF picks, so fall back to the display
 * name's extension; a differing, explicitly unsupported MIME is rejected.
 */
fun resolveQuotationMime(reportedMime: String?, displayName: String): String? {
    val normalized = reportedMime?.trim()?.lowercase()?.substringBefore(';')
    val fromName = mimeFromFilename(displayName)
    if (normalized != null && normalized.isNotBlank() && normalized != "application/octet-stream") {
        return if (normalized in QUOTATION_ALLOWED_MIMES) normalized else null
    }
    return fromName
}

fun readEvidenceFileInfo(context: Context, uri: Uri): EvidenceFileInfo? {
    val resolver = context.contentResolver
    var displayName: String? = null
    var size: Long? = null
    runCatching {
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (nameIndex >= 0 && !cursor.isNull(nameIndex)) {
                        displayName = cursor.getString(nameIndex)
                    }
                    val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) {
                        size = cursor.getLong(sizeIndex)
                    }
                }
            }
    }
    val mime = runCatching { resolver.getType(uri) }.getOrNull()
    val fallbackName = uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotBlank() }
    val name = displayName?.takeIf { it.isNotBlank() } ?: fallbackName ?: return null
    return EvidenceFileInfo(displayName = name, mime = mime, sizeBytes = size)
}

/**
 * Copy a SAF pick into app cache using its real MIME/extension (CQW-03 §3.4).
 * [maxBytes] is enforced while streaming so an unknown-size oversize file can
 * never fill the cache. [copyEvidenceToCache] stays a thin compatibility
 * wrapper for completion evidence and signed service-report copies.
 */
fun copyEvidenceFile(
    context: Context,
    uri: Uri,
    info: EvidenceFileInfo? = null,
    mimeOverride: String? = null,
    maxBytes: Long? = null,
): EvidenceCopyResult {
    val resolvedInfo = info ?: readEvidenceFileInfo(context, uri)
        ?: return EvidenceCopyResult.Failure(EvidenceCopyFailure.UNREADABLE)
    val mime = mimeOverride
        ?: resolveQuotationMime(resolvedInfo.mime, resolvedInfo.displayName)
        ?: resolvedInfo.mime?.takeIf { it.isNotBlank() }
        ?: "application/octet-stream"
    val extension = extensionForMime(mime)
        ?: resolvedInfo.displayName.substringAfterLast('.', "").lowercase().takeIf { it.isNotBlank() }
        ?: "bin"
    if (resolvedInfo.sizeBytes != null && maxBytes != null && resolvedInfo.sizeBytes > maxBytes) {
        return EvidenceCopyResult.Failure(
            EvidenceCopyFailure.TOO_LARGE,
            actualBytes = resolvedInfo.sizeBytes,
        )
    }
    val target = File(context.cacheDir, "evidence-${UUID.randomUUID()}.$extension")
    var total = 0L
    var tooLarge = false
    val copied = runCatching {
        context.contentResolver.openInputStream(uri)?.use { input ->
            target.outputStream().use { output ->
                val buffer = ByteArray(8 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    total += read
                    if (maxBytes != null && total > maxBytes) {
                        tooLarge = true
                        break
                    }
                    output.write(buffer, 0, read)
                }
            }
        } != null
    }.getOrDefault(false)
    if (tooLarge) {
        target.delete()
        return EvidenceCopyResult.Failure(
            EvidenceCopyFailure.TOO_LARGE,
            actualBytes = total,
        )
    }
    if (!copied || target.length() <= 0) {
        target.delete()
        return EvidenceCopyResult.Failure(EvidenceCopyFailure.UNREADABLE)
    }
    return EvidenceCopyResult.Success(
        CopiedEvidenceFile(
            path = target.absolutePath,
            displayName = resolvedInfo.displayName,
            mime = mime,
            sizeBytes = target.length(),
        ),
    )
}

fun copyEvidenceToCache(context: Context, uri: Uri): String? =
    (copyEvidenceFile(context, uri) as? EvidenceCopyResult.Success)?.file?.path

/** SHA-256 hex of a cached file, used for client-side duplicate detection. */
fun sha256OfFile(path: String): String = runCatching {
    val digest = MessageDigest.getInstance("SHA-256")
    File(path).inputStream().use { input ->
        val buffer = ByteArray(8 * 1024)
        while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            digest.update(buffer, 0, read)
        }
    }
    digest.digest().joinToString("") { "%02x".format(it) }
}.getOrDefault("")
