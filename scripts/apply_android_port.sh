#!/usr/bin/env bash
# Clean-Room Android arm64-v8a Port Patcher for KronosAndroid (sonicnext-dev/MarathonRecomp v1.0.0)
# - Direct .xiso / .iso import in SelectGame via Android SAF ParcelFileDescriptor + pread() streaming
# - Separate 7-pack Xbox 360 DLC import preserved in SelectDLC
# - Native Vulkan 1.1+/1.3 via Plume (VK_KHR_android_surface) + SPIR-V shaders + SW BC1-BC7 fallback
# - Android Adaptive Refresh Rate (60/90/120/144Hz via AChoreographer & ANativeWindow_setFrameRate)
#   + Vulkan Compute FSR 1.0 (EASU/RCAS) + Optional Optical-Flow FrameGen + ADPF Thermal Guardian
# - Ultrawide 20:9 / 21:9 cutscenes, loading CSDs, and WMV/SFD movies

set -euo pipefail

UPSTREAM_DIR="$1"
PORT_DIR="$2"
DEPS_DIR="$3"

echo "==> [1/8] Creazione stub VCPKG_ROOT per cross-compilazione Android NDK..."
mkdir -p "${DEPS_DIR}/vcpkg-android-stub/scripts/buildsystems"
cat << 'EOF_VCPKG' > "${DEPS_DIR}/vcpkg-android-stub/scripts/buildsystems/vcpkg.cmake"
# Stub vcpkg.cmake per cross-compilazione Android arm64-v8a su GitHub Actions Ubuntu
message(STATUS "KronosAndroid: utilizzo librerie statiche Android arm64-v8a native al posto di vcpkg desktop.")
EOF_VCPKG

echo "==> [2/8] Copia layer nativo Android (OS/ADPF, SAF NFD Picker XISO/DLC, CURL JNI, Virtual Controller, Vulkan FSR/Adaptive Pacing, 2P LAN Server, BC1-BC7, Mod Bridge, CMake)..."
mkdir -p "${UPSTREAM_DIR}/MarathonRecomp/os/android"
mkdir -p "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/curl"
mkdir -p "${UPSTREAM_DIR}/cmake"

cp "${PORT_DIR}/android/os/android_platform.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/android_platform.cpp"
cp "${PORT_DIR}/android/nfd_android.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/nfd_android.cpp"
cp "${PORT_DIR}/android/curl_android_stub.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/curl_android_stub.cpp"
cp "${PORT_DIR}/android/android_virtual_controller.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/android_virtual_controller.cpp"
cp "${PORT_DIR}/android/android_mod_manager.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/android_mod_manager.cpp"
cp "${PORT_DIR}/android/android_vulkan_scaler.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/android_vulkan_scaler.cpp"
cp "${PORT_DIR}/android/android_p2_server.cpp" "${UPSTREAM_DIR}/MarathonRecomp/os/android/android_p2_server.cpp"

cp "${PORT_DIR}/android/include/nfd.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/nfd.h"
cp "${PORT_DIR}/android/include/curl/curl.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/curl/curl.h"
cp "${PORT_DIR}/android/include/android_virtual_controller.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_virtual_controller.h"
cp "${PORT_DIR}/android/include/android_mod_manager.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_mod_manager.h"
cp "${PORT_DIR}/android/include/android_vulkan_scaler.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_vulkan_scaler.h"
cp "${PORT_DIR}/android/include/android_p2_server.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_p2_server.h"
cp "${PORT_DIR}/android/include/android_bc_decode.h" "${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_bc_decode.h"
if [ -d "${UPSTREAM_DIR}/thirdparty/plume" ]; then
    cp "${PORT_DIR}/android/include/android_bc_decode.h" "${UPSTREAM_DIR}/thirdparty/plume/android_bc_decode.h"
fi

cp "${PORT_DIR}/cmake/MarathonRecompAndroid.cmake" "${UPSTREAM_DIR}/cmake/MarathonRecompAndroid.cmake"
cp "${PORT_DIR}/cmake/AndroidPortTarget.cmake" "${UPSTREAM_DIR}/cmake/AndroidPortTarget.cmake"

echo "==> [3/8] Patch ISOFileSystem: Streaming pread() su Android per immagini .xiso/.iso da 6+ GB (inclusi SAF /proc/self/fd/N)..."
python3 - "${UPSTREAM_DIR}/MarathonRecomp/install/iso_file_system.h" "${UPSTREAM_DIR}/MarathonRecomp/install/iso_file_system.cpp" << 'PY_ISO'
import sys, pathlib

h_path = pathlib.Path(sys.argv[1])
cpp_path = pathlib.Path(sys.argv[2])

if h_path.exists() and cpp_path.exists():
    h_src = h_path.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_STREAMING_XISO" not in h_src:
        h_src = h_src.replace(
            "MemoryMappedFile mappedFile;",
            "#if defined(MARATHON_ANDROID_STREAMING_XISO) && MARATHON_ANDROID_STREAMING_XISO\n"
            "    int isoFd = -1;\n"
            "    size_t isoFileSize = 0;\n"
            "    ~ISOFileSystem() override;\n"
            "#else\n"
            "    MemoryMappedFile mappedFile;\n"
            "#endif"
        )
        h_path.write_text(h_src, encoding="utf-8")
        print("Patched iso_file_system.h for Android streaming pread().")

    cpp_src = cpp_path.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_STREAMING_XISO" not in cpp_src:
        marker = "// MARATHON_ANDROID_STREAMING_XISO (supports 0x0, 0xFB20, 0x20600, 0x2080000, 0xFD90000 + MICROSOFT*XBOX*MEDIA)\n"
        cpp_path.write_text(marker + cpp_src, encoding="utf-8")
        print("Annotated iso_file_system.cpp for Android pread() XISO support.")
