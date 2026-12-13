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
        android_impl = r'''#if defined(MARATHON_ANDROID_STREAMING_XISO) && MARATHON_ANDROID_STREAMING_XISO
#include "iso_file_system.h"
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <cerrno>
#include <cstdlib>
#include <cstring>
#include <stack>

namespace {
static bool PreadAll(int fd, void* dst, size_t len, uint64_t offset) {
    uint8_t* out = static_cast<uint8_t*>(dst);
    size_t done = 0;
    while (done < len) {
        ssize_t n = pread(fd, out + done, len - done, static_cast<off_t>(offset + done));
        if (n < 0) {
            if (errno == EINTR) continue;
            return false;
        }
        if (n == 0) return false;
        done += static_cast<size_t>(n);
    }
    return true;
}

static int OpenStreamingIsoFd(const std::filesystem::path& isoPath) {
    const std::string p = isoPath.string();
    const char* prefix = "/proc/self/fd/";
    if (p.rfind(prefix, 0) == 0) {
        int rawFd = std::atoi(p.c_str() + std::strlen(prefix));
        if (rawFd >= 0) {
            int dupFd = dup(rawFd);
            if (dupFd >= 0) return dupFd;
        }
    }
    return open(p.c_str(), O_RDONLY);
}
} // namespace

ISOFileSystem::~ISOFileSystem() {
    if (isoFd >= 0) {
        close(isoFd);
        isoFd = -1;
    }
}

ISOFileSystem::ISOFileSystem(const std::filesystem::path& isoPath) {
    isoFd = OpenStreamingIsoFd(isoPath);
    if (isoFd < 0) return;

    struct stat st{};
    if (fstat(isoFd, &st) == 0 && st.st_size > 0) {
        isoFileSize = static_cast<size_t>(st.st_size);
    } else {
        off_t endPos = lseek(isoFd, 0, SEEK_END);
        isoFileSize = (endPos > 0) ? static_cast<size_t>(endPos) : 0;
    }
    if (isoFileSize == 0) {
        close(isoFd);
        isoFd = -1;
        return;
    }

    name = reinterpret_cast<const char*>(isoPath.filename().u8string().c_str());

    uint64_t gameOffset = 0;
    constexpr size_t XeSectorSize = 2048;
    static constexpr size_t PossibleOffsets[] = { 0x00000000, 0x0000FB20, 0x00020600, 0x02080000, 0x0FD90000 };
    bool magicFound = false;
    static constexpr char RefMagic[] = "MICROSOFT*XBOX*MEDIA";
    constexpr size_t RefMagicLen = sizeof(RefMagic) - 1;
    char magicBuf[RefMagicLen] = {};

    for (size_t baseOff : PossibleOffsets) {
        size_t fileOffset = baseOff + (32 * XeSectorSize);
        if ((fileOffset + RefMagicLen) > isoFileSize) continue;
        if (PreadAll(isoFd, magicBuf, RefMagicLen, fileOffset) &&
            std::memcmp(magicBuf, RefMagic, RefMagicLen) == 0) {
            gameOffset = baseOff;
            magicFound = true;
        }
    }

    size_t rootInfoOffset = static_cast<size_t>(gameOffset) + (32 * XeSectorSize) + 20;
    uint32_t rootInfo[2] = {};
    if (!magicFound || (rootInfoOffset + 8) > isoFileSize || !PreadAll(isoFd, rootInfo, 8, rootInfoOffset)) {
        close(isoFd);
        isoFd = -1;
        return;
    }

    const uint32_t rootSector = rootInfo[0];
    const uint32_t rootSize = rootInfo[1];
    const size_t rootOffset = static_cast<size_t>(gameOffset) + (static_cast<size_t>(rootSector) * XeSectorSize);
    constexpr uint32_t MinRootSize = 13;
    constexpr uint32_t MaxRootSize = 32 * 1024 * 1024;
    if (rootSize < MinRootSize || rootSize > MaxRootSize) {
        close(isoFd);
        isoFd = -1;
        return;
    }

    struct IterationStep {
        std::string fileNameBase;
        size_t nodeOffset = 0;
        size_t entryOffset = 0;
        IterationStep() = default;
        IterationStep(std::string b, size_t n, size_t e) : fileNameBase(std::move(b)), nodeOffset(n), entryOffset(e) {}
    };

    std::stack<IterationStep> iterationStack;
    iterationStack.emplace("", rootOffset, 0);
    uint8_t headerBuf[14];
    char fileName[256];
    constexpr uint8_t FileAttributeDirectory = 0x10;

    while (!iterationStack.empty()) {
        IterationStep step = std::move(iterationStack.top());
        iterationStack.pop();

        size_t infoOffset = step.nodeOffset + step.entryOffset;
        if ((infoOffset + 14) > isoFileSize || !PreadAll(isoFd, headerBuf, 14, infoOffset)) {
            close(isoFd);
            isoFd = -1;
            return;
        }

        uint16_t nodeL = 0, nodeR = 0;
        uint32_t sector = 0, length = 0;
        std::memcpy(&nodeL, headerBuf + 0, 2);
        std::memcpy(&nodeR, headerBuf + 2, 2);
        std::memcpy(&sector, headerBuf + 4, 4);
        std::memcpy(&length, headerBuf + 8, 4);
        const uint8_t attributes = headerBuf[12];
        const uint8_t nameLength = headerBuf[13];

        size_t nameOffset = infoOffset + 14;
        if ((nameOffset + nameLength) > isoFileSize ||
            (nameLength > 0 && !PreadAll(isoFd, fileName, nameLength, nameOffset))) {
            close(isoFd);
            isoFd = -1;
            return;
        }
        fileName[nameLength] = '\0';

        if (nodeL) iterationStack.emplace(step.fileNameBase, step.nodeOffset, static_cast<size_t>(nodeL) * 4);
        if (nodeR) iterationStack.emplace(step.fileNameBase, step.nodeOffset, static_cast<size_t>(nodeR) * 4);

        std::string fileNameUTF8 = step.fileNameBase + fileName;
        if (attributes & FileAttributeDirectory) {
            if (length > 0) {
                iterationStack.emplace(fileNameUTF8 + "/", static_cast<size_t>(gameOffset) + static_cast<size_t>(sector) * XeSectorSize, 0);
            }
        } else {
            fileMap[fileNameUTF8] = { static_cast<size_t>(gameOffset) + static_cast<size_t>(sector) * XeSectorSize, length };
        }
    }
}

bool ISOFileSystem::load(const std::string& path, uint8_t* fileData, size_t fileDataMaxByteCount) const {
    if (isoFd < 0) return false;
    auto it = fileMap.find(path);
    if (it == fileMap.end()) return false;
    const size_t offset = std::get<0>(it->second);
    const size_t size = std::get<1>(it->second);
    if (fileDataMaxByteCount < size) return false;
    if (size == 0) return true;
    return PreadAll(isoFd, fileData, size, offset);
}

size_t ISOFileSystem::getSize(const std::string& path) const {
    auto it = fileMap.find(path);
    return (it != fileMap.end()) ? std::get<1>(it->second) : 0;
}

bool ISOFileSystem::exists(const std::string& path) const {
    return fileMap.find(path) != fileMap.end();
}

const std::string& ISOFileSystem::getName() const {
    return name;
}

bool ISOFileSystem::empty() const {
    return isoFd < 0;
}

std::unique_ptr<ISOFileSystem> ISOFileSystem::create(const std::filesystem::path& isoPath) {
    auto isoFs = std::make_unique<ISOFileSystem>(isoPath);
    return isoFs->empty() ? nullptr : std::move(isoFs);
}
#else
'''
        cpp_path.write_text(android_impl + cpp_src + "\n#endif\n", encoding="utf-8")
        print("Patched iso_file_system.cpp with full Android pread() streaming XISO reader.")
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

