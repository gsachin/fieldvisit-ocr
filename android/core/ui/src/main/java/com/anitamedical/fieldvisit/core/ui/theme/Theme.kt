package com.anitamedical.fieldvisit.core.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat

private val LightColors = lightColorScheme(
    primary = Pine,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD9EEE8),
    onPrimaryContainer = PineDeep,
    secondary = Teal,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFD8EFEA),
    onSecondaryContainer = PineDeep,
    tertiary = Amber,
    onTertiary = Color.White,
    tertiaryContainer = AmberSoft,
    onTertiaryContainer = Color(0xFF4A2A06),
    background = Paper,
    onBackground = Ink,
    surface = SurfaceLight,
    onSurface = Ink,
    surfaceVariant = SurfaceVariantLight,
    onSurfaceVariant = Muted,
    surfaceTint = Pine,
    outline = Line,
    outlineVariant = LineSoft,
    error = Red,
    onError = Color.White,
    errorContainer = RedSoft,
    onErrorContainer = Color(0xFF5F1410),
    scrim = Color(0x99000000),
)

private val DarkColors = darkColorScheme(
    primary = DarkMint,
    onPrimary = Color(0xFF06201A),
    primaryContainer = Color(0xFF12312B),
    onPrimaryContainer = Color(0xFFB8E8D8),
    secondary = Color(0xFF8AD8C7),
    onSecondary = Color(0xFF06201A),
    secondaryContainer = Color(0xFF17332D),
    onSecondaryContainer = Color(0xFFCDEFE5),
    tertiary = Color(0xFFE0A35B),
    onTertiary = Color(0xFF2B1704),
    tertiaryContainer = Color(0xFF332516),
    onTertiaryContainer = Color(0xFFF7D9B3),
    background = DarkBackground,
    onBackground = DarkInk,
    surface = DarkSurface,
    onSurface = DarkInk,
    surfaceVariant = DarkSurfaceVariant,
    onSurfaceVariant = DarkMuted,
    surfaceTint = DarkMint,
    outline = DarkLine,
    outlineVariant = Color(0xFF1C2B27),
    error = Color(0xFFF2B8B5),
    onError = Color(0xFF601410),
    errorContainer = Color(0xFF3B1F1D),
    onErrorContainer = Color(0xFFF9DEDC),
    scrim = Color(0xCC000000),
)

private val AnitaShapes = Shapes(
    extraSmall = androidx.compose.foundation.shape.RoundedCornerShape(8.dp),
    small = androidx.compose.foundation.shape.RoundedCornerShape(10.dp),
    medium = androidx.compose.foundation.shape.RoundedCornerShape(14.dp),
    large = androidx.compose.foundation.shape.RoundedCornerShape(20.dp),
    extraLarge = androidx.compose.foundation.shape.RoundedCornerShape(28.dp),
)

@Composable
fun AnitaTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colors = if (darkTheme) DarkColors else LightColors
    val extra = if (darkTheme) DarkExtraColors else LightExtraColors
    val view = LocalView.current

    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            val controller = WindowCompat.getInsetsController(window, view)
            controller.isAppearanceLightStatusBars = !darkTheme
            controller.isAppearanceLightNavigationBars = !darkTheme
        }
    }

    CompositionLocalProvider(LocalAnitaColors provides extra) {
        MaterialTheme(
            colorScheme = colors,
            typography = AnitaTypography,
            shapes = AnitaShapes,
            content = content,
        )
    }
}