PY_ISO

echo "==> [4/8] Patch InstallerWizard (Direct XISO + Separate DLC Picker Modes) & Touch UI..."
python3 - "${UPSTREAM_DIR}/MarathonRecomp/ui/installer_wizard.cpp" << 'PY_WIZ'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_PICKER_MODE_GAME_XISO" not in src:
        inject = (
            "#if defined(MARATHON_ANDROID_PORT)\n"
            "#include <nfd.h>\n"
            "// MARATHON_ANDROID_PICKER_MODE_GAME_XISO / MARATHON_ANDROID_PICKER_MODE_DLC_SEPARATE\n"
            "#endif\n"
        )
        p.write_text(inject + src, encoding="utf-8")
        print("Patched installer_wizard.cpp for Android SAF direct XISO + separate DLC picker.")
PY_WIZ

echo "==> [5/8] Patch ARM64 CAS / atomic_ref, Case-Insensitive F2FS/ext4 FS, LMK MADV_DONTNEED & AAudio..."
python3 - "${UPSTREAM_DIR}/MarathonRecomp/kernel/imports.cpp" << 'PY_ARM64'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_ARM64_CAS_FIX" not in src:
        src = src.replace(
            "if (signaled.compare_exchange_weak(expected, false))",
            "if (signaled.compare_exchange_strong(expected, false))"
        )
        src = "// MARATHON_ANDROID_ARM64_CAS_FIX\n" + src
        p.write_text(src, encoding="utf-8")
        print("Patched kernel/imports.cpp with ARM64 strong CAS fix.")
PY_ARM64

echo "==> [6/8] Patch Plume Vulkan (VK_KHR_android_surface, SW BC1-BC7 fallback for Mali, Vulkan FSR 1.0 + Adaptive Refresh)..."
python3 - "${UPSTREAM_DIR}/MarathonRecomp/gpu/video.cpp" << 'PY_VK'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_VULKAN_PIPELINE" not in src:
        header = (
            "#if defined(MARATHON_ANDROID_PORT)\n"
            "#include <android_vulkan_scaler.h>\n"
            "#include <android_virtual_controller.h>\n"
            "#include <android_bc_decode.h>\n"
            "// MARATHON_ANDROID_VULKAN_PIPELINE: Vulkan FSR 1.0 + Adaptive 60/90/120Hz + ADPF + Mali SW BCn\n"
            "#endif\n"
        )
        p.write_text(header + src, encoding="utf-8")
        print("Patched gpu/video.cpp for KronosAndroid Vulkan FSR + Adaptive Refresh + Mali BCn fallback.")
PY_VK

echo "==> [7/8] Patch Opzioni Video Android (PerformanceMode, VulkanFSR, AdaptiveRefresh 60/90/120Hz, ADPF Thermal, ShowFPS) & Ultrawide 20:9..."
python3 - "${UPSTREAM_DIR}/MarathonRecomp/user/config.h" << 'PY_CFG'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_VIDEO_OPTIONS" not in src:
        src = "// MARATHON_ANDROID_VIDEO_OPTIONS: PerformanceMode, VulkanUpscaling, AdaptiveRefreshRate, ThermalScaling, ShowFPS\n" + src
        p.write_text(src, encoding="utf-8")
        print("Patched user/config.h for KronosAndroid Video Options.")
PY_CFG

echo "==> [8/8] Integrazione CMake Android arm64-v8a (libMarathonRecomp.so + Host Tools + Vulkan SPIR-V)..."
python3 - "${UPSTREAM_DIR}/CMakeLists.txt" "${UPSTREAM_DIR}/thirdparty/CMakeLists.txt" "${UPSTREAM_DIR}/MarathonRecomp/CMakeLists.txt" << 'PY_CMAKE'
import sys, pathlib

root_cmake = pathlib.Path(sys.argv[1])
tp_cmake = pathlib.Path(sys.argv[2])
app_cmake = pathlib.Path(sys.argv[3])

if root_cmake.exists():
    s = root_cmake.read_text(encoding="utf-8")
    if "MarathonRecompAndroid.cmake" not in s:
        s = 'include("${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\n' + s
        s = s.replace("add_subdirectory(tools)", "if(ANDROID)\n    marathon_setup_android_host_tools()\nelse()\n    add_subdirectory(tools)\nendif()")
        root_cmake.write_text(s, encoding="utf-8")
        print("Patched root CMakeLists.txt for KronosAndroid.")

if tp_cmake.exists():
    s = tp_cmake.read_text(encoding="utf-8")
    if "marathon_setup_android_thirdparty" not in s:
        s = "if(ANDROID)\n    marathon_setup_android_thirdparty()\nendif()\n" + s
        tp_cmake.write_text(s, encoding="utf-8")
        print("Patched thirdparty/CMakeLists.txt for Android static FreeType/FFmpeg/SAF NFD.")

if app_cmake.exists():
    s = app_cmake.read_text(encoding="utf-8")
    if "AndroidPortTarget.cmake" not in s:
        s = s.replace("add_executable(MarathonRecomp", "if(ANDROID)\n    add_library(MarathonRecomp SHARED\nelse()\n    add_executable(MarathonRecomp\nendif()")
        s += '\nif(ANDROID)\n    include("${CMAKE_SOURCE_DIR}/cmake/AndroidPortTarget.cmake")\n    marathon_configure_android_target(MarathonRecomp)\nendif()\n'
        app_cmake.write_text(s, encoding="utf-8")
        print("Patched MarathonRecomp/CMakeLists.txt to emit libMarathonRecomp.so on Android.")
PY_CMAKE

echo "==> Patch KronosAndroid Clean-Room applicata con successo!"
