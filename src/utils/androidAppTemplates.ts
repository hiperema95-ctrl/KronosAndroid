/**
 * Native Android App Shell (AndroidManifest.xml, Gradle Kotlin DSL, FileProvider XML,
 * and Kotlin SDL3 Activity + Virtual Gamepad + SAF Picker + DisplayManager TV Mode)
 * for KronosAndroid (sonicnext-dev/MarathonRecomp v1.0.0).
 */

export interface KronosAndroidTemplateParams {
  appName: string;
  applicationId: string;
  appVersion: string;
  minSdk: 29 | 30 | 31;
  rendererBackend: 'vulkan-1.3-native' | 'vulkan-1.1-compat';
  adaptiveRefreshMode: 'adaptive-120hz-fg' | '90hz-smooth' | '60hz-locked' | 'unlocked-max';
  enableAdpfThermalGuardian: boolean;
  enableVulkanFsr: boolean;
  enableVirtualGamepad: boolean;
  enableDirectXisoImport: boolean;
  enableExternalStorageAccess: boolean;
  signingMode: 'debug-sideload' | 'release-keystore';
}

export function generateAndroidManifestXml(p: KronosAndroidTemplateParams): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Hardware requirements: 64-bit ARMv8 + Vulkan 1.1+ -->
    <uses-feature android:name="android.hardware.vulkan.level" android:version="1" android:required="true" />
    <uses-feature android:name="android.hardware.vulkan.version" android:version="0x401000" android:required="true" />
    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
    <uses-feature android:name="android.hardware.gamepad" android:required="false" />

    <!-- Local LAN/Hotspot 2P Web Controller & optional UpdateChecker -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />

    <!-- Haptics & Controller Rumble -->
    <uses-permission android:name="android.permission.VIBRATE" />

    <!-- Keep screen active during gameplay -->
    <uses-permission android:name="android.permission.WAKE_LOCK" />
${p.enableExternalStorageAccess ? `
    <!-- Optional direct .xiso / mod folder access via Storage Access Framework + legacy Android 10 -->
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />` : ''}

    <application
        android:allowBackup="false"
        android:appCategory="game"
        android:extractNativeLibs="true"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:isGame="true"
        android:label="${p.appName}"
        android:largeHeap="true"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Black.NoTitleBar.Fullscreen"
        android:usesCleartextTraffic="true"
        tools:targetApi="35">

        <!-- Android Game Mode API (Android 12+): enables PERFORMANCE / BATTERY / STANDARD hints -->
        <meta-data
            android:name="android.game_mode_config"
            android:resource="@xml/game_mode_config" />

        <activity
            android:name=".KronosActivity"
            android:configChanges="keyboard|keyboardHidden|navigation|orientation|screenLayout|screenSize|smallestScreenSize|uiMode|density|layoutDirection|locale"
            android:exported="true"
            android:launchMode="singleTask"
            android:resizeableActivity="false"
            android:screenOrientation="sensorLandscape">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />
            </intent-filter>
${p.enableDirectXisoImport ? `
            <!-- Direct .xiso / .iso open intent from Android Files / ZArchiver -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="content" android:mimeType="*/*" android:pathPattern=".*\\.xiso" />
                <data android:scheme="content" android:mimeType="*/*" android:pathPattern=".*\\.iso" />
            </intent-filter>` : ''}
        </activity>

        <!-- FileProvider for 10-second compact diagnostic LOG sharing via native Android Share Sheet -->
        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="${p.applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`;
}

export function generateGradleSettingsKts(p: KronosAndroidTemplateParams): string {
  return `pluginManagement {
    repositories {
        google()
        maven {
            name = "GoogleMavenCentralMirror"
            url = uri("https://maven-central.storage-download.googleapis.com/maven2/")
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        maven {
            name = "GoogleMavenCentralMirror"
            url = uri("https://maven-central.storage-download.googleapis.com/maven2/")
        }
        mavenCentral()
    }
}

rootProject.name = "${p.appName}"
include(":app")
`;
}

