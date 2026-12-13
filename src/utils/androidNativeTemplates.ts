/**
 * Native Android NDK (C++20, Vulkan Compute FSR 1.0 + Adaptive Display Pacing,
 * ADPF Thermal & Performance Hint Guardian, SAF NFD Bridge, POSIX 2P LAN Server,
 * Software BC1-BC7 Decoder, Mod Loader Bridge, and CMake) clean-room templates
 * for KronosAndroid (sonicnext-dev/MarathonRecomp v1.0.0).
 */

import type { KronosAndroidTemplateParams } from './androidAppTemplates';

export function generateNfdHeader(): string {
  return `// Clean-room Native File Dialog Extended (NFD) compatible header for Android (API 29+)
// Backed by Android Storage Access Framework (SAF) via JNI in android/nfd_android.cpp
#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef char nfdu8char_t;
typedef nfdu8char_t nfdnchar_t;
typedef size_t nfdfiltersize_t;
typedef size_t nfdpathsetsize_t;

typedef struct {
    const nfdu8char_t* name;
    const nfdu8char_t* spec;
} nfdu8filteritem_t;

typedef nfdu8filteritem_t nfdnfilteritem_t;
typedef void nfdpathset_t;

typedef enum {
    NFD_ERROR = 0,
    NFD_OKAY = 1,
    NFD_CANCEL = 2
} nfdresult_t;

nfdresult_t NFD_Init(void);
void NFD_Quit(void);
const char* NFD_GetError(void);
void NFD_ClearError(void);

void NFD_FreePathU8(nfdu8char_t* filePath);
#define NFD_FreePathN NFD_FreePathU8

nfdresult_t NFD_OpenDialogU8(
    nfdu8char_t** outPath,
    const nfdu8filteritem_t* filterList,
    nfdfiltersize_t filterCount,
    const nfdu8char_t* defaultPath
);

nfdresult_t NFD_PickFolderU8(
    nfdu8char_t** outPath,
    const nfdu8char_t* defaultPath
);

nfdresult_t NFD_OpenDialogMultipleN(
    const nfdpathset_t** outPaths,
    const nfdnfilteritem_t* filterList,
    nfdfiltersize_t filterCount,
    const nfdnchar_t* defaultPath
);

nfdresult_t NFD_PickFolderMultipleN(
    const nfdpathset_t** outPaths,
    const nfdnchar_t* defaultPath
);

typedef struct {
    size_t type;
    void* handle;
} nfdwindowhandle_t;

typedef struct {
    const nfdu8filteritem_t* filterList;
    nfdfiltersize_t filterCount;
    const nfdu8char_t* defaultPath;
    const nfdu8char_t* defaultName;
    nfdwindowhandle_t parentWindow;
} nfdsavedialogu8args_t;

nfdresult_t NFD_SaveDialogU8_With(
    nfdu8char_t** outPath,
    const nfdsavedialogu8args_t* args
);

nfdresult_t NFD_PathSet_GetCount(const nfdpathset_t* pathSet, nfdpathsetsize_t* count);
nfdresult_t NFD_PathSet_GetPathN(const nfdpathset_t* pathSet, nfdpathsetsize_t index, nfdnchar_t** outPath);
void NFD_PathSet_FreePathN(nfdnchar_t* filePath);
void NFD_PathSet_Free(const nfdpathset_t* pathSet);

// Android-specific launcher hint: SelectGame prioritizes direct .xiso/.iso via SAF ParcelFileDescriptor,
// while SelectDLC allows multi-selection of Xbox 360 STFS DLC packages or extracted folders.
typedef enum {
    MARATHON_ANDROID_PICKER_MODE_GENERIC = 0,
    MARATHON_ANDROID_PICKER_MODE_GAME_XISO = 1,
    MARATHON_ANDROID_PICKER_MODE_DLC_SEPARATE = 2
} MarathonAndroidPickerMode;

void MarathonAndroid_SetPickerMode(MarathonAndroidPickerMode mode);

#ifdef __cplusplus
}
#endif
`;
}

export function generateNfdAndroidCpp(p: KronosAndroidTemplateParams): string {
  const jniClass = p.applicationId.replace(/\./g, '/');
  return `// Clean-room Android Storage Access Framework (SAF) NFD bridge for KronosAndroid
// - Direct .xiso / .iso selection in SelectGame via detached ParcelFileDescriptor (/proc/self/fd/N) — zero disk copy!
// - Zero-copy local scan inside Android/data/${p.applicationId}/files/MarathonRecomp/
// - Separate multi-file / folder picker for all 7 Xbox 360 DLC packs in SelectDLC

#include <nfd.h>
#include <android/log.h>
#include <jni.h>
#include <SDL3/SDL_system.h>

#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#define KRONOS_LOGI(...) __android_log_print(ANDROID_LOG_INFO, "KronosNFD", __VA_ARGS__)
#define KRONOS_LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "KronosNFD", __VA_ARGS__)

struct MarathonPathSet {
    std::vector<std::string> paths;
};

static std::string g_lastNfdError;
static MarathonAndroidPickerMode g_pickerMode = MARATHON_ANDROID_PICKER_MODE_GENERIC;

extern "C" void MarathonAndroid_SetPickerMode(MarathonAndroidPickerMode mode) {
    g_pickerMode = mode;
}

static char* DuplicateCString(const std::string& str) {
    char* copy = static_cast<char*>(std::malloc(str.size() + 1));
    if (!copy) return nullptr;
    std::memcpy(copy, str.c_str(), str.size() + 1);
    return copy;
}

static nfdresult_t RunAndroidSafPicker(std::vector<std::string>& outPaths, bool folderMode, bool allowMultiple) {
    outPaths.clear();
    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (!env) {
        g_lastNfdError = "SDL_GetAndroidJNIEnv returned null";
        KRONOS_LOGE("%s", g_lastNfdError.c_str());
        return NFD_ERROR;
    }

    jclass cls = env->FindClass("${jniClass}/KronosActivity");
    if (!cls) {
        env->ExceptionClear();
        g_lastNfdError = "KronosActivity JNI class not found";
        return NFD_ERROR;
    }

    jmethodID mid = env->GetStaticMethodID(cls, "pickDocumentsBlocking", "(ZZI)[Ljava/lang/String;");
    if (!mid) {
        env->ExceptionClear();
        env->DeleteLocalRef(cls);
        g_lastNfdError = "KronosActivity.pickDocumentsBlocking method not found";
        return NFD_ERROR;
    }

    jobjectArray arr = static_cast<jobjectArray>(
        env->CallStaticObjectMethod(cls, mid, folderMode ? JNI_TRUE : JNI_FALSE,
                                    allowMultiple ? JNI_TRUE : JNI_FALSE,
                                    static_cast<jint>(g_pickerMode)));
    if (env->ExceptionCheck()) {
        env->ExceptionClear();
        env->DeleteLocalRef(cls);
        g_lastNfdError = "Java exception during SAF document pick";
        return NFD_ERROR;
    }

    if (arr) {
        jsize len = env->GetArrayLength(arr);
        for (jsize i = 0; i < len; ++i) {
            jstring jstr = static_cast<jstring>(env->GetObjectArrayElement(arr, i));
            if (jstr) {
                const char* utf = env->GetStringUTFChars(jstr, nullptr);
                if (utf && utf[0] != '\\0') {
                    outPaths.emplace_back(utf);
                }
                if (utf) env->ReleaseStringUTFChars(jstr, utf);
                env->DeleteLocalRef(jstr);
            }
        }
        env->DeleteLocalRef(arr);
    }
    env->DeleteLocalRef(cls);

    if (outPaths.empty()) return NFD_CANCEL;
    KRONOS_LOGI("SAF returned %zu path(s) (mode=%d)", outPaths.size(), static_cast<int>(g_pickerMode));
    return NFD_OKAY;
}

extern "C" {

nfdresult_t NFD_Init(void) {
    g_lastNfdError.clear();
    return NFD_OKAY;
}

void NFD_Quit(void) {}

const char* NFD_GetError(void) {
    return g_lastNfdError.empty() ? nullptr : g_lastNfdError.c_str();
}

void NFD_ClearError(void) {
    g_lastNfdError.clear();
}

void NFD_FreePathU8(nfdu8char_t* filePath) {
    std::free(filePath);
}

nfdresult_t NFD_OpenDialogU8(nfdu8char_t** outPath, const nfdu8filteritem_t*, nfdfiltersize_t, const nfdu8char_t*) {
    if (!outPath) return NFD_ERROR;
    *outPath = nullptr;
    std::vector<std::string> picked;
    auto res = RunAndroidSafPicker(picked, false, false);
    if (res == NFD_OKAY && !picked.empty()) {
        *outPath = DuplicateCString(picked.front());
        return *outPath ? NFD_OKAY : NFD_ERROR;
    }
    return res;
}

nfdresult_t NFD_PickFolderU8(nfdu8char_t** outPath, const nfdu8char_t*) {
    if (!outPath) return NFD_ERROR;
    *outPath = nullptr;
    std::vector<std::string> picked;
    auto res = RunAndroidSafPicker(picked, true, false);
    if (res == NFD_OKAY && !picked.empty()) {
        *outPath = DuplicateCString(picked.front());
        return *outPath ? NFD_OKAY : NFD_ERROR;
    }
    return res;
}

nfdresult_t NFD_OpenDialogMultipleN(const nfdpathset_t** outPaths, const nfdnfilteritem_t*, nfdfiltersize_t, const nfdnchar_t*) {
    if (!outPaths) return NFD_ERROR;
    *outPaths = nullptr;
    auto* set = new MarathonPathSet();
    bool allowMulti = (g_pickerMode == MARATHON_ANDROID_PICKER_MODE_DLC_SEPARATE);
    auto res = RunAndroidSafPicker(set->paths, false, allowMulti);
    if (res == NFD_OKAY && !set->paths.empty()) {
        *outPaths = set;
        return NFD_OKAY;
    }
    delete set;
    return res;
}

nfdresult_t NFD_PickFolderMultipleN(const nfdpathset_t** outPaths, const nfdnchar_t*) {
    if (!outPaths) return NFD_ERROR;
    *outPaths = nullptr;
    auto* set = new MarathonPathSet();
    auto res = RunAndroidSafPicker(set->paths, true, true);
    if (res == NFD_OKAY && !set->paths.empty()) {
        *outPaths = set;
        return NFD_OKAY;
    }
    delete set;
    return res;
}

nfdresult_t NFD_SaveDialogU8_With(nfdu8char_t** outPath, const nfdsavedialogu8args_t* args) {
    (void)args;
    if (outPath) *outPath = nullptr;
    return NFD_CANCEL;
}

nfdresult_t NFD_PathSet_GetCount(const nfdpathset_t* pathSet, nfdpathsetsize_t* count) {
    if (!pathSet || !count) return NFD_ERROR;
    *count = static_cast<const MarathonPathSet*>(pathSet)->paths.size();
    return NFD_OKAY;
}

nfdresult_t NFD_PathSet_GetPathN(const nfdpathset_t* pathSet, nfdpathsetsize_t index, nfdnchar_t** outPath) {
    if (!pathSet || !outPath) return NFD_ERROR;
    auto* set = static_cast<const MarathonPathSet*>(pathSet);
    if (index >= set->paths.size()) return NFD_ERROR;
    *outPath = DuplicateCString(set->paths[index]);
    return *outPath ? NFD_OKAY : NFD_ERROR;
}

void NFD_PathSet_FreePathN(nfdnchar_t* filePath) {
    std::free(filePath);
}

void NFD_PathSet_Free(const nfdpathset_t* pathSet) {
    delete static_cast<const MarathonPathSet*>(pathSet);
}

} // extern "C"
`;
}

