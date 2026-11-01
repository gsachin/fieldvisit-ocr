package com.anitamedical.fieldvisit.sync

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.anitamedical.fieldvisit.AnitaApp

class SyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as AnitaApp).container
        var shouldRetry = false

        container.visitRepository.pending().forEach { visit ->
            container.extractionRepository.uploadVisit(visit)
                .onSuccess { container.visitRepository.markSynced(visit.id) }
                .onFailure {
                    container.visitRepository.markFailed(visit.id)
                    shouldRetry = true
                }
        }

        return if (shouldRetry) Result.retry() else Result.success()
    }
}

class DeleteVisitWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val visitId = inputData.getString(KEY_VISIT_ID) ?: return Result.failure()
        val container = (applicationContext as AnitaApp).container
        return container.extractionRepository.deleteVisit(visitId).fold(
            onSuccess = { Result.success() },
            onFailure = {
                if (runAttemptCount < 5) Result.retry() else Result.failure()
            },
        )
    }

    companion object {
        const val KEY_VISIT_ID = "visit_id"
    }
}

object SyncScheduler {
    private const val WORK_NAME = "anita-visit-sync"

    fun enqueue(context: Context, replace: Boolean = false) {
        val request = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build(),
            )
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_NAME,
            if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP,
            request,
        )
    }

    fun enqueueDelete(context: Context, visitId: String) {
        val request = OneTimeWorkRequestBuilder<DeleteVisitWorker>()
            .setInputData(workDataOf(DeleteVisitWorker.KEY_VISIT_ID to visitId))
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build(),
            )
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            "anita-visit-delete-$visitId",
            ExistingWorkPolicy.KEEP,
            request,
        )
    }
}
