package com.anitamedical.fieldvisit.core.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/**
 * Android Keystore-backed session cipher.
 *
 * The AES-256 key is generated once per app install and is non-exportable.
 * A decryption failure (for example, the key was invalidated) returns null so
 * the caller can treat the session as signed out instead of crashing.
 */
class SessionCipher(private val alias: String = DEFAULT_ALIAS) {
    private val codec: AesGcmCodec by lazy { AesGcmCodec(loadOrCreateKey()) }

    fun encrypt(value: String): String = codec.encrypt(value)

    fun decrypt(value: String?): String? {
        if (value.isNullOrEmpty()) return null
        return runCatching { codec.decrypt(value) }.getOrNull()
    }

    fun isEncrypted(value: String?): Boolean = codec.isEncrypted(value)

    private fun loadOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (keyStore.getKey(alias, null) as? SecretKey)?.let { return it }

        val generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            ANDROID_KEYSTORE,
        )
        generator.init(
            KeyGenParameterSpec.Builder(
                alias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val DEFAULT_ALIAS = "anita_session_key_v1"
    }
}
