package com.anitamedical.fieldvisit.util

import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

fun formatTimestamp(value: String?): String {
    if (value.isNullOrBlank()) return ""
    val instant = runCatching { OffsetDateTime.parse(value).toInstant() }.getOrNull()
        ?: runCatching {
            LocalDateTime.parse(value).toInstant(ZoneOffset.UTC)
        }.getOrNull()
        ?: return value
    return instant
        .atZone(ZoneId.systemDefault())
        .format(DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a"))
}
