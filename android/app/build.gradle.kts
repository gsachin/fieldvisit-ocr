import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
}

fun String.asBuildConfigString(): String =
    "\"" + replace("\\", "\\\\").replace("\"", "\\\"") + "\""

val defaultApiUrl = providers.gradleProperty("ANITA_API_URL").orElse("").get()
val mapsApiKey = providers.gradleProperty("MAPS_API_KEY").orElse("").get()
val allowedApiHosts = providers.gradleProperty("ANITA_ALLOWED_API_HOSTS")
    .orElse(".trycloudflare.com,.anitamedical.com")
    .get()
val certPinHost = providers.gradleProperty("ANITA_CERT_PIN_HOST").orElse("").get()
val certPinSha256 = providers.gradleProperty("ANITA_CERT_PIN_SHA256").orElse("").get()
val oidcEnabled = providers.gradleProperty("ANITA_OIDC_ENABLED").orElse("false").get()
val oidcAuthorizeUrl = providers.gradleProperty("ANITA_OIDC_AUTHORIZE_URL").orElse("").get()
val oidcTokenUrl = providers.gradleProperty("ANITA_OIDC_TOKEN_URL").orElse("").get()
val oidcClientId = providers.gradleProperty("ANITA_OIDC_CLIENT_ID").orElse("").get()
val oidcRedirectUri = providers.gradleProperty("ANITA_OIDC_REDIRECT_URI")
    .orElse("anita://auth/callback").get()
val oidcAudience = providers.gradleProperty("ANITA_OIDC_AUDIENCE").orElse("anita-api").get()

android {
    namespace = "com.anitamedical.fieldvisit"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.anitamedical.fieldvisit"
        minSdk = 26
        targetSdk = 36
        versionCode = 9
        versionName = "0.9.0"

        buildConfigField("String", "DEFAULT_API_URL", defaultApiUrl.asBuildConfigString())
        buildConfigField("String", "MAPS_API_KEY", mapsApiKey.asBuildConfigString())
        buildConfigField("String", "ALLOWED_API_HOSTS", allowedApiHosts.asBuildConfigString())
        buildConfigField("String", "CERT_PIN_HOST", certPinHost.asBuildConfigString())
        buildConfigField("String", "CERT_PIN_SHA256", certPinSha256.asBuildConfigString())
        buildConfigField("Boolean", "USER_OIDC_ENABLED", oidcEnabled)
        buildConfigField("String", "OIDC_AUTHORIZE_URL", oidcAuthorizeUrl.asBuildConfigString())
        buildConfigField("String", "OIDC_TOKEN_URL", oidcTokenUrl.asBuildConfigString())
        buildConfigField("String", "OIDC_CLIENT_ID", oidcClientId.asBuildConfigString())
        buildConfigField("String", "OIDC_REDIRECT_URI", oidcRedirectUri.asBuildConfigString())
        buildConfigField("String", "OIDC_AUDIENCE", oidcAudience.asBuildConfigString())
        manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(project(":core:ui"))
    implementation(project(":core:security"))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.core)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.androidx.datastore.preferences)

    implementation(libs.androidx.camera.core)
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.androidx.camera.view)

    implementation(libs.mlkit.text.recognition)
    implementation(libs.mlkit.text.recognition.devanagari)
    implementation(libs.mlkit.barcode.scanning)

    implementation(libs.play.services.location)
    implementation(libs.play.services.maps)
    implementation(libs.maps.compose)

    implementation(libs.retrofit)
    implementation(libs.retrofit.kotlinx.serialization)
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.play.services)

    testImplementation(libs.junit)
}