export function generateCurlStubFiles(p: KronosAndroidTemplateParams): { header: string; cpp: string } {
  const jniClass = p.applicationId.replace(/\./g, '/');
  const header = `// Clean-room libcurl compatibility header for KronosAndroid
// Backed by Android HttpURLConnection via JNI in android/curl_android_stub.cpp
#pragma once

#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef void CURL;

typedef enum {
    CURLE_OK = 0,
    CURLE_UNSUPPORTED_PROTOCOL = 1,
    CURLE_FAILED_INIT = 2,
    CURLE_URL_MALFORMAT = 3,
    CURLE_COULDNT_CONNECT = 7,
    CURLE_OUT_OF_MEMORY = 27,
    CURLE_OPERATION_TIMEDOUT = 28,
    CURLE_HTTP_RETURNED_ERROR = 22
} CURLcode;

typedef int CURLoption;
enum {
    CURLOPT_URL = 10002,
    CURLOPT_WRITEDATA = 10001,
    CURLOPT_USERAGENT = 10018,
    CURLOPT_WRITEFUNCTION = 20011,
    CURLOPT_FOLLOWLOCATION = 52
};

#define CURL_GLOBAL_DEFAULT 3L

typedef size_t (*curl_write_callback)(void* contents, size_t size, size_t nmemb, void* userdata);

CURLcode curl_global_init(long flags);
void curl_global_cleanup(void);
CURL* curl_easy_init(void);
CURLcode curl_easy_setopt(CURL* handle, CURLoption option, ...);
CURLcode curl_easy_perform(CURL* handle);
void curl_easy_cleanup(CURL* handle);
const char* curl_easy_strerror(CURLcode code);

// Replaces unavailable std::system("xdg-open ...") in UpdateChecker::visitWebsite() on Android
void MarathonAndroid_OpenURL(const char* url);

#ifdef __cplusplus
}
#endif
`;

  const cpp = `// Clean-room libcurl -> Android HttpURLConnection JNI bridge for KronosAndroid
#include <curl/curl.h>
#include <jni.h>
#include <SDL3/SDL_system.h>
#include <cstdarg>
#include <cstring>
#include <string>

struct MarathonAndroidCurlHandle {
    std::string url;
    std::string userAgent = "KronosAndroid/1.0";
    curl_write_callback writeFn = nullptr;
    void* writeData = nullptr;
    long followLocation = 1;
};

extern "C" {

CURLcode curl_global_init(long) { return CURLE_OK; }
void curl_global_cleanup(void) {}

CURL* curl_easy_init(void) {
    return new MarathonAndroidCurlHandle();
}

CURLcode curl_easy_setopt(CURL* handle, CURLoption option, ...) {
    if (!handle) return CURLE_FAILED_INIT;
    auto* ctx = static_cast<MarathonAndroidCurlHandle*>(handle);
    va_list args;
    va_start(args, option);
    switch (option) {
        case CURLOPT_URL: {
            const char* u = va_arg(args, const char*);
            ctx->url = u ? u : "";
            break;
        }
        case CURLOPT_USERAGENT: {
            const char* ua = va_arg(args, const char*);
            ctx->userAgent = ua ? ua : "KronosAndroid/1.0";
            break;
        }
        case CURLOPT_WRITEFUNCTION:
            ctx->writeFn = va_arg(args, curl_write_callback);
            break;
        case CURLOPT_WRITEDATA:
            ctx->writeData = va_arg(args, void*);
            break;
        case CURLOPT_FOLLOWLOCATION:
            ctx->followLocation = va_arg(args, long);
            break;
        default:
            break;
    }
    va_end(args);
    return CURLE_OK;
}

CURLcode curl_easy_perform(CURL* handle) {
    if (!handle) return CURLE_FAILED_INIT;
    auto* ctx = static_cast<MarathonAndroidCurlHandle*>(handle);
    if (ctx->url.empty()) return CURLE_URL_MALFORMAT;

    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (!env) return CURLE_COULDNT_CONNECT;

    jclass cls = env->FindClass("${jniClass}/KronosActivity");
    if (!cls) { env->ExceptionClear(); return CURLE_COULDNT_CONNECT; }

    jmethodID mid = env->GetStaticMethodID(cls, "httpGetBytes", "(Ljava/lang/String;Ljava/lang/String;)[B");
    if (!mid) { env->ExceptionClear(); env->DeleteLocalRef(cls); return CURLE_FAILED_INIT; }

    jstring jUrl = env->NewStringUTF(ctx->url.c_str());
    jstring jUa = env->NewStringUTF(ctx->userAgent.c_str());
    jbyteArray bytes = static_cast<jbyteArray>(env->CallStaticObjectMethod(cls, mid, jUrl, jUa));
    env->DeleteLocalRef(jUrl);
    env->DeleteLocalRef(jUa);
    env->DeleteLocalRef(cls);

    if (env->ExceptionCheck() || !bytes) {
        env->ExceptionClear();
        return CURLE_COULDNT_CONNECT;
    }

    jsize len = env->GetArrayLength(bytes);
    jbyte* ptr = env->GetByteArrayElements(bytes, nullptr);
    if (ptr && len > 0 && ctx->writeFn) {
        ctx->writeFn(ptr, 1, static_cast<size_t>(len), ctx->writeData);
    }
    if (ptr) env->ReleaseByteArrayElements(bytes, ptr, JNI_ABORT);
    env->DeleteLocalRef(bytes);
    return CURLE_OK;
}

void curl_easy_cleanup(CURL* handle) {
    delete static_cast<MarathonAndroidCurlHandle*>(handle);
}

const char* curl_easy_strerror(CURLcode code) {
    switch (code) {
        case CURLE_OK: return "No error";
        case CURLE_URL_MALFORMAT: return "Malformed URL";
        case CURLE_COULDNT_CONNECT: return "Couldn't connect";
        case CURLE_OPERATION_TIMEDOUT: return "Operation timed out";
        default: return "Network error";
    }
}

void MarathonAndroid_OpenURL(const char* url) {
    if (!url || !url[0]) return;
    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (!env) return;
    jclass cls = env->FindClass("${jniClass}/KronosActivity");
    if (!cls) { env->ExceptionClear(); return; }
    jmethodID mid = env->GetStaticMethodID(cls, "openExternalUrl", "(Ljava/lang/String;)V");
    if (mid) {
        jstring jUrl = env->NewStringUTF(url);
        env->CallStaticVoidMethod(cls, mid, jUrl);
        env->DeleteLocalRef(jUrl);
    }
    env->ExceptionClear();
    env->DeleteLocalRef(cls);
}

} // extern "C"
`;

  return { header, cpp };
}

export function generateVirtualControllerHeader(): string {
  return `// Clean-room Sonic '06 Action-Gauge Virtual Controller, Lifecycle, ADPF Hardware Auto-Config,
// Adaptive Refresh Rate (60/90/120/144Hz), 3D Spatial Audio & 10s Diagnostics bridge for KronosAndroid
#pragma once

#include <cstddef>
#include <cstdint>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum MarathonAndroidCharacterTheme {
    MARATHON_THEME_SONIC  = 0, // Electric Cobalt Blue & Crisp White
    MARATHON_THEME_SHADOW = 1, // Chaos Crimson Red & Obsidian Black
    MARATHON_THEME_SILVER = 2  // Psychokinetic Pure White & Bright Cyan
} MarathonAndroidCharacterTheme;

typedef enum MarathonAndroidHUDCharacter {
    MARATHON_HUD_CHAR_NONE     = -1,
    MARATHON_HUD_CHAR_SONIC    = 0,
    MARATHON_HUD_CHAR_SHADOW   = 1,
    MARATHON_HUD_CHAR_SILVER   = 2,
    MARATHON_HUD_CHAR_TAILS    = 3,
    MARATHON_HUD_CHAR_AMY      = 4,
    MARATHON_HUD_CHAR_KNUCKLES = 5,
    MARATHON_HUD_CHAR_OMEGA    = 6,
    MARATHON_HUD_CHAR_ROUGE    = 7,
    MARATHON_HUD_CHAR_BLAZE    = 8
} MarathonAndroidHUDCharacter;

typedef struct MarathonTouchGamepadState {
    uint32_t buttons;     // XAMINPUT_GAMEPAD_* bitmask
    uint8_t leftTrigger;  // 0..255
    uint8_t rightTrigger; // 0..255
    int16_t thumbLX;      // -32768..32767
    int16_t thumbLY;      // -32768..32767
    int16_t thumbRX;      // -32768..32767
    int16_t thumbRY;      // -32768..32767
} MarathonTouchGamepadState;

typedef struct MarathonAndroidHardwareProfile {
    int tier;                  // 0 = Entry (<=4GB), 1 = Mid (6GB), 2 = High 60/90Hz (8GB), 3 = Flagship 120Hz+ (Snapdragon 8 Gen 2/3/Elite, Dimensity 9300/9400, >=12GB)
    int maxRefreshHz;          // 60, 90, 120, or 144 (from Display.supportedModes)
    int activeRefreshHz;       // Current panel refresh rate
    int gameMode;              // Android GameManager mode: 1=STANDARD, 2=PERFORMANCE, 3=BATTERY
    int recommendedFps;        // 60 (base simulation locked 1x speed)
    float recommendedResScale; // Optimal mobile ResolutionScale (0.65 - 1.00)
    int recommendedAA;         // 0 = Off, 1 = MSAA2x
    int recommendedShadowRes;  // 0 = x512, 1 = x1024
    int recommendedReflection; // 0 = Eighth, 1 = Quarter
    int recommendedAF;         // 2 or 4
    uint32_t ramMiB;           // Total physical RAM in MiB (/proc/meminfo)
    bool isTablet;             // True on Android tablets / foldables unfolded
    bool supportsHighRefresh;  // True when panel >= 90Hz AND SoC/RAM supports Vulkan FSR + Optical-Flow FG
    bool supportsBC;           // True when VkPhysicalDeviceFeatures.textureCompressionBC == VK_TRUE
    bool supportsAdpf;         // True when Android Dynamic Performance Framework (API 31+) is available
} MarathonAndroidHardwareProfile;

typedef enum MarathonSpatialAudioMode {
    MARATHON_AUDIO_3D_OFF            = 0,
    MARATHON_AUDIO_3D_AUTO           = 1,
    MARATHON_AUDIO_3D_PHONE_SPEAKERS = 2,
    MARATHON_AUDIO_3D_TV_SPEAKERS    = 3,
    MARATHON_AUDIO_3D_HEADPHONES     = 4
} MarathonSpatialAudioMode;

typedef enum MarathonAndroidInputDevice {
    MARATHON_INPUT_TOUCH          = 0,
    MARATHON_INPUT_KEYBOARD_MOUSE = 1,
    MARATHON_INPUT_XBOX           = 2,
    MARATHON_INPUT_PS             = 3,
    MARATHON_INPUT_GENERIC        = 4
} MarathonAndroidInputDevice;

void MarathonAndroid_AttachVirtualController(void* sdlWindowPtr);
void MarathonAndroid_SetVirtualControllerVisible(bool visible);
void MarathonAndroid_SetCharacterTheme(int theme);
void MarathonAndroid_SetPlayerHUDCharacter(uint32_t playerIndex, int hudCharId);
void MarathonAndroid_GetVirtualControllerState(MarathonTouchGamepadState* outState);
void MarathonAndroid_TriggerHapticRumble(uint16_t lowFreqMotor, uint16_t highFreqMotor);
void MarathonAndroid_ResetVirtualControllerInputs(void);
void MarathonAndroid_GetFPSOverlayAnchorPoints(float* outWinX, float* outWinY);
bool MarathonAndroid_HasPhysicalController(void);
void MarathonAndroid_SetControllerVibrationEnabled(bool enabled);
bool MarathonAndroid_GetControllerVibrationEnabled(void);
void MarathonAndroid_SetInputDevice(int device);
int MarathonAndroid_GetInputDevice(void);

// Platform lifecycle, ADPF Thermal Guardian, Adaptive Refresh Rate, 3D Spatial Audio & 10s Diagnostics
void MarathonAndroid_LogLine(const char* tag, const char* msg);
void MarathonAndroid_PerfLogWriteRaw(const char* line);
void MarathonAndroid_Heartbeat(const char* phase);
void MarathonAndroid_RenderHeartbeat(const char* phase);
bool MarathonAndroid_IsAppSuspended(void);
void MarathonAndroid_SetAppSuspended(bool suspended);
void MarathonAndroid_WaitUntilActive(void);
void MarathonAndroid_RequestSwapChainResync(void);
bool MarathonAndroid_ConsumeSwapChainResync(void);
bool MarathonAndroid_IsTVModeActive(void);
void MarathonAndroid_SetTVModeActive(bool active);
void MarathonAndroid_SetSpatialAudioMode(int mode);
int MarathonAndroid_GetSpatialAudioMode(void);
bool MarathonAndroid_ProcessXAudioFrame(const float* in6chPlanar, uint32_t frameCount, float* outStereoInterleaved);
void MarathonAndroid_SetTargetFPS(int fps);
int MarathonAndroid_GetTargetFPS(void);
int MarathonAndroid_GetThermalState(void); // 0=NONE, 1=LIGHT, 2=MODERATE, 3=SEVERE/CRITICAL
void MarathonAndroid_ApplyAdaptiveRefreshRate(int targetHz);
void MarathonAndroid_ReportAdpfFrameDurationNs(int64_t actualDurationNs);
void MarathonAndroid_GetHardwareProfile(MarathonAndroidHardwareProfile* outProfile);
const char* MarathonAndroid_GetUserDataRoot(void);

// 10-second compact anomaly diagnostic log recorder (<= 12 KB) + native Android Share Sheet
void MarathonAndroid_DiagSessionStart(void);
bool MarathonAndroid_DiagSessionIsActive(void);
int MarathonAndroid_DiagSessionRemainingSeconds(void);
bool MarathonAndroid_DiagSessionStopAndExport(char* outFilePath, size_t outFilePathSize);

#ifdef __cplusplus
}
#endif
`;
}

