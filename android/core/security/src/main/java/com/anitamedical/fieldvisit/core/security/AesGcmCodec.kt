package com.anitamedical.fieldvisit.core.security

import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * AES-256-GCM codec used by [SessionCipher].
 *
 * The encoded value is `v1:` + Base64(12-byte IV || ciphertext + tag). The
 * random IV is generated per value; the key never leaves the Android Keystore
 * in production.
 */
class AesGcmCodec(private val key: SecretKey) {
    private val random = SecureRandom()

    fun encrypt(plaintext: String): String {
        val iv = ByteArray(IV_BYTES).also(random::nextBytes)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
        val ciphertext = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
        val payload = ByteArray(iv.size + ciphertext.size)
        iv.copyInto(payload, 0)
        ciphertext.copyInto(payload, iv.size)
        return PREFIX + Base64.getEncoder().encodeToString(payload)
    }

    fun decrypt(encoded: String): String? {
        if (!encoded.startsWith(PREFIX)) return null
        val payload = runCatching {
            Base64.getDecoder().decode(encoded.removePrefix(PREFIX))
        }.getOrNull() ?: return null
        if (payload.size <= IV_BYTES) return null
        val iv = payload.copyOfRange(0, IV_BYTES)
        val ciphertext = payload.copyOfRange(IV_BYTES, payload.size)
        return runCatching {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
            String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8)
        }.getOrNull()
    }

    fun isEncrypted(value: String?): Boolean = value?.startsWith(PREFIX) == true

    private companion object {
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val IV_BYTES = 12
        const val TAG_BITS = 128
        const val PREFIX = "v1:"
    }
}
