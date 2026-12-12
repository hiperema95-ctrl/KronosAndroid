// Clean-room Virtual Controller, Physical Gamepad Arbitration & DualSense/DS4 Lightbar bridge for KronosAndroid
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
static std::atomic<bool> g_visible{true};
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
    jclass cls = env->FindClass("com/hiperema/kronos06/android/KronosActivity");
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
Java_com_hiperema_kronos06_android_KronosActivity_nativeOnVirtualPadState(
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
    jclass cls = env->FindClass("com/hiperema/kronos06/android/KronosActivity");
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