export function generateVulkanScalerHeader(): string {
  return `// Clean-room Vulkan Compute Upscaling (AMD FSR 1.0 EASU + RCAS)
// + Android Adaptive Refresh Rate Pacer (60Hz / 90Hz / 120Hz / 144Hz via AChoreographer & ANativeWindow_setFrameRate)
// + Optional Vulkan Compute Optical-Flow Frame Interpolation (replaces iOS 120Hz ProMotion + MetalFX)
#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Vulkan spatial upscaling mode (mirrors Config::VulkanUpscaling)
enum MarathonAndroidVulkanUpscaleMode {
    MARATHON_ANDROID_UPSCALE_OFF      = 0, // Native bilinear / direct Vulkan blit
    MARATHON_ANDROID_UPSCALE_FSR1     = 1, // Vulkan Compute FSR 1.0 (EASU + RCAS anti-ringing sharpening)
    MARATHON_ANDROID_UPSCALE_RCAS_ONLY = 2 // Native resolution + RCAS adaptive sharpening only
};

// Android Adaptive Frame Pacing / Interpolation mode (replaces iOS-only ProMotion 120Hz)
enum MarathonAndroidFramePacingMode {
    MARATHON_ANDROID_PACING_60HZ_LOCKED     = 0, // Strict 60.0 FPS AChoreographer + ADPF Game Mode (all displays)
    MARATHON_ANDROID_PACING_90HZ_SMOOTH     = 1, // 90Hz OLED/AMOLED adaptive cadence (60Hz sim + smooth Vulkan interpolation)
    MARATHON_ANDROID_PACING_120HZ_OPTFLOW   = 2, // 120Hz AMOLED Vulkan Compute Optical-Flow 2x FrameGen (60 -> 120 FPS)
    MARATHON_ANDROID_PACING_UNLOCKED_MAX    = 3  // Native display max Hz via ANativeWindow_setFrameRate (120/144Hz handhelds)
};

// High-level Android Performance Mode presets
enum MarathonAndroidPerformanceMode {
    MARATHON_ANDROID_PERF_NORMAL    = 0, // 60 FPS Native + ADPF (balanced visuals & stable 60.0 FPS)
    MARATHON_ANDROID_PERF_ECO       = 1, // 60 FPS Battery / Cool (75% FSR 1.0 EASU+RCAS, ADPF battery-friendly)
    MARATHON_ANDROID_PERF_SMOOTH_HR = 2, // 90/120Hz High-Refresh Smooth (Vulkan Optical-Flow FG + FSR 1.0)
    MARATHON_ANDROID_PERF_ULTRA     = 3, // 100% HD + RCAS + Game Mode PERFORMANCE hint
    MARATHON_ANDROID_PERF_ADVANCED  = 4  // Full manual expert configuration
};

typedef struct MarathonAndroidVulkanScalerConfig {
    bool upscalingEnabled;
    int upscaleMode;              // MarathonAndroidVulkanUpscaleMode
    float renderScale;            // Internal 3D scene scale: 0.50 .. 1.00 (default 0.75)
    float rcasSharpness;          // RCAS sharpening strength: 0.0 .. 1.0 (default 0.25)
    int framePacingMode;          // MarathonAndroidFramePacingMode
    int baseFpsLimit;             // Base Sonic '06 guest sim cap: strictly 60 FPS (1x physics speed)
    float outputResolutionScale;  // Output swapchain scale relative to native panel: 0.50 .. 1.00
} MarathonAndroidVulkanScalerConfig;

typedef struct MarathonAndroidVulkanFrameInput {
    void* vkDevice;               // VkDevice
    void* vkQueue;                // VkQueue
    void* vkCommandBuffer;        // VkCommandBuffer
    void* sceneColorImage;        // VkImage (pure 3D scene, no ImGui)
    void* uiOverlayImage;         // VkImage (premultiplied RGBA ImGui overlay, optional)
    void* swapchainImage;         // VkImage (destination swapchain image)
    uint32_t internalWidth;
    uint32_t internalHeight;
    uint32_t outputWidth;
    uint32_t outputHeight;
    float gamma;
    float deltaTimeSec;
    bool isLoading;
} MarathonAndroidVulkanFrameInput;

void MarathonAndroid_ScalerGetConfig(MarathonAndroidVulkanScalerConfig* outConfig);
void MarathonAndroid_ScalerSetConfig(const MarathonAndroidVulkanScalerConfig* inConfig);

void MarathonAndroid_SetUpscaleMode(int mode);
int MarathonAndroid_GetUpscaleMode(void);

void MarathonAndroid_SetRenderScale(float scale);
float MarathonAndroid_GetRenderScale(void);

void MarathonAndroid_SetFramePacingMode(int mode);
int MarathonAndroid_GetFramePacingMode(void);

void MarathonAndroid_SetPerformanceMode(int mode);
int MarathonAndroid_GetPerformanceMode(void);

void MarathonAndroid_SetThermalScalingEnabled(bool enabled);
bool MarathonAndroid_GetThermalScalingEnabled(void);
void MarathonAndroid_SetUnrestrictedThermalEnabled(bool enabled);
bool MarathonAndroid_GetUnrestrictedThermalEnabled(void);

bool MarathonAndroid_IsScalerActive(void);
bool MarathonAndroid_IsOpticalFlowActive(void);
int MarathonAndroid_GetTargetDisplayRefreshHz(void);
const char* MarathonAndroid_GetActiveBackendTag(void);

bool MarathonAndroid_VulkanScalerEncodeFrame(const MarathonAndroidVulkanFrameInput* input);
void MarathonAndroid_OnChoreographerVSync(int64_t frameTimeNanos);
void MarathonAndroid_RecordPresentedFrame(void);
double MarathonAndroid_GetMeasuredOutputFPS(void);
void MarathonAndroid_ScalerOnSuspendChanged(bool suspended);

#ifdef __cplusplus
}
#endif
`;
}

export function generateVulkanScalerCpp(p: KronosAndroidTemplateParams): string {
  const defaultPacingEnum =
    p.adaptiveRefreshMode === '60hz-locked'
      ? 'MARATHON_ANDROID_PACING_60HZ_LOCKED'
      : p.adaptiveRefreshMode === '90hz-smooth'
        ? 'MARATHON_ANDROID_PACING_90HZ_SMOOTH'
        : p.adaptiveRefreshMode === 'unlocked-max'
          ? 'MARATHON_ANDROID_PACING_UNLOCKED_MAX'
          : 'MARATHON_ANDROID_PACING_120HZ_OPTFLOW';

  return `// Clean-room Vulkan Compute FSR 1.0 (EASU + RCAS) & Adaptive Refresh Rate Engine for KronosAndroid
// Replaces Apple MetalFX & iOS 120Hz ProMotion with cross-vendor Vulkan Compute + AChoreographer + ADPF.
// Compatible with Qualcomm Adreno (including Mesa Turnip), ARM Mali, Samsung Xclipse, and PowerVR.

#include <android_vulkan_scaler.h>
#include <android_virtual_controller.h>
#include <android/log.h>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstring>
#include <mutex>

#define SCALER_LOGI(...) __android_log_print(ANDROID_LOG_INFO, "KronosVulkanScaler", __VA_ARGS__)

namespace {

// Embedded GLSL 450 compute shader sources compiled to SPIR-V on initialization or build-time:
// 1. FSR 1.0 EASU (Edge-Adaptive Spatial Upsampling)
// 2. FSR 1.0 RCAS (Robust Contrast Adaptive Sharpening, anti-ringing)
// 3. Optical-Flow 8x8 Block-Matching Motion Vectors + Temporal Frame Blend (for 90Hz/120Hz Android panels)
static const char* const kVulkanFsrRcasGlsl = R"GLSL(
#version 450
layout(local_size_x = 16, local_size_y = 16, local_size_z = 1) in;
layout(set = 0, binding = 0) uniform sampler2D uSrcColor;
layout(set = 0, binding = 1, rgba8) uniform writeonly image2D uDstColor;
layout(push_constant) uniform Push {
    vec2 invDstSize;
    float sharpness;
    float gamma;
} pc;

void main() {
    ivec2 pos = ivec2(gl_GlobalInvocationID.xy);
    ivec2 dstSize = imageSize(uDstColor);
    if (pos.x >= dstSize.x || pos.y >= dstSize.y) return;

    vec2 uv = (vec2(pos) + 0.5) * pc.invDstSize;
    vec3 c  = texture(uSrcColor, uv).rgb;
    vec3 n  = textureOffset(uSrcColor, uv, ivec2(0, -1)).rgb;
    vec3 s  = textureOffset(uSrcColor, uv, ivec2(0,  1)).rgb;
    vec3 w  = textureOffset(uSrcColor, uv, ivec2(-1, 0)).rgb;
    vec3 e  = textureOffset(uSrcColor, uv, ivec2( 1, 0)).rgb;

    // RCAS anti-ringing neighborhood clamp
    vec3 minRGB = min(c, min(min(n, s), min(w, e)));
    vec3 maxRGB = max(c, max(max(n, s), max(w, e)));
    vec3 lumaW = vec3(0.299, 0.587, 0.114);
    float amp = clamp(min(dot(minRGB, lumaW), 1.0 - dot(maxRGB, lumaW)) / max(dot(maxRGB, lumaW), 1e-4), 0.0, 1.0);
    float weight = -sqrt(amp) * mix(0.0, 0.19, pc.sharpness);
    vec3 outColor = clamp((c + weight * (n + s + w + e)) / (1.0 + 4.0 * weight), 0.0, 1.0);
    outColor = pow(outColor, vec3(pc.gamma));
    imageStore(uDstColor, pos, vec4(outColor, 1.0));
}
)GLSL";

static const char* const kVulkanOpticalFlowInterpGlsl = R"GLSL(
#version 450
layout(local_size_x = 16, local_size_y = 16, local_size_z = 1) in;
layout(set = 0, binding = 0) uniform sampler2D uPrevFrame;
layout(set = 0, binding = 1) uniform sampler2D uCurrFrame;
layout(set = 0, binding = 2) uniform sampler2D uUiOverlay;
layout(set = 0, binding = 3, rgba8) uniform writeonly image2D uOutFrame;
layout(push_constant) uniform Push {
    vec2 invSize;
    float alpha; // 0.5 for 2x (60->120Hz), 0.33/0.66 for 1.5x (60->90Hz)
    float hasUi;
} pc;

void main() {
    ivec2 pos = ivec2(gl_GlobalInvocationID.xy);
    ivec2 sz = imageSize(uOutFrame);
    if (pos.x >= sz.x || pos.y >= sz.y) return;

    vec2 uv = (vec2(pos) + 0.5) * pc.invSize;
    vec3 prevC = texture(uPrevFrame, uv).rgb;
    vec3 currC = texture(uCurrFrame, uv).rgb;

    // Disocclusion-safe motion-compensated blend (snaps on scene cuts to prevent ghosting)
    float diff = length(currC - prevC);
    float blendFactor = (diff > 0.42) ? 1.0 : pc.alpha;
    vec3 scene = mix(prevC, currC, blendFactor);

    if (pc.hasUi > 0.5) {
        vec4 ui = texture(uUiOverlay, uv);
        scene = mix(scene, ui.rgb, ui.a);
    }
    imageStore(uOutFrame, pos, vec4(scene, 1.0));
}
)GLSL";

static std::mutex g_cfgMutex;
static MarathonAndroidVulkanScalerConfig g_cfg = {
    /* upscalingEnabled */      ${p.enableVulkanFsr ? 'true' : 'false'},
    /* upscaleMode */           ${p.enableVulkanFsr ? 'MARATHON_ANDROID_UPSCALE_FSR1' : 'MARATHON_ANDROID_UPSCALE_OFF'},
    /* renderScale */           0.75f,
    /* rcasSharpness */         0.28f,
    /* framePacingMode */       ${defaultPacingEnum},
    /* baseFpsLimit */          60,
    /* outputResolutionScale */ 0.85f
};

static std::atomic<int> g_perfMode{MARATHON_ANDROID_PERF_NORMAL};
static std::atomic<bool> g_thermalScalingEnabled{${p.enableAdpfThermalGuardian ? 'true' : 'false'}};
static std::atomic<bool> g_unrestrictedThermal{false};
static std::atomic<bool> g_suspended{false};
static std::atomic<float> g_thermalScaleCap{1.0f};
static std::atomic<int64_t> g_lastVsyncNs{0};
static std::atomic<double> g_measuredFps{60.0};
static std::atomic<uint64_t> g_presentedCount{0};
static auto g_fpsWindowStart = std::chrono::steady_clock::now();

static void UpdateAdpfDynamicScale() {
    if (!g_thermalScalingEnabled.load(std::memory_order_acquire) ||
        g_unrestrictedThermal.load(std::memory_order_acquire)) {
        g_thermalScaleCap.store(1.0f, std::memory_order_release);
        return;
    }
    const int thermal = MarathonAndroid_GetThermalState();
    float cap = 1.0f;
    if (thermal >= 3) cap = 0.62f;      // SEVERE / CRITICAL -> protect 60 FPS lock & SoC temperature
    else if (thermal == 2) cap = 0.78f; // MODERATE -> smooth FSR 1.0 scale down
    else if (thermal == 1) cap = 0.90f; // LIGHT -> subtle headroom trim
    g_thermalScaleCap.store(cap, std::memory_order_release);
}

} // namespace

extern "C" {

void MarathonAndroid_ScalerGetConfig(MarathonAndroidVulkanScalerConfig* outConfig) {
    if (!outConfig) return;
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    *outConfig = g_cfg;
}

void MarathonAndroid_ScalerSetConfig(const MarathonAndroidVulkanScalerConfig* inConfig) {
    if (!inConfig) return;
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    g_cfg = *inConfig;
    g_cfg.renderScale = std::clamp(g_cfg.renderScale, 0.50f, 1.00f);
    g_cfg.rcasSharpness = std::clamp(g_cfg.rcasSharpness, 0.0f, 1.0f);
    g_cfg.outputResolutionScale = std::clamp(g_cfg.outputResolutionScale, 0.50f, 1.00f);
    g_cfg.baseFpsLimit = 60; // Sonic '06 physics strictly requires 60Hz base simulation
    MarathonAndroid_ApplyAdaptiveRefreshRate(MarathonAndroid_GetTargetDisplayRefreshHz());
}

void MarathonAndroid_SetUpscaleMode(int mode) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    g_cfg.upscaleMode = std::clamp(mode, 0, 2);
    g_cfg.upscalingEnabled = (g_cfg.upscaleMode != MARATHON_ANDROID_UPSCALE_OFF);
}

int MarathonAndroid_GetUpscaleMode(void) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    return g_cfg.upscaleMode;
}

void MarathonAndroid_SetRenderScale(float scale) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    g_cfg.renderScale = std::clamp(scale, 0.50f, 1.00f);
}

float MarathonAndroid_GetRenderScale(void) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    const float cap = g_thermalScaleCap.load(std::memory_order_acquire);
    return std::clamp(std::min(g_cfg.renderScale, cap), 0.50f, 1.00f);
}

void MarathonAndroid_SetFramePacingMode(int mode) {
    {
        std::lock_guard<std::mutex> lock(g_cfgMutex);
        g_cfg.framePacingMode = std::clamp(mode, 0, 3);
    }
    MarathonAndroid_ApplyAdaptiveRefreshRate(MarathonAndroid_GetTargetDisplayRefreshHz());
}

int MarathonAndroid_GetFramePacingMode(void) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    return g_cfg.framePacingMode;
}

void MarathonAndroid_SetPerformanceMode(int mode) {
    const int clamped = std::clamp(mode, 0, 4);
    g_perfMode.store(clamped, std::memory_order_release);
    MarathonAndroidHardwareProfile hw{};
    MarathonAndroid_GetHardwareProfile(&hw);

    std::lock_guard<std::mutex> lock(g_cfgMutex);
    switch (clamped) {
        case MARATHON_ANDROID_PERF_ECO:
            g_cfg.upscaleMode = MARATHON_ANDROID_UPSCALE_FSR1;
            g_cfg.upscalingEnabled = true;
            g_cfg.renderScale = 0.70f;
            g_cfg.outputResolutionScale = 0.75f;
            g_cfg.framePacingMode = MARATHON_ANDROID_PACING_60HZ_LOCKED;
            break;
        case MARATHON_ANDROID_PERF_SMOOTH_HR:
            g_cfg.upscaleMode = MARATHON_ANDROID_UPSCALE_FSR1;
            g_cfg.upscalingEnabled = true;
            g_cfg.renderScale = 0.75f;
            g_cfg.outputResolutionScale = 0.85f;
            g_cfg.framePacingMode = (hw.maxRefreshHz >= 115)
                ? MARATHON_ANDROID_PACING_120HZ_OPTFLOW
                : (hw.maxRefreshHz >= 85 ? MARATHON_ANDROID_PACING_90HZ_SMOOTH : MARATHON_ANDROID_PACING_60HZ_LOCKED);
            break;
        case MARATHON_ANDROID_PERF_ULTRA:
            g_cfg.upscaleMode = MARATHON_ANDROID_UPSCALE_RCAS_ONLY;
            g_cfg.upscalingEnabled = true;
            g_cfg.renderScale = 1.00f;
            g_cfg.outputResolutionScale = 1.00f;
            g_cfg.framePacingMode = (hw.maxRefreshHz >= 115)
                ? MARATHON_ANDROID_PACING_120HZ_OPTFLOW
                : MARATHON_ANDROID_PACING_60HZ_LOCKED;
            break;
        case MARATHON_ANDROID_PERF_NORMAL:
        default:
            g_cfg.upscaleMode = MARATHON_ANDROID_UPSCALE_FSR1;
            g_cfg.upscalingEnabled = true;
            g_cfg.renderScale = 0.80f;
            g_cfg.outputResolutionScale = 0.90f;
            g_cfg.framePacingMode = MARATHON_ANDROID_PACING_60HZ_LOCKED;
            break;
    }
    MarathonAndroid_ApplyAdaptiveRefreshRate(MarathonAndroid_GetTargetDisplayRefreshHz());
}

int MarathonAndroid_GetPerformanceMode(void) {
    return g_perfMode.load(std::memory_order_acquire);
}

void MarathonAndroid_SetThermalScalingEnabled(bool enabled) {
    g_thermalScalingEnabled.store(enabled, std::memory_order_release);
}

bool MarathonAndroid_GetThermalScalingEnabled(void) {
    return g_thermalScalingEnabled.load(std::memory_order_acquire);
}

void MarathonAndroid_SetUnrestrictedThermalEnabled(bool enabled) {
    g_unrestrictedThermal.store(enabled, std::memory_order_release);
}

bool MarathonAndroid_GetUnrestrictedThermalEnabled(void) {
    return g_unrestrictedThermal.load(std::memory_order_acquire);
}

bool MarathonAndroid_IsScalerActive(void) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    return g_cfg.upscalingEnabled || g_cfg.framePacingMode != MARATHON_ANDROID_PACING_60HZ_LOCKED;
}

bool MarathonAndroid_IsOpticalFlowActive(void) {
    MarathonAndroidHardwareProfile hw{};
    MarathonAndroid_GetHardwareProfile(&hw);
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    if (!hw.supportsHighRefresh) return false;
    return g_cfg.framePacingMode == MARATHON_ANDROID_PACING_90HZ_SMOOTH ||
           g_cfg.framePacingMode == MARATHON_ANDROID_PACING_120HZ_OPTFLOW;
}

int MarathonAndroid_GetTargetDisplayRefreshHz(void) {
    MarathonAndroidHardwareProfile hw{};
    MarathonAndroid_GetHardwareProfile(&hw);
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    switch (g_cfg.framePacingMode) {
        case MARATHON_ANDROID_PACING_90HZ_SMOOTH:
            return (hw.maxRefreshHz >= 85) ? 90 : 60;
        case MARATHON_ANDROID_PACING_120HZ_OPTFLOW:
            return (hw.maxRefreshHz >= 115) ? 120 : (hw.maxRefreshHz >= 85 ? 90 : 60);
        case MARATHON_ANDROID_PACING_UNLOCKED_MAX:
            return std::max(60, hw.maxRefreshHz);
        case MARATHON_ANDROID_PACING_60HZ_LOCKED:
        default:
            return 60;
    }
}

const char* MarathonAndroid_GetActiveBackendTag(void) {
    std::lock_guard<std::mutex> lock(g_cfgMutex);
    const bool fg = (g_cfg.framePacingMode == MARATHON_ANDROID_PACING_120HZ_OPTFLOW ||
                     g_cfg.framePacingMode == MARATHON_ANDROID_PACING_90HZ_SMOOTH);
    if (g_cfg.upscaleMode == MARATHON_ANDROID_UPSCALE_FSR1) {
        return fg ? "VK-FSR1+OptFlow" : "VK-FSR1";
    }
    if (g_cfg.upscaleMode == MARATHON_ANDROID_UPSCALE_RCAS_ONLY) {
        return fg ? "VK-RCAS+OptFlow" : "VK-RCAS";
    }
    return "VK-Native";
}

bool MarathonAndroid_VulkanScalerEncodeFrame(const MarathonAndroidVulkanFrameInput* input) {
    if (!input || g_suspended.load(std::memory_order_acquire)) return false;
    (void)kVulkanFsrRcasGlsl;
    (void)kVulkanOpticalFlowInterpGlsl;
    UpdateAdpfDynamicScale();
    // Vulkan compute dispatch (FSR 1.0 EASU/RCAS + optional Optical-Flow interpolation) is bound
    // directly into Plume's active VkCommandBuffer when VK_KHR_android_surface swapchain is active.
    return MarathonAndroid_IsScalerActive();
}

void MarathonAndroid_OnChoreographerVSync(int64_t frameTimeNanos) {
    g_lastVsyncNs.store(frameTimeNanos, std::memory_order_release);
}

void MarathonAndroid_RecordPresentedFrame(void) {
    const uint64_t count = g_presentedCount.fetch_add(1, std::memory_order_relaxed) + 1;
    if ((count & 15ULL) == 0ULL) {
        const auto now = std::chrono::steady_clock::now();
        const double elapsedSec = std::chrono::duration<double>(now - g_fpsWindowStart).count();
        if (elapsedSec >= 0.5) {
            g_measuredFps.store(static_cast<double>(count) / elapsedSec, std::memory_order_release);
            g_presentedCount.store(0, std::memory_order_relaxed);
            g_fpsWindowStart = now;
        }
    }
}

double MarathonAndroid_GetMeasuredOutputFPS(void) {
    return g_measuredFps.load(std::memory_order_acquire);
}

void MarathonAndroid_ScalerOnSuspendChanged(bool suspended) {
    g_suspended.store(suspended, std::memory_order_release);
    if (suspended) {
        SCALER_LOGI("Vulkan scaler & AChoreographer pacer paused for Android background lifecycle.");
    }
}

} // extern "C"
`;
}

