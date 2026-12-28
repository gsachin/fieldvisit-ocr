package com.anitamedical.fieldvisit.util

import java.util.Locale

// Shared Indian identifier validation for the Android forms. Mirrors the
// backend rules in backend/app/finance/gst.py and backend/app/address_fields.py
// so the app shows the same specific message the API would return.
//
// GSTIN (GSTN structure): 2-digit state code (01-38) + 10-character PAN +
// 13th entity/registration code (1-9, A-Z) + 14th 'Z' + 15th mod-36 check digit.
// PAN (Income Tax Department): five letters + four digits + one letter;
// 4th character holder type (A, B, C, F, G, H, J, L, P, T), digits 6-9 not
// 0000, 10th letter check digit.
// PIN (India Post): exactly 6 numeric digits, first digit 1-9.

const val PAN_HOLDER_TYPE_CODES = "ABCFGHJLPT"
private const val GSTIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
private val VALID_GST_STATE_CODES: Set<String> =
    (1..38).map { it.toString().padStart(2, '0') }.toSet()

fun normalizePanInput(raw: String?): String =
    raw.orEmpty()
        .filter { it in 'A'..'Z' || it in 'a'..'z' || it in '0'..'9' }
        .uppercase(Locale.ROOT)

fun normalizeGstinInput(raw: String?): String =
    raw.orEmpty()
        .filter { it in 'A'..'Z' || it in 'a'..'z' || it in '0'..'9' }
        .uppercase(Locale.ROOT)

fun gstinChecksum(firstFourteen: String): Char {
    var total = 0
    firstFourteen.forEachIndexed { index, char ->
        val value = GSTIN_ALPHABET.indexOf(char)
        val product = value * if (index % 2 == 0) 1 else 2
        total += product / 36 + product % 36
    }
    return GSTIN_ALPHABET[(36 - total % 36) % 36]
}

fun panValidationError(raw: String?, required: Boolean = false): String? {
    val normalized = normalizePanInput(raw)
    if (normalized.isEmpty()) {
        return if (required) "PAN is required." else null
    }
    if (normalized.length != 10) {
        return "PAN must be exactly 10 characters (currently ${normalized.length})."
    }
    if (normalized.take(5).any { it !in 'A'..'Z' }) {
        return "PAN characters 1-5 must be letters (A-Z)."
    }
    if (normalized[3] !in PAN_HOLDER_TYPE_CODES) {
        return "PAN 4th character must be a valid holder type " +
            "(A, B, C, F, G, H, J, L, P or T); got '${normalized[3]}'."
    }
    if (normalized.substring(5, 9).any { it !in '0'..'9' }) {
        return "PAN characters 6-9 must be digits (0-9)."
    }
    if (normalized.substring(5, 9) == "0000") {
        return "PAN characters 6-9 cannot be 0000."
    }
    if (normalized[9] !in 'A'..'Z') {
        return "PAN character 10 must be a letter (A-Z)."
    }
    return null
}

fun gstinValidationError(raw: String?, required: Boolean = false): String? {
    val normalized = normalizeGstinInput(raw)
    if (normalized.isEmpty()) {
        return if (required) "GSTIN is required." else null
    }
    if (normalized.length != 15) {
        return "GSTIN must be exactly 15 characters (currently ${normalized.length})."
    }
    val stateCode = normalized.substring(0, 2)
    if (stateCode.any { it !in '0'..'9' }) {
        return "GSTIN first 2 characters must be the numeric state code " +
            "(e.g., 27 for Maharashtra)."
    }
    if (stateCode !in VALID_GST_STATE_CODES) {
        return "GSTIN state code '$stateCode' is not a valid GST state code."
    }
    val panError = panValidationError(normalized.substring(2, 12))
    if (panError != null) {
        return "GSTIN characters 3-12 are not a valid PAN: $panError"
    }
    val entityCode = normalized[12]
    if (!(entityCode in '1'..'9' || entityCode in 'A'..'Z')) {
        return "GSTIN 13th character must be the entity/registration code (1-9 or A-Z)."
    }
    if (normalized[13] != 'Z') {
        return "GSTIN 14th character must be 'Z'."
    }
    val expected = gstinChecksum(normalized.substring(0, 14))
    if (normalized[14] != expected) {
        return "GSTIN check digit (15th character) is invalid; " +
            "expected '$expected' for the first 14 characters."
    }
    return null
}

fun pinValidationError(raw: String?, required: Boolean = false): String? {
    val pin = raw.orEmpty().trim()
    if (pin.isEmpty()) {
        return if (required) "PIN code is required." else null
    }
    if (pin.any { it !in '0'..'9' }) {
        return "PIN code must contain only digits (0-9)."
    }
    if (pin.length != 6) {
        return "PIN code must be exactly 6 digits (currently ${pin.length})."
    }
    if (pin.startsWith("0")) {
        return "PIN code must start with a digit from 1 to 9."
    }
    return null
}

fun isValidPin(raw: String?): Boolean = pinValidationError(raw, required = true) == null
