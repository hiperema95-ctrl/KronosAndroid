# Clean-room Android arm64-v8a CMake configuration for KronosAndroid (MarathonRecomp v1.0.0)
# Included at root CMakeLists.txt BEFORE thirdparty/ and tools/ so Android NDK cross-compilation
# finds static FreeType, FFmpeg (with XMAFRAMES), SAF NFD, HttpURLConnection CURL, and Linux host tools.

option(MARATHON_ANDROID_PORT "Enable Android arm64-v8a clean-room port" ON)

if(ANDROID)
    message(STATUS "Configuring KronosAndroid v1.0.0 for Android arm64-v8a (API 29+, Vulkan)")

    # Strictly prevent host x86_64 libraries (e.g. /usr/lib/x86_64-linux-gnu/libcurl.so) from leaking into Android NDK builds
    set(CMAKE_FIND_ROOT_PATH_MODE_PACKAGE ONLY)
    set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
    set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
    set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)

    if(DEFINED MARATHON_ANDROID_FREETYPE_ROOT AND EXISTS "${MARATHON_ANDROID_FREETYPE_ROOT}/lib/libfreetype.a")
        list(APPEND CMAKE_FIND_ROOT_PATH "${MARATHON_ANDROID_FREETYPE_ROOT}")
        list(APPEND CMAKE_PREFIX_PATH "${MARATHON_ANDROID_FREETYPE_ROOT}")
        set(FREETYPE_LIBRARY "${MARATHON_ANDROID_FREETYPE_ROOT}/lib/libfreetype.a" CACHE FILEPATH "Static Android FreeType" FORCE)
        set(FREETYPE_INCLUDE_DIRS "${MARATHON_ANDROID_FREETYPE_ROOT}/include/freetype2" CACHE PATH "Static Android FreeType headers" FORCE)
        set(FREETYPE_INCLUDE_DIR_ft2build "${MARATHON_ANDROID_FREETYPE_ROOT}/include/freetype2" CACHE PATH "FreeType ft2build.h" FORCE)
        set(FREETYPE_INCLUDE_DIR_freetype2 "${MARATHON_ANDROID_FREETYPE_ROOT}/include/freetype2" CACHE PATH "FreeType headers" FORCE)
        set(MARATHON_ANDROID_FREETYPE_LIB "${MARATHON_ANDROID_FREETYPE_ROOT}/lib/libfreetype.a")
    endif()

    if(DEFINED MARATHON_ANDROID_FFMPEG_ROOT AND EXISTS "${MARATHON_ANDROID_FFMPEG_ROOT}/include/libavcodec/avcodec.h")
        list(APPEND CMAKE_FIND_ROOT_PATH "${MARATHON_ANDROID_FFMPEG_ROOT}")
    endif()

    # Pre-register Android HttpURLConnection libcurl bridge variables & target so find_package(CURL) is never needed
    set(CURL_FOUND TRUE CACHE BOOL "Android JNI HttpURLConnection libcurl bridge" FORCE)
    set(CURL_INCLUDE_DIRS "${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include" CACHE PATH "Android CURL headers" FORCE)
    set(CURL_LIBRARIES "CURL::libcurl" CACHE STRING "Android CURL target" FORCE)
    if(NOT TARGET CURL::libcurl)
        add_library(marathon_android_curl INTERFACE)
        add_library(CURL::libcurl ALIAS marathon_android_curl)
        target_include_directories(marathon_android_curl INTERFACE
            "${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
        )
    endif()

    add_compile_definitions(
        MARATHON_ANDROID_PORT=1
        MARATHON_RECOMP_VULKAN=1
        MARATHON_ANDROID_VULKAN_1_3=1
        MARATHON_ANDROID_PACING_DEFAULT=2
        MARATHON_ANDROID_VULKAN_FSR=1
        MARATHON_ANDROID_ADPF_GUARDIAN=1
        MARATHON_ANDROID_STREAMING_XISO=1
        VK_USE_PLATFORM_ANDROID_KHR=1
    )

    # Broad Android ARM64 tuning (ARMv8.2-A with LSE atomics & FP16 for Snapdragon/Dimensity/Exynos/Tensor)
    add_compile_options(-march=armv8.2-a+lse+fp16 -fno-math-errno -fPIC)

    set(MARATHON_ANDROID_LIBS
        android
        log
        vulkan
        aaudio
        mediandk
        z
        m
    )
endif()

function(marathon_setup_android_thirdparty)
    if(NOT ANDROID)
        return()
    endif()

    # 1. Android SAF Native File Dialog (nfd::nfd)
    if(NOT TARGET nfd)
        add_library(nfd INTERFACE)
        add_library(nfd::nfd ALIAS nfd)
        target_include_directories(nfd INTERFACE
            "${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
        )
    endif()

    # 2. Static Android arm64-v8a FFmpeg (avformat, avcodec+XMAFRAMES, swscale, avutil, swresample)
    if(NOT TARGET ffmpeg)
        if(NOT DEFINED MARATHON_ANDROID_FFMPEG_ROOT OR NOT EXISTS "${MARATHON_ANDROID_FFMPEG_ROOT}/include/libavcodec/avcodec.h")
            message(FATAL_ERROR "Missing Android FFmpeg root. Set MARATHON_ANDROID_FFMPEG_ROOT.")
        endif()
        add_library(ffmpeg INTERFACE)
        target_include_directories(ffmpeg INTERFACE "${MARATHON_ANDROID_FFMPEG_ROOT}/include")
        foreach(component avformat avcodec swscale avutil swresample)
            set(archive "${MARATHON_ANDROID_FFMPEG_ROOT}/lib/lib${component}.a")
            if(NOT EXISTS "${archive}")
                message(FATAL_ERROR "Missing static Android FFmpeg archive: ${archive}")
            endif()
            target_link_libraries(ffmpeg INTERFACE "${archive}")
        endforeach()
        target_link_libraries(ffmpeg INTERFACE z m)
    endif()

    # 3. Android HttpURLConnection libcurl bridge (CURL::libcurl)
    if(NOT TARGET CURL::libcurl)
        add_library(marathon_android_curl INTERFACE)
        add_library(CURL::libcurl ALIAS marathon_android_curl)
        target_include_directories(marathon_android_curl INTERFACE
            "${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
        )
    endif()
