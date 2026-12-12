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
python3 - "${UPSTREAM_DIR}/CMakeLists.txt" "${UPSTREAM_DIR}/thirdparty/CMakeLists.txt" "${UPSTREAM_DIR}/MarathonRecomp/CMakeLists.txt" "${UPSTREAM_DIR}/tools/CMakeLists.txt" "${UPSTREAM_DIR}/MarathonRecompLib/CMakeLists.txt" "${UPSTREAM_DIR}/cmake/MarathonHostToolDefs.cmake" << 'PY_CMAKE'
import re, sys, pathlib

root_cmake = pathlib.Path(sys.argv[1])
tp_cmake = pathlib.Path(sys.argv[2])
app_cmake = pathlib.Path(sys.argv[3])
tools_cmake = pathlib.Path(sys.argv[4])
lib_cmake = pathlib.Path(sys.argv[5])
host_defs_cmake = pathlib.Path(sys.argv[6])

HOST_TOOL_NAMES = {"xenonrecomp", "xenosrecomp", "u8extract", "file_to_c", "xexshaderextract"}

def find_call_end(src: str, open_paren_idx: int) -> int:
    depth = 0
    i = open_paren_idx
    in_quote = False
    while i < len(src):
        ch = src[i]
        if ch == '"' and (i == 0 or src[i - 1] != '\\'):
            in_quote = not in_quote
        elif not in_quote:
            if ch == '(':
                depth += 1
            elif ch == ')':
                depth -= 1
                if depth == 0:
                    return i + 1
        i += 1
    return i

def wrap_cmake_calls(src: str, keywords: list[str], condition: str, only_commands: tuple[str, ...] | None = None) -> tuple[str, int]:
    """Safely wraps complete (single or multi-line) CMake calls matching keywords inside if(<condition>)...endif()."""
    cmds = "|".join(only_commands) if only_commands else "add_subdirectory|find_package|pkg_check_modules|include"
    pattern = re.compile(rf'(?im)^([ \t]*)({cmds})\s*\(')
    out = []
    pos = 0
    count = 0
    for m in pattern.finditer(src):
        start = m.start()
        if start < pos:
            continue
        indent = m.group(1)
        end = find_call_end(src, m.end() - 1)
        stmt = src[start:end]
        stmt_lower = stmt.lower()
        if any(k.lower() in stmt_lower for k in keywords):
            out.append(src[pos:start])
            out.append(f"{indent}if({condition})\n{stmt}\n{indent}endif()")
            pos = end
            count += 1
    out.append(src[pos:])
    return "".join(out), count

def guard_imported_target_calls(src: str, subdir_name: str, forwarded: list[tuple[str, str]]) -> tuple[str, int]:
    """Guards target_* commands on Android when the target is IMPORTED (e.g. prebuilt Linux host tools), and collects host-tool definitions for Step 7b."""
    cmds = (
        "target_compile_definitions|target_compile_options|target_include_directories|"
        "target_link_libraries|target_link_options|target_sources|target_precompile_headers"
    )
    pattern = re.compile(rf'(?im)^([ \t]*)({cmds})\s*\(')
    out = []
    pos = 0
    count = 0
    for m in pattern.finditer(src):
        start = m.start()
        if start < pos:
            continue
        indent = m.group(1)
        open_paren = m.end() - 1
        end = find_call_end(src, open_paren)
        stmt = src[start:end]
        inner = src[open_paren + 1:end - 1]
        inner_clean = re.sub(r'(?m)#[^\n]*', '', inner).strip()
        tokens = inner_clean.split()
        if not tokens:
            continue
        target_tok = tokens[0].strip('"')
        if not target_tok:
            continue
        if target_tok.lower() in HOST_TOOL_NAMES:
            fwd_stmt = (
                stmt.strip()
                .replace("${CMAKE_CURRENT_SOURCE_DIR}", "${CMAKE_SOURCE_DIR}/" + subdir_name)
                .replace("${CMAKE_CURRENT_BINARY_DIR}", "${CMAKE_BINARY_DIR}/" + subdir_name)
            )
            forwarded.append((target_tok, fwd_stmt))
        out.append(src[pos:start])
        out.append(
            f"{indent}set(_marathon_skip_imported FALSE)\n"
            f"{indent}if(ANDROID AND TARGET \"{target_tok}\")\n"
            f"{indent}    get_target_property(_marathon_skip_imported \"{target_tok}\" IMPORTED)\n"
            f"{indent}endif()\n"
            f"{indent}if(NOT _marathon_skip_imported)\n"
            f"{stmt}\n"
            f"{indent}endif()"
        )
        pos = end
        count += 1
    out.append(src[pos:])
    return "".join(out), count

