# Legal, Copyright, Licensing & Privacy Notice — KronosAndroid

**Last Updated:** 2026  
**Project:** KronosAndroid (Clean-Room Android `arm64-v8a` Vulkan Port Overlay for `sonicnext-dev/MarathonRecomp` v1.0.0)

---

## 1. Unofficial Non-Commercial Fan Project & Trademark Disclaimer

**KronosAndroid** is an independent, **unofficial, non-commercial open-source fan project** developed solely for software preservation, interoperability, and educational research.

- KronosAndroid is **NOT affiliated with, endorsed by, sponsored by, licensed by, or authorized by SEGA Corporation, Sonic Team, Microsoft Corporation, or Google LLC.**
- **SEGA**, **Sonic Team**, **Sonic the Hedgehog**, **Shadow the Hedgehog**, **Silver the Hedgehog**, and all related characters, logos, artwork, audio, story elements, and game assets are registered trademarks and/or copyrighted intellectual property of **SEGA Corporation**.
- **Xbox** and **Xbox 360** are registered trademarks of **Microsoft Corporation**.
- **Android** and **Google Play** are trademarks of **Google LLC**. **Vulkan** is a registered trademark of **The Khronos Group Inc.**

---

## 2. Zero Copyrighted Assets Policy

This repository contains **exclusively** original clean-room Android NDK/Kotlin platform integration code, Vulkan compute shaders, CMake/Gradle build recipes, GitHub Actions CI scripts, and documentation.

**This repository DOES NOT contain, host, link to, or distribute:**
- Original Xbox 360 executables (`default.xex`) or game shader archives (`shader.arc`, `shader_lt.arc`)
- Game disc images (`.iso`, `.xiso`), archives (`.arc`), textures, models, audio/XMA streams, or DLC packages
- Compiled `.apk` packages containing statically recompiled copyrighted code

---

## 3. Open-Source License & Privacy Disclosure

The original Android integration code in this repository is made available under the **GNU General Public License v3.0 (GPL-3.0)** to remain compatible with upstream `MarathonRecomp`.

- **Zero Telemetry & Zero Analytics:** KronosAndroid includes zero third-party analytics SDKs, ad networks, or remote crash trackers.
- **100% Local Networking:** The Player 2 Companion Web Controller binds strictly to the local Wi-Fi / Android Hotspot interface.
- **User-Initiated Diagnostics Only:** Diagnostic `LOG` snapshots (`<= 12 KB`) stay inside `Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/Logs/` and are only shared when explicitly initiated by the user via the Android Share Sheet.
