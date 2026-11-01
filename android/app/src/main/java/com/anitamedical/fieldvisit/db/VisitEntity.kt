package com.anitamedical.fieldvisit.db

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "visits")
data class VisitEntity(
    @PrimaryKey val id: String,
    val employeeId: String? = null,
    val employeeName: String? = null,
    val name: String? = null,
    val company: String? = null,
    val phoneNumber: String? = null,
    val email: String? = null,
    val designation: String? = null,
    val address: String? = null,
    val phoneNumbersJson: String? = null,
    val emailsJson: String? = null,
    val addressesJson: String? = null,
    val websitesJson: String? = null,
    val contactsJson: String? = null,
    val officesJson: String? = null,
    val mobileNumbersJson: String? = null,
    val faxNumbersJson: String? = null,
    val supportedServicesJson: String? = null,
    val city: String? = null,
    val state: String? = null,
    val country: String? = null,
    val locality: String? = null,
    val verificationJson: String? = null,
    val autoFixesJson: String? = null,
    val rawOcr: String? = null,
    val ocrConfidence: Float? = null,
    val mobileLat: Double? = null,
    val mobileLon: Double? = null,
    val mobileAccuracy: Float? = null,
    val addressLat: Double? = null,
    val addressLon: Double? = null,
    val matchedAddress: String? = null,
    val capturedAt: String? = null,
    val submittedAt: String? = null,
    val modelName: String? = null,
    val promptVersion: String? = null,
    val warningsJson: String? = null,
    val syncState: String = SyncState.PENDING,
    val imagePath: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
)

object SyncState {
    const val PENDING = "pending"
    const val SYNCED = "synced"
    const val FAILED = "failed"
}
