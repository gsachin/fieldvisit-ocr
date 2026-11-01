package com.anitamedical.fieldvisit.location

import android.annotation.SuppressLint
import android.content.Context
import android.location.Geocoder
import android.location.Location
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

data class Place(
    val latitude: Double,
    val longitude: Double,
    val label: String?,
)

class LocationService(context: Context) {
    private val appContext = context.applicationContext
    private val client = LocationServices.getFusedLocationProviderClient(appContext)

    @SuppressLint("MissingPermission")
    suspend fun currentLocation(): Location? = runCatching {
        client.getCurrentLocation(
            Priority.PRIORITY_HIGH_ACCURACY,
            CancellationTokenSource().token,
        ).await()
    }.getOrNull()

    @Suppress("DEPRECATION")
    suspend fun describe(latitude: Double, longitude: Double): String? =
        withContext(Dispatchers.IO) {
            runCatching {
                val geocoder = Geocoder(appContext, Locale.getDefault())
                if (!Geocoder.isPresent()) return@runCatching null
                geocoder.getFromLocation(latitude, longitude, 1)
                    ?.firstOrNull()
                    ?.getAddressLine(0)
            }.getOrNull()
        }

    @Suppress("DEPRECATION")
    suspend fun geocode(address: String): Place? = withContext(Dispatchers.IO) {
        if (address.isBlank()) return@withContext null
        runCatching {
            val geocoder = Geocoder(appContext, Locale.getDefault())
            if (!Geocoder.isPresent()) return@runCatching null
            geocoder.getFromLocationName(address, 1)
                ?.firstOrNull()
                ?.let { location ->
                    Place(
                        latitude = location.latitude,
                        longitude = location.longitude,
                        label = location.getAddressLine(0),
                    )
                }
        }.getOrNull()
    }
}