endfunction()

macro(marathon_setup_android_host_tools)
    if(ANDROID AND NOT _MARATHON_ANDROID_HOST_TOOLS_DONE)
        set(_MARATHON_ANDROID_HOST_TOOLS_DONE TRUE)
        message(STATUS "KronosAndroid: importing native Linux x86_64 host tools for Android cross-compilation...")
        set(_HOST_TOOL_MAP
            "file_to_c:MARATHON_HOST_FILE_TO_C"
            "u8extract:MARATHON_HOST_U8EXTRACT"
            "xexshaderextract:MARATHON_HOST_XEXSHADEREXTRACT"
            "XenonRecomp:MARATHON_HOST_XENON_RECOMP"
            "XenosRecomp:MARATHON_HOST_XENOS_RECOMP"
        )
        foreach(_entry IN LISTS _HOST_TOOL_MAP)
            string(REPLACE ":" ";" _pair "${_entry}")
            list(GET _pair 0 _tool_name)
            list(GET _pair 1 _tool_var)
            if(NOT DEFINED ${_tool_var} OR NOT EXISTS "${${_tool_var}}")
                message(FATAL_ERROR "Missing Linux host tool ${_tool_name} (${_tool_var}).")
            endif()
            if(NOT TARGET ${_tool_name})
                add_executable(${_tool_name} IMPORTED GLOBAL)
                set_target_properties(${_tool_name} PROPERTIES IMPORTED_LOCATION "${${_tool_var}}")
                message(STATUS "  Host tool ${_tool_name} -> ${${_tool_var}}")
            endif()
        endforeach()

        # Cross-compile ONLY the ARM64 target libraries inside tools/ that MarathonRecomp links against
        set(THIRDPARTY_ROOT "${CMAKE_SOURCE_DIR}/tools/XenonRecomp/thirdparty")
        if(EXISTS "${THIRDPARTY_ROOT}/CMakeLists.txt")
            set(XXHASH_BUILD_XXHSUM OFF CACHE BOOL "" FORCE)
            add_subdirectory("${THIRDPARTY_ROOT}" "${CMAKE_BINARY_DIR}/xenon-thirdparty")
        else()
            if(EXISTS "${THIRDPARTY_ROOT}/disasm/CMakeLists.txt" AND NOT TARGET disasm)
                add_subdirectory("${THIRDPARTY_ROOT}/disasm" "${CMAKE_BINARY_DIR}/xenon-disasm")
            endif()
            if(EXISTS "${THIRDPARTY_ROOT}/fmt/CMakeLists.txt" AND NOT TARGET fmt)
                add_subdirectory("${THIRDPARTY_ROOT}/fmt" "${CMAKE_BINARY_DIR}/xenon-fmt")
            endif()
            if(EXISTS "${THIRDPARTY_ROOT}/xxHash/cmake_unofficial/CMakeLists.txt" AND NOT TARGET xxhash)
                set(XXHASH_BUILD_XXHSUM OFF CACHE BOOL "" FORCE)
                add_subdirectory("${THIRDPARTY_ROOT}/xxHash/cmake_unofficial" "${CMAKE_BINARY_DIR}/xenon-xxhash")
            endif()
        endif()

        if(EXISTS "${CMAKE_SOURCE_DIR}/tools/XenonRecomp/XenonUtils/CMakeLists.txt" AND NOT TARGET XenonUtils)
            add_subdirectory("${CMAKE_SOURCE_DIR}/tools/XenonRecomp/XenonUtils" "${CMAKE_BINARY_DIR}/xenon-utils")
        endif()

        if(EXISTS "${CMAKE_SOURCE_DIR}/tools/XenosRecomp/thirdparty/zstd/build/cmake/CMakeLists.txt" AND NOT TARGET libzstd_static)
            set(ZSTD_BUILD_PROGRAMS OFF CACHE BOOL "" FORCE)
            set(ZSTD_BUILD_SHARED OFF CACHE BOOL "" FORCE)
            set(ZSTD_BUILD_STATIC ON CACHE BOOL "" FORCE)
            set(ZSTD_BUILD_TESTS OFF CACHE BOOL "" FORCE)
            add_subdirectory("${CMAKE_SOURCE_DIR}/tools/XenosRecomp/thirdparty/zstd/build/cmake" "${CMAKE_BINARY_DIR}/zstd")
        endif()

        # Use Linux host DXC for SPIR-V Vulkan shader generation
        set(DXC_HOST_ROOT "${CMAKE_SOURCE_DIR}/tools/XenosRecomp/thirdparty/dxc-bin")
        if(EXISTS "${DXC_HOST_ROOT}/bin/x64/dxc-linux")
            set(DIRECTX_DXC_TOOL
                "LD_LIBRARY_PATH=${DXC_HOST_ROOT}/lib/x64"
                "${DXC_HOST_ROOT}/bin/x64/dxc-linux"
                CACHE INTERNAL "Host Linux DXC compiler for Android Vulkan SPIR-V" FORCE
            )
        endif()
    endif()
endmacro()
