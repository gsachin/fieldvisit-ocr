package com.anitamedical.fieldvisit.data

import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ServiceReportContractTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    @Test
    fun decodesServiceReportMetadata() {
        val payload = """
            {
              "id": "report-1",
              "report_number": "SR-2026-0042",
              "ticket_id": "ticket-1",
              "version": 2,
              "status": "issued",
              "pdf_status": "ready",
              "pdf_template_version": "service-report-v1-2026-12-06",
              "pdf_generated_at": "2026-12-06T10:05:00Z",
              "signed_uploaded_at": null,
              "generated_at": "2026-12-06T10:04:00Z",
              "created_at": "2026-12-06T10:04:00Z"
            }
        """.trimIndent()
        val report = json.decodeFromString<ServiceReportOut>(payload)
        assertEquals("SR-2026-0042", report.reportNumber)
        assertEquals("ticket-1", report.ticketId)
        assertEquals(2, report.version)
        assertEquals("ready", report.pdfStatus)
        assertEquals("service-report-v1-2026-12-06", report.pdfTemplateVersion)
        assertEquals(null, report.signedUploadedAt)
    }

    @Test
    fun uploadMimeTypeByExtension() {
        assertEquals("image/png", uploadMimeType("scan.PNG"))
        assertEquals("image/webp", uploadMimeType("photo.webp"))
        assertEquals("application/pdf", uploadMimeType("signed-copy.pdf"))
        assertEquals("image/jpeg", uploadMimeType("photo.jpg"))
        assertEquals("image/jpeg", uploadMimeType("photo.JPEG"))
        // CQW-03 §3.4 / R9: real MIME plumbing — DOCX is supported and an
        // unknown extension must no longer be forced to image/jpeg.
        assertEquals(
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            uploadMimeType("brief.docx"),
        )
        assertEquals("application/octet-stream", uploadMimeType("photo"))
    }

    @Test
    fun pdfHeaderSniffing() {
        assertTrue("%PDF-1.7\nbody".toByteArray().isPdf())
        assertFalse("{}".toByteArray().isPdf())
        assertFalse(ByteArray(0).isPdf())
        assertFalse("%PD".toByteArray().isPdf())
    }
}
