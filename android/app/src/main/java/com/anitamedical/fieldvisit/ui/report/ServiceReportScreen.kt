package com.anitamedical.fieldvisit.ui.report

import android.content.Intent
import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.data.ServiceReportOut
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.InfoRow
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.copyEvidenceToCache
import com.anitamedical.fieldvisit.util.formatTimestamp
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private fun pdfStatusLabel(pdfStatus: String): String = when (pdfStatus) {
    "ready" -> "Ready"
    "pending" -> "Pending generation"
    "not_generated" -> "Not generated"
    else -> pdfStatus.split('_').joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
}

private fun displayWord(value: String): String =
    value.split('_').joinToString(" ") { it.replaceFirstChar(Char::uppercase) }

@Composable
fun ServiceReportScreen(
    ticketId: String,
    viewModel: ServiceReportViewModel,
    onBack: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current

    var pages by remember { mutableStateOf<List<Bitmap>>(emptyList()) }
    var rendering by remember { mutableStateOf(false) }
    var renderError by remember { mutableStateOf<String?>(null) }
    var openError by remember { mutableStateOf<String?>(null) }
    var pickerError by remember { mutableStateOf<String?>(null) }

    val signedCopyPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val path = copyEvidenceToCache(context, uri)
        if (path == null) {
            pickerError = "Could not read that file. Try another scan or PDF."
        } else {
            pickerError = null
            viewModel.uploadSignedCopy(ticketId, path)
        }
    }

    LaunchedEffect(ticketId) {
        viewModel.clear()
        viewModel.load(ticketId)
    }

    val pdfPath = state.pdfPath
    LaunchedEffect(pdfPath) {
        renderError = null
        if (pdfPath == null) return@LaunchedEffect
        rendering = true
        runCatching {
            withContext(Dispatchers.IO) { PdfPages.render(File(pdfPath)) }
        }.onSuccess { rendered ->
            pages.forEach { if (!it.isRecycled) it.recycle() }
            pages = rendered
        }.onFailure {
            renderError = "Could not render this PDF on the device. " +
                "Try opening it in a PDF app instead."
        }
        rendering = false
    }

    val currentPages by rememberUpdatedState(pages)
    DisposableEffect(Unit) {
        onDispose {
            currentPages.forEach { if (!it.isRecycled) it.recycle() }
        }
    }

    fun openInPdfApp(path: String) {
        openError = null
        val file = File(path)
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/pdf")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        runCatching { context.startActivity(intent) }
            .onFailure {
                openError = "No PDF app available on this device to open the report."
            }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Service report",
                subtitle = state.report?.reportNumber,
                onBack = onBack,
            )
        },
    ) { padding ->
        val report = state.report
        when {
            state.loading && report == null -> Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator()
            }
            report == null -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(20.dp),
            ) {
                WarningBanner(state.error ?: "The service report could not be loaded.")
                TextButton(onClick = { viewModel.load(ticketId) }) {
                    Text("Try again")
                }
            }
            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    ServiceReportMetadataCard(report)
                }

                item {
                    AnitaCard {
                        SectionLabel("Signed customer copy")
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = report.signedUploadedAt?.let { uploaded ->
                                "Signed copy uploaded ${formatTimestamp(uploaded)}."
                            } ?: "No signed copy on file yet. Upload the customer's signed scan or PDF.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        pickerError?.let { message ->
                            Spacer(Modifier.height(8.dp))
                            WarningBanner(message)
                        }
                        Spacer(Modifier.height(10.dp))
                        SecondaryButton(
                            text = when {
                                state.uploadingSignedCopy -> "Uploading…"
                                report.signedUploadedAt != null -> "Replace signed copy"
                                else -> "Upload signed copy"
                            },
                            onClick = {
                                signedCopyPicker.launch(
                                    arrayOf("image/*", "application/pdf"),
                                )
                            },
                            enabled = !state.uploadingSignedCopy,
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "The file goes through the same virus and content checks as other evidence.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                state.message?.let { message ->
                    item {
                        Text(
                            text = message,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }

                state.error?.let { message ->
                    item { WarningBanner(message) }
                }

                if (report.pdfStatus == "ready") {
                    item {
                        PrimaryButton(
                            text = if (pdfPath == null) {
                                "View PDF"
                            } else {
                                "Reload PDF"
                            },
                            onClick = { viewModel.loadPdf(ticketId) },
                            loading = state.loadingPdf,
                        )
                    }
                    if (pdfPath != null) {
                        item {
                            SecondaryButton(
                                text = "Open in PDF app",
                                onClick = { openInPdfApp(pdfPath) },
                            )
                        }
                    }
                } else {
                    item {
                        WarningBanner(
                            "The PDF is not ready yet. Generate it to view or " +
                                "share the service report.",
                        )
                    }
                    item {
                        PrimaryButton(
                            text = "Generate PDF",
                            onClick = { viewModel.generate(ticketId) },
                            loading = state.generating,
                        )
                    }
                }

                openError?.let { message ->
                    item { WarningBanner(message) }
                }
                renderError?.let { message ->
                    item { WarningBanner(message) }
                }

                if (rendering) {
                    item {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(28.dp))
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = "Rendering PDF…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }

                itemsIndexed(pages, key = { index, _ -> index }) { index, bitmap ->
                    Column {
                        Text(
                            text = "Page ${index + 1} of ${pages.size}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(6.dp))
                        Image(
                            bitmap = bitmap.asImageBitmap(),
                            contentDescription = "Service report page ${index + 1}",
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .border(
                                    1.dp,
                                    MaterialTheme.colorScheme.outlineVariant,
                                    RoundedCornerShape(8.dp),
                                ),
                        )
                    }
                }

                if (pages.isNotEmpty()) {
                    item {
                        Text(
                            text = "Owner verification recorded in this report is " +
                                "evidence of the visit, not a legally valid e-signature.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ServiceReportMetadataCard(report: ServiceReportOut) {
    AnitaCard {
        SectionLabel("Report")
        Spacer(Modifier.height(8.dp))
        InfoRow("Report number", report.reportNumber)
        Spacer(Modifier.height(8.dp))
        InfoRow("Version", "v${report.version}")
        Spacer(Modifier.height(8.dp))
        InfoRow("Status", displayWord(report.status))
        Spacer(Modifier.height(8.dp))
        InfoRow("PDF", pdfStatusLabel(report.pdfStatus))
        report.pdfTemplateVersion?.takeIf { it.isNotBlank() }?.let { template ->
            Spacer(Modifier.height(8.dp))
            InfoRow("Template", template)
        }
        Spacer(Modifier.height(8.dp))
        InfoRow(
            "Generated",
            formatTimestamp(report.pdfGeneratedAt ?: report.generatedAt),
        )
        Spacer(Modifier.height(8.dp))
        InfoRow(
            "Signed copy",
            report.signedUploadedAt?.let { formatTimestamp(it) } ?: "Not uploaded",
        )
    }
}
