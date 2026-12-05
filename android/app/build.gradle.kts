import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Assinatura de release: lida de android/keystore.properties (no computador) ou de variáveis
// de ambiente (no GitHub Actions). Sem elas, o build de release sai sem assinatura.
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun signingValue(key: String, env: String): String? =
    (keystoreProps.getProperty(key) ?: System.getenv(env))?.takeIf { it.isNotBlank() }

val storeFilePath = signingValue("storeFile", "PITOU_KEYSTORE_PATH")

android {
    namespace = "br.com.pitou.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "br.com.pitou.app"
        minSdk = 26
        targetSdk = 36
        versionCode = (System.getenv("PITOU_VERSION_CODE") ?: "1").toInt()
        versionName = "1.0.0"
        // Endereço do site carregado pelo app. Pode ser trocado para testar outro ambiente.
        buildConfigField("String", "SITE_URL", "\"${System.getenv("PITOU_SITE_URL") ?: "https://pitou.com.br"}\"")
    }

    signingConfigs {
        if (storeFilePath != null) {
            create("release") {
                storeFile = file(storeFilePath)
                storePassword = signingValue("storePassword", "PITOU_KEYSTORE_PASSWORD")
                keyAlias = signingValue("keyAlias", "PITOU_KEY_ALIAS")
                keyPassword = signingValue("keyPassword", "PITOU_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (storeFilePath != null) signingConfig = signingConfigs.getByName("release")
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    jvmToolchain(17)
}
