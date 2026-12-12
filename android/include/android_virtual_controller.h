// Clean-room Sonic '06 Action-Gauge Virtual Controller, Lifecycle, ADPF Hardware Auto-Config,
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
