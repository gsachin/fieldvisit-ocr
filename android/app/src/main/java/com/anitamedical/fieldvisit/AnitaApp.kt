package com.anitamedical.fieldvisit

import android.app.Application

class AnitaApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