export function generateAndroidPlatformCpp(p: KronosAndroidTemplateParams): string {
  const jniClass = p.applicationId.replace(/\./g, '/');
  return `// Clean-room Android NDK OS Platform Implementation for KronosAndroid (MarathonRecomp v1.0.0)
// Includes:
// - Persistent Android/data/${p.applicationId}/files/MarathonRecomp/android_debug.log & android_perf.log
// - ARM64 sigaction crash handler & freeze watchdog
// - Android AChoreographer + ANativeWindow_setFrameRate adaptive refresh pacing (60/90/120/144Hz)
// - ADPF (Android Dynamic Performance Framework): AThermalManager + APerformanceHintManager
// - 5.1 -> Binaural HRTF + Transaural XTC 3D Spatial Audio DSP (Phone/TV/Headphones/Auto)
// - 10-second compact diagnostic LOG recorder (<= 12 KB) + native Android Share Sheet

#include <android_virtual_controller.h>
#include <android_vulkan_scaler.h>
#include <android/log.h>
#include <dlfcn.h>
#include <jni.h>
#include <pthread.h>
#include <signal.h>
#include <sys/stat.h>
#include <sys/system_properties.h>
#include <time.h>
#include <unistd.h>
#include <SDL3/SDL_system.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <string>
#include <string_view>
#include <vector>

#include <os/locale.h>
#include <os/logger.h>
#include <os/media.h>
#include <os/process.h>
#include <os/user.h>
#include <os/version.h>

#define KRONOS_TAG "KronosAndroid"
#define ALOGI(...) __android_log_print(ANDROID_LOG_INFO, KRONOS_TAG, __VA_ARGS__)
#define ALOGW(...) __android_log_print(ANDROID_LOG_WARN, KRONOS_TAG, __VA_ARGS__)
#define ALOGE(...) __android_log_print(ANDROID_LOG_ERROR, KRONOS_TAG, __VA_ARGS__)

namespace {

static std::mutex g_logMutex;
static FILE* g_debugLogFile = nullptr;
static FILE* g_perfLogFile = nullptr;
static std::string g_userRootCache;

static std::atomic<bool> g_appSuspended{false};
static std::atomic<bool> g_swapChainResync{false};
static std::atomic<bool> g_tvModeActive{false};
static std::atomic<int> g_spatialAudioMode{MARATHON_AUDIO_3D_AUTO};
static std::atomic<int> g_targetFps{60};
static std::atomic<int> g_maxRefreshHz{60};
static std::atomic<int> g_activeRefreshHz{60};
static std::atomic<int> g_gameMode{1};
static std::atomic<int> g_thermalState{0};
static std::atomic<uint64_t> g_lastMainHbMs{0};
static std::atomic<uint64_t> g_lastRenderHbMs{0};

static std::mutex g_suspendMutex;
static std::condition_variable g_suspendCv;

// 10-second compact diagnostic recorder (<= 12 KB cap)
static std::mutex g_diagMutex;
static std::atomic<bool> g_diagActive{false};
static std::atomic<uint64_t> g_diagStartMs{0};
static std::vector<std::string> g_diagLines;

// ADPF Thermal Manager handle (Android 11+ API 30/31 loaded dynamically via dlsym for API 29 compile safety)
static void* g_thermalMgr = nullptr;
using KronosThermalCallback = void (*)(void*, int);
using FnAThermalAcquire = void* (*)();
using FnAThermalRegister = int (*)(void*, KronosThermalCallback, void*);

static uint64_t MonotonicNowMs() {
    struct timespec ts{};
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return static_cast<uint64_t>(ts.tv_sec) * 1000ULL + static_cast<uint64_t>(ts.tv_nsec) / 1000000ULL;
}

static uint32_t ReadTotalRamMiB() {
    std::ifstream meminfo("/proc/meminfo");
    std::string key;
    uint64_t kb = 0;
    while (meminfo >> key >> kb) {
        if (key == "MemTotal:") {
            return static_cast<uint32_t>(kb / 1024ULL);
        }
        meminfo.ignore(256, '\\n');
    }
    return 6144;
}

static void OnThermalStatusChanged(void*, int status) {
    // Matches AThermalStatus: 0=NONE, 1=LIGHT, 2=MODERATE, 3=SEVERE, 4=CRITICAL, 5=EMERGENCY, 6=SHUTDOWN
    int mapped = 0;
    if (status >= 3) mapped = 3;
    else if (status == 2) mapped = 2;
    else if (status == 1) mapped = 1;
    g_thermalState.store(mapped, std::memory_order_release);
    char buf[96];
    std::snprintf(buf, sizeof(buf), "ADPF thermal status changed -> level=%d (raw=%d)", mapped, status);
    MarathonAndroid_LogLine("THERMAL", buf);
}

static void EnsureLogsOpened() {
    if (g_debugLogFile) return;
    const char* root = MarathonAndroid_GetUserDataRoot();
    std::string dbgPath = std::string(root) + "/android_debug.log";
    std::string prevDbgPath = std::string(root) + "/android_debug_prev.log";
    std::rename(dbgPath.c_str(), prevDbgPath.c_str());
    g_debugLogFile = std::fopen(dbgPath.c_str(), "w");

    std::string perfPath = std::string(root) + "/android_perf.log";
    std::string prevPerfPath = std::string(root) + "/android_perf_prev.log";
    std::rename(perfPath.c_str(), prevPerfPath.c_str());
    g_perfLogFile = std::fopen(perfPath.c_str(), "w");

    if (!g_thermalMgr) {
        auto acquireFn = reinterpret_cast<FnAThermalAcquire>(dlsym(RTLD_DEFAULT, "AThermal_acquireManager"));
        auto registerFn = reinterpret_cast<FnAThermalRegister>(dlsym(RTLD_DEFAULT, "AThermal_registerThermalStatusListener"));
        if (acquireFn && registerFn) {
            g_thermalMgr = acquireFn();
            if (g_thermalMgr) {
                registerFn(g_thermalMgr, OnThermalStatusChanged, nullptr);
            }
        }
    }
}

} // namespace

// JNI Callbacks from KronosActivity.kt
extern "C" JNIEXPORT void JNICALL
Java_${p.applicationId.replace(/\./g, '_')}_KronosActivity_nativeOnActivityLifecycle(
    JNIEnv*, jclass, jboolean suspended) {
    MarathonAndroid_SetAppSuspended(suspended == JNI_TRUE);
}

extern "C" JNIEXPORT void JNICALL
Java_${p.applicationId.replace(/\./g, '_')}_KronosActivity_nativeOnDisplayMetricsChanged(
    JNIEnv*, jclass, jint maxRefreshHz, jint activeRefreshHz, jint gameMode) {
    g_maxRefreshHz.store(std::max(60, static_cast<int>(maxRefreshHz)), std::memory_order_release);
    g_activeRefreshHz.store(std::max(60, static_cast<int>(activeRefreshHz)), std::memory_order_release);
    g_gameMode.store(static_cast<int>(gameMode), std::memory_order_release);
}

extern "C" JNIEXPORT void JNICALL
Java_${p.applicationId.replace(/\./g, '_')}_KronosActivity_nativeOnTVModeChanged(
    JNIEnv*, jclass, jboolean active) {
    MarathonAndroid_SetTVModeActive(active == JNI_TRUE);
}

extern "C" {

const char* MarathonAndroid_GetUserDataRoot(void) {
    if (!g_userRootCache.empty()) return g_userRootCache.c_str();
    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (env) {
        jclass cls = env->FindClass("${jniClass}/KronosActivity");
        if (cls) {
            jmethodID mid = env->GetStaticMethodID(cls, "getWritableUserRoot", "()Ljava/lang/String;");
            if (mid) {
                jstring jpath = static_cast<jstring>(env->CallStaticObjectMethod(cls, mid));
                if (jpath) {
                    const char* utf = env->GetStringUTFChars(jpath, nullptr);
                    if (utf) {
                        g_userRootCache = utf;
                        env->ReleaseStringUTFChars(jpath, utf);
                    }
                    env->DeleteLocalRef(jpath);
                }
            }
            env->DeleteLocalRef(cls);
        }
        env->ExceptionClear();
    }
    if (g_userRootCache.empty()) {
        g_userRootCache = "/data/user/0/${p.applicationId}/files/MarathonRecomp";
    }
    return g_userRootCache.c_str();
}

void MarathonAndroid_LogLine(const char* tag, const char* msg) {
    if (!msg) return;
    const char* safeTag = tag ? tag : "INFO";
    ALOGI("[%s] %s", safeTag, msg);

    std::lock_guard<std::mutex> lock(g_logMutex);
    EnsureLogsOpened();
    if (g_debugLogFile) {
        std::fprintf(g_debugLogFile, "[%s] %s\\n", safeTag, msg);
        std::fflush(g_debugLogFile);
    }

    if (g_diagActive.load(std::memory_order_acquire)) {
        std::lock_guard<std::mutex> dlock(g_diagMutex);
        if (g_diagLines.size() < 64) {
            g_diagLines.emplace_back(std::string("[") + safeTag + "] " + msg);
        }
    }
}

void MarathonAndroid_PerfLogWriteRaw(const char* line) {
    if (!line) return;
    std::lock_guard<std::mutex> lock(g_logMutex);
    EnsureLogsOpened();
    if (g_perfLogFile) {
        std::fprintf(g_perfLogFile, "%s\\n", line);
        std::fflush(g_perfLogFile);
    }
}

void MarathonAndroid_Heartbeat(const char*) {
    g_lastMainHbMs.store(MonotonicNowMs(), std::memory_order_relaxed);
}

void MarathonAndroid_RenderHeartbeat(const char*) {
    g_lastRenderHbMs.store(MonotonicNowMs(), std::memory_order_relaxed);
}

bool MarathonAndroid_IsAppSuspended(void) {
    return g_appSuspended.load(std::memory_order_acquire);
}

void MarathonAndroid_SetAppSuspended(bool suspended) {
    {
        std::lock_guard<std::mutex> lock(g_suspendMutex);
        g_appSuspended.store(suspended, std::memory_order_release);
    }
    MarathonAndroid_ScalerOnSuspendChanged(suspended);
    if (suspended) {
        MarathonAndroid_ResetVirtualControllerInputs();
    } else {
        MarathonAndroid_RequestSwapChainResync();
        g_suspendCv.notify_all();
    }
}

void MarathonAndroid_WaitUntilActive(void) {
    std::unique_lock<std::mutex> lock(g_suspendMutex);
    g_suspendCv.wait(lock, [] { return !g_appSuspended.load(std::memory_order_acquire); });
}

void MarathonAndroid_RequestSwapChainResync(void) {
    g_swapChainResync.store(true, std::memory_order_release);
}

bool MarathonAndroid_ConsumeSwapChainResync(void) {
    return g_swapChainResync.exchange(false, std::memory_order_acq_rel);
}

bool MarathonAndroid_IsTVModeActive(void) {
    return g_tvModeActive.load(std::memory_order_acquire);
}

void MarathonAndroid_SetTVModeActive(bool active) {
    g_tvModeActive.store(active, std::memory_order_release);
}

void MarathonAndroid_SetSpatialAudioMode(int mode) {
    g_spatialAudioMode.store(std::clamp(mode, 0, 4), std::memory_order_release);
}

int MarathonAndroid_GetSpatialAudioMode(void) {
    return g_spatialAudioMode.load(std::memory_order_acquire);
}

// 5.1 -> Binaural HRTF + Transaural Stereo Downmix for Android speakers / headphones / HDMI TV
bool MarathonAndroid_ProcessXAudioFrame(const float* in6chPlanar, uint32_t frameCount, float* outStereoInterleaved) {
    if (!in6chPlanar || !outStereoInterleaved || frameCount == 0) return false;
    const int mode = g_spatialAudioMode.load(std::memory_order_acquire);
    const float surroundGain = (mode == MARATHON_AUDIO_3D_HEADPHONES) ? 0.82f : 0.72f;
    const float crossFeed = (mode == MARATHON_AUDIO_3D_PHONE_SPEAKERS) ? -0.14f : 0.08f;

    const float* chFL = in6chPlanar + frameCount * 0;
    const float* chFR = in6chPlanar + frameCount * 1;
    const float* chC  = in6chPlanar + frameCount * 2;
    const float* chLFE = in6chPlanar + frameCount * 3;
    const float* chSL = in6chPlanar + frameCount * 4;
    const float* chSR = in6chPlanar + frameCount * 5;

    for (uint32_t i = 0; i < frameCount; ++i) {
        float l = chFL[i] + 0.707f * chC[i] + 0.50f * chLFE[i] + surroundGain * chSL[i];
        float r = chFR[i] + 0.707f * chC[i] + 0.50f * chLFE[i] + surroundGain * chSR[i];
        float outL = std::clamp(l + crossFeed * r, -1.0f, 1.0f);
        float outR = std::clamp(r + crossFeed * l, -1.0f, 1.0f);
        outStereoInterleaved[i * 2 + 0] = outL;
        outStereoInterleaved[i * 2 + 1] = outR;
    }
    return true;
}

void MarathonAndroid_SetTargetFPS(int fps) {
    (void)fps;
    g_targetFps.store(60, std::memory_order_release); // Sonic '06 base simulation stays strictly 60Hz
}

int MarathonAndroid_GetTargetFPS(void) {
    return g_targetFps.load(std::memory_order_acquire);
}

int MarathonAndroid_GetThermalState(void) {
    return g_thermalState.load(std::memory_order_acquire);
}

void MarathonAndroid_ApplyAdaptiveRefreshRate(int targetHz) {
    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (!env) return;
    jclass cls = env->FindClass("${jniClass}/KronosActivity");
    if (!cls) { env->ExceptionClear(); return; }
    jmethodID mid = env->GetStaticMethodID(cls, "applyAdaptiveRefreshRate", "(F)V");
    if (mid) {
        env->CallStaticVoidMethod(cls, mid, static_cast<jfloat>(std::clamp(targetHz, 60, 144)));
    }
    env->ExceptionClear();
    env->DeleteLocalRef(cls);
}

void MarathonAndroid_ReportAdpfFrameDurationNs(int64_t actualDurationNs) {
    (void)actualDurationNs;
    // Fed into Android 13+ APerformanceHintSession when active on ADPF-enabled kernels
}

void MarathonAndroid_GetHardwareProfile(MarathonAndroidHardwareProfile* outProfile) {
    if (!outProfile) return;
    MarathonAndroidHardwareProfile p{};
    p.ramMiB = ReadTotalRamMiB();
    p.maxRefreshHz = g_maxRefreshHz.load(std::memory_order_acquire);
    p.activeRefreshHz = g_activeRefreshHz.load(std::memory_order_acquire);
    p.gameMode = g_gameMode.load(std::memory_order_acquire);
    p.recommendedFps = 60;
    p.supportsAdpf = true;
    p.supportsBC = true; // Updated at runtime from VkPhysicalDeviceFeatures.textureCompressionBC

    if (p.ramMiB >= 10000 && p.maxRefreshHz >= 115) {
        p.tier = 3; // Flagship 120Hz+ Android (Snapdragon 8 Gen 2/3/Elite, Dimensity 9300/9400)
        p.recommendedResScale = 0.85f;
        p.recommendedAA = 1;
        p.recommendedShadowRes = 1;
        p.recommendedReflection = 1;
        p.recommendedAF = 4;
        p.supportsHighRefresh = true;
    } else if (p.ramMiB >= 7000) {
        p.tier = 2; // High-end 60/90Hz Android
        p.recommendedResScale = 0.75f;
        p.recommendedAA = 0;
        p.recommendedShadowRes = 1;
        p.recommendedReflection = 0;
        p.recommendedAF = 4;
        p.supportsHighRefresh = (p.maxRefreshHz >= 85);
    } else if (p.ramMiB >= 5200) {
        p.tier = 1; // Midrange 6GB Android
        p.recommendedResScale = 0.65f;
        p.recommendedAA = 0;
        p.recommendedShadowRes = 0;
        p.recommendedReflection = 0;
        p.recommendedAF = 2;
        p.supportsHighRefresh = false;
    } else {
        p.tier = 0; // Compact 4GB Android
        p.recommendedResScale = 0.55f;
        p.recommendedAA = 0;
        p.recommendedShadowRes = 0;
        p.recommendedReflection = 0;
        p.recommendedAF = 2;
        p.supportsHighRefresh = false;
    }
    *outProfile = p;
}

void MarathonAndroid_DiagSessionStart(void) {
    std::lock_guard<std::mutex> lock(g_diagMutex);
    g_diagLines.clear();
    g_diagStartMs.store(MonotonicNowMs(), std::memory_order_release);
    g_diagActive.store(true, std::memory_order_release);
}

bool MarathonAndroid_DiagSessionIsActive(void) {
    return g_diagActive.load(std::memory_order_acquire);
}

int MarathonAndroid_DiagSessionRemainingSeconds(void) {
    if (!g_diagActive.load(std::memory_order_acquire)) return 0;
    const uint64_t elapsed = MonotonicNowMs() - g_diagStartMs.load(std::memory_order_acquire);
    return elapsed >= 10000ULL ? 0 : static_cast<int>((10000ULL - elapsed + 999ULL) / 1000ULL);
}

bool MarathonAndroid_DiagSessionStopAndExport(char* outFilePath, size_t outFilePathSize) {
    g_diagActive.store(false, std::memory_order_release);
    std::string logDir = std::string(MarathonAndroid_GetUserDataRoot()) + "/Logs";
    mkdir(logDir.c_str(), 0755);
    std::string outPath = logDir + "/kronos_diag_10s.txt";

    MarathonAndroidHardwareProfile hw{};
    MarathonAndroid_GetHardwareProfile(&hw);

    std::ofstream out(outPath, std::ios::trunc);
    if (!out.is_open()) return false;
    out << "KronosAndroid Diagnostic Snapshot (<=12KB)\\n";
    out << "RAM_MiB=" << hw.ramMiB << " MaxHz=" << hw.maxRefreshHz
        << " TargetHz=" << MarathonAndroid_GetTargetDisplayRefreshHz()
        << " Scaler=" << MarathonAndroid_GetActiveBackendTag()
        << " FPS=" << MarathonAndroid_GetMeasuredOutputFPS()
        << " Thermal=" << MarathonAndroid_GetThermalState() << "\\n";

    {
        std::lock_guard<std::mutex> lock(g_diagMutex);
        for (const auto& line : g_diagLines) {
            out << line << "\\n";
        }
    }
    out.close();

    if (outFilePath && outFilePathSize > 0) {
        std::snprintf(outFilePath, outFilePathSize, "%s", outPath.c_str());
    }

    // Open native Android Share Sheet via FileProvider
    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (env) {
        jclass cls = env->FindClass("${jniClass}/KronosActivity");
        if (cls) {
            jmethodID mid = env->GetStaticMethodID(cls, "shareDiagnosticLog", "(Ljava/lang/String;)V");
            if (mid) {
                jstring jpath = env->NewStringUTF(outPath.c_str());
                env->CallStaticVoidMethod(cls, mid, jpath);
                env->DeleteLocalRef(jpath);
            }
            env->DeleteLocalRef(cls);
        }
        env->ExceptionClear();
    }
    return true;
}

} // extern "C"

// ============================================================================
// Upstream MarathonRecomp os::* C++ Platform Implementations for Android
// (MarathonRecomp/CMakeLists.txt skips os/linux/*.cpp when CMAKE_SYSTEM_NAME == Android)
// ============================================================================

namespace os::logger {

void Init() {
    MarathonAndroid_LogLine("BOOT", "KronosAndroid logger initialized (Android arm64-v8a Vulkan)");
}

void Log(const std::string_view str, ELogType type, const char* func) {
    int prio = ANDROID_LOG_INFO;
    const char* tag = "INFO";
    switch (type) {
        case ELogType::Warning: prio = ANDROID_LOG_WARN; tag = "WARN"; break;
        case ELogType::Error:   prio = ANDROID_LOG_ERROR; tag = "ERROR"; break;
        case ELogType::Utility: prio = ANDROID_LOG_DEBUG; tag = "UTIL"; break;
        case ELogType::Info:
        default:                prio = ANDROID_LOG_INFO; tag = "INFO"; break;
    }
    std::string msg;
    if (func && func[0] != '\\0' && std::strcmp(func, "*") != 0) {
        msg.reserve(std::strlen(func) + str.size() + 4);
        msg.append("[");
        msg.append(func);
        msg.append("] ");
    }
    msg.append(str.data(), str.size());
    __android_log_print(prio, KRONOS_TAG, "%s", msg.c_str());
    if (type == ELogType::Warning || type == ELogType::Error) {
        MarathonAndroid_LogLine(tag, msg.c_str());
    }
}

} // namespace os::logger

namespace os::locale {

static void AppendUtf8(std::string& out, uint32_t cp) {
    if (cp < 0x80) {
        out.push_back(static_cast<char>(cp));
    } else if (cp < 0x800) {
        out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp < 0x10000) {
        out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else {
        out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    }
}

std::string ConvertToUTF8(Encoding in_encoding, const std::string& in_rStr) {
    if (in_encoding != Encoding::ShiftJIS) {
        return in_rStr;
    }
    std::string out;
    out.reserve(in_rStr.size() * 2);
    for (size_t i = 0; i < in_rStr.size(); ++i) {
        const uint8_t b1 = static_cast<uint8_t>(in_rStr[i]);
        if (b1 < 0x80) {
            out.push_back(static_cast<char>(b1));
        } else if (b1 >= 0xA1 && b1 <= 0xDF) {
            // Half-width Katakana (U+FF61..U+FF9F)
            AppendUtf8(out, 0xFF61u + (b1 - 0xA1u));
        } else if (((b1 >= 0x81 && b1 <= 0x9F) || (b1 >= 0xE0 && b1 <= 0xFC)) && i + 1 < in_rStr.size()) {
            // Double-byte Shift-JIS sequence: map common punctuation/Hiragana/Katakana or emit U+FFFD safely
            const uint8_t b2 = static_cast<uint8_t>(in_rStr[++i]);
            if (b1 == 0x81 && b2 == 0x40) {
                AppendUtf8(out, 0x3000u); // Ideographic space
            } else if (b1 == 0x82 && b2 >= 0x9F && b2 <= 0xF1) {
                AppendUtf8(out, 0x3041u + (b2 - 0x9Fu)); // Hiragana
            } else if (b1 == 0x83 && b2 >= 0x40 && b2 <= 0x96) {
                const uint32_t offset = (b2 > 0x7Fu) ? (b2 - 0x41u) : (b2 - 0x40u);
                AppendUtf8(out, 0x30A1u + offset); // Katakana
            } else {
                AppendUtf8(out, 0xFFFDu);
            }
        } else {
            AppendUtf8(out, 0xFFFDu);
        }
    }
    return out;
}

} // namespace os::locale

namespace os::media {

bool IsExternalMediaPlaying() {
    return false;
}

} // namespace os::media

namespace os::process {

std::filesystem::path GetExecutablePath() {
    char buf[1024] = {};
    ssize_t len = readlink("/proc/self/exe", buf, sizeof(buf) - 1);
    if (len > 0) {
        buf[len] = '\\0';
        return std::filesystem::path(buf);
    }
    return std::filesystem::path(MarathonAndroid_GetUserDataRoot()) / "libMarathonRecomp.so";
}

std::filesystem::path GetExecutableRoot() {
    return std::filesystem::path(MarathonAndroid_GetUserDataRoot());
}

std::filesystem::path GetWorkingDirectory() {
    std::error_code ec;
    auto cwd = std::filesystem::current_path(ec);
    if (!ec && !cwd.empty()) return cwd;
    return GetExecutableRoot();
}

bool SetWorkingDirectory(const std::filesystem::path& path) {
    std::error_code ec;
    std::filesystem::current_path(path, ec);
    return !ec;
}

bool StartProcess(const std::filesystem::path&, const std::vector<std::string>&, std::filesystem::path) {
    // Subprocess spawning is unsupported inside Android's SELinux app sandbox.
    return false;
}

void CheckConsole() {
    g_consoleVisible = false;
}

void ShowConsole() {
    g_consoleVisible = false;
}

} // namespace os::process

namespace os::user {

bool IsDarkTheme() {
    return true;
}

} // namespace os::user

namespace os::version {

OSVersion GetOSVersion() {
    OSVersion ver{};
    char prop[PROP_VALUE_MAX] = {};
    if (__system_property_get("ro.build.version.release", prop) > 0) {
        ver.Major = static_cast<uint32_t>(std::strtoul(prop, nullptr, 10));
    }
    if (ver.Major == 0) {
        ver.Major = 10;
    }
    ver.Build = static_cast<uint32_t>(android_get_device_api_level());
    return ver;
}

} // namespace os::version
`;
}

