package com.anitamedical.fieldvisit.ui.review

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.Saver
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.anitamedical.fieldvisit.data.Contact
import com.anitamedical.fieldvisit.data.Office
import com.anitamedical.fieldvisit.ui.components.AnitaCard
import com.anitamedical.fieldvisit.ui.components.AnitaTextField
import com.anitamedical.fieldvisit.ui.components.MultiValueField
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val formJson = Json { ignoreUnknownKeys = true }

@Serializable
data class ContactForm(
    val name: String = "",
    val designation: String = "",
    val phones: List<String> = listOf(""),
    val mobiles: List<String> = listOf(""),
    val emails: List<String> = listOf(""),
    val fax: List<String> = listOf(""),
    val websites: List<String> = listOf(""),
    val addresses: List<String> = listOf(""),
    val supportedServices: List<String> = listOf(""),
) {
    fun toContact(): Contact = Contact(
        name = name.trim().ifBlank { null },
        designation = designation.trim().ifBlank { null },
        phones = phones.clean(),
        mobiles = mobiles.clean(),
        emails = emails.clean(),
        fax = fax.clean(),
        websites = websites.clean(),
        addresses = addresses.clean(),
        supportedServices = supportedServices.clean(),
    )
}

@Serializable
data class OfficeForm(
    val label: String = "",
    val phones: List<String> = listOf(""),
    val mobiles: List<String> = listOf(""),
    val emails: List<String> = listOf(""),
    val fax: List<String> = listOf(""),
    val websites: List<String> = listOf(""),
    val addresses: List<String> = listOf(""),
    val supportedServices: List<String> = listOf(""),
) {
    fun toOffice(): Office = Office(
        label = label.trim().ifBlank { null },
        phones = phones.clean(),
        mobiles = mobiles.clean(),
        emails = emails.clean(),
        fax = fax.clean(),
        websites = websites.clean(),
        addresses = addresses.clean(),
        supportedServices = supportedServices.clean(),
    )
}

val ContactFormListSaver: Saver<List<ContactForm>, String> = Saver(
    save = { formJson.encodeToString(it) },
    restore = { formJson.decodeFromString<List<ContactForm>>(it) },
)

val OfficeFormListSaver: Saver<List<OfficeForm>, String> = Saver(
    save = { formJson.encodeToString(it) },
    restore = { formJson.decodeFromString<List<OfficeForm>>(it) },
)

fun Contact.toForm(): ContactForm = ContactForm(
    name = name.orEmpty(),
    designation = designation.orEmpty(),
    phones = phones,
    mobiles = mobiles,
    emails = emails,
    fax = fax,
    websites = websites,
    addresses = addresses,
    supportedServices = supportedServices,
)

fun Office.toForm(): OfficeForm = OfficeForm(
    label = label.orEmpty(),
    phones = phones,
    mobiles = mobiles,
    emails = emails,
    fax = fax,
    websites = websites,
    addresses = addresses,
    supportedServices = supportedServices,
)

@Composable
fun ContactEditor(
    index: Int,
    form: ContactForm,
    onChange: (ContactForm) -> Unit,
    onRemove: () -> Unit,
) {
    AnitaCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Contact ${index + 1}",
                style = MaterialTheme.typography.titleMedium,
            )
            TextButton(onClick = onRemove) {
                Text("Remove")
            }
        }
        Spacer(Modifier.height(6.dp))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AnitaTextField(
                value = form.name,
                onValueChange = { onChange(form.copy(name = it)) },
                label = "Contact name",
            )
            AnitaTextField(
                value = form.designation,
                onValueChange = { onChange(form.copy(designation = it)) },
                label = "Designation",
            )
            ChannelFields(
                phones = form.phones,
                onPhones = { onChange(form.copy(phones = it)) },
                mobiles = form.mobiles,
                onMobiles = { onChange(form.copy(mobiles = it)) },
                emails = form.emails,
                onEmails = { onChange(form.copy(emails = it)) },
                fax = form.fax,
                onFax = { onChange(form.copy(fax = it)) },
                websites = form.websites,
                onWebsites = { onChange(form.copy(websites = it)) },
                addresses = form.addresses,
                onAddresses = { onChange(form.copy(addresses = it)) },
                services = form.supportedServices,
                onServices = { onChange(form.copy(supportedServices = it)) },
            )
        }
    }
}

