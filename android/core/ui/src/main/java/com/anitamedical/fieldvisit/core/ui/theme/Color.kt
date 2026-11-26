package com.anitamedical.fieldvisit.core.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

internal val Pine = Color(0xFF0B4F45)
internal val PineDeep = Color(0xFF06302A)
internal val Teal = Color(0xFF0F766E)
internal val Mint = Color(0xFF6FD3B1)
internal val Paper = Color(0xFFF6F8F4)
internal val SurfaceLight = Color(0xFFFFFFFF)
internal val SurfaceVariantLight = Color(0xFFEDF2EE)
internal val Ink = Color(0xFF10231F)
internal val Muted = Color(0xFF5C6B66)
internal val Line = Color(0xFFDCE4DF)
internal val LineSoft = Color(0xFFE8EEE9)
internal val Amber = Color(0xFFB45309)
internal val AmberSoft = Color(0xFFFDF3E4)
internal val Green = Color(0xFF15803D)
internal val GreenSoft = Color(0xFFE8F5EC)
internal val Red = Color(0xFFB3261E)
internal val RedSoft = Color(0xFFFCEEEC)

internal val DarkBackground = Color(0xFF0B1211)
internal val DarkSurface = Color(0xFF111C1A)
internal val DarkSurfaceVariant = Color(0xFF172522)
internal val DarkInk = Color(0xFFE7EEEA)
internal val DarkMuted = Color(0xFF9BACA6)
internal val DarkLine = Color(0xFF2A3A36)
internal val DarkMint = Color(0xFF7AD9BF)

@Immutable
data class AnitaExtraColors(
    val success: Color,
    val successContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val neutralContainer: Color,
    val onNeutralContainer: Color,
)

internal val LightExtraColors = AnitaExtraColors(
    success = Green,
    successContainer = GreenSoft,
    warning = Amber,
    warningContainer = AmberSoft,
    neutralContainer = SurfaceVariantLight,
    onNeutralContainer = Muted,
)

internal val DarkExtraColors = AnitaExtraColors(
    success = DarkMint,
    successContainer = Color(0xFF122F29),
    warning = Color(0xFFE0A35B),
    warningContainer = Color(0xFF332516),
    neutralContainer = DarkSurfaceVariant,
    onNeutralContainer = DarkMuted,
)

val LocalAnitaColors = staticCompositionLocalOf { LightExtraColors }
