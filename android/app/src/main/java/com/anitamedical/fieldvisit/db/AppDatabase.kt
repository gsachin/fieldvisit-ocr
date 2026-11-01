package com.anitamedical.fieldvisit.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(entities = [VisitEntity::class], version = 5, exportSchema = false)
abstract class AppDatabase : RoomDatabase() {
    abstract fun visitDao(): VisitDao

    companion object {
        @Volatile
        private var instance: AppDatabase? = null

        private val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE visits ADD COLUMN locality TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN verificationJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN autoFixesJson TEXT")
            }
        }

        private val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE visits ADD COLUMN contactsJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN officesJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN mobileNumbersJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN faxNumbersJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN supportedServicesJson TEXT")
            }
        }

        private val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE visits ADD COLUMN company TEXT")
            }
        }

        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE visits ADD COLUMN phoneNumbersJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN emailsJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN addressesJson TEXT")
                db.execSQL("ALTER TABLE visits ADD COLUMN websitesJson TEXT")
            }
        }

        fun get(context: Context): AppDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(
                context.applicationContext,
                AppDatabase::class.java,
                "anita_visits.db",
            )
                .addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5)
                .build()
                .also { instance = it }
        }
    }
}
