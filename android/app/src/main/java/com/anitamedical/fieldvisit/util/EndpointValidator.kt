package com.anitamedical.fieldvisit.util

import com.anitamedical.fieldvisit.BuildConfig
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

object EndpointValidator {
    fun normalize(input: String): String? {
        var value = input.trim()
        if (value.isEmpty()) return null
        if (!value.contains("://")) value = "https://$value"

        val url = value.toHttpUrlOrNull() ?: return null
        val isLocal = url.host == "localhost" || url.host == "127.0.0.1" || url.host == "10.0.2.2"
        if (url.scheme != "https" && !(BuildConfig.DEBUG && isLocal)) return null
        if (url.query != null || url.fragment != null) return null
        if (url.encodedPath != "/") return null
        if (!isAllowedHost(url.host)) return null

        return url.newBuilder().encodedPath("/").build().toString().trimEnd('/')
    }

    fun isAllowedHost(host: String): Boolean {
        if (BuildConfig.DEBUG && (host == "localhost" || host == "127.0.0.1" || host == "10.0.2.2")) {
            return true
        }
        return BuildConfig.ALLOWED_API_HOSTS
            .split(",")
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .any { entry ->
                if (entry.startsWith(".")) {
                    host == entry.removePrefix(".") || host.endsWith(entry)
                } else {
                    host == entry
                }
            }
    }

    fun hostWarning(input: String): String? {
        if (input.isBlank()) return null
        val url = input.trim().let { if (it.contains("://")) it else "https://$it" }.toHttpUrlOrNull()
            ?: return "Enter a valid URL."
        return if (isAllowedHost(url.host)) {
            null
        } else {
            "This host is not an approved Anita or Cloudflare endpoint."
        }
    }
}
