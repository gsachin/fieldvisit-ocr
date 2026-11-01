package com.anitamedical.fieldvisit.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface VisitDao {
    @Query("SELECT * FROM visits ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<VisitEntity>>

    @Query("SELECT * FROM visits WHERE id = :id")
    suspend fun get(id: String): VisitEntity?

    @Query("SELECT * FROM visits WHERE id = :id")
    fun observe(id: String): Flow<VisitEntity?>

    @Query("SELECT * FROM visits WHERE syncState != 'synced' ORDER BY createdAt ASC LIMIT 50")
    suspend fun pending(): List<VisitEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(visit: VisitEntity)

    @Query("DELETE FROM visits WHERE id = :id")
    suspend fun delete(id: String)

    @Query("UPDATE visits SET syncState = :state WHERE id = :id")
    suspend fun updateSyncState(id: String, state: String)

    @Query("SELECT COUNT(*) FROM visits WHERE createdAt >= :since")
    fun observeCountSince(since: Long): Flow<Int>

    @Query("SELECT COUNT(*) FROM visits WHERE syncState != 'synced'")
    fun observePendingCount(): Flow<Int>
}
