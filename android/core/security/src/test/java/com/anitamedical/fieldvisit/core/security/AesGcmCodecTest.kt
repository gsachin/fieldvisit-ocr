package com.anitamedical.fieldvisit.core.security

import javax.crypto.spec.SecretKeySpec
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AesGcmCodecTest {
    private val key = SecretKeySpec(ByteArray(32) { (it + 1).toByte() }, "AES")
    private val codec = AesGcmCodec(key)

    @Test
    fun `round trips a session value`() {
        val encoded = codec.encrypt("token-123|phone|name|roles")

        assertTrue(codec.isEncrypted(encoded))
        assertEquals("token-123|phone|name|roles", codec.decrypt(encoded))
    }

    @Test
    fun `uses a fresh iv for every value`() {
        assertNotEquals(codec.encrypt("same"), codec.encrypt("same"))
    }

    @Test
    fun `rejects plaintext and wrong keys`() {
        assertNull(codec.decrypt("plaintext"))
        val other = AesGcmCodec(SecretKeySpec(ByteArray(32) { (it + 2).toByte() }, "AES"))
        assertNull(other.decrypt(codec.encrypt("secret")))
    }

    @Test
    fun `does not label plaintext as encrypted`() {
        assertFalse(codec.isEncrypted("plaintext"))
    }
}
