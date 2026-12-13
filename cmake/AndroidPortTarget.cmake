# Target-level Android shared library (libMarathonRecomp.so) linking helper for SDL3 JNI
function(marathon_configure_android_target TARGET_NAME)
    if(NOT ANDROID)
        return()
    endif()

    set(_ANDROID_PORT_SOURCES
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_platform.cpp"
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/nfd_android.cpp"
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/curl_android_stub.cpp"
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_virtual_controller.cpp"
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_mod_manager.cpp"
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_vulkan_scaler.cpp"
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/os/android/android_p2_server.cpp"
    )
    foreach(_src IN LISTS _ANDROID_PORT_SOURCES)
        if(EXISTS "${_src}")
            target_sources(${TARGET_NAME} PRIVATE "${_src}")
        endif()
    endforeach()

    target_include_directories(${TARGET_NAME} PRIVATE
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
    )

    target_link_libraries(${TARGET_NAME} PRIVATE
        ${MARATHON_ANDROID_LIBS}
        ${MARATHON_ANDROID_FREETYPE_LIB}
    )

    # Prevent ELF symbol preemption on static FFmpeg AArch64 NEON assembly (adrp/add :lo12: in movrel)
    # and hide static FFmpeg archives from .dynsym without hiding SDL3 or KronosActivity JNI entrypoints.
    target_link_options(${TARGET_NAME} PRIVATE
        "-Wl,-Bsymbolic"
        "-Wl,--exclude-libs,libavformat.a"
        "-Wl,--exclude-libs,libavcodec.a"
        "-Wl,--exclude-libs,libswscale.a"
        "-Wl,--exclude-libs,libavutil.a"
        "-Wl,--exclude-libs,libswresample.a"
    )

    # Keep SDL3 JNI entrypoints and SDL_main exported when SDL3 is statically linked into libMarathonRecomp.so
    if(TARGET SDL3-static)
        target_link_options(${TARGET_NAME} PRIVATE
            "-Wl,--undefined=JNI_OnLoad"
            "-Wl,--undefined=Java_org_libsdl_app_SDLActivity_nativeSetupJNI"
            "-Wl,--undefined=SDL_main"
        )
    endif()

    set_target_properties(${TARGET_NAME} PROPERTIES
        OUTPUT_NAME "MarathonRecomp"
        LIBRARY_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/jniLibs/arm64-v8a"
    )
endfunction()