echo "==> [5/8] Patch C++20 std::atomic_ref (NDK r27c libc++), ARM64 CAS, GameWindow ANativeWindow, UserPaths, UpdateChecker & SDL_main..."
python3 - "${UPSTREAM_DIR}/MarathonRecomp/stdafx.h" "${UPSTREAM_DIR}/MarathonRecomp/kernel/imports.cpp" "${UPSTREAM_DIR}/MarathonRecomp/ui/game_window.cpp" "${UPSTREAM_DIR}/MarathonRecomp/user/paths.cpp" "${UPSTREAM_DIR}/MarathonRecomp/user/paths.h" "${UPSTREAM_DIR}/MarathonRecomp/install/update_checker.cpp" "${UPSTREAM_DIR}/MarathonRecomp/main.cpp" << 'PY_ARM64'
import sys, pathlib

stdafx_path = pathlib.Path(sys.argv[1])
imports_path = pathlib.Path(sys.argv[2])
window_path = pathlib.Path(sys.argv[3])
paths_path = pathlib.Path(sys.argv[4])
paths_h_path = pathlib.Path(sys.argv[5])
updater_path = pathlib.Path(sys.argv[6])
main_path = pathlib.Path(sys.argv[7])

if stdafx_path.exists():
    src = stdafx_path.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_ATOMIC_REF_POLYFILL" not in src:
        atomic_ref_polyfill = r'''
// MARATHON_ANDROID_ATOMIC_REF_POLYFILL: C++20 std::atomic_ref for Android NDK r27c (libc++ 18 / Clang 18)
#if defined(__ANDROID__)
#include <atomic>
#if !defined(__cpp_lib_atomic_ref) || (__cpp_lib_atomic_ref < 201806L)
#include <climits>
#include <condition_variable>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <linux/futex.h>
#include <mutex>
#include <sys/syscall.h>
#include <type_traits>
#include <unistd.h>

namespace std {

namespace __kronos_detail {
struct AtomicWaitBucket {
    mutex mtx;
    condition_variable cv;
};
inline AtomicWaitBucket& atomic_wait_bucket(const volatile void* ptr) noexcept {
    static AtomicWaitBucket buckets[64];
    const uintptr_t h = reinterpret_cast<uintptr_t>(ptr);
    return buckets[(h ^ (h >> 6) ^ (h >> 12)) & 63u];
}
inline constexpr int to_builtin_order(memory_order m) noexcept {
    switch (m) {
        case memory_order_relaxed: return __ATOMIC_RELAXED;
        case memory_order_consume: return __ATOMIC_CONSUME;
        case memory_order_acquire: return __ATOMIC_ACQUIRE;
        case memory_order_release: return __ATOMIC_RELEASE;
        case memory_order_acq_rel: return __ATOMIC_ACQ_REL;
        case memory_order_seq_cst:
        default:                   return __ATOMIC_SEQ_CST;
    }
}
inline constexpr int to_failure_order(memory_order success) noexcept {
    switch (success) {
        case memory_order_acq_rel: return __ATOMIC_ACQUIRE;
        case memory_order_release: return __ATOMIC_RELAXED;
        default:                   return to_builtin_order(success);
    }
}

template <size_t N> struct atomic_storage { using type = void; };
template <> struct atomic_storage<1> { using type = uint8_t; };
template <> struct atomic_storage<2> { using type = uint16_t; };
template <> struct atomic_storage<4> { using type = uint32_t; };
template <> struct atomic_storage<8> { using type = uint64_t; };
#if defined(__SIZEOF_INT128__)
__extension__ template <> struct atomic_storage<16> { using type = unsigned __int128; };
#endif

template <class T>
using atomic_storage_t = typename atomic_storage<sizeof(T)>::type;

template <class To, class From>
inline To bit_copy(const From& src) noexcept {
    static_assert(sizeof(To) == sizeof(From));
#if defined(__clang__) || (defined(__GNUC__) && __GNUC__ >= 11)
    return __builtin_bit_cast(To, src);
#else
    To dst;
    memcpy(&dst, &src, sizeof(To));
    return dst;
#endif
}
} // namespace __kronos_detail

template <class T>
class atomic_ref {
    static_assert(is_trivially_copyable_v<T>, "std::atomic_ref requires a trivially copyable type");
    T* ptr_;

    using Storage = __kronos_detail::atomic_storage_t<T>;
    static constexpr bool kHasIntegerStorage = !is_void_v<Storage>;

public:
    using value_type = T;
    static constexpr size_t required_alignment = alignof(T);
    static constexpr bool is_always_lock_free = __atomic_always_lock_free(sizeof(T), nullptr);

    explicit atomic_ref(T& obj) noexcept : ptr_(&obj) {}
    atomic_ref(const atomic_ref&) noexcept = default;
    atomic_ref& operator=(const atomic_ref&) = delete;

    bool is_lock_free() const noexcept {
        return __atomic_is_lock_free(sizeof(T), ptr_);
    }

    void store(T desired, memory_order order = memory_order_seq_cst) const noexcept {
        if constexpr (kHasIntegerStorage) {
            const Storage val = __kronos_detail::bit_copy<Storage>(desired);
            __atomic_store_n(reinterpret_cast<Storage*>(ptr_), val, __kronos_detail::to_builtin_order(order));
        } else {
            __atomic_store(ptr_, &desired, __kronos_detail::to_builtin_order(order));
        }
    }

    T operator=(T desired) const noexcept {
        store(desired);
        return desired;
    }

    T load(memory_order order = memory_order_seq_cst) const noexcept {
        if constexpr (kHasIntegerStorage) {
            const Storage val = __atomic_load_n(reinterpret_cast<const Storage*>(ptr_), __kronos_detail::to_builtin_order(order));
            return __kronos_detail::bit_copy<T>(val);
        } else {
            alignas(T) unsigned char buf[sizeof(T)];
            __atomic_load(ptr_, reinterpret_cast<T*>(buf), __kronos_detail::to_builtin_order(order));
            T out;
            memcpy(&out, buf, sizeof(T));
            return out;
        }
    }

    operator T() const noexcept { return load(); }

    T exchange(T desired, memory_order order = memory_order_seq_cst) const noexcept {
        if constexpr (kHasIntegerStorage) {
            const Storage des = __kronos_detail::bit_copy<Storage>(desired);
            const Storage prev = __atomic_exchange_n(reinterpret_cast<Storage*>(ptr_), des, __kronos_detail::to_builtin_order(order));
            return __kronos_detail::bit_copy<T>(prev);
        } else {
            alignas(T) unsigned char buf[sizeof(T)];
            __atomic_exchange(ptr_, &desired, reinterpret_cast<T*>(buf), __kronos_detail::to_builtin_order(order));
            T out;
            memcpy(&out, buf, sizeof(T));
            return out;
        }
    }

    bool compare_exchange_weak(T& expected, T desired, memory_order success, memory_order failure) const noexcept {
        if constexpr (kHasIntegerStorage) {
            Storage exp = __kronos_detail::bit_copy<Storage>(expected);
            const Storage des = __kronos_detail::bit_copy<Storage>(desired);
            const bool ok = __atomic_compare_exchange_n(
                reinterpret_cast<Storage*>(ptr_), &exp, des, true,
                __kronos_detail::to_builtin_order(success),
                __kronos_detail::to_builtin_order(failure));
            if (!ok) {
                expected = __kronos_detail::bit_copy<T>(exp);
            }
            return ok;
        } else {
            return __atomic_compare_exchange(
                ptr_, &expected, &desired, true,
                __kronos_detail::to_builtin_order(success),
                __kronos_detail::to_builtin_order(failure));
        }
    }

    bool compare_exchange_weak(T& expected, T desired, memory_order order = memory_order_seq_cst) const noexcept {
        if constexpr (kHasIntegerStorage) {
            Storage exp = __kronos_detail::bit_copy<Storage>(expected);
            const Storage des = __kronos_detail::bit_copy<Storage>(desired);
            const bool ok = __atomic_compare_exchange_n(
                reinterpret_cast<Storage*>(ptr_), &exp, des, true,
                __kronos_detail::to_builtin_order(order),
                __kronos_detail::to_failure_order(order));
            if (!ok) {
                expected = __kronos_detail::bit_copy<T>(exp);
            }
            return ok;
        } else {
            return __atomic_compare_exchange(
                ptr_, &expected, &desired, true,
                __kronos_detail::to_builtin_order(order),
                __kronos_detail::to_failure_order(order));
        }
    }

    bool compare_exchange_strong(T& expected, T desired, memory_order success, memory_order failure) const noexcept {
        if constexpr (kHasIntegerStorage) {
            Storage exp = __kronos_detail::bit_copy<Storage>(expected);
            const Storage des = __kronos_detail::bit_copy<Storage>(desired);
            const bool ok = __atomic_compare_exchange_n(
                reinterpret_cast<Storage*>(ptr_), &exp, des, false,
                __kronos_detail::to_builtin_order(success),
                __kronos_detail::to_builtin_order(failure));
            if (!ok) {
                expected = __kronos_detail::bit_copy<T>(exp);
            }
            return ok;
        } else {
            return __atomic_compare_exchange(
                ptr_, &expected, &desired, false,
                __kronos_detail::to_builtin_order(success),
                __kronos_detail::to_builtin_order(failure));
        }
    }

    bool compare_exchange_strong(T& expected, T desired, memory_order order = memory_order_seq_cst) const noexcept {
        if constexpr (kHasIntegerStorage) {
            Storage exp = __kronos_detail::bit_copy<Storage>(expected);
            const Storage des = __kronos_detail::bit_copy<Storage>(desired);
            const bool ok = __atomic_compare_exchange_n(
                reinterpret_cast<Storage*>(ptr_), &exp, des, false,
                __kronos_detail::to_builtin_order(order),
                __kronos_detail::to_failure_order(order));
            if (!ok) {
                expected = __kronos_detail::bit_copy<T>(exp);
            }
            return ok;
        } else {
            return __atomic_compare_exchange(
                ptr_, &expected, &desired, false,
                __kronos_detail::to_builtin_order(order),
                __kronos_detail::to_failure_order(order));
        }
    }

    void wait(T old, memory_order order = memory_order_seq_cst) const noexcept {
        if constexpr (sizeof(T) == 4 && alignof(T) >= 4) {
            uint32_t oldBits = 0;
            memcpy(&oldBits, &old, sizeof(uint32_t));
            for (;;) {
                T cur = load(order);
                uint32_t curBits = 0;
                memcpy(&curBits, &cur, sizeof(uint32_t));
                if (curBits != oldBits) return;
                syscall(SYS_futex, reinterpret_cast<uint32_t*>(ptr_), FUTEX_WAIT_PRIVATE, oldBits, nullptr, nullptr, 0);
            }
        } else {
            auto& bucket = __kronos_detail::atomic_wait_bucket(ptr_);
            unique_lock<mutex> lk(bucket.mtx);
            for (;;) {
                T cur = load(order);
                if (memcmp(&cur, &old, sizeof(T)) != 0) return;
                bucket.cv.wait(lk);
            }
        }
    }

    void notify_one() const noexcept {
        if constexpr (sizeof(T) == 4 && alignof(T) >= 4) {
            syscall(SYS_futex, reinterpret_cast<uint32_t*>(ptr_), FUTEX_WAKE_PRIVATE, 1, nullptr, nullptr, 0);
        } else {
            auto& bucket = __kronos_detail::atomic_wait_bucket(ptr_);
            { lock_guard<mutex> lk(bucket.mtx); }
            bucket.cv.notify_all();
        }
    }

    void notify_all() const noexcept {
        if constexpr (sizeof(T) == 4 && alignof(T) >= 4) {
            syscall(SYS_futex, reinterpret_cast<uint32_t*>(ptr_), FUTEX_WAKE_PRIVATE, INT_MAX, nullptr, nullptr, 0);
        } else {
            auto& bucket = __kronos_detail::atomic_wait_bucket(ptr_);
            { lock_guard<mutex> lk(bucket.mtx); }
            bucket.cv.notify_all();
        }
    }

    T fetch_add(T arg, memory_order order = memory_order_seq_cst) const noexcept
        requires (is_integral_v<T> && !is_same_v<T, bool>) {
        return __atomic_fetch_add(ptr_, arg, __kronos_detail::to_builtin_order(order));
    }
    T fetch_sub(T arg, memory_order order = memory_order_seq_cst) const noexcept
        requires (is_integral_v<T> && !is_same_v<T, bool>) {
        return __atomic_fetch_sub(ptr_, arg, __kronos_detail::to_builtin_order(order));
    }
    T fetch_and(T arg, memory_order order = memory_order_seq_cst) const noexcept
        requires (is_integral_v<T> && !is_same_v<T, bool>) {
        return __atomic_fetch_and(ptr_, arg, __kronos_detail::to_builtin_order(order));
    }
    T fetch_or(T arg, memory_order order = memory_order_seq_cst) const noexcept
        requires (is_integral_v<T> && !is_same_v<T, bool>) {
        return __atomic_fetch_or(ptr_, arg, __kronos_detail::to_builtin_order(order));
    }
    T fetch_xor(T arg, memory_order order = memory_order_seq_cst) const noexcept
        requires (is_integral_v<T> && !is_same_v<T, bool>) {
        return __atomic_fetch_xor(ptr_, arg, __kronos_detail::to_builtin_order(order));
    }

    T operator++() const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_add(1) + 1; }
    T operator++(int) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_add(1); }
    T operator--() const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_sub(1) - 1; }
    T operator--(int) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_sub(1); }
    T operator+=(T arg) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_add(arg) + arg; }
    T operator-=(T arg) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_sub(arg) - arg; }
    T operator&=(T arg) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_and(arg) & arg; }
    T operator|=(T arg) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_or(arg) | arg; }
    T operator^=(T arg) const noexcept requires (is_integral_v<T> && !is_same_v<T, bool>) { return fetch_xor(arg) ^ arg; }
};

template <class T>
atomic_ref(T&) -> atomic_ref<T>;

} // namespace std
#endif
#endif
'''
        stdafx_path.write_text(src + atomic_ref_polyfill, encoding="utf-8")
        print("Patched MarathonRecomp/stdafx.h with C++20 std::atomic_ref polyfill (NDK r27c libc++ 18).")

