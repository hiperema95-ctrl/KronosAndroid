// Clean-room libcurl -> Android HttpURLConnection JNI bridge for KronosAndroid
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

    jclass cls = env->FindClass("com/hiperema/kronos06/android/KronosActivity");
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
    jclass cls = env->FindClass("com/hiperema/kronos06/android/KronosActivity");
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