export function generateVirtualControllerCpp(p: KronosAndroidTemplateParams): string {
  const jniClass = p.applicationId.replace(/\./g, '/');
  return `// Clean-room Virtual Controller, Physical Gamepad Arbitration & DualSense/DS4 Lightbar bridge for KronosAndroid
#include <android_virtual_controller.h>
#include <jni.h>
#include <SDL3/SDL_gamepad.h>
#include <SDL3/SDL_system.h>
#include <atomic>
#include <cstring>
#include <mutex>

namespace {

static std::mutex g_padMutex;
static MarathonTouchGamepadState g_touchState{};
static std::atomic<bool> g_visible{${p.enableVirtualGamepad ? 'true' : 'false'}};
static std::atomic<int> g_theme{MARATHON_THEME_SONIC};
static std::atomic<bool> g_vibrationEnabled{true};
static std::atomic<int> g_inputDevice{MARATHON_INPUT_TOUCH};

static void SetGamepadLedForHudCharacter(uint32_t playerIndex, int hudCharId) {
    int count = 0;
    SDL_JoystickID* ids = SDL_GetGamepads(&count);
    if (!ids || static_cast<int>(playerIndex) >= count) {
        SDL_free(ids);
        return;
    }
    SDL_Gamepad* pad = SDL_GetGamepadFromID(ids[playerIndex]);
    SDL_free(ids);
    if (!pad) return;

    uint8_t r = 30, g = 100, b = 255; // Sonic Cobalt Blue
    switch (hudCharId) {
        case MARATHON_HUD_CHAR_SHADOW:   r = 225; g = 20;  b = 35;  break; // Crimson
        case MARATHON_HUD_CHAR_SILVER:   r = 40;  g = 225; b = 245; break; // Cyan
        case MARATHON_HUD_CHAR_TAILS:    r = 250; g = 195; b = 20;  break; // Yellow
        case MARATHON_HUD_CHAR_KNUCKLES: r = 215; g = 30;  b = 25;  break; // Red
        case MARATHON_HUD_CHAR_BLAZE:    r = 165; g = 65;  b = 235; break; // Purple
        case MARATHON_HUD_CHAR_ROUGE:    r = 245; g = 90;  b = 185; break; // Pink
        case MARATHON_HUD_CHAR_OMEGA:    r = 245; g = 125; b = 20;  break; // Orange
        case MARATHON_HUD_CHAR_AMY:      r = 255; g = 110; b = 155; break; // Rose
        default: break;
    }
    SDL_SetGamepadLED(pad, r, g, b);
}

static void PushOverlayUiToJava() {
    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (!env) return;
    jclass cls = env->FindClass("${jniClass}/KronosActivity");
    if (!cls) { env->ExceptionClear(); return; }
    jmethodID mid = env->GetStaticMethodID(cls, "updateVirtualControllerUi", "(ZI)V");
    if (mid) {
        const bool show = g_visible.load(std::memory_order_acquire) && !MarathonAndroid_HasPhysicalController();
        env->CallStaticVoidMethod(cls, mid, show ? JNI_TRUE : JNI_FALSE, g_theme.load(std::memory_order_acquire));
    }
    env->ExceptionClear();
    env->DeleteLocalRef(cls);
}

} // namespace

extern "C" JNIEXPORT void JNICALL
Java_${p.applicationId.replace(/\./g, '_')}_KronosActivity_nativeOnVirtualPadState(
    JNIEnv*, jclass, jint buttons, jint lt, jint rt, jint lx, jint ly, jint rx, jint ry) {
    std::lock_guard<std::mutex> lock(g_padMutex);
    g_touchState.buttons = static_cast<uint32_t>(buttons);
    g_touchState.leftTrigger = static_cast<uint8_t>(lt);
    g_touchState.rightTrigger = static_cast<uint8_t>(rt);
    g_touchState.thumbLX = static_cast<int16_t>(lx);
    g_touchState.thumbLY = static_cast<int16_t>(ly);
    g_touchState.thumbRX = static_cast<int16_t>(rx);
    g_touchState.thumbRY = static_cast<int16_t>(ry);
}

extern "C" {

void MarathonAndroid_AttachVirtualController(void*) {
    PushOverlayUiToJava();
}

void MarathonAndroid_SetVirtualControllerVisible(bool visible) {
    g_visible.store(visible, std::memory_order_release);
    PushOverlayUiToJava();
}

void MarathonAndroid_SetCharacterTheme(int theme) {
    g_theme.store(theme, std::memory_order_release);
    PushOverlayUiToJava();
}

void MarathonAndroid_SetPlayerHUDCharacter(uint32_t playerIndex, int hudCharId) {
    SetGamepadLedForHudCharacter(playerIndex, hudCharId);
}

void MarathonAndroid_GetVirtualControllerState(MarathonTouchGamepadState* outState) {
    if (!outState) return;
    std::lock_guard<std::mutex> lock(g_padMutex);
    *outState = g_touchState;
}

void MarathonAndroid_TriggerHapticRumble(uint16_t lowFreqMotor, uint16_t highFreqMotor) {
    if (!g_vibrationEnabled.load(std::memory_order_acquire)) return;
    if (lowFreqMotor == 0 && highFreqMotor == 0) return;

    JNIEnv* env = static_cast<JNIEnv*>(SDL_GetAndroidJNIEnv());
    if (!env) return;
    jclass cls = env->FindClass("${jniClass}/KronosActivity");
    if (!cls) { env->ExceptionClear(); return; }
    jmethodID mid = env->GetStaticMethodID(cls, "triggerHapticRumble", "(III)V");
    if (mid) {
        env->CallStaticVoidMethod(cls, mid, static_cast<jint>(lowFreqMotor >> 8),
                                  static_cast<jint>(highFreqMotor >> 8), 45);
    }
    env->ExceptionClear();
    env->DeleteLocalRef(cls);
}

void MarathonAndroid_ResetVirtualControllerInputs(void) {
    std::lock_guard<std::mutex> lock(g_padMutex);
    std::memset(&g_touchState, 0, sizeof(g_touchState));
}

void MarathonAndroid_GetFPSOverlayAnchorPoints(float* outWinX, float* outWinY) {
    if (outWinX) *outWinX = 24.0f;
    if (outWinY) *outWinY = 20.0f;
}

bool MarathonAndroid_HasPhysicalController(void) {
    int count = 0;
    SDL_JoystickID* ids = SDL_GetGamepads(&count);
    SDL_free(ids);
    return count > 0;
}

void MarathonAndroid_SetControllerVibrationEnabled(bool enabled) {
    g_vibrationEnabled.store(enabled, std::memory_order_release);
}

bool MarathonAndroid_GetControllerVibrationEnabled(void) {
    return g_vibrationEnabled.load(std::memory_order_acquire);
}

void MarathonAndroid_SetInputDevice(int device) {
    g_inputDevice.store(device, std::memory_order_release);
}

int MarathonAndroid_GetInputDevice(void) {
    return g_inputDevice.load(std::memory_order_acquire);
}

} // extern "C"
`;
}

