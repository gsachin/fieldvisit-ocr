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

        return url.newBuilder().encodedPath("/").build().toString().trimEnd('/')
    }

    fun hostWarning(input: String): String? {
        if (input.isBlank()) return null
        val url = input.trim().let { if (it.contains("://")) it else "https://$it" }.toHttpUrlOrNull()
            ?: return "Enter a valid URL."
        val host = url.host
        val recognized = host.endsWith(".trycloudflare.com") ||
            host == "localhost" ||
            host == "127.0.0.1" ||
            host == "10.0.2.2" ||
            host.endsWith(".anitamedical.com")
        return if (recognized) {
            null
        } else {
            "This host is not a recognized Anita or Cloudflare endpoint. Confirm it before saving."
        }
    }
}
