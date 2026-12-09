package com.anitamedical.fieldvisit.ui.report

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.core.graphics.createBitmap
import java.io.File
import kotlin.math.min

/**
 * Renders PDF pages to bitmaps with the framework [PdfRenderer], so the
 * service report can be read inside the app without a third-party viewer.
 * Call from a background dispatcher: pages are opened, rendered and
 * closed sequentially on the calling thread.
 */
object PdfPages {
    fun render(
        file: File,
        maxWidthPx: Int = 1200,
        maxPages: Int = 20,
    ): List<Bitmap> {
        val descriptor = ParcelFileDescriptor.open(
            file,
            ParcelFileDescriptor.MODE_READ_ONLY,
        )
        descriptor.use { fd ->
            PdfRenderer(fd).use { renderer ->
                val pageCount = min(renderer.pageCount, maxPages)
                return (0 until pageCount).map { index ->
                    renderer.openPage(index).use { page ->
                        val width = maxWidthPx
                        val height = (page.height.toFloat() / page.width * width)
                            .toInt()
                            .coerceAtLeast(1)
                        val bitmap = createBitmap(
                            width,
                            height,
                            Bitmap.Config.ARGB_8888,
                        )
                        bitmap.eraseColor(Color.WHITE)
                        page.render(
                            bitmap,
                            null,
                            null,
                            PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY,
                        )
                        bitmap
                    }
                }
            }
        }
    }
}