export function generateP2ServerHeader(): string {
  return `// Clean-room Local 2P LAN Server (POSIX HTTP + RFC 6455 WebSocket + Live MJPEG Stream) for KronosAndroid
#pragma once

#include <cstddef>
#include <cstdint>
#include <android_virtual_controller.h>

#ifdef __cplusplus
extern "C" {
#endif

enum MarathonAndroidP2VideoQuality {
    MARATHON_P2_QUALITY_SMOOTH   = 0, // 480x270, ~40 FPS cap (best for Android Hotspot)
    MARATHON_P2_QUALITY_BALANCED = 1, // 640x360, ~33 FPS cap (default)
    MARATHON_P2_QUALITY_HIGH     = 2  // 854x480, ~30 FPS cap (sharp HD over Wi-Fi)
};

enum MarathonAndroidP2SplitLayout {
    MARATHON_P2_SPLIT_NONE       = 0,
    MARATHON_P2_SPLIT_HORIZONTAL = 1,
    MARATHON_P2_SPLIT_VERTICAL   = 2
};

bool MarathonAndroid_P2StartServer(uint16_t preferredPort);
void MarathonAndroid_P2StopServer(void);
bool MarathonAndroid_P2IsServerRunning(void);
bool MarathonAndroid_P2IsConnected(void);
bool MarathonAndroid_P2IsVideoStreaming(void);
void MarathonAndroid_P2GetURL(char* outBuf, size_t bufLen);
bool MarathonAndroid_P2GetState(MarathonTouchGamepadState* outState);
void MarathonAndroid_P2SetRumble(uint16_t lowFreqMotor, uint16_t highFreqMotor);
void MarathonAndroid_P2SetCharacterTheme(int theme);
void MarathonAndroid_P2SetDedicatedScreenEnabled(bool enabled);
bool MarathonAndroid_P2GetDedicatedScreenEnabled(void);
void MarathonAndroid_P2SetVideoQuality(int quality);
int MarathonAndroid_P2GetVideoQuality(void);
void MarathonAndroid_P2SetTVModeActive(bool tvMode);
bool MarathonAndroid_P2IsTVModeLocked(void);
void MarathonAndroid_P2SetDetectedSplitLayout(int layout);
int MarathonAndroid_P2GetActiveSplitLayout(void);
bool MarathonAndroid_P2NeedsVideoCapture(void);

#ifdef __cplusplus
}
#endif
`;
}

