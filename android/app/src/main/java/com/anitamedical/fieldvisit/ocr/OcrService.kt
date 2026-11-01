package com.anitamedical.fieldvisit.ocr

import android.graphics.Bitmap
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.tasks.await

data class OcrResult(
    val text: String,
    val confidence: Float?,
    val lineCount: Int,
)

class OcrService {
    private val latin = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    private val devanagari = TextRecognition.getClient(
        DevanagariTextRecognizerOptions.Builder().build(),
    )

    suspend fun recognize(bitmap: Bitmap): OcrResult {
        val image = InputImage.fromBitmap(bitmap, 0)
        val latinResult = runCatching { latin.process(image).await() }.getOrNull()

        val latinLines = latinResult.extractLines()
        // Latin usually wins for English cards. Fall back to Devanagari when
        // the Latin pass found almost nothing, which is typical for Hindi or
        // Marathi text.
        val chosen = if (latinLines.size >= 3) {
            latinResult
        } else {
            runCatching { devanagari.process(image).await() }.getOrNull() ?: latinResult
        }

        val lines = chosen.extractLines().distinct()
        val confidence = chosen?.textBlocks
            ?.flatMap { block -> block.lines }
            ?.flatMap { line -> line.elements }
            ?.mapNotNull { element -> element.confidence?.toFloat() }
            ?.takeIf { it.isNotEmpty() }
            ?.average()
            ?.toFloat()

        return OcrResult(
            text = lines.joinToString("\n"),
            confidence = confidence,
            lineCount = lines.size,
        )
    }

    private fun com.google.mlkit.vision.text.Text?.extractLines(): List<String> =
        this?.textBlocks
            ?.flatMap { block -> block.lines }
            ?.map { line -> line.text.trim() }
            ?.filter { it.isNotEmpty() }
            .orEmpty()
}