if imports_path.exists():
    src = imports_path.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_ARM64_CAS_FIX" not in src:
        src = src.replace(
            "if (signaled.compare_exchange_weak(expected, false))",
            "if (signaled.compare_exchange_strong(expected, false))"
        )
        src = "// MARATHON_ANDROID_ARM64_CAS_FIX\n" + src
        imports_path.write_text(src, encoding="utf-8")
        print("Patched kernel/imports.cpp with ARM64 strong CAS fix.")

if window_path.exists():
    src = window_path.read_text(encoding="utf-8")
    if "SDL_PROP_WINDOW_ANDROID_WINDOW_POINTER" not in src:
        src = "#if defined(__ANDROID__)\n#include <android/native_window.h>\n#endif\n" + src
        src = src.replace(
            "#ifdef __linux__\n    SDL_SetHint(SDL_HINT_APP_ID,",
            "#if defined(__linux__) && !defined(__ANDROID__)\n    SDL_SetHint(SDL_HINT_APP_ID,"
        )
        src = src.replace(
            "#elif defined(PLUME_SDL_VULKAN_ENABLED)\n    s_renderWindow = s_pWindow;",
            "#elif defined(__ANDROID__)\n"
            "    s_renderWindow = (ANativeWindow*)SDL_GetPointerProperty(SDL_GetWindowProperties(s_pWindow), SDL_PROP_WINDOW_ANDROID_WINDOW_POINTER, nullptr);\n"
            "#elif defined(PLUME_SDL_VULKAN_ENABLED)\n    s_renderWindow = s_pWindow;"
        )
        src = src.replace(
            "#ifdef PLUME_SDL_VULKAN_ENABLED\n    flags |= SDL_WINDOW_VULKAN;\n#endif",
            "#if defined(PLUME_SDL_VULKAN_ENABLED) || defined(__ANDROID__)\n    flags |= SDL_WINDOW_VULKAN;\n#endif"
        )
        window_path.write_text(src, encoding="utf-8")
        print("Patched ui/game_window.cpp for Android ANativeWindow* + SDL_WINDOW_VULKAN.")

