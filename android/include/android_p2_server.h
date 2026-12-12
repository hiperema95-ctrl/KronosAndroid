// Clean-room Local 2P LAN Server (POSIX HTTP + RFC 6455 WebSocket + Live MJPEG Stream) for KronosAndroid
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