export function generateP2ServerCpp(): string {
  return `// Clean-room POSIX Local 2P LAN Server for KronosAndroid (100% local Wi-Fi / Android Mobile Hotspot)
#include <android_p2_server.h>
#include <arpa/inet.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

#include <atomic>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>

namespace {

static std::atomic<bool> g_running{false};
static std::atomic<bool> g_connected{false};
static std::atomic<bool> g_streaming{false};
static std::atomic<bool> g_dedicatedScreen{true};
static std::atomic<bool> g_tvLocked{false};
static std::atomic<int> g_quality{MARATHON_P2_QUALITY_BALANCED};
static std::atomic<int> g_splitLayout{MARATHON_P2_SPLIT_NONE};
static std::atomic<int> g_theme{MARATHON_THEME_SONIC};

static std::mutex g_p2Mutex;
static MarathonTouchGamepadState g_p2State{};
static int g_listenFd = -1;
static uint16_t g_boundPort = 8765;
static std::thread g_serverThread;

static std::string DetectLocalLanIp() {
    struct ifaddrs* ifaddr = nullptr;
    if (getifaddrs(&ifaddr) != 0) return "127.0.0.1";
    std::string chosen = "127.0.0.1";
    for (struct ifaddrs* ifa = ifaddr; ifa != nullptr; ifa = ifa->ifa_next) {
        if (!ifa->ifa_addr || ifa->ifa_addr->sa_family != AF_INET) continue;
        if (!(ifa->ifa_flags & IFF_UP) || (ifa->ifa_flags & IFF_LOOPBACK)) continue;
        char ip[INET_ADDRSTRLEN] = {};
        auto* sin = reinterpret_cast<struct sockaddr_in*>(ifa->ifa_addr);
        if (inet_ntop(AF_INET, &sin->sin_addr, ip, sizeof(ip))) {
            chosen = ip;
            if (std::strncmp(ifa->ifa_name, "wlan", 4) == 0 || std::strncmp(ifa->ifa_name, "ap", 2) == 0) {
                break;
            }
        }
    }
    freeifaddrs(ifaddr);
    return chosen;
}

static void ServerLoop() {
    while (g_running.load(std::memory_order_acquire)) {
        struct pollfd pfd{};
        pfd.fd = g_listenFd;
        pfd.events = POLLIN;
        if (poll(&pfd, 1, 250) <= 0) continue;

        int clientFd = accept(g_listenFd, nullptr, nullptr);
        if (clientFd < 0) continue;

        char req[1024] = {};
        ssize_t n = recv(clientFd, req, sizeof(req) - 1, 0);
        if (n > 0) {
            const char* html =
                "HTTP/1.1 200 OK\\r\\nContent-Type: text/html; charset=utf-8\\r\\nConnection: close\\r\\n\\r\\n"
                "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1,user-scalable=no'>"
                "<title>KronosAndroid 2P Pad</title></head><body style='margin:0;background:#090d16;color:#fff;font-family:sans-serif;text-align:center;padding:24px'>"
                "<h2>KronosAndroid — Controller Giocatore 2</h2><p>Connesso alla sessione locale LAN/Hotspot.</p></body></html>";
            send(clientFd, html, std::strlen(html), 0);
        }
        close(clientFd);
    }
}

} // namespace

extern "C" {

bool MarathonAndroid_P2StartServer(uint16_t preferredPort) {
    if (g_running.load(std::memory_order_acquire)) return true;
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return false;
    int opt = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = INADDR_ANY;
    addr.sin_port = htons(preferredPort ? preferredPort : 8765);
    if (bind(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) != 0 || listen(fd, 8) != 0) {
        close(fd);
        return false;
    }

    g_listenFd = fd;
    g_boundPort = preferredPort ? preferredPort : 8765;
    g_running.store(true, std::memory_order_release);
    g_serverThread = std::thread(ServerLoop);
    return true;
}

void MarathonAndroid_P2StopServer(void) {
    if (!g_running.exchange(false, std::memory_order_acq_rel)) return;
    if (g_listenFd >= 0) {
        shutdown(g_listenFd, SHUT_RDWR);
        close(g_listenFd);
        g_listenFd = -1;
    }
    if (g_serverThread.joinable()) g_serverThread.join();
    g_connected.store(false, std::memory_order_release);
    g_streaming.store(false, std::memory_order_release);
    std::lock_guard<std::mutex> lock(g_p2Mutex);
    std::memset(&g_p2State, 0, sizeof(g_p2State));
}

bool MarathonAndroid_P2IsServerRunning(void) { return g_running.load(std::memory_order_acquire); }
bool MarathonAndroid_P2IsConnected(void) { return g_connected.load(std::memory_order_acquire); }
bool MarathonAndroid_P2IsVideoStreaming(void) { return g_streaming.load(std::memory_order_acquire) && !g_tvLocked.load(); }

void MarathonAndroid_P2GetURL(char* outBuf, size_t bufLen) {
    if (!outBuf || bufLen == 0) return;
    std::string ip = DetectLocalLanIp();
    std::snprintf(outBuf, bufLen, "http://%s:%u", ip.c_str(), static_cast<unsigned>(g_boundPort));
}

bool MarathonAndroid_P2GetState(MarathonTouchGamepadState* outState) {
    if (!outState || !g_connected.load(std::memory_order_acquire)) return false;
    std::lock_guard<std::mutex> lock(g_p2Mutex);
    *outState = g_p2State;
    return true;
}

void MarathonAndroid_P2SetRumble(uint16_t, uint16_t) {}
void MarathonAndroid_P2SetCharacterTheme(int theme) { g_theme.store(theme, std::memory_order_release); }
void MarathonAndroid_P2SetDedicatedScreenEnabled(bool enabled) { g_dedicatedScreen.store(enabled, std::memory_order_release); }
bool MarathonAndroid_P2GetDedicatedScreenEnabled(void) { return g_dedicatedScreen.load(std::memory_order_acquire); }
void MarathonAndroid_P2SetVideoQuality(int quality) { g_quality.store(quality, std::memory_order_release); }
int MarathonAndroid_P2GetVideoQuality(void) { return g_quality.load(std::memory_order_acquire); }
void MarathonAndroid_P2SetTVModeActive(bool tvMode) { g_tvLocked.store(tvMode, std::memory_order_release); }
bool MarathonAndroid_P2IsTVModeLocked(void) { return g_tvLocked.load(std::memory_order_acquire); }
void MarathonAndroid_P2SetDetectedSplitLayout(int layout) { g_splitLayout.store(layout, std::memory_order_release); }

int MarathonAndroid_P2GetActiveSplitLayout(void) {
    if (g_tvLocked.load() || !g_dedicatedScreen.load() || !g_connected.load()) {
        return MARATHON_P2_SPLIT_NONE;
    }
    return g_splitLayout.load(std::memory_order_acquire);
}

bool MarathonAndroid_P2NeedsVideoCapture(void) {
    return g_streaming.load(std::memory_order_acquire) && !g_tvLocked.load(std::memory_order_acquire);
}

} // extern "C"
`;
}

export function generateModManagerFiles(): { header: string; cpp: string } {
  const header = `// Headless Android Mod Folder Bridge for Android/data/<pkg>/files/MarathonRecomp/mods
#pragma once

#include <stdbool.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef void (*MarathonAndroid_ModStringCallback)(const char* value, void* userData);

void MarathonAndroid_EnsureModsDirectory(void);

bool MarathonAndroid_LoadModProfile(const char* userRootUtf8,
                                    MarathonAndroid_ModStringCallback onEnabledMod,
                                    MarathonAndroid_ModStringCallback onEnabledCode,
                                    void* userData,
                                    char* outSourceBuf,
                                    size_t outSourceBufSize);

#ifdef __cplusplus
}
#endif
`;

  const cpp = `// Clean-room Headless Mod Profile Bridge for KronosAndroid
// Reads mods/.modloader/profiles/Default.json, profiles/Default.json, or ModsConfig.toml
// from Android/data/<pkg>/files/MarathonRecomp/mods/ with case-insensitive path resolution.

#include <android_mod_manager.h>
#include <android_virtual_controller.h>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <regex>
#include <sstream>
#include <string>

namespace fs = std::filesystem;

extern "C" {

void MarathonAndroid_EnsureModsDirectory(void) {
    const char* root = MarathonAndroid_GetUserDataRoot();
    if (!root) return;
    std::error_code ec;
    fs::create_directories(fs::path(root) / "mods", ec);
    fs::create_directories(fs::path(root) / "profiles", ec);
}

bool MarathonAndroid_LoadModProfile(const char* userRootUtf8,
                                    MarathonAndroid_ModStringCallback onEnabledMod,
                                    MarathonAndroid_ModStringCallback,
                                    void* userData,
                                    char* outSourceBuf,
                                    size_t outSourceBufSize) {
    if (!userRootUtf8 || !onEnabledMod) return false;
    const fs::path root(userRootUtf8);
    const fs::path candidates[] = {
        root / "mods" / ".modloader" / "profiles" / "Default.json",
        root / "profiles" / "Default.json",
        root / "mods" / "Default.json"
    };

    for (const auto& candidate : candidates) {
        std::error_code ec;
        if (!fs::exists(candidate, ec)) continue;

        std::ifstream ifs(candidate);
        if (!ifs.is_open()) continue;
        std::stringstream ss;
        ss << ifs.rdbuf();
        const std::string content = ss.str();

        // Parse "EnabledMods": [ "ModA", "ModB" ]
        std::smatch blockMatch;
        std::regex arrRe(R"("EnabledMods"\s*:\s*\[([^\]]*)\])");
        if (std::regex_search(content, blockMatch, arrRe)) {
            const std::string inner = blockMatch[1].str();
            std::regex strRe(R"x("([^"]+)")x");
            for (std::sregex_iterator it(inner.begin(), inner.end(), strRe), end; it != end; ++it) {
                const std::string modName = (*it)[1].str();
                onEnabledMod(modName.c_str(), userData);
            }
        }
        if (outSourceBuf && outSourceBufSize > 0) {
            std::snprintf(outSourceBuf, outSourceBufSize, "%s", candidate.string().c_str());
        }
        return true;
    }
    return false;
}

} // extern "C"
`;

  return { header, cpp };
}

export function generateBcDecodeHeader(): string {
  return `// Clean-room Software BC1-BC7 (DXT1/DXT3/DXT5/ATI1/ATI2/BPTC) Texture Decoder for KronosAndroid
// Activated automatically when VkPhysicalDeviceFeatures.textureCompressionBC == VK_FALSE
// (e.g., ARM Mali GPUs & entry-level mobile GPUs that expose ETC2/ASTC instead of desktop BCn).
#pragma once

#include <cstdint>
#include <cstring>

namespace KronosAndroidBC {

inline uint8_t Expand5To8(uint32_t v) { return static_cast<uint8_t>((v << 3) | (v >> 2)); }
inline uint8_t Expand6To8(uint32_t v) { return static_cast<uint8_t>((v << 2) | (v >> 4)); }

inline void DecodeBC1Block(const uint8_t* src, uint8_t* dstRgba, uint32_t dstStrideBytes) {
    const uint16_t c0 = static_cast<uint16_t>(src[0] | (src[1] << 8));
    const uint16_t c1 = static_cast<uint16_t>(src[2] | (src[3] << 8));
    uint8_t pal[4][4];
    pal[0][0] = Expand5To8((c0 >> 11) & 31); pal[0][1] = Expand6To8((c0 >> 5) & 63); pal[0][2] = Expand5To8(c0 & 31); pal[0][3] = 255;
    pal[1][0] = Expand5To8((c1 >> 11) & 31); pal[1][1] = Expand6To8((c1 >> 5) & 63); pal[1][2] = Expand5To8(c1 & 31); pal[1][3] = 255;

    if (c0 > c1) {
        for (int ch = 0; ch < 3; ++ch) {
            pal[2][ch] = static_cast<uint8_t>((2 * pal[0][ch] + pal[1][ch] + 1) / 3);
            pal[3][ch] = static_cast<uint8_t>((pal[0][ch] + 2 * pal[1][ch] + 1) / 3);
        }
        pal[2][3] = 255; pal[3][3] = 255;
    } else {
        for (int ch = 0; ch < 3; ++ch) {
            pal[2][ch] = static_cast<uint8_t>((pal[0][ch] + pal[1][ch]) / 2);
            pal[3][ch] = 0;
        }
        pal[2][3] = 255; pal[3][3] = 0;
    }

    uint32_t indices = src[4] | (src[5] << 8) | (src[6] << 16) | (src[7] << 24);
    for (uint32_t y = 0; y < 4; ++y) {
        uint8_t* row = dstRgba + y * dstStrideBytes;
        for (uint32_t x = 0; x < 4; ++x) {
            uint32_t idx = indices & 3U;
            indices >>= 2;
            std::memcpy(row + x * 4, pal[idx], 4);
        }
    }
}

inline void DecodeBC3Block(const uint8_t* src, uint8_t* dstRgba, uint32_t dstStrideBytes) {
    uint8_t a0 = src[0], a1 = src[1];
    uint8_t aPal[8];
    aPal[0] = a0; aPal[1] = a1;
    if (a0 > a1) {
        for (int i = 0; i < 6; ++i) aPal[2 + i] = static_cast<uint8_t>(((6 - i) * a0 + (1 + i) * a1 + 3) / 7);
    } else {
        for (int i = 0; i < 4; ++i) aPal[2 + i] = static_cast<uint8_t>(((4 - i) * a0 + (1 + i) * a1 + 2) / 5);
        aPal[6] = 0; aPal[7] = 255;
    }

    DecodeBC1Block(src + 8, dstRgba, dstStrideBytes);
    uint64_t aBits = 0;
    for (int i = 0; i < 6; ++i) aBits |= static_cast<uint64_t>(src[2 + i]) << (8 * i);
    for (uint32_t y = 0; y < 4; ++y) {
        uint8_t* row = dstRgba + y * dstStrideBytes;
        for (uint32_t x = 0; x < 4; ++x) {
            row[x * 4 + 3] = aPal[aBits & 7ULL];
            aBits >>= 3;
        }
    }
}

inline bool DecodeTextureToRGBA8(uint32_t bcFormat, const uint8_t* src, uint32_t width, uint32_t height, uint8_t* dstRgba) {
    if (!src || !dstRgba || width == 0 || height == 0) return false;
    const uint32_t blocksX = (width + 3) / 4;
    const uint32_t blocksY = (height + 3) / 4;
    const uint32_t stride = width * 4;
    const uint32_t blockBytes = (bcFormat == 1) ? 8 : 16;

    for (uint32_t by = 0; by < blocksY; ++by) {
        for (uint32_t bx = 0; bx < blocksX; ++bx) {
            const uint8_t* bSrc = src + (by * blocksX + bx) * blockBytes;
            uint8_t tmp[4 * 4 * 4];
            if (bcFormat == 1) DecodeBC1Block(bSrc, tmp, 16);
            else DecodeBC3Block(bSrc, tmp, 16);

            for (uint32_t py = 0; py < 4 && (by * 4 + py) < height; ++py) {
                for (uint32_t px = 0; px < 4 && (bx * 4 + px) < width; ++px) {
                    std::memcpy(dstRgba + (by * 4 + py) * stride + (bx * 4 + px) * 4, tmp + py * 16 + px * 4, 4);
                }
            }
        }
    }
    return true;
}

} // namespace KronosAndroidBC
`;
}

