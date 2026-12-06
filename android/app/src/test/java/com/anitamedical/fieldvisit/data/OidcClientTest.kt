package com.anitamedical.fieldvisit.data

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class OidcClientTest {
    @Before
    fun setUp() {
        TokenStore.clear()
    }

    @After
    fun tearDown() {
        TokenStore.clear()
    }

    @Test
    fun pkceChallengeMatchesRfc7636Vector() {
        assertEquals(
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
            OidcClient.pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
        )
    }

    @Test
    fun createPkcePairDerivesChallengeFromVerifier() {
        val (verifier, challenge) = OidcClient.createPkcePair(ByteArray(32) { 7 })
        assertEquals(43, verifier.length)
        assertEquals(OidcClient.pkceChallenge(verifier), challenge)
    }

    @Test
    fun refreshIfStaleRotatesOnceAndReusesWinner() {
        TokenStore.update(accessToken = "old-access", refreshToken = "refresh-1")
        var calls = 0
        val endpoint = TokenEndpoint { _, _ ->
            calls++
            """{"access_token":"new-access","refresh_token":"refresh-2","expires_in":900}"""
        }

        val first = OidcClient.refreshIfStale("old-access", endpoint)
        assertEquals("new-access", first)
        assertEquals("refresh-2", TokenStore.refreshToken)
        assertEquals(1, calls)

        // A concurrent caller still holding the failed token reuses the
        // winner's access token instead of double-spending refresh-1.
        val second = OidcClient.refreshIfStale("old-access", endpoint)
        assertEquals("new-access", second)
        assertEquals(1, calls)
    }

    @Test
    fun refreshIfStaleFailsClosedWithoutRefreshToken() {
        TokenStore.update(accessToken = "old-access", refreshToken = "")
        val endpoint = TokenEndpoint { _, _ -> error("must not be called") }
        assertEquals(null, OidcClient.refreshIfStale("old-access", endpoint))
        assertTrue(TokenStore.accessToken == "old-access")
    }
}
