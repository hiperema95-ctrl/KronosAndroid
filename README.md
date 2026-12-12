<div align="center">

<img src="android/AppIcon.jpg" alt="KronosAndroid App Icon" width="128" height="128" />

# KronosAndroid

### Native Clean-Room Android Port of *MarathonRecomp* v1.0.0 (*Sonic the Hedgehog 2006*)

**Native `arm64-v8a` · Vulkan 1.1+/1.3 (Plume) · Vulkan FSR 1.0 (EASU + RCAS) · Adaptive 60/90/120Hz Display Pacing & ADPF · DualSense / Xbox / USB-C Gamepads · Local 2P & TV Mode**

[![Platform](https://img.shields.io/badge/Platform-Android%2010%2B%20(API%2029)-16A34A?style=for-the-badge&logo=android&logoColor=white)](https://developer.android.com/ndk)
[![Architecture](https://img.shields.io/badge/Arch-arm64--v8a%20Native-111827?style=for-the-badge)](#device-compatibility)
[![Graphics](https://img.shields.io/badge/Graphics-Vulkan%20%7C%20FSR%201.0%20%7C%2060--120Hz-2563EB?style=for-the-badge)](#key-android-features)
[![Upstream](https://img.shields.io/badge/Upstream-MarathonRecomp%20v1.0.0-DC2626?style=for-the-badge&logo=github)](https://github.com/sonicnext-dev/MarathonRecomp.git)
[![License](https://img.shields.io/badge/License-GPL--3.0%20%7C%20Legal-059669?style=for-the-badge)](LEGAL.md)

</div>

> **Unofficial Fan Project Notice:** **KronosAndroid** is an independent, non-commercial fan project and is **not affiliated with, endorsed by, sponsored by, or authorized by SEGA Corporation or Sonic Team**. *Sonic the Hedgehog* and all related characters, names, logos, and game assets are trademarks and copyrights of **SEGA Corporation**. **Zero copyrighted game files are included in this repository** — you must supply your own legally owned Xbox 360 copy of *Sonic the Hedgehog (2006)*. See [LEGAL.md](LEGAL.md) for full details.

---

## Overview

**KronosAndroid** brings [sonicnext-dev/MarathonRecomp](https://github.com/sonicnext-dev/MarathonRecomp.git) (**v1.0.0**, pinned to commit `048de7b788f575286277352c7c51b337dc24a68c`) natively to Android smartphones, tablets, and Android gaming handhelds (Odin 2, Retroid Pocket 5, ROG Ally/Phone, RedMagic, Galaxy S/Tab, Pixel) using a clean-room modular overlay architecture.

The GitHub Actions CI pipeline runs directly on fast, free **`ubuntu-latest` Linux runners** (zero Mac or local Android Studio required), clones upstream `MarathonRecomp` fresh on every build, cross-compiles `libMarathonRecomp.so` (`arm64-v8a`) with Android NDK r27c + Vulkan SPIR-V shaders, and outputs a ready-to-install **`.apk`** (`KronosAndroid-v1.0.0-Android-arm64-v8a.apk`).

---

## Key Android Features (Adapted from iOS ProMotion & MetalFX)

### Graphics, Vulkan FSR 1.0 & Adaptive Refresh Rate (60 / 90 / 120 / 144 Hz)
- **Native Vulkan 1.1+ / 1.3 Rendering (`Plume`):** Full Vulkan translation layer over `VK_KHR_android_surface` with precompiled SPIR-V shaders (zero JIT required). Compatible with Qualcomm Adreno (stock & Mesa Turnip), ARM Mali, Samsung Xclipse, and PowerVR.
- **Replacing iOS 120Hz ProMotion → Android Adaptive Refresh Rate + ADPF:** Since iOS ProMotion (`CADisplayLink` / `CAFrameRateRange`) is Apple-exclusive, **KronosAndroid** implements Android's native high-refresh stack:
  - **`ANativeWindow_setFrameRate()` + `Display.Mode` + `AChoreographer`** for seamless **60Hz / 90Hz / 120Hz / 144Hz** display cadence on AMOLED/LTPO Android devices.
  - **Android Game Mode API (`GameManager`) & ADPF (`AThermalManager` + `APerformanceHintManager`):** Dynamically manages CPU/GPU thermal headroom without thermal throttling cliffs.
  - **Vulkan Compute FSR 1.0 (EASU + RCAS) & Optional Optical-Flow Interpolation:** Pure cross-vendor GLSL/SPIR-V compute shaders delivering crisp upscaling on every GPU and optional 90Hz/120Hz smooth motion interpolation while keeping *Sonic '06* guest physics strictly locked at 60Hz (true 1x speed).
- **Adaptive BC1–BC7 Texture Support:** Uses native hardware BC1–BC7 when `VkPhysicalDeviceFeatures.textureCompressionBC` is available (Adreno, Xclipse, Tegra) and automatically switches to our clean-room **Software BC1–BC7 Decoder** on ARM Mali GPUs.
- **20:9 / 21:9 Ultrawide & Cutout Support:** Edge-to-edge `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES` with Hor+ 3D cutscenes, loading CSDs, and WMV/SFD movies.

### Controllers, DualSense / Xbox Haptics & Per-Character Lightbar
- **Universal Android Input:** Play with the direct-`MotionEvent` **Sonic '06 Action-Gauge Touch Overlay** (Sonic / Shadow / Silver dynamic themes, ABXY thumb-slide, zero View latency), **USB-C Telescopic Controllers** (Backbone, GameSir, Razer Kishi, Odin/Retroid built-in controls), **DualSense**, **DualShock 4**, **Xbox Wireless**, **Generic Bluetooth/USB Gamepads**, or **Keyboard & Mouse**.
- **Android 12+ `VibratorManager` & Controller Rumble:** Routes XInput rumble to connected physical gamepads (`InputDevice.getVibratorManager()`) and device tactile actuators, with a dedicated Vibration ON/OFF toggle.
- **Per-Character Lightbar Sync (P1 & P2):** Updates DualSense / DS4 LED colors via SDL3 `SDL_SetGamepadLED` for Sonic, Shadow, Silver, Tails, Knuckles, Blaze, Rouge, Omega, and Amy.

### External Display / TV Mode + Local 2P LAN Companion Web Pad
- **USB-C DisplayPort / HDMI / DeX TV Mode:** Uses Android `DisplayManager` + `Presentation` to render cleanly on an external TV while your phone acts as a controller or fades to pure AMOLED `#000000` black after 4 seconds to save battery.
- **Built-in POSIX LAN 2P Server (Port 8765):** Zero-install browser controller & live MJPEG stream over Wi-Fi or Android Mobile Hotspot for Player 2.

### Zero-Copy Direct `.xiso` / `.iso` (SAF), Separate 7 DLCs, Mods & 10s Diagnostic `LOG`
- **Direct Streaming `.xiso` / `.iso` via Android SAF:** Opens 6.5–8.5 GB Xbox 360 images directly via `ParcelFileDescriptor` (`/proc/self/fd/N`) and streaming `pread()` using `< 4 MB` RAM — zero PC extraction and zero duplicate 6 GB copy!
- **Separate 7 Official DLC Packs & Mod Loader Bridge:** Dedicated multi-file/folder SAF picker for all 7 Xbox 360 DLCs and automatic `Default.json` / `ModsConfig.toml` loading from `Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/mods/`.
- **10-Second Compact Diagnostic `LOG` + Android Share Sheet:** Exports a compact `<= 12 KB` diagnostic report and opens the native Android Share Sheet via `FileProvider`.

---

## Device Compatibility

**Minimum OS Requirement:** **Android 10 (API 29) or later** (`arm64-v8a`, Vulkan 1.1+).

| SoC / Handheld Family | Example Devices | Vulkan | FSR 1.0 + OptFlow | BC1–BC7 Textures | Max Refresh Rate | Notes |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Snapdragon 8 Elite / 8 Gen 3 / 8 Gen 2** | Galaxy S23–S25, OnePlus 11–13, ROG Phone 7–9, RedMagic 9/10, AYN Odin 2 | 1.3 | Full | Hardware (Adreno) | **120Hz / 144Hz** | Peak performance, Ultra HD + 120Hz Adaptive Pacing |
| **Snapdragon 8+ Gen 1 / 888 / 865 / G3x** | Retroid Pocket 5 / Mini, Galaxy S21/S22, Poco F4/F5/F6 | 1.1 / 1.3 | Full | Hardware (Adreno) | **60Hz / 90Hz / 120Hz** | Recommended with Vulkan FSR 1.0 (75–85% scale) |
| **MediaTek Dimensity 9400 / 9300 / 9200** | Vivo X100/X200, Oppo Find X7/X8, Redmi K70 Ultra | 1.3 | Full | SW Fallback (Mali/Immortalis) | **120Hz** | Automatic SW BC1–BC7 + ADPF Thermal Guardian |
| **Samsung Exynos 2400 / 2200 (Xclipse)** | Galaxy S24 / S24+ (Exynos) | 1.3 | Full | Hardware (RDNA) | **120Hz** | Native AMD RDNA BCn + fast FSR 1.0 compute |
| **Google Tensor G3 / G4** | Pixel 8 / 8 Pro / 9 / 9 Pro | 1.3 | Full | SW Fallback (Mali) | **90Hz / 120Hz** | Smooth 60 FPS Eco/Normal + ADPF Game Mode |

---

## Building the `.apk` on GitHub Actions (Zero Local SDK Required)

1. **Push or fork** this repository to GitHub (Public repositories are safe — `.gitignore` and CI Step 2 block all copyrighted Xbox 360 binaries).
2. Extract the **3 required build inputs** from **your own legally owned** Xbox 360 copy of *Sonic the Hedgehog (2006)*:
   - `default.xex` (disc root)
   - `shader.arc` (`/xenon/archives/shader.arc`)
   - `shader_lt.arc` (`/xenon/archives/shader_lt.arc`)
3. Go to **GitHub → Settings → Secrets and variables → Actions → New repository secret**:
   - Create **`GAME_FILES_ARCHIVE_URL`** pointing to a private `.zip` containing `default.xex`, `shader.arc`, and `shader_lt.arc` (Google Drive links are automatically normalized).
   - *(Optional for release signing: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.)*
4. Open **Actions → Build KronosAndroid v1.0.0 Android APK → Run workflow**.
5. Download **`KronosAndroid-v1.0.0-Android-arm64-v8a.apk`** and install directly on your Android device (no 7-day certificate expiration, no sideload signer needed!).

---

## Legal & Copyright Disclaimer

**KronosAndroid** is an **unofficial, non-commercial fan project**. Not affiliated with SEGA Corporation, Sonic Team, Microsoft Corporation, or Google LLC. See **[LEGAL.md](LEGAL.md)** for full details.
