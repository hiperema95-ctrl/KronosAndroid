// Headless Android Mod Folder Bridge for Android/data/<pkg>/files/MarathonRecomp/mods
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
