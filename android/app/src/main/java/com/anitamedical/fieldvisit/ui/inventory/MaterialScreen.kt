package com.anitamedical.fieldvisit.ui.inventory

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.anitamedical.fieldvisit.data.MaterialOut
import com.anitamedical.fieldvisit.util.copyEvidenceToCache
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.AnitaTopBar
import com.anitamedical.fieldvisit.ui.components.PrimaryButton
import com.anitamedical.fieldvisit.ui.components.SecondaryButton
import com.anitamedical.fieldvisit.ui.components.SectionLabel
import com.anitamedical.fieldvisit.ui.components.WarningBanner
import java.io.File

private val TRANSACTION_TYPES = listOf(
    "used",
    "damaged",
    "returned",
    "replaced",
    "adjustment",
)

@Composable
fun MaterialScreen(
    ticketId: String,
    viewModel: MaterialViewModel,
    onBack: () -> Unit,
    onSaved: () -> Unit,
) {
    val search by viewModel.search.collectAsStateWithLifecycle()
    val lookup by viewModel.lookup.collectAsStateWithLifecycle()
    val submit by viewModel.submit.collectAsStateWithLifecycle()
    val images by viewModel.images.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var query by rememberSaveable { mutableStateOf("") }
    var form by remember { mutableStateOf(MaterialForm()) }
    var pickerError by remember { mutableStateOf<String?>(null) }
    var scanning by remember { mutableStateOf(false) }

    LaunchedEffect(ticketId) {
        viewModel.clear()
        viewModel.search("")
    }
    val savedMaterial = submit.saved

    val picker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val path = copyEvidenceToCache(context, uri)
        if (path == null) {
            pickerError = "Could not read that image. Try another photo."
        } else {
            pickerError = null
            viewModel.attachEvidence(path)
        }
    }

    if (scanning) {
        BarcodeScannerScreen(
            onBarcode = { value ->
                scanning = false
                viewModel.lookupBarcode(value)
            },
            onClose = { scanning = false },
        )
        return
    }

    // MW-10: show a clear submission receipt instead of silently popping
    // back. The proposal waits for a different inventory approver; stock does
    // not change until it is approved.
    if (savedMaterial != null) {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            topBar = {
                AnitaTopBar(
                    title = "Proposal submitted",
                    subtitle = "Waiting for inventory approval",
                    onBack = {
                        viewModel.consumeSaved()
                        onSaved()
                    },
                )
            },
        ) { padding ->
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(
                    start = 20.dp,
                    end = 20.dp,
                    top = 12.dp,
                    bottom = 32.dp,
                ),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    AnitaCard {
                        SectionLabel("Submission receipt")
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Material proposal submitted for approval",
                            style = MaterialTheme.typography.titleMedium,
                        )
                        Spacer(Modifier.height(4.dp))
                        val quantity = if (savedMaterial.quantity < 0) {
                            -savedMaterial.quantity
                        } else {
                            savedMaterial.quantity
                        }
                        Text(
                            text = "${savedMaterial.materialName ?: savedMaterial.materialCode ?: "Material"} · " +
                                "$quantity ${savedMaterial.unit}",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Text(
                            text = "Status: Proposed · Reference ${savedMaterial.id.take(8)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "An inventory approver will review this movement. " +
                                "Stock changes only after approval.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                item {
                    PrimaryButton(
                        text = "Back to ticket",
                        onClick = {
                            viewModel.consumeSaved()
                            onSaved()
                        },
                    )
                }
            }
        }
        return
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            AnitaTopBar(
                title = "Add material",
                subtitle = "Stock used, damaged or returned on this visit",
                onBack = onBack,
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                AnitaCard {
                    SectionLabel("Material")
                    Spacer(Modifier.height(8.dp))
                    if (form.selected == null) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            AnitaTextField(
                                value = query,
                                onValueChange = { query = it },
                                label = "Search material",
                                modifier = Modifier.weight(1f),
                                placeholder = "Code or name",
                            )
                            Button(
                                onClick = { viewModel.search(query) },
                                modifier = Modifier.height(56.dp),
                            ) {
                                Text("Find")
                            }
                        }
                        TextButton(onClick = { scanning = true }) {
                            Text("Scan barcode")
                        }
                        Spacer(Modifier.height(8.dp))
                        when {
                            search.loading -> CircularProgressIndicator(
                                modifier = Modifier.size(22.dp),
                            )
                            search.error != null -> WarningBanner(search.error.orEmpty())
                            search.items.isEmpty() -> Text(
                                text = "No materials matched.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            else -> search.items.forEach { material ->
                                TextButton(
                                    onClick = { form = form.copy(selected = material) },
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        MaterialThumbnail(
                                            materialId = material.id,
                                            hasImage = material.hasImage,
                                            images = images,
                                            onLoad = viewModel::loadImage,
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = material.name,
                                                style = MaterialTheme.typography.bodyMedium,
                                            )
                                            Text(
                                                text = "${material.code} · ${material.unit}",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    } else {
                        val material = form.selected
                        if (material != null) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                MaterialThumbnail(
                                    materialId = material.id,
                                    hasImage = material.hasImage,
                                    images = images,
                                    onLoad = viewModel::loadImage,
                                    size = 56.dp,
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = material.name,
                                        style = MaterialTheme.typography.titleMedium,
                                    )
                                    Text(
                                        text = "${material.code} · ${material.unit}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        TextButton(onClick = { form = form.copy(selected = null) }) {
                            Text("Choose another material")
                        }
                    }
                    if (lookup.loading) {
                        Spacer(Modifier.height(6.dp))
                        CircularProgressIndicator(modifier = Modifier.size(22.dp))
                    } else if (lookup.notFound) {
                        Spacer(Modifier.height(6.dp))
                        WarningBanner(
                            "No part matches this barcode. Ask master data to add or correct it.",
                        )
                    } else if (lookup.error != null) {
                        Spacer(Modifier.height(6.dp))
                        WarningBanner(lookup.error.orEmpty())
                    } else if (lookup.result != null) {
                        val found = requireNotNull(lookup.result)
                        Spacer(Modifier.height(6.dp))
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            MaterialThumbnail(
                                materialId = found.id,
                                hasImage = found.hasImage,
                                images = images,
                                onLoad = viewModel::loadImage,
                                size = 56.dp,
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Scanned: ${found.name}",
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                Text(
                                    text = "${found.code} · ${found.barcode.orEmpty()}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        if (found.availability.isEmpty()) {
                            Text(
                                text = "No stock recorded for this part.",
                                style = MaterialTheme.typography.bodySmall,
                            )
                        } else {
                            found.availability.forEach { row ->
                                Text(
                                    text = "${row.locationCode}: on ${row.onHand} · " +
                                        "held ${row.held} · available ${row.available}",
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                        }
                        TextButton(
                            onClick = {
                                form = form.copy(
                                    selected = MaterialOut(
                                        id = found.id,
                                        code = found.code,
                                        name = found.name,
                                        unit = found.unit,
                                        active = found.active,
                                        defaultStockLocation = found.defaultStockLocation,
                                        partNumber = found.partNumber,
                                        barcode = found.barcode,
                                        hasImage = found.hasImage,
                                    ),
                                )
                                viewModel.clearLookup()
                            },
                        ) {
                            Text("Use this part")
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    AnitaTextField(
                        value = form.quantity,
                        onValueChange = { form = form.copy(quantity = it) },
                        label = "Quantity",
                        keyboardType = KeyboardType.Decimal,
                        supportingText = form.selected?.let { "Unit: ${it.unit}" },
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Movement",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(4.dp))
                    TRANSACTION_TYPES.forEach { type ->
                        FilterChip(
                            selected = form.transactionType == type,
                            onClick = {
                                val direction = if (type == "adjustment") {
                                    form.direction
                                } else {
                                    "increase"
                                }
                                form = form.copy(
                                    transactionType = type,
                                    direction = direction,
                                    condition = defaultCondition(type, direction),
                                )
                            },
                            label = {
                                Text(type.replaceFirstChar { it.uppercase() })
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Condition",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = form.condition == "new",
                            onClick = { form = form.copy(condition = "new") },
                            label = { Text("New") },
                        )
                        FilterChip(
                            selected = form.condition == "used",
                            onClick = { form = form.copy(condition = "used") },
                            label = { Text("Used/collected") },
                        )
                    }
                    if (form.transactionType == "adjustment") {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Adjustment direction",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(4.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = form.direction == "increase",
                                onClick = {
                                    form = form.copy(
                                        direction = "increase",
                                        condition = defaultCondition(
                                            "adjustment",
                                            "increase",
                                        ),
                                    )
                                },
                                label = { Text("Increase") },
                            )
                            FilterChip(
                                selected = form.direction == "decrease",
                                onClick = {
                                    form = form.copy(
                                        direction = "decrease",
                                        condition = defaultCondition(
                                            "adjustment",
                                            "decrease",
                                        ),
                                    )
                                },
                                label = { Text("Decrease") },
                            )
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    AnitaTextField(
                        value = form.reason,
                        onValueChange = { form = form.copy(reason = it) },
                        label = if (
                            form.transactionType == "adjustment" &&
                            form.direction == "decrease"
                        ) {
                            "Reason (required)"
                        } else {
                            "Reason (optional)"
                        },
                        singleLine = false,
                    )
                }
            }

            item {
                AnitaCard {
                    val isReplaced = form.transactionType == "replaced"
                    SectionLabel(if (isReplaced) "Replacement photo / material slip" else "Material slip")
                    Spacer(Modifier.height(8.dp))
                    val evidencePath = submit.evidencePath
                    Text(
                        text = evidencePath?.let { File(it).name }
                            ?: if (isReplaced) {
                                "Required for a Replaced movement — attach a photo of the replaced part."
                            } else {
                                "No material slip attached."
                            },
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    pickerError?.let {
                        Spacer(Modifier.height(6.dp))
                        WarningBanner(it)
                    }
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = when {
                            isReplaced && evidencePath == null -> "Attach replacement photo"
                            evidencePath == null -> "Attach material slip"
                            else -> "Replace material slip"
                        },
                        onClick = {
                            picker.launch(
                                PickVisualMediaRequest(
                                    ActivityResultContracts.PickVisualMedia.ImageOnly,
                                ),
                            )
                        },
                    )
                    if (evidencePath != null) {
                        TextButton(onClick = viewModel::clearEvidence) {
                            Text("Remove")
                        }
                    }
                }
            }

            submit.error?.let { message ->
                item { WarningBanner(message) }
            }

            item {
                PrimaryButton(
                    text = "Submit for approval",
                    onClick = { viewModel.submit(ticketId, form) },
                    enabled = form.selected != null && form.quantityValue() != null,
                    loading = submit.saving,
                )
            }

            item {
                Text(
                    text = "The movement is proposed for an inventory approver. You will see a submission receipt after saving; stock changes only after approval.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun MaterialThumbnail(
    materialId: String,
    hasImage: Boolean,
    images: Map<String, MaterialImageUiState>,
    onLoad: (String) -> Unit,
    size: Dp = 44.dp,
) {
    val shape = RoundedCornerShape(6.dp)
    if (!hasImage) {
        Box(
            modifier = Modifier
                .size(size)
                .clip(shape)
                .background(MaterialTheme.colorScheme.surfaceVariant),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "—",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        return
    }
    LaunchedEffect(materialId) { onLoad(materialId) }
    val state = images[materialId]
    val bitmap = state?.bitmap
    if (bitmap != null) {
        Image(
            bitmap = bitmap.asImageBitmap(),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .size(size)
                .clip(shape),
        )
        return
    }
    Box(
        modifier = Modifier
            .size(size)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceVariant),
        contentAlignment = Alignment.Center,
    ) {
        if (state?.loading == true) {
            CircularProgressIndicator(
                modifier = Modifier.size(16.dp),
                strokeWidth = 2.dp,
            )
        } else {
            Text(
                text = "—",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
