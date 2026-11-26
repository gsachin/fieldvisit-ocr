package com.anitamedical.fieldvisit.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class EndpointValidatorTest {
    @Test
    fun `normalizes an https Cloudflare URL and removes trailing slash`() {
        assertEquals(
            "https://example.trycloudflare.com",
            EndpointValidator.normalize("  https://example.trycloudflare.com/  "),
        )
    }

    @Test
    fun `adds https when the scheme is omitted`() {
        assertEquals(
            "https://example.trycloudflare.com",
            EndpointValidator.normalize("example.trycloudflare.com"),
        )
    }

    @Test
    fun `rejects a path because the interceptor rewrites only the origin`() {
        assertNull(EndpointValidator.normalize("https://example.trycloudflare.com/api"))
    }

    @Test
    fun `rejects an invalid URL`() {
        assertNull(EndpointValidator.normalize("not a url"))
    }

    @Test
    fun `rejects a host outside the approved list`() {
        assertNull(EndpointValidator.normalize("https://example.com"))
    }

    @Test
    fun `recognizes Cloudflare and company hosts`() {
        assertNull(EndpointValidator.hostWarning("https://example.trycloudflare.com"))
        assertNull(EndpointValidator.hostWarning("https://api.anitamedical.com"))
        assertNotNull(EndpointValidator.hostWarning("https://example.com"))
    }
}