export function generateAppBuildGradleKts(p: KronosAndroidTemplateParams): string {
  return `plugins {
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.0.21"
}

android {
    namespace = "${p.applicationId}"
    compileSdk = 35
    ndkVersion = "27.2.12479018"

    defaultConfig {
        applicationId = "${p.applicationId}"
        minSdk = ${p.minSdk}
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1)
        versionName = "${p.appVersion}"

        ndk {
            abiFilters += listOf("arm64-v8a")
        }

        buildConfigField("String", "ADAPTIVE_REFRESH_MODE", "\\"${p.adaptiveRefreshMode}\\"")
        buildConfigField("String", "RENDERER_BACKEND", "\\"${p.rendererBackend}\\"")
        buildConfigField("boolean", "ENABLE_ADPF_GUARDIAN", "${p.enableAdpfThermalGuardian}")
        buildConfigField("boolean", "ENABLE_VULKAN_FSR", "${p.enableVulkanFsr}")
        buildConfigField("boolean", "ENABLE_DIRECT_XISO", "${p.enableDirectXisoImport}")
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true
            pickFirsts += listOf("**/libc++_shared.so", "**/libSDL3.so")
        }
        resources {
            excludes += listOf("META-INF/LICENSE*", "META-INF/NOTICE*")
        }
    }

    signingConfigs {
        create("ciRelease") {
            val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "kronos"
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            signingConfig = if (!System.getenv("ANDROID_KEYSTORE_PATH").isNullOrBlank()) {
                signingConfigs.getByName("ciRelease")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            isDebuggable = true
            isJniDebuggable = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    sourceSets {
        getByName("main") {
            jniLibs.srcDirs("src/main/jniLibs")
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.documentfile:documentfile:1.0.1")
}
`;
}

export function generateFilePathsXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <external-files-path name="marathon_root" path="MarathonRecomp/" />
    <external-files-path name="marathon_logs" path="MarathonRecomp/Logs/" />
    <files-path name="internal_logs" path="MarathonRecomp/Logs/" />
    <cache-path name="shared_cache" path="." />
</paths>
`;
}

export function generateGameModeConfigXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12+ Game Mode API declaration (replaces iOS LSSupportsGameMode + ProMotion hints) -->
<game-mode-config
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:supportsBatteryGameMode="true"
    android:supportsPerformanceGameMode="true" />
`;
}