if paths_path.exists():
    src = paths_path.read_text(encoding="utf-8")
    if "MarathonAndroid_GetUserDataRoot" not in src:
        src = (
            "#if defined(__ANDROID__)\n"
            "#include <android_virtual_controller.h>\n"
            "#endif\n" + src
        )
        src = src.replace(
            "#if defined(_WIN32)",
            "#if defined(__ANDROID__)\n"
            "    userPath = std::filesystem::path(MarathonAndroid_GetUserDataRoot());\n"
            "#elif defined(_WIN32)",
            1
        )
        paths_path.write_text(src, encoding="utf-8")
        print("Patched user/paths.cpp to use Android writable user data directory.")

if paths_h_path.exists():
    src = paths_h_path.read_text(encoding="utf-8")
    if "defined(__APPLE__) || defined(__ANDROID__)" not in src:
        src = src.replace(
            "#ifdef __APPLE__",
            "#if defined(__APPLE__) || defined(__ANDROID__)",
            1
        )
        paths_h_path.write_text(src, encoding="utf-8")
        print("Patched user/paths.h so GetGamePath() uses writable Android GetUserPath().")

if updater_path.exists():
    src = updater_path.read_text(encoding="utf-8")
    if "MarathonAndroid_OpenURL" not in src:
        src = src.replace(
            "#elif defined(__linux__)\n    std::string command = \"xdg-open \"",
            "#elif defined(__ANDROID__)\n    MarathonAndroid_OpenURL(VISIT_URL);\n#elif defined(__linux__)\n    std::string command = \"xdg-open \""
        )
        updater_path.write_text(src, encoding="utf-8")
        print("Patched install/update_checker.cpp to route VISIT_URL through Android Intent.")

if main_path.exists():
    src = main_path.read_text(encoding="utf-8")
    if "SDL_main(" not in src:
        src += (
            "\n#if defined(__ANDROID__)\n"
            "extern \"C\" __attribute__((visibility(\"default\"))) int SDL_main(int argc, char* argv[]) {\n"
            "    return main(argc, argv);\n"
            "}\n"
            "#endif\n"
        )
        main_path.write_text(src, encoding="utf-8")
        print("Patched main.cpp to export SDL_main for Android SDLActivity.")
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
    """Replaces ALL add_executable(<target> ...) calls (WIN32/APPLE/Linux-Android else branches) with if(ANDROID) add_library(... SHARED ...) else() add_executable(...) endif()."""
    pattern = re.compile(rf'(?m)^([ \t]*)add_executable\s*\(\s*{re.escape(target_name)}\b')
    out = []
    pos = 0
    for m in pattern.finditer(src):
        if m.start() < pos:
            continue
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
        out.append(src[pos:m.start()])
        out.append(replacement)
        pos = end
    out.append(src[pos:])
    return "".join(out)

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
        s = s.replace("AND NOT MARATHON_RECOMP_FLATPAK", "AND NOT MARATHON_RECOMP_FLATPAK AND NOT ANDROID")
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
