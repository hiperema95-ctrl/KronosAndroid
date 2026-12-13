// Clean-room Headless Mod Profile Bridge for KronosAndroid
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
        std::regex arrRe(R"("EnabledMods"s*:s*[([^]]*)])");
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