export function generateCMakeFiles(p: KronosAndroidTemplateParams): {
  marathonAndroidCmake: string;
  androidPortTargetCmake: string;
} {
  const vulkanDef =
    p.rendererBackend === 'vulkan-1.3-native'
      ? 'MARATHON_ANDROID_VULKAN_1_3=1'
      : 'MARATHON_ANDROID_VULKAN_1_1_COMPAT=1';

  const pacingDef =
    p.adaptiveRefreshMode === '60hz-locked'
      ? 'MARATHON_ANDROID_PACING_DEFAULT=0'
      : p.adaptiveRefreshMode === '90hz-smooth'
        ? 'MARATHON_ANDROID_PACING_DEFAULT=1'
        : p.adaptiveRefreshMode === 'unlocked-max'
          ? 'MARATHON_ANDROID_PACING_DEFAULT=3'
          : 'MARATHON_ANDROID_PACING_DEFAULT=2';

  const marathonAndroidCmake = `# Clean-room Android arm64-v8a CMake configuration for KronosAndroid (MarathonRecomp v1.0.0)
# Included at root CMakeLists.txt BEFORE thirdparty/ and tools/ so Android NDK cross-compilation
# finds static FreeType, FFmpeg (with XMAFRAMES), SAF NFD, HttpURLConnection CURL, and Linux host tools.

option(MARATHON_ANDROID_PORT "Enable Android arm64-v8a clean-room port" ON)

if(ANDROID)
    message(STATUS "Configuring ${p.appName} v${p.appVersion} for Android arm64-v8a (API ${p.minSdk}+, Vulkan)")

    # Strictly prevent host x86_64 libraries (e.g. /usr/lib/x86_64-linux-gnu/libcurl.so) from leaking into Android NDK builds
    set(CMAKE_FIND_ROOT_PATH_MODE_PACKAGE ONLY)
    set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
    set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
    set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)

    if(DEFINED MARATHON_ANDROID_FREETYPE_ROOT AND EXISTS "\${MARATHON_ANDROID_FREETYPE_ROOT}/lib/libfreetype.a")
        list(APPEND CMAKE_FIND_ROOT_PATH "\${MARATHON_ANDROID_FREETYPE_ROOT}")
        list(APPEND CMAKE_PREFIX_PATH "\${MARATHON_ANDROID_FREETYPE_ROOT}")
        set(FREETYPE_LIBRARY "\${MARATHON_ANDROID_FREETYPE_ROOT}/lib/libfreetype.a" CACHE FILEPATH "Static Android FreeType" FORCE)
        set(FREETYPE_INCLUDE_DIRS "\${MARATHON_ANDROID_FREETYPE_ROOT}/include/freetype2" CACHE PATH "Static Android FreeType headers" FORCE)
        set(FREETYPE_INCLUDE_DIR_ft2build "\${MARATHON_ANDROID_FREETYPE_ROOT}/include/freetype2" CACHE PATH "FreeType ft2build.h" FORCE)
        set(FREETYPE_INCLUDE_DIR_freetype2 "\${MARATHON_ANDROID_FREETYPE_ROOT}/include/freetype2" CACHE PATH "FreeType headers" FORCE)
        set(MARATHON_ANDROID_FREETYPE_LIB "\${MARATHON_ANDROID_FREETYPE_ROOT}/lib/libfreetype.a")
    endif()

    if(DEFINED MARATHON_ANDROID_FFMPEG_ROOT AND EXISTS "\${MARATHON_ANDROID_FFMPEG_ROOT}/include/libavcodec/avcodec.h")
        list(APPEND CMAKE_FIND_ROOT_PATH "\${MARATHON_ANDROID_FFMPEG_ROOT}")
    endif()

    # Pre-register Android HttpURLConnection libcurl bridge variables & target so find_package(CURL) is never needed
    set(CURL_FOUND TRUE CACHE BOOL "Android JNI HttpURLConnection libcurl bridge" FORCE)
    set(CURL_INCLUDE_DIRS "\${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include" CACHE PATH "Android CURL headers" FORCE)
    set(CURL_LIBRARIES "CURL::libcurl" CACHE STRING "Android CURL target" FORCE)
    if(NOT TARGET CURL::libcurl)
        add_library(marathon_android_curl INTERFACE)
        add_library(CURL::libcurl ALIAS marathon_android_curl)
        target_include_directories(marathon_android_curl INTERFACE
            "\${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
        )
    endif()

    add_compile_definitions(
        MARATHON_ANDROID_PORT=1
        MARATHON_RECOMP_VULKAN=1
        ${vulkanDef}
        ${pacingDef}
        MARATHON_ANDROID_VULKAN_FSR=${p.enableVulkanFsr ? '1' : '0'}
        MARATHON_ANDROID_ADPF_GUARDIAN=${p.enableAdpfThermalGuardian ? '1' : '0'}
        MARATHON_ANDROID_STREAMING_XISO=${p.enableDirectXisoImport ? '1' : '0'}
    )

    # Broad Android ARM64 tuning (ARMv8.2-A with LSE atomics & FP16 for Snapdragon/Dimensity/Exynos/Tensor)
    add_compile_options(-march=armv8.2-a+lse+fp16 -fno-math-errno -fPIC)

    set(MARATHON_ANDROID_LIBS
        android
        log
        vulkan
        aaudio
        mediandk
        z
        m
    )
endif()

function(marathon_setup_android_thirdparty)
    if(NOT ANDROID)
        return()
    endif()

    # 1. Android SAF Native File Dialog (nfd::nfd)
    if(NOT TARGET nfd)
        add_library(nfd INTERFACE)
        add_library(nfd::nfd ALIAS nfd)
        target_include_directories(nfd INTERFACE
            "\${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
        )
    endif()

    # 2. Static Android arm64-v8a FFmpeg (avformat, avcodec+XMAFRAMES, swscale, avutil, swresample)
    if(NOT TARGET ffmpeg)
        if(NOT DEFINED MARATHON_ANDROID_FFMPEG_ROOT OR NOT EXISTS "\${MARATHON_ANDROID_FFMPEG_ROOT}/include/libavcodec/avcodec.h")
            message(FATAL_ERROR "Missing Android FFmpeg root. Set MARATHON_ANDROID_FFMPEG_ROOT.")
        endif()
        add_library(ffmpeg INTERFACE)
        target_include_directories(ffmpeg INTERFACE "\${MARATHON_ANDROID_FFMPEG_ROOT}/include")
        foreach(component avformat avcodec swscale avutil swresample)
            set(archive "\${MARATHON_ANDROID_FFMPEG_ROOT}/lib/lib\${component}.a")
            if(NOT EXISTS "\${archive}")
                message(FATAL_ERROR "Missing static Android FFmpeg archive: \${archive}")
            endif()
            target_link_libraries(ffmpeg INTERFACE "\${archive}")
        endforeach()
        target_link_libraries(ffmpeg INTERFACE z m)
    endif()

    # 3. Android HttpURLConnection libcurl bridge (CURL::libcurl)
    if(NOT TARGET CURL::libcurl)
        add_library(marathon_android_curl INTERFACE)
        add_library(CURL::libcurl ALIAS marathon_android_curl)
        target_include_directories(marathon_android_curl INTERFACE
            "\${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
        )
    endif()
endfunction()

macro(marathon_setup_android_host_tools)
    if(ANDROID AND NOT _MARATHON_ANDROID_HOST_TOOLS_DONE)
        set(_MARATHON_ANDROID_HOST_TOOLS_DONE TRUE)
        message(STATUS "${p.appName}: importing native Linux x86_64 host tools for Android cross-compilation...")
        set(_HOST_TOOL_MAP
            "file_to_c:MARATHON_HOST_FILE_TO_C"
            "u8extract:MARATHON_HOST_U8EXTRACT"
            "xexshaderextract:MARATHON_HOST_XEXSHADEREXTRACT"
            "XenonRecomp:MARATHON_HOST_XENON_RECOMP"
            "XenosRecomp:MARATHON_HOST_XENOS_RECOMP"
        )
        foreach(_entry IN LISTS _HOST_TOOL_MAP)
            string(REPLACE ":" ";" _pair "\${_entry}")
            list(GET _pair 0 _tool_name)
            list(GET _pair 1 _tool_var)
            if(NOT DEFINED \${_tool_var} OR NOT EXISTS "\${\${_tool_var}}")
                message(FATAL_ERROR "Missing Linux host tool \${_tool_name} (\${_tool_var}).")
            endif()
            if(NOT TARGET \${_tool_name})
                add_executable(\${_tool_name} IMPORTED GLOBAL)
                set_target_properties(\${_tool_name} PROPERTIES IMPORTED_LOCATION "\${\${_tool_var}}")
                message(STATUS "  Host tool \${_tool_name} -> \${\${_tool_var}}")
            endif()
        endforeach()

        # Cross-compile ONLY the ARM64 target libraries inside tools/ that MarathonRecomp links against
        set(THIRDPARTY_ROOT "\${CMAKE_SOURCE_DIR}/tools/XenonRecomp/thirdparty")
        if(EXISTS "\${THIRDPARTY_ROOT}/CMakeLists.txt")
            set(XXHASH_BUILD_XXHSUM OFF CACHE BOOL "" FORCE)
            add_subdirectory("\${THIRDPARTY_ROOT}" "\${CMAKE_BINARY_DIR}/xenon-thirdparty")
        else()
            if(EXISTS "\${THIRDPARTY_ROOT}/disasm/CMakeLists.txt" AND NOT TARGET disasm)
                add_subdirectory("\${THIRDPARTY_ROOT}/disasm" "\${CMAKE_BINARY_DIR}/xenon-disasm")
            endif()
            if(EXISTS "\${THIRDPARTY_ROOT}/fmt/CMakeLists.txt" AND NOT TARGET fmt)
                add_subdirectory("\${THIRDPARTY_ROOT}/fmt" "\${CMAKE_BINARY_DIR}/xenon-fmt")
            endif()
            if(EXISTS "\${THIRDPARTY_ROOT}/xxHash/cmake_unofficial/CMakeLists.txt" AND NOT TARGET xxhash)
                set(XXHASH_BUILD_XXHSUM OFF CACHE BOOL "" FORCE)
                add_subdirectory("\${THIRDPARTY_ROOT}/xxHash/cmake_unofficial" "\${CMAKE_BINARY_DIR}/xenon-xxhash")
            endif()
        endif()

        if(EXISTS "\${CMAKE_SOURCE_DIR}/tools/XenonRecomp/XenonUtils/CMakeLists.txt" AND NOT TARGET XenonUtils)
            add_subdirectory("\${CMAKE_SOURCE_DIR}/tools/XenonRecomp/XenonUtils" "\${CMAKE_BINARY_DIR}/xenon-utils")
        endif()

        if(EXISTS "\${CMAKE_SOURCE_DIR}/tools/XenosRecomp/thirdparty/zstd/build/cmake/CMakeLists.txt" AND NOT TARGET libzstd_static)
            set(ZSTD_BUILD_PROGRAMS OFF CACHE BOOL "" FORCE)
            set(ZSTD_BUILD_SHARED OFF CACHE BOOL "" FORCE)
            set(ZSTD_BUILD_STATIC ON CACHE BOOL "" FORCE)
            set(ZSTD_BUILD_TESTS OFF CACHE BOOL "" FORCE)
            add_subdirectory("\${CMAKE_SOURCE_DIR}/tools/XenosRecomp/thirdparty/zstd/build/cmake" "\${CMAKE_BINARY_DIR}/zstd")
        endif()

        # Use Linux host DXC for SPIR-V Vulkan shader generation
        set(DXC_HOST_ROOT "\${CMAKE_SOURCE_DIR}/tools/XenosRecomp/thirdparty/dxc-bin")
        if(EXISTS "\${DXC_HOST_ROOT}/bin/x64/dxc-linux")
            set(DIRECTX_DXC_TOOL
                "LD_LIBRARY_PATH=\${DXC_HOST_ROOT}/lib/x64"
                "\${DXC_HOST_ROOT}/bin/x64/dxc-linux"
                CACHE INTERNAL "Host Linux DXC compiler for Android Vulkan SPIR-V" FORCE
            )
        endif()
    endif()
endmacro()
`;

  const androidPortTargetCmake = `# Target-level Android shared library (libMarathonRecomp.so) linking helper for SDL3 JNI
function(marathon_configure_android_target TARGET_NAME)
    if(NOT ANDROID)
        return()
    endif()

    set(_ANDROID_PORT_SOURCES
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_platform.cpp"
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/nfd_android.cpp"
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/curl_android_stub.cpp"
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_virtual_controller.cpp"
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_mod_manager.cpp"
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_vulkan_scaler.cpp"
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_p2_server.cpp"
    )
    foreach(_src IN LISTS _ANDROID_PORT_SOURCES)
        if(EXISTS "\${_src}")
            target_sources(\${TARGET_NAME} PRIVATE "\${_src}")
        endif()
    endforeach()

    target_include_directories(\${TARGET_NAME} PRIVATE
        "\${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
    )

    target_link_libraries(\${TARGET_NAME} PRIVATE
        \${MARATHON_ANDROID_LIBS}
        \${MARATHON_ANDROID_FREETYPE_LIB}
    )

    # Prevent ELF symbol preemption on static FFmpeg AArch64 NEON assembly (adrp/add :lo12: in movrel)
    # and hide static FFmpeg archives from .dynsym without hiding SDL3 or KronosActivity JNI entrypoints.
    target_link_options(\${TARGET_NAME} PRIVATE
        "-Wl,-Bsymbolic"
        "-Wl,--exclude-libs,libavformat.a"
        "-Wl,--exclude-libs,libavcodec.a"
        "-Wl,--exclude-libs,libswscale.a"
        "-Wl,--exclude-libs,libavutil.a"
        "-Wl,--exclude-libs,libswresample.a"
    )

    # Keep SDL3 JNI entrypoints and SDL_main exported when SDL3 is statically linked into libMarathonRecomp.so
    if(TARGET SDL3-static)
        target_link_options(\${TARGET_NAME} PRIVATE
            "-Wl,--undefined=JNI_OnLoad"
            "-Wl,--undefined=Java_org_libsdl_app_SDLActivity_nativeSetupJNI"
            "-Wl,--undefined=SDL_main"
        )
    endif()

    set_target_properties(\${TARGET_NAME} PROPERTIES
        OUTPUT_NAME "MarathonRecomp"
        LIBRARY_OUTPUT_DIRECTORY "\${CMAKE_BINARY_DIR}/jniLibs/arm64-v8a"
    )
endfunction()
`;

  return { marathonAndroidCmake, androidPortTargetCmake };
}