@Composable
fun OfficeEditor(
    index: Int,
    form: OfficeForm,
    onChange: (OfficeForm) -> Unit,
    onRemove: () -> Unit,
) {
    AnitaCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Office ${index + 1}",
                style = MaterialTheme.typography.titleMedium,
            )
            TextButton(onClick = onRemove) {
                Text("Remove")
            }
        }
        Spacer(Modifier.height(6.dp))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AnitaTextField(
                value = form.label,
                onValueChange = { onChange(form.copy(label = it)) },
                label = "Office label",
                placeholder = "Head Office, Pune Office, Factory",
            )
            ChannelFields(
                phones = form.phones,
                onPhones = { onChange(form.copy(phones = it)) },
                mobiles = form.mobiles,
                onMobiles = { onChange(form.copy(mobiles = it)) },
                emails = form.emails,
                onEmails = { onChange(form.copy(emails = it)) },
                fax = form.fax,
                onFax = { onChange(form.copy(fax = it)) },
                websites = form.websites,
                onWebsites = { onChange(form.copy(websites = it)) },
                addresses = form.addresses,
                onAddresses = { onChange(form.copy(addresses = it)) },
                services = form.supportedServices,
                onServices = { onChange(form.copy(supportedServices = it)) },
            )
        }
    }
}

@Composable
private fun ChannelFields(
    phones: List<String>,
    onPhones: (List<String>) -> Unit,
    mobiles: List<String>,
    onMobiles: (List<String>) -> Unit,
    emails: List<String>,
    onEmails: (List<String>) -> Unit,
    fax: List<String>,
    onFax: (List<String>) -> Unit,
    websites: List<String>,
    onWebsites: (List<String>) -> Unit,
    addresses: List<String>,
    onAddresses: (List<String>) -> Unit,
    services: List<String>,
    onServices: (List<String>) -> Unit,
) {
    MultiValueField(
        label = "Phone",
        values = phones,
        onValueChange = { index, value -> onPhones(phones.withValue(index, value)) },
        onAdd = { onPhones(phones.plusBlank()) },
        onRemove = { onPhones(phones.without(it)) },
        keyboardType = KeyboardType.Phone,
    )
    MultiValueField(
        label = "Mobile",
        values = mobiles,
        onValueChange = { index, value -> onMobiles(mobiles.withValue(index, value)) },
        onAdd = { onMobiles(mobiles.plusBlank()) },
        onRemove = { onMobiles(mobiles.without(it)) },
        keyboardType = KeyboardType.Phone,
    )
    MultiValueField(
        label = "Email",
        values = emails,
        onValueChange = { index, value -> onEmails(emails.withValue(index, value)) },
        onAdd = { onEmails(emails.plusBlank()) },
        onRemove = { onEmails(emails.without(it)) },
        keyboardType = KeyboardType.Email,
    )
    MultiValueField(
        label = "Fax",
        values = fax,
        onValueChange = { index, value -> onFax(fax.withValue(index, value)) },
        onAdd = { onFax(fax.plusBlank()) },
        onRemove = { onFax(fax.without(it)) },
        keyboardType = KeyboardType.Phone,
    )
    MultiValueField(
        label = "Website",
        values = websites,
        onValueChange = { index, value -> onWebsites(websites.withValue(index, value)) },
        onAdd = { onWebsites(websites.plusBlank()) },
        onRemove = { onWebsites(websites.without(it)) },
        keyboardType = KeyboardType.Uri,
    )
    MultiValueField(
        label = "Address",
        values = addresses,
        onValueChange = { index, value -> onAddresses(addresses.withValue(index, value)) },
        onAdd = { onAddresses(addresses.plusBlank()) },
        onRemove = { onAddresses(addresses.without(it)) },
        singleLine = false,
    )
    MultiValueField(
        label = "Supported service",
        values = services,
        onValueChange = { index, value -> onServices(services.withValue(index, value)) },
        onAdd = { onServices(services.plusBlank()) },
        onRemove = { onServices(services.without(it)) },
    )
}

private fun List<String>.clean(): List<String> =
    map { it.trim() }.filter { it.isNotEmpty() }.distinct()

private fun List<String>.withValue(index: Int, value: String): List<String> =
    toMutableList().also { it[index] = value }

private fun List<String>.plusBlank(): List<String> = this + ""

private fun List<String>.without(index: Int): List<String> =
    filterIndexed { i, _ -> i != index }
