# Target-level Android shared library (libMarathonRecomp.so) linking helper for SDL3 JNI
function(marathon_configure_android_target TARGET_NAME)
    if(NOT ANDROID)
        return()
    endif()

    target_include_directories(${TARGET_NAME} PRIVATE
        "${CMAKE_SOURCE_DIR}/MarathonRecomp/android_compat/include"
    )

    target_link_libraries(${TARGET_NAME} PRIVATE
        ${MARATHON_ANDROID_LIBS}
        ${MARATHON_ANDROID_FREETYPE_LIB}
    )

    set_target_properties(${TARGET_NAME} PROPERTIES
        OUTPUT_NAME "MarathonRecomp"
        LIBRARY_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/jniLibs/arm64-v8a"
    )
endfunction()
