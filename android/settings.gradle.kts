pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "AnitaFieldVisit"
include(":app")

include(":core:domain")
include(":core:data")
include(":core:network")
include(":core:database")
include(":core:security")
include(":core:capture")
include(":core:session")
include(":core:navigation")
include(":core:notifications")
include(":core:ui")

include(":feature:home")
include(":feature:centre")
include(":feature:equipment")
include(":feature:ticket")
include(":feature:observation")
include(":feature:material")
include(":feature:quote")
include(":feature:completion")
include(":feature:notifications")
include(":feature:history")