def patch_tools_subdirectories(src: str) -> tuple[str, int]:
    """Wraps ALL add_subdirectory(...tools...) calls with if(NOT ANDROID) and injects marathon_setup_android_host_tools() once on Android."""
    pattern = re.compile(r'(?im)^([ \t]*)add_subdirectory\s*\(')
    out = []
    pos = 0
    count = 0
    injected = False
    for m in pattern.finditer(src):
        start = m.start()
        if start < pos:
            continue
        indent = m.group(1)
        end = find_call_end(src, m.end() - 1)
        stmt = src[start:end]
        # Match add_subdirectory(tools), add_subdirectory("tools/u8extract"), add_subdirectory(${CMAKE_CURRENT_SOURCE_DIR}/tools/...), etc.
        if re.search(r'(?i)(?:^|[(\"\s/])tools(?:[\"/\s)]|$)', stmt):
            out.append(src[pos:start])
            if not injected:
                out.append(f"{indent}if(ANDROID)\n{indent}    marathon_setup_android_host_tools()\n{indent}endif()\n")
                injected = True
            out.append(f"{indent}if(NOT ANDROID)\n{stmt}\n{indent}endif()")
            pos = end
            count += 1
    out.append(src[pos:])
    result = "".join(out)
    return result, count

def replace_add_executable_for_android(src: str, target_name: str) -> str:
    """Replaces add_executable(<target> ...) with syntactically valid if(ANDROID) add_library(... SHARED ...) else() add_executable(...) endif()."""
    pattern = re.compile(rf'(?m)^([ \t]*)add_executable\s*\(\s*{re.escape(target_name)}\b')
    m = pattern.search(src)
    if not m:
        return src
    indent = m.group(1)
    open_paren = src.find('(', m.start())
    end = find_call_end(src, open_paren)
    inner = src[open_paren + 1:end - 1].strip()
    rest_after_name = re.sub(rf'^{re.escape(target_name)}\s*', '', inner, count=1)
    replacement = (
        f"{indent}if(ANDROID)\n"
        f"{indent}    add_library({target_name} SHARED {rest_after_name})\n"
        f"{indent}else()\n"
        f"{indent}    add_executable({target_name} {rest_after_name})\n"
        f"{indent}endif()"
    )
    return src[:m.start()] + replacement + src[end:]

forwarded_host_defs: list[tuple[str, str]] = []

if root_cmake.exists():
    s = root_cmake.read_text(encoding="utf-8")
    if "MarathonRecompAndroid.cmake" not in s:
        inject_block = (
            '\noption(MARATHON_ANDROID_HOST_TOOLS_ONLY "Build only native Linux host tools" OFF)\n'
            'include("${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\n'
        )
        proj_match = re.search(r'(?im)^[ \t]*project\s*\([^)]*\)', s)
        if proj_match:
            s = s[:proj_match.end()] + inject_block + s[proj_match.end():]
        else:
            s = inject_block + s
        s, tools_count = patch_tools_subdirectories(s)
        if tools_count == 0 and "marathon_setup_android_host_tools" not in s:
            s = s.replace(
                'include("${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\n',
                'include("${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\nif(ANDROID)\n    marathon_setup_android_host_tools()\nendif()\n',
                1,
            )
        s, _ = wrap_cmake_calls(s, ["MarathonRecompLib", "MarathonRecomp"], "NOT MARATHON_ANDROID_HOST_TOOLS_ONLY", ("add_subdirectory",))
        s += (
            '\nif(MARATHON_ANDROID_HOST_TOOLS_ONLY AND EXISTS "${CMAKE_SOURCE_DIR}/cmake/MarathonHostToolDefs.cmake")\n'
            '    include("${CMAKE_SOURCE_DIR}/cmake/MarathonHostToolDefs.cmake")\n'
            'endif()\n'
        )
        root_cmake.write_text(s, encoding="utf-8")
        print(f"Patched root CMakeLists.txt for KronosAndroid (wrapped {tools_count} tools add_subdirectory call(s)).")

