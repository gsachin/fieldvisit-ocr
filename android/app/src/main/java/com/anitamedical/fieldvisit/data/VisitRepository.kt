package com.anitamedical.fieldvisit.data

import com.anitamedical.fieldvisit.db.SyncState
import com.anitamedical.fieldvisit.db.VisitDao
import com.anitamedical.fieldvisit.db.VisitEntity
import java.util.Calendar
import kotlinx.coroutines.flow.Flow

class VisitRepository(private val dao: VisitDao) {
    fun observeVisits(): Flow<List<VisitEntity>> = dao.observeAll()

    fun observePendingCount(): Flow<Int> = dao.observePendingCount()

    fun observeTodayCount(): Flow<Int> = dao.observeCountSince(startOfToday())

    suspend fun get(id: String): VisitEntity? = dao.get(id)

    fun observeVisit(id: String): Flow<VisitEntity?> = dao.observe(id)

    suspend fun save(visit: VisitEntity) = dao.upsert(visit)

    suspend fun delete(id: String) = dao.delete(id)

    suspend fun pending(): List<VisitEntity> = dao.pending()

    suspend fun markSynced(id: String) = dao.updateSyncState(id, SyncState.SYNCED)

    suspend fun markFailed(id: String) = dao.updateSyncState(id, SyncState.FAILED)

    private fun startOfToday(): Long = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis
}