export function generateKronosActivityKt(p: KronosAndroidTemplateParams): string {
  return `package ${p.applicationId}

import android.app.Activity
import android.app.GameManager
import android.app.Presentation
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.hardware.display.DisplayManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.util.Log
import android.view.Display
import android.view.InputDevice
import android.view.MotionEvent
import android.view.Surface
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.core.content.FileProvider
import org.libsdl.app.SDLActivity
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * KronosAndroid Main Activity (Clean-Room Android Port of MarathonRecomp v1.0.0)
 *
 * Bridges all native Android subsystems to C++ (libMarathonRecomp.so):
 * - Adaptive Refresh Rate (60/90/120/144Hz via Display.Mode + Surface.setFrameRate + AChoreographer)
 * - Android Game Mode API (GameManager) & ADPF thermal/performance hints
 * - Storage Access Framework (SAF) direct .xiso/.iso & separate 7-pack DLC picker (zero PC unpack!)
 * - Low-latency Sonic '06 Action-Gauge direct MotionEvent touch controller (Sonic/Shadow/Silver themes)
 * - External Display / TV Mode via DisplayManager + Presentation with 4-second AMOLED blackout
 * - VibratorManager + InputDevice dual-motor controller rumble
 * - Native Share Sheet for 10-second compact diagnostic LOG snapshots
 */
class KronosActivity : SDLActivity() {

    companion object {
        private const val TAG = "KronosAndroid"
        private const val REQ_PICK_FILE = 4061
        private const val REQ_PICK_MULTI_FILE = 4062
        private const val REQ_PICK_FOLDER = 4063

        @Volatile
        private var activeInstance: KronosActivity? = null

        @JvmStatic
        fun getInstance(): KronosActivity? = activeInstance

        // Native JNI hooks implemented in android/os/android_platform.cpp & android_virtual_controller.cpp
        @JvmStatic external fun nativeOnActivityLifecycle(suspended: Boolean)
        @JvmStatic external fun nativeOnDisplayMetricsChanged(maxRefreshHz: Int, activeRefreshHz: Int, gameMode: Int)
        @JvmStatic external fun nativeOnVirtualPadState(
            buttons: Int,
            lt: Int,
            rt: Int,
            lx: Int,
            ly: Int,
            rx: Int,
            ry: Int
        )
        @JvmStatic external fun nativeOnTVModeChanged(active: Boolean)

        // Called from C++ (android/nfd_android.cpp) on background/installer thread
        @JvmStatic
        fun pickDocumentsBlocking(folderMode: Boolean, allowMultiple: Boolean, pickerMode: Int): Array<String> {
            val act = activeInstance ?: return emptyArray()
            return act.runSafPickerBlocking(folderMode, allowMultiple, pickerMode)
        }

        // Called from C++ (android/os/android_platform.cpp)
        @JvmStatic
        fun getWritableUserRoot(): String {
            val act = activeInstance ?: return "/data/local/tmp/MarathonRecomp"
            val ext = act.getExternalFilesDir(null) ?: act.filesDir
            val root = File(ext, "MarathonRecomp")
            if (!root.exists()) root.mkdirs()
            return root.absolutePath
        }

        // Called from C++ (android/os/android_platform.cpp) to request 60/90/120/144Hz Display.Mode
        @JvmStatic
        fun applyAdaptiveRefreshRate(targetHz: Float) {
            val act = activeInstance ?: return
            act.runOnUiThread {
                act.setPreferredRefreshRate(targetHz)
            }
        }

        // Called from C++ (android/android_virtual_controller.cpp) for touch/device + gamepad haptics
        @JvmStatic
        fun triggerHapticRumble(lowFreq: Int, highFreq: Int, durationMs: Int) {
            val act = activeInstance ?: return
            act.performHapticPulse(lowFreq, highFreq, durationMs)
        }

        // Called from C++ (android/android_virtual_controller.cpp) to update theme / visibility
        @JvmStatic
        fun updateVirtualControllerUi(visible: Boolean, theme: Int) {
            val act = activeInstance ?: return
            act.runOnUiThread {
                act.gamepadOverlay?.updateState(visible, theme)
            }
        }

        // Called from C++ (android/os/android_platform.cpp) to share 10s diagnostic LOG via Android Share Sheet
        @JvmStatic
        fun shareDiagnosticLog(filePath: String) {
            val act = activeInstance ?: return
            act.runOnUiThread {
                act.launchShareSheet(File(filePath))
            }
        }

        // Called from C++ (android/curl_android_stub.cpp)
        @JvmStatic
        fun openExternalUrl(url: String) {
            val act = activeInstance ?: return
            act.runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    act.startActivity(intent)
                } catch (e: Exception) {
                    Log.w(TAG, "openExternalUrl failed: \${e.message}")
                }
            }
        }

        // Called from C++ (android/curl_android_stub.cpp) for UpdateChecker HTTP GET
        @JvmStatic
        fun httpGetBytes(urlStr: String, userAgent: String?): ByteArray? {
            return try {
                val conn = URL(urlStr).openConnection() as HttpURLConnection
                conn.requestMethod = "GET"
                conn.connectTimeout = 8000
                conn.readTimeout = 10000
                conn.instanceFollowRedirects = true
                if (!userAgent.isNullOrBlank()) {
                    conn.setRequestProperty("User-Agent", userAgent)
                }
                if (conn.responseCode in 200..299) {
                    conn.inputStream.use { it.readBytes() }
                } else {
                    null
                }
            } catch (e: Exception) {
                Log.w(TAG, "httpGetBytes error: \${e.message}")
                null
            }
        }

        @JvmStatic
        fun getSystemLanguageTag(): String {
            return Locale.getDefault().toLanguageTag()
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var gamepadOverlay: KronosVirtualGamepadView? = null
    private var blackoutOverlay: View? = null
    private var tvPresentation: KronosTVPresentation? = null
    private var displayManager: DisplayManager? = null

    private var safLatch: CountDownLatch? = null
    private var safResults: Array<String> = emptyArray()
    private var currentPickerMode: Int = 0

    private val displayListener = object : DisplayManager.DisplayListener {
        override fun onDisplayAdded(displayId: Int) = refreshExternalDisplays()
        override fun onDisplayRemoved(displayId: Int) = refreshExternalDisplays()
        override fun onDisplayChanged(displayId: Int) = reportDisplayMetrics()
    }

    private val blackoutRunnable = Runnable {
        if (tvPresentation != null && hasPhysicalGamepadConnected()) {
            blackoutOverlay?.visibility = View.VISIBLE
        }
    }

    override fun getLibraries(): Array<String> {
        val libDir = applicationInfo?.nativeLibraryDir
        val hasSharedSdl = libDir != null && File(libDir, "libSDL3.so").exists()
        return if (hasSharedSdl) {
            arrayOf("c++_shared", "SDL3", "MarathonRecomp")
        } else {
            arrayOf("c++_shared", "MarathonRecomp")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activeInstance = this

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveCutoutMode()

        // Ensure MarathonRecomp user directory tree exists immediately
        val root = File(getWritableUserRoot())
        File(root, "game").mkdirs()
        File(root, "dlc").mkdirs()
        File(root, "mods").mkdirs()
        File(root, "Logs").mkdirs()

        displayManager = getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
        displayManager?.registerDisplayListener(displayListener, mainHandler)

        installOverlays()
        reportDisplayMetrics()
        refreshExternalDisplays()
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveCutoutMode()
        nativeOnActivityLifecycle(false)
        reportDisplayMetrics()
    }

    override fun onPause() {
        nativeOnActivityLifecycle(true)
        super.onPause()
    }

    override fun onDestroy() {
        displayManager?.unregisterDisplayListener(displayListener)
        tvPresentation?.dismiss()
        tvPresentation = null
        if (activeInstance === this) activeInstance = null
        super.onDestroy()
    }

    private fun applyImmersiveCutoutMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { ctrl ->
                ctrl.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                ctrl.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                )
        }
    }

    private fun installOverlays() {
        val rootLayout = mLayout ?: return
        val gp = KronosVirtualGamepadView(this)
        gamepadOverlay = gp
        rootLayout.addView(
            gp,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        // Pure AMOLED #000000 blackout surface for TV Mode battery saving
        val blackout = View(this).apply {
            setBackgroundColor(Color.BLACK)
            visibility = View.GONE
            setOnClickListener {
                visibility = View.GONE
                scheduleAmoleBlackoutIfNeeded()
            }
        }
        blackoutOverlay = blackout
        rootLayout.addView(
            blackout,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
    }

    private fun scheduleAmoleBlackoutIfNeeded() {
        mainHandler.removeCallbacks(blackoutRunnable)
        if (tvPresentation != null && hasPhysicalGamepadConnected()) {
            mainHandler.postDelayed(blackoutRunnable, 4000L)
        }
    }

    private fun hasPhysicalGamepadConnected(): Boolean {
        for (id in InputDevice.getDeviceIds()) {
            val dev = InputDevice.getDevice(id) ?: continue
            val src = dev.sources
            if ((src and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
                (src and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
            ) {
                return true
            }
        }
        return false
    }

    private fun reportDisplayMetrics() {
        @Suppress("DEPRECATION")
        val disp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display else windowManager.defaultDisplay
        var maxHz = 60
        var activeHz = 60
        if (disp != null) {
            activeHz = disp.refreshRate.toInt().coerceAtLeast(60)
            for (m in disp.supportedModes) {
                maxHz = max(maxHz, m.refreshRate.toInt())
            }
        }
        var gameMode = 1 // STANDARD
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val gm = getSystemService(GameManager::class.java)
            if (gm != null) {
                gameMode = gm.gameMode
            }
        }
        nativeOnDisplayMetricsChanged(maxHz, activeHz, gameMode)
    }

    private fun setPreferredRefreshRate(targetHz: Float) {
        @Suppress("DEPRECATION")
        val disp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display else windowManager.defaultDisplay
        if (disp != null) {
            val currentMode = disp.mode
            val bestMode = disp.supportedModes
                .filter { it.physicalWidth == currentMode.physicalWidth && it.physicalHeight == currentMode.physicalHeight }
                .minByOrNull { kotlin.math.abs(it.refreshRate - targetHz) }
            if (bestMode != null) {
                val attrs = window.attributes
                if (attrs.preferredDisplayModeId != bestMode.modeId) {
                    attrs.preferredDisplayModeId = bestMode.modeId
                    window.attributes = attrs
                }
            }
        }

        // Android 11+ Surface.setFrameRate() for seamless VRR / LTPO refresh pacing
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val surf = (mSurface as? SurfaceView)?.holder?.surface
            if (surf != null && surf.isValid) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        surf.setFrameRate(
                            targetHz,
                            Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE,
                            Surface.CHANGE_FRAME_RATE_ONLY_IF_SEAMLESS
                        )
                    } else {
                        surf.setFrameRate(targetHz, Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE)
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Surface.setFrameRate failed: \${e.message}")
                }
            }
        }
    }

    private fun refreshExternalDisplays() {
        val dm = displayManager ?: return
        val presDisplays = dm.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)
        if (presDisplays.isNotEmpty()) {
            if (tvPresentation == null) {
                try {
                    tvPresentation = KronosTVPresentation(this, presDisplays[0]).also { it.show() }
                    nativeOnTVModeChanged(true)
                    scheduleAmoleBlackoutIfNeeded()
                } catch (e: Exception) {
                    Log.w(TAG, "External Display Presentation failed: \${e.message}")
                }
            }
        } else if (tvPresentation != null) {
            tvPresentation?.dismiss()
            tvPresentation = null
            blackoutOverlay?.visibility = View.GONE
            mainHandler.removeCallbacks(blackoutRunnable)
            nativeOnTVModeChanged(false)
        }
    }

    private fun performHapticPulse(lowFreq: Int, highFreq: Int, durationMs: Int) {
        val amp = max(lowFreq, highFreq).coerceIn(0, 255)
        if (amp == 0) return

        // 1. Forward dual-motor rumble to connected physical gamepads (Android 12+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            for (id in InputDevice.getDeviceIds()) {
                val dev = InputDevice.getDevice(id) ?: continue
                if ((dev.sources and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD) {
                    val vm = dev.vibratorManager
                    if (vm.vibratorIds.isNotEmpty()) {
                        vm.defaultVibrator.vibrate(
                            VibrationEffect.createOneShot(durationMs.toLong().coerceIn(15L, 250L), amp)
                        )
                    }
                }
            }
        }

        // 2. Device tactile actuator fallback for touch gameplay
        if (!hasPhysicalGamepadConnected()) {
            val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            if (vib.hasVibrator()) {
                vib.vibrate(VibrationEffect.createOneShot(durationMs.toLong().coerceIn(12L, 80L), amp))
            }
        }
    }

    private fun launchShareSheet(file: File) {
        if (!file.exists()) return
        try {
            val uri = FileProvider.getUriForFile(this, "\${packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, "KronosAndroid Diagnostic Log")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(intent, "Condividi Log KronosAndroid"))
        } catch (e: Exception) {
            Log.e(TAG, "Share sheet error: \${e.message}")
        }
    }

    private fun runSafPickerBlocking(folderMode: Boolean, allowMultiple: Boolean, pickerMode: Int): Array<String> {
        currentPickerMode = pickerMode
        safResults = emptyArray()
        val latch = CountDownLatch(1)
        safLatch = latch

        runOnUiThread {
            // Fast zero-copy check: if user placed .xiso/.iso directly in Android/data/.../files/MarathonRecomp/
            if (!folderMode && pickerMode == 1) {
                val localIso = findLocalXisoInSandbox()
                if (localIso != null) {
                    safResults = arrayOf(localIso.absolutePath)
                    latch.countDown()
                    return@runOnUiThread
                }
            }

            val intent = if (folderMode) {
                Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
            } else {
                Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
            }

            val reqCode = when {
                folderMode -> REQ_PICK_FOLDER
                allowMultiple -> REQ_PICK_MULTI_FILE
                else -> REQ_PICK_FILE
            }
            try {
                startActivityForResult(intent, reqCode)
            } catch (e: Exception) {
                Log.e(TAG, "SAF picker launch failed: \${e.message}")
                latch.countDown()
            }
        }

        latch.await(180, TimeUnit.SECONDS)
        return safResults
    }

    private fun findLocalXisoInSandbox(): File? {
        val root = File(getWritableUserRoot())
        val dirs = listOf(root, File(root, "imports/game"))
        for (dir in dirs) {
            dir.listFiles()?.firstOrNull {
                it.isFile && (it.name.endsWith(".xiso", true) || it.name.endsWith(".iso", true))
            }?.let { return it }
        }
        return null
    }

    @Deprecated("Handled for SDLActivity SAF bridge")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_PICK_FILE || requestCode == REQ_PICK_MULTI_FILE || requestCode == REQ_PICK_FOLDER) {
            val resolved = mutableListOf<String>()
            if (resultCode == Activity.RESULT_OK && data != null) {
                val uris = mutableListOf<Uri>()
                data.clipData?.let { clip ->
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i)?.uri?.let { uris.add(it) }
                    }
                } ?: data.data?.let { uris.add(it) }

                for (uri in uris) {
                    try {
                        contentResolver.takePersistableUriPermission(
                            uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                        )
                    } catch (_: Exception) { }

                    val staged = stageUriForNativeAccess(uri, requestCode == REQ_PICK_FOLDER)
                    if (!staged.isNullOrBlank()) resolved.add(staged)
                }
            }
            safResults = resolved.toTypedArray()
            safLatch?.countDown()
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
    }

    private fun stageUriForNativeAccess(uri: Uri, isTree: Boolean): String? {
        if (isTree) {
            // Resolve primary external storage path when available (e.g., primary:Documents/DLC)
            val docId = DocumentsContract.getTreeDocumentId(uri)
            if (docId.startsWith("primary:")) {
                val rel = docId.removePrefix("primary:")
                return "/storage/emulated/0/\$rel"
            }
            return uri.toString()
        }

        // For 6.5+ GB .xiso files, return direct proc/self/fd path when supported (zero disk copy!)
        val fileName = queryDisplayName(uri) ?: "imported_file.bin"
        val isLargeXiso = fileName.endsWith(".xiso", true) || fileName.endsWith(".iso", true)
        if (isLargeXiso) {
            try {
                val pfd = contentResolver.openFileDescriptor(uri, "r")
                if (pfd != null) {
                    val fd = pfd.detachFd()
                    return "/proc/self/fd/\$fd"
                }
            } catch (e: Exception) {
                Log.w(TAG, "Direct fd open fallback to staging copy: \${e.message}")
            }
        }

        val sub = if (currentPickerMode == 2) "imports/dlc" else "imports/game"
        val destDir = File(getWritableUserRoot(), sub).apply { mkdirs() }
        val destFile = File(destDir, fileName)
        return try {
            contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(destFile).use { output ->
                    input.copyTo(output, bufferSize = 256 * 1024)
                }
            }
            destFile.absolutePath
        } catch (e: Exception) {
            Log.e(TAG, "SAF stage error: \${e.message}")
            null
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) return c.getString(0)
        }
        return uri.lastPathSegment
    }
}

/**
 * External Display / TV Mode Presentation (USB-C DisplayPort / HDMI / Miracast)
 */
class KronosTVPresentation(context: Context, display: Display) : Presentation(context, display) {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val container = FrameLayout(context).apply {
            setBackgroundColor(Color.BLACK)
        }
        setContentView(container)
    }
}

/**
 * Low-latency direct MotionEvent Sonic '06 Action-Gauge Virtual Controller Overlay.
 * Supports Sonic (Cobalt Blue), Shadow (Chaos Crimson), Silver (Psychokinetic Cyan),
 * ABXY thumb-sliding, twin analog sticks, and zero View-hierarchy click latency.
 */
class KronosVirtualGamepadView(context: Context) : View(context) {
    private var themeId = 0 // 0=Sonic, 1=Shadow, 2=Silver
    private val accentPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 4f
    }
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textAlign = Paint.Align.CENTER
        textSize = 36f
        isFakeBoldText = true
    }

    private var stickPointerId = -1
    private var stickCenterX = 0f
    private var stickCenterY = 0f
    private var stickKnobX = 0f
    private var stickKnobY = 0f
    private var stickRadius = 110f

    private var btnMask = 0
    private var leftTrigger = 0
    private var rightTrigger = 0
    private var lx = 0
    private var ly = 0

    private val btnA = RectF()
    private val btnB = RectF()
    private val btnX = RectF()
    private val btnY = RectF()
    private val btnLB = RectF()
    private val btnRB = RectF()
    private val btnStart = RectF()

    init {
        isClickable = false
        isFocusable = false
        applyThemePalette()
    }

    fun updateState(visible: Boolean, theme: Int) {
        visibility = if (visible) VISIBLE else GONE
        if (themeId != theme) {
            themeId = theme
            applyThemePalette()
        }
        invalidate()
    }

    private fun applyThemePalette() {
        val accent = when (themeId) {
            1 -> Color.argb(185, 220, 38, 38)   // Shadow Crimson
            2 -> Color.argb(185, 6, 182, 212)   // Silver Cyan
            else -> Color.argb(185, 37, 99, 235) // Sonic Cobalt Blue
        }
        accentPaint.color = accent
        ringPaint.color = Color.argb(210, 255, 255, 255)
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        stickRadius = min(w, h) * 0.14f
        stickCenterX = w * 0.14f
        stickCenterY = h * 0.72f
        stickKnobX = stickCenterX
        stickKnobY = stickCenterY

        val d = min(w, h) * 0.12f
        val cx = w * 0.85f
        val cy = h * 0.70f
        val spread = d * 1.05f
        btnA.set(cx - d / 2, cy + spread - d / 2, cx + d / 2, cy + spread + d / 2)
        btnB.set(cx + spread - d / 2, cy - d / 2, cx + spread + d / 2, cy + d / 2)
        btnX.set(cx - spread - d / 2, cy - d / 2, cx - spread + d / 2, cy + d / 2)
        btnY.set(cx - d / 2, cy - spread - d / 2, cx + d / 2, cy - spread + d / 2)
        btnLB.set(w * 0.05f, h * 0.08f, w * 0.18f, h * 0.18f)
        btnRB.set(w * 0.82f, h * 0.08f, w * 0.95f, h * 0.18f)
        btnStart.set(w * 0.45f, h * 0.86f, w * 0.55f, h * 0.95f)
    }

    override fun onDraw(canvas: Canvas) {
        if (visibility != VISIBLE) return
        canvas.drawCircle(stickCenterX, stickCenterY, stickRadius, ringPaint)
        canvas.drawCircle(stickKnobX, stickKnobY, stickRadius * 0.42f, accentPaint)
        drawPadBtn(canvas, btnA, "A")
        drawPadBtn(canvas, btnB, "B")
        drawPadBtn(canvas, btnX, "X")
        drawPadBtn(canvas, btnY, "Y")
        drawShoulder(canvas, btnLB, "LB")
        drawShoulder(canvas, btnRB, "RB")
        drawShoulder(canvas, btnStart, "START")
    }

    private fun drawPadBtn(c: Canvas, r: RectF, text: String) {
        c.drawOval(r, accentPaint)
        c.drawOval(r, ringPaint)
        c.drawText(text, r.centerX(), r.centerY() + 12f, labelPaint)
    }

    private fun drawShoulder(c: Canvas, r: RectF, text: String) {
        c.drawRoundRect(r, 18f, 18f, accentPaint)
        c.drawRoundRect(r, 18f, 18f, ringPaint)
        c.drawText(text, r.centerX(), r.centerY() + 12f, labelPaint)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (visibility != VISIBLE) return false
        var mask = 0
        var handled = false
        var activeStickFound = false

        val action = event.actionMasked
        val upIdx = if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_POINTER_UP || action == MotionEvent.ACTION_CANCEL) {
            event.actionIndex
        } else -1

        for (i in 0 until event.pointerCount) {
            if (i == upIdx) continue
            val pid = event.getPointerId(i)
            val x = event.getX(i)
            val y = event.getY(i)

            if (pid == stickPointerId || (stickPointerId == -1 && hypot(x - stickCenterX, y - stickCenterY) <= stickRadius * 1.35f)) {
                stickPointerId = pid
                activeStickFound = true
                handled = true
                val dx = x - stickCenterX
                val dy = y - stickCenterY
                val dist = hypot(dx, dy)
                val clamped = min(dist, stickRadius)
                val nx = if (dist > 0.001f) (dx / dist) * (clamped / stickRadius) else 0f
                val ny = if (dist > 0.001f) (dy / dist) * (clamped / stickRadius) else 0f
                stickKnobX = stickCenterX + nx * stickRadius
                stickKnobY = stickCenterY + ny * stickRadius
                lx = (nx * 32767f).toInt().coerceIn(-32768, 32767)
                ly = (-ny * 32767f).toInt().coerceIn(-32768, 32767)
                continue
            }

            if (btnA.contains(x, y)) { mask = mask or 0x1000; handled = true }
            if (btnB.contains(x, y)) { mask = mask or 0x2000; handled = true }
            if (btnX.contains(x, y)) { mask = mask or 0x4000; handled = true }
            if (btnY.contains(x, y)) { mask = mask or 0x8000; handled = true }
            if (btnLB.contains(x, y)) { mask = mask or 0x0100; handled = true }
            if (btnRB.contains(x, y)) { mask = mask or 0x0200; handled = true }
            if (btnStart.contains(x, y)) { mask = mask or 0x0010; handled = true }
        }

        if (!activeStickFound) {
            stickPointerId = -1
            stickKnobX = stickCenterX
            stickKnobY = stickCenterY
            lx = 0
            ly = 0
        }

        btnMask = mask
        KronosActivity.nativeOnVirtualPadState(btnMask, leftTrigger, rightTrigger, lx, ly, 0, 0)
        invalidate()
        return handled
    }
}
`;
}
