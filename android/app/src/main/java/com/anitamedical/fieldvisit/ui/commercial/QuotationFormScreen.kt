package com.anitamedical.fieldvisit.ui.commercial

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaDateField
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import com.anitamedical.fieldvisit.util.EvidenceCopyFailure
import com.anitamedical.fieldvisit.util.EvidenceCopyResult
import com.anitamedical.fieldvisit.util.MIME_DOCX
import com.anitamedical.fieldvisit.util.QUOTATION_PICKER_MIME_TYPES
import com.anitamedical.fieldvisit.util.copyEvidenceFile
import com.anitamedical.fieldvisit.util.readEvidenceFileInfo
import com.anitamedical.fieldvisit.util.resolveQuotationMime
import com.anitamedical.fieldvisit.util.sha256OfFile
import java.io.File

/**
 * Create (ticketId) or edit-draft (quotationId) a quotation.
 *
 * CQW-03: Android ships the field variant only — the form collects master
 * identity + quantity per line (never rate/discount/GST/HSN/unit), optional
 * valid-until, and Step-5 context (internal note + up to 5 files). Prices and
 * totals are always server-computed; masked money is never rendered.
 */
@Composable
fun QuotationFormScreen(
    ticketId: String?,
    quotationId: String?,
    rolesCsv: String = "",
    viewModel: CommercialViewModel,
    onBack: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val detail by viewModel.quotationDetail.collectAsStateWithLifecycle()
    val save by viewModel.quotationSave.collectAsStateWithLifecycle()
    val form by viewModel.quotationForm.collectAsStateWithLifecycle()
    val search by viewModel.materialSearch.collectAsStateWithLifecycle()
    val serviceSearch by viewModel.serviceSearch.collectAsStateWithLifecycle()
    val context = LocalContext.current

    // R12: fail-closed variant; Android renders the field variant only.
    val variant = quotationFormVariant(rolesCsv)
    @Suppress("UNUSED_EXPRESSION")
    variant

    var initialized by remember(quotationId) { mutableStateOf(quotationId == null) }
    var materialQuery by rememberSaveable(quotationId, ticketId) { mutableStateOf("") }
    var serviceQuery by rememberSaveable(quotationId, ticketId) { mutableStateOf("") }
    var localError by rememberSaveable(quotationId, ticketId) { mutableStateOf<String?>(null) }
    var pickerError by rememberSaveable(quotationId, ticketId) { mutableStateOf<String?>(null) }
    var attempted by rememberSaveable(quotationId, ticketId) { mutableStateOf(false) }

    val editing = quotationId != null
    val formKey = if (editing) "edit:$quotationId" else "create:$ticketId"

    LaunchedEffect(formKey) {
        viewModel.beginQuotationForm(formKey)
    }
    LaunchedEffect(quotationId) {
        if (quotationId != null) viewModel.loadQuotation(quotationId)
    }
    LaunchedEffect(detail.quotation?.id) {
        val loaded = detail.quotation
        if (quotationId != null && loaded != null && loaded.id == quotationId) {
            viewModel.seedQuotationForm(loaded.id, QuotationForm.fromQuotation(loaded))
            initialized = true
        }
    }
    val materialTrimmed = materialQuery.trim()
    LaunchedEffect(materialTrimmed) {
        if (materialTrimmed.length >= 2) {
            viewModel.searchMaterials(materialTrimmed)
        } else {
            viewModel.clearMaterialSearch()
        }
    }
    val serviceTrimmed = serviceQuery.trim()
    LaunchedEffect(serviceTrimmed) {
        if (serviceTrimmed.length >= 2) {
            viewModel.searchServices(serviceTrimmed)
        } else {
            viewModel.clearServiceSearch()
        }
    }
    LaunchedEffect(save.saved?.id) {
        save.saved?.let { saved ->
            viewModel.consumeQuotationSaved()
            onSaved(saved.id)
        }
    }

    val filePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        // R5: never attach a picked file while a save/upload is in flight.
        if (viewModel.quotationSave.value.saving) return@rememberLauncherForActivityResult
        val info = readEvidenceFileInfo(context, uri)
        if (info == null) {
            pickerError = "Could not read that file. Try another file."
            return@rememberLauncherForActivityResult
        }
        val mime = resolveQuotationMime(info.mime, info.displayName)
        val declaredSize = info.sizeBytes
        when {
            mime == null -> {
                pickerError = "That file type isn't supported. Choose a JPG, PNG, WebP, PDF or DOCX file."
            }
            declaredSize != null && declaredSize > MAX_QUOTATION_FILE_BYTES -> {
                pickerError = quotationOversizeMessage(info.displayName, declaredSize)
            }
            else -> {
                val currentForm = viewModel.quotationForm.value
                val preError = quotationFileError(
                    displayName = info.displayName,
                    mime = mime,
                    sizeBytes = declaredSize ?: 0L,
                    pendingFiles = currentForm.pendingFiles,
                    existingCount = currentForm.existingAttachments.size,
                )
                if (preError != null) {
                    pickerError = preError
                } else {
                    when (
                        val copied = copyEvidenceFile(
                            context = context,
                            uri = uri,
                            info = info,
                            mimeOverride = mime,
                            maxBytes = MAX_QUOTATION_FILE_BYTES,
                        )
                    ) {
                        is EvidenceCopyResult.Failure -> {
                            pickerError = if (copied.reason == EvidenceCopyFailure.TOO_LARGE) {
                                quotationOversizeMessage(
                                    info.displayName,
                                    copied.actualBytes
                                        ?: declaredSize
                                        ?: (MAX_QUOTATION_FILE_BYTES + 1),
                                )
                            } else {
                                "Could not read that file. Try another file."
                            }
                        }
                        is EvidenceCopyResult.Success -> {
                            val copiedFile = copied.file
                            val pending = QuotationPendingFile(
                                path = copiedFile.path,
                                displayName = copiedFile.displayName,
                                mime = copiedFile.mime,
                                sizeBytes = copiedFile.sizeBytes,
                                sha256 = sha256OfFile(copiedFile.path),
                            )
                            val outcome = addPendingFile(viewModel.quotationForm.value, pending)
                            if (outcome.error != null) {
                                runCatching { File(copiedFile.path).delete() }
                                pickerError = outcome.error
                            } else {
                                pickerError = null
                                viewModel.updateQuotationForm { outcome.form }
                            }
                        }
                    }
                }
            }
        }
    }

    val loadingForEdit = editing && !initialized

    // R5: block system/gesture back while an upload/save is in flight.
    BackHandler(enabled = save.saving) { }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = if (editing) "Edit draft quotation" else "New quotation",
                subtitle = "Prices are set by the office",
                onBack = onBack,
                backEnabled = !save.saving,
            )
        },
    ) { padding ->
        if (loadingForEdit) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }
            return@Scaffold
        }
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                AnitaCard {
                    SectionLabel("Add a part")
                    Spacer(Modifier.height(8.dp))
                    AnitaTextField(
                        value = materialQuery,
                        onValueChange = { materialQuery = it },
                        label = "Search materials",
                        placeholder = "Code or name, e.g. CT filter",
                        supportingText = "Choose from the material master. You enter the quantity only.",
                        enabled = !save.saving,
                    )
                    MaterialSearchResults(
                        query = materialTrimmed,
                        state = search,
                        enabled = !save.saving,
                        onRetry = { viewModel.searchMaterials(materialTrimmed) },
                        onPick = { material ->
                            viewModel.updateQuotationForm {
                                it.copy(lines = it.lines + QuotationLineForm.fromMaterial(material))
                            }
                            materialQuery = ""
                        },
                    )
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Add a service")
                    Spacer(Modifier.height(8.dp))
                    AnitaTextField(
                        value = serviceQuery,
                        onValueChange = { serviceQuery = it },
                        label = "Search services",
                        placeholder = "Name, code or SAC, e.g. calibration",
                        supportingText = "Choose from the service master. You enter the quantity only.",
                        enabled = !save.saving,
                    )
                    ServiceSearchResults(
                        query = serviceTrimmed,
                        state = serviceSearch,
                        enabled = !save.saving,
                        onRetry = { viewModel.searchServices(serviceTrimmed) },
                        onPick = { service ->
                            viewModel.updateQuotationForm {
                                it.copy(lines = it.lines + QuotationLineForm.fromService(service))
                            }
                            serviceQuery = ""
                        },
                    )
                }
            }

            item {
                Text(
                    text = "Quotation lines",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }

            if (form.lines.isEmpty()) {
                item {
                    AnitaCard {
                        Text(
                            text = "No lines yet. Add a part or service above.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            itemsIndexed(
                items = form.lines,
                key = { _, line -> line.localId },
            ) { index, line ->
                val lineKindLabel = if (line.serviceId != null) "Service" else "Part"
                AnitaCard {
                    RowText(
                        text = "Line ${index + 1} · $lineKindLabel",
                        removeDescription = "Remove line ${index + 1}",
                        enabled = !save.saving,
                        onRemove = {
                            viewModel.updateQuotationForm { current ->
                                current.copy(
                                    lines = current.lines.filterNot { it.localId == line.localId },
                                )
                            }
                        },
                    )
                    if (line.label.isNotBlank()) {
                        Text(
                            text = line.label,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Spacer(Modifier.height(6.dp))
                    }
                    if (line.legacyFreeText) {
                        WarningBanner(
                            "This line isn’t linked to the Material or Service Master. " +
                                "Remove it and add the item from the master.",
                        )
                    } else {
                        line.unitHint?.takeIf { it.isNotBlank() }?.let { unit ->
                            Text(
                                text = "Unit: $unit",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(6.dp))
                        }
                        val quantityInvalid = "quantity" in line.issues()
                        LineField(
                            value = line.quantity,
                            onValueChange = { value ->
                                viewModel.updateQuotationForm { current ->
                                    current.copy(
                                        lines = current.lines.map {
                                            if (it.localId == line.localId) it.copy(quantity = value) else it
                                        },
                                    )
                                }
                            },
                            label = "Quantity",
                            keyboardType = KeyboardType.Decimal,
                            enabled = !save.saving,
                            isError = attempted && quantityInvalid,
                            supportingText = if (attempted && quantityInvalid) {
                                "Enter a quantity greater than 0."
                            } else {
                                null
                            },
                        )
                    }
                }
            }

            item {
                AnitaCard {
                    AnitaDateField(
                        label = "Valid until",
                        valueIso = form.validUntil,
                        onValueChange = { validUntil ->
                            if (!save.saving) {
                                viewModel.updateQuotationForm { it.copy(validUntil = validUntil) }
                            }
                        },
                        optional = true,
                        enabled = !save.saving,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "The office fills GST, place of supply and prices before issuing the quotation.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            item {
                AnitaCard {
                    SectionLabel("Note and files for the office")
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "Only the office sees this note and its files. " +
                            "They are not printed on the customer quotation.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    val noteError = descriptionError(form.description)
                    AnitaTextField(
                        value = form.description,
                        onValueChange = { value ->
                            viewModel.updateQuotationForm { it.copy(description = value) }
                        },
                        label = "Note for the office (optional)",
                        placeholder = "Anything the office should know before pricing this quotation.",
                        singleLine = false,
                        supportingText = noteError ?: "Only the office sees this note.",
                        isError = noteError != null,
                        enabled = !save.saving,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = descriptionCounter(form.description),
                        style = MaterialTheme.typography.bodySmall,
                        color = if (noteError != null) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                    )
                    Spacer(Modifier.height(12.dp))
                    SecondaryButton(
                        text = "Add files",
                        onClick = { filePicker.launch(QUOTATION_PICKER_MIME_TYPES) },
                        enabled = !save.saving && form.fileCount() < MAX_QUOTATION_FILES,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "JPG, PNG, WebP, PDF or DOCX. Up to 5 files, 10 MB each.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "${form.fileCount()} of 5 files added",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (form.fileCount() >= MAX_QUOTATION_FILES) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "You’ve added 5 files. Remove one to add another.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    pickerError?.let { message ->
                        Spacer(Modifier.height(8.dp))
                        WarningBanner(message)
                    }
                    form.existingAttachments.forEach { existing ->
                        Spacer(Modifier.height(8.dp))
                        ExistingAttachmentRow(
                            attachment = existing,
                            enabled = !save.saving,
                            onRemove = {
                                viewModel.updateQuotationForm { current ->
                                    current.copy(
                                        existingAttachments = current.existingAttachments
                                            .filterNot { it.id == existing.id },
                                    )
                                }
                            },
                        )
                    }
                    form.pendingFiles.forEach { pending ->
                        Spacer(Modifier.height(8.dp))
                        PendingFileRow(
                            file = pending,
                            enabled = !save.saving,
                            onRemove = {
                                runCatching { File(pending.path).delete() }
                                viewModel.updateQuotationForm { current ->
                                    current.copy(
                                        pendingFiles = current.pendingFiles
                                            .filterNot { it.localId == pending.localId },
                                    )
                                }
                            },
                        )
                    }
                }
            }

            val errorText = localError ?: save.error
            errorText?.let { message ->
                item { WarningBanner(message) }
            }

            quotationSaveProgressText(save.progress)?.let { progressText ->
                item {
                    Text(
                        text = progressText,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            item {
                PrimaryButton(
                    text = if (editing) "Save draft changes" else "Create draft quotation",
                    onClick = {
                        val messages = form.validationMessages()
                        if (messages.isNotEmpty()) {
                            attempted = true
                            localError = messages.joinToString("\n")
                        } else {
                            attempted = false
                            localError = null
                            viewModel.submitQuotation(ticketId, quotationId)
                        }
                    },
                    loading = save.saving,
                )
            }
            item {
                Text(
                    text = "Saving creates a draft. The office checks prices and stock, " +
                        "then issues it to the customer.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun MaterialSearchResults(
    query: String,
    state: MaterialSearchUiState,
    enabled: Boolean,
    onRetry: () -> Unit,
    onPick: (com.anitamedical.fieldvisit.data.MaterialOut) -> Unit,
) {
    if (query.length < 2 || state.query != query) return
    if (state.loading) {
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Searching materials…",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    state.error?.let { message ->
        Spacer(Modifier.height(8.dp))
        WarningBanner("Could not search materials. Check your connection and try again.")
        TextButton(
            onClick = onRetry,
            enabled = enabled,
            modifier = Modifier.heightIn(min = 48.dp),
        ) { Text("Try again") }
    }
    if (!state.loading && state.error == null) {
        if (state.items.isEmpty()) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = "No materials match “$query”.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        state.items.take(5).forEach { material ->
            val unit = material.unit.takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty()
            TextButton(
                onClick = { onPick(material) },
                enabled = enabled,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .semantics {
                        contentDescription = "Add ${material.code} ${material.name} to quotation"
                    },
            ) {
                // Identity only — price/GST/cost are never rendered here.
                Text(text = "${material.code} · ${material.name}$unit")
            }
        }
    }
}

@Composable
private fun ServiceSearchResults(
    query: String,
    state: ServiceSearchUiState,
    enabled: Boolean,
    onRetry: () -> Unit,
    onPick: (com.anitamedical.fieldvisit.data.ServiceCatalogue) -> Unit,
) {
    if (query.length < 2 || state.query != query) return
    if (state.loading) {
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Searching services…",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    state.error?.let { message ->
        Spacer(Modifier.height(8.dp))
        WarningBanner("Could not search services. Check your connection and try again.")
        TextButton(
            onClick = onRetry,
            enabled = enabled,
            modifier = Modifier.heightIn(min = 48.dp),
        ) { Text("Try again") }
    }
    if (!state.loading && state.error == null) {
        if (state.items.isEmpty()) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = "No services match “$query”.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        state.items.take(5).forEach { service ->
            TextButton(
                onClick = { onPick(service) },
                enabled = enabled,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .semantics {
                        contentDescription = "Add ${service.code} ${service.name} to quotation"
                    },
            ) {
                Text(text = "${service.code} · ${service.name}")
            }
        }
    }
}

@Composable
private fun ExistingAttachmentRow(
    attachment: QuotationExistingAttachment,
    enabled: Boolean,
    onRemove: () -> Unit,
) {
    val name = attachment.filename ?: "Attachment"
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        FileTypeChip(attachment.mime)
        Spacer(Modifier.width(10.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = name,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = "${formatFileSize(attachment.sizeBytes)} · Attached earlier",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        IconButton(
            onClick = onRemove,
            enabled = enabled,
            modifier = Modifier.size(48.dp),
        ) {
            Icon(
                imageVector = Icons.Filled.Close,
                contentDescription = "Remove $name",
            )
        }
    }
}

@Composable
private fun PendingFileRow(
    file: QuotationPendingFile,
    enabled: Boolean,
    onRemove: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (file.mime.startsWith("image/")) {
            val bitmap = remember(file.path) { decodeSampledThumbnail(file.path, 96) }
            if (bitmap != null) {
                Image(
                    bitmap = bitmap.asImageBitmap(),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(8.dp)),
                )
            } else {
                FileTypeChip(file.mime)
            }
        } else {
            FileTypeChip(file.mime)
        }
        Spacer(Modifier.width(10.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = file.displayName,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            val stateLabel = when (file.state) {
                PendingFileState.UPLOADING -> "Uploading…"
                PendingFileState.UPLOAD_FAILED -> "Upload failed"
                PendingFileState.READY -> "Ready"
            }
            Text(
                text = "${formatFileSize(file.sizeBytes)} · $stateLabel",
                style = MaterialTheme.typography.bodySmall,
                color = if (file.state == PendingFileState.UPLOAD_FAILED) {
                    MaterialTheme.colorScheme.error
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
            )
        }
        IconButton(
            onClick = onRemove,
            enabled = enabled,
            modifier = Modifier.size(48.dp),
        ) {
            Icon(
                imageVector = Icons.Filled.Close,
                contentDescription = "Remove ${file.displayName}",
            )
        }
    }
}

@Composable
private fun FileTypeChip(mime: String) {
    val label = when (mime) {
        MIME_DOCX -> "DOCX"
        "application/pdf" -> "PDF"
        else -> "IMAGE"
    }
    androidx.compose.material3.Surface(
        modifier = Modifier.size(44.dp),
        shape = RoundedCornerShape(8.dp),
        color = MaterialTheme.colorScheme.primaryContainer,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
            )
        }
    }
}

private fun decodeSampledThumbnail(path: String, targetPx: Int): Bitmap? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var sample = 1
    while (bounds.outWidth / sample > targetPx || bounds.outHeight / sample > targetPx) {
        sample *= 2
    }
    val options = BitmapFactory.Options().apply { inSampleSize = sample }
    BitmapFactory.decodeFile(path, options)
}.getOrNull()

@Composable
private fun RowText(
    text: String,
    removeDescription: String,
    enabled: Boolean,
    onRemove: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f),
        )
        TextButton(
            onClick = onRemove,
            enabled = enabled,
            modifier = Modifier
                .heightIn(min = 48.dp)
                .semantics { contentDescription = removeDescription },
        ) { Text("Remove") }
    }
}

@Composable
private fun LineField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    keyboardType: KeyboardType = KeyboardType.Text,
    enabled: Boolean = true,
    isError: Boolean = false,
    supportingText: String? = null,
) {
    AnitaTextField(
        value = value,
        onValueChange = onValueChange,
        label = label,
        keyboardType = keyboardType,
        enabled = enabled,
        isError = isError,
        supportingText = supportingText,
    )
}

private fun <T> List<T>.replaceAt(index: Int, value: T): List<T> =
    toMutableList().apply { if (index in indices) this[index] = value }
