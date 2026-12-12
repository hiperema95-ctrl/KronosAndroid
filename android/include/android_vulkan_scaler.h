// Clean-room Vulkan Compute Upscaling (AMD FSR 1.0 EASU + RCAS)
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