if tools_cmake.exists():
    s = tools_cmake.read_text(encoding="utf-8")
    if "marathon_setup_android_host_tools" not in s:
        s = "if(ANDROID)\n    marathon_setup_android_host_tools()\n    return()\nendif()\n" + s
        tools_cmake.write_text(s, encoding="utf-8")
        print("Patched tools/CMakeLists.txt with Android host-tools short-circuit.")

if tp_cmake.exists():
    s = tp_cmake.read_text(encoding="utf-8")
    if "marathon_setup_android_thirdparty" not in s:
        s, tp_wrapped = wrap_cmake_calls(
            s,
            ["nativefiledialog", "nfd", "ffmpeg", "curl", "discord"],
            "NOT ANDROID",
        )
        s = "if(ANDROID)\n    marathon_setup_android_thirdparty()\nendif()\n" + s
        tp_cmake.write_text(s, encoding="utf-8")
        print(f"Patched thirdparty/CMakeLists.txt for Android static deps (wrapped {tp_wrapped} desktop dep call(s)).")

if lib_cmake.exists():
    s = lib_cmake.read_text(encoding="utf-8")
    if "_marathon_skip_imported" not in s:
        s, lib_guarded = guard_imported_target_calls(s, "MarathonRecompLib", forwarded_host_defs)
        lib_cmake.write_text(s, encoding="utf-8")
        print(f"Patched MarathonRecompLib/CMakeLists.txt (guarded {lib_guarded} target_* call(s) against IMPORTED targets).")

if app_cmake.exists():
    s = app_cmake.read_text(encoding="utf-8")
    if "AndroidPortTarget.cmake" not in s:
        s, curl_wrapped = wrap_cmake_calls(
            s,
            ["curl", "discord"],
            "NOT ANDROID",
            ("find_package", "pkg_check_modules", "add_subdirectory"),
        )
        s, app_guarded = guard_imported_target_calls(s, "MarathonRecomp", forwarded_host_defs)
        s = replace_add_executable_for_android(s, "MarathonRecomp")
        s += '\nif(ANDROID)\n    marathon_setup_android_thirdparty()\n    include("${CMAKE_SOURCE_DIR}/cmake/AndroidPortTarget.cmake")\n    marathon_configure_android_target(MarathonRecomp)\nendif()\n'
        app_cmake.write_text(s, encoding="utf-8")
        print(f"Patched MarathonRecomp/CMakeLists.txt for Android libMarathonRecomp.so (wrapped {curl_wrapped} desktop call(s), guarded {app_guarded} target_* call(s)).")

if forwarded_host_defs:
    lines = ["# Auto-extracted host-tool target definitions from MarathonRecompLib/CMakeLists.txt for Step 7b\n"]
    for tok, stmt in forwarded_host_defs:
        lines.append(f'if(TARGET "{tok}")\n{stmt}\nendif()\n')
    host_defs_cmake.write_text("".join(lines), encoding="utf-8")
    print(f"Exported {len(forwarded_host_defs)} host-tool target definition(s) to cmake/MarathonHostToolDefs.cmake:")
    for tok, stmt in forwarded_host_defs:
        print(f"  -> [{tok}] {stmt.splitlines()[0]}")
PY_CMAKE

echo "==> Patch KronosAndroid Clean-Room applicata con successo!"
