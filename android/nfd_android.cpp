// Clean-room Android Storage Access Framework (SAF) NFD bridge for KronosAndroid
// - Direct .xiso / .iso selection in SelectGame via detached ParcelFileDescriptor (/proc/self/fd/N) — zero disk copy!
// - Zero-copy local scan inside Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/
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

    jclass cls = env->FindClass("com/hiperema/kronos06/android/KronosActivity");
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
                if (utf && utf[0] != '\0') {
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
