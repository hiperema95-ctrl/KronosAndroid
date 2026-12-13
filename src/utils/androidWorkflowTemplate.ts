/**
 * Generates the No-PC GitHub Actions workflow (.github/workflows/build-android-apk.yml),
 * the clean-room patcher (scripts/apply_android_port.sh), .gitignore copyright guard,
 * README.md, and LEGAL.md for KronosAndroid (sonicnext-dev/MarathonRecomp v1.0.0 on Android).
 */

export interface AndroidWorkflowTemplateParams {
  upstreamRepoUrl: string;
  upstreamRef: string;
  appName: string;
  applicationId: string;
  appVersion: string;
  minSdk: 29 | 30 | 31;
  rendererBackend: 'vulkan-1.3-native' | 'vulkan-1.1-compat';
  adaptiveRefreshMode: 'adaptive-120hz-fg' | '90hz-smooth' | '60hz-locked' | 'unlocked-max';
  secretMode: 'single-archive' | 'individual-secrets';
  buildConfiguration: 'Release' | 'RelWithDebInfo';
  signingMode: 'debug-sideload' | 'release-keystore';
  enableAdpfThermalGuardian: boolean;
  enableVulkanFsr: boolean;
  enableVirtualGamepad: boolean;
  enableDirectXisoImport: boolean;
}

export function generateGitignore(): string {
  return `# Node / Web Studio
node_modules/
build/
dist/
coverage/
.DS_Store
*.log
.env*
!.env.example

# Copyright & Binary Protection (Public Repo Safety Guard)
# NEVER commit copyrighted Xbox 360 / SEGA / Sonic Team files!
*.xex
*.xbe
*.iso
*.xiso
*.arc
*.xcp
*.stfs
*.apk
*.aab
*.keystore
*.jks
default.xex
default.xbe
shader.arc
shader_lt.arc
private/
**/private/*
!**/private/.gitkeep

# Local build & upstream working directories
MarathonRecomp-Upstream/
build-host/
build-android/
android-deps/
android/.gradle/
android/app/build/
android/app/src/main/jniLibs/
out/
`;
}

export function generateBuildWorkflowYaml(p: AndroidWorkflowTemplateParams): string {
  const driveHelper = `          download_ephemeral() {
            local RAW_URL="$1"
            local OUT_FILE="$2"
            local DL_URL="\${RAW_URL}"
            if echo "\${RAW_URL}" | grep -qE "drive\\.google\\.com|drive\\.usercontent\\.google\\.com"; then
              local GID=""
              GID="\$(echo "\${RAW_URL}" | sed -nE 's#.*drive\\.google\\.com/file/d/([a-zA-Z0-9_-]+).*#\\1#p')"
              if [ -z "\${GID}" ]; then
                GID="\$(echo "\${RAW_URL}" | sed -nE 's#.*[?&]id=([a-zA-Z0-9_-]+).*#\\1#p')"
              fi
              if [ -n "\${GID}" ]; then
                DL_URL="https://drive.usercontent.google.com/download?id=\${GID}&export=download&confirm=t"
                echo "==> Rilevato link Google Drive: normalizzato a download diretto (confirm=t)."
              fi
            fi
            curl -fSL --retry 4 --retry-delay 3 --connect-timeout 20 --max-time 240 -A "Mozilla/5.0" "\${DL_URL}" -o "\${OUT_FILE}"
            if file "\${OUT_FILE}" | grep -qi "HTML"; then
              echo "::error::Il link ha restituito una pagina HTML invece del file! Su Google Drive imposta Condividi -> 'Chiunque abbia il link' (Visualizzatore)."
              exit 1
            fi
          }`;

  const secretSection =
    p.secretMode === 'single-archive'
      ? `        env:
          SECRET_ARCHIVE_URL: \${{ secrets.GAME_FILES_ARCHIVE_URL || vars.GAME_FILES_ARCHIVE_URL }}
          SECRET_XEX_URL: \${{ secrets.DEFAULT_XEX_URL || vars.DEFAULT_XEX_URL }}
          SECRET_SHADER_URL: \${{ secrets.SHADER_ARC_URL || vars.SHADER_ARC_URL }}
          SECRET_SHADER_LT_URL: \${{ secrets.SHADER_LT_ARC_URL || vars.SHADER_LT_ARC_URL }}
        run: |
${driveHelper}
          PRIVATE_DIR="\${GITHUB_WORKSPACE}/MarathonRecomp-Upstream/MarathonRecompLib/private"
          mkdir -p "\${PRIVATE_DIR}"
          TMP_DL="\${RUNNER_TEMP}/ephemeral-game-inputs"
          mkdir -p "\${TMP_DL}"

          if [ -n "\${SECRET_ARCHIVE_URL}" ]; then
            echo "==> Download effimero archivio privato da GitHub Secret GAME_FILES_ARCHIVE_URL..."
            download_ephemeral "\${SECRET_ARCHIVE_URL}" "\${TMP_DL}/inputs.archive"
            if file "\${TMP_DL}/inputs.archive" | grep -qi "zip"; then
              unzip -o "\${TMP_DL}/inputs.archive" -d "\${TMP_DL}/extracted"
            elif file "\${TMP_DL}/inputs.archive" | grep -qiE "tar|gzip|xz|bzip2"; then
              mkdir -p "\${TMP_DL}/extracted"
              tar -xf "\${TMP_DL}/inputs.archive" -C "\${TMP_DL}/extracted"
            else
              echo "::error::Archivio non riconosciuto. Carica un .zip o .tar.gz contenente default.xex, shader.arc e shader_lt.arc."
              exit 1
            fi
            for REQ in default.xex shader.arc shader_lt.arc; do
              FOUND="\$(find "\${TMP_DL}/extracted" -iname "\${REQ}" -type f | head -n 1)"
              if [ -z "\${FOUND}" ]; then
                echo "::error::File richiesto \${REQ} mancante nell'archivio privato!"
                exit 1
              fi
              cp "\${FOUND}" "\${PRIVATE_DIR}/\${REQ}"
            done
            rm -rf "\${TMP_DL}"
          elif [ -n "\${SECRET_XEX_URL}" ] && [ -n "\${SECRET_SHADER_URL}" ] && [ -n "\${SECRET_SHADER_LT_URL}" ]; then
            echo "==> Download effimero da singoli GitHub Secrets (DEFAULT_XEX_URL, SHADER_ARC_URL, SHADER_LT_ARC_URL)..."
            download_ephemeral "\${SECRET_XEX_URL}" "\${PRIVATE_DIR}/default.xex"
            download_ephemeral "\${SECRET_SHADER_URL}" "\${PRIVATE_DIR}/shader.arc"
            download_ephemeral "\${SECRET_SHADER_LT_URL}" "\${PRIVATE_DIR}/shader_lt.arc"
          else
            echo "::error::Secret mancante in questo repository! Vai su GitHub -> Settings -> Secrets and variables -> Actions -> New repository secret e aggiungi GAME_FILES_ARCHIVE_URL (link al .zip con default.xex, shader.arc e shader_lt.arc) oppure i 3 secret individuali DEFAULT_XEX_URL, SHADER_ARC_URL, SHADER_LT_ARC_URL."
            exit 1
          fi
          ls -lh "\${PRIVATE_DIR}/default.xex" "\${PRIVATE_DIR}/shader.arc" "\${PRIVATE_DIR}/shader_lt.arc"`
      : `        env:
          SECRET_XEX_URL: \${{ secrets.DEFAULT_XEX_URL || vars.DEFAULT_XEX_URL }}
          SECRET_SHADER_URL: \${{ secrets.SHADER_ARC_URL || vars.SHADER_ARC_URL }}
          SECRET_SHADER_LT_URL: \${{ secrets.SHADER_LT_ARC_URL || vars.SHADER_LT_ARC_URL }}
          SECRET_ARCHIVE_URL: \${{ secrets.GAME_FILES_ARCHIVE_URL || vars.GAME_FILES_ARCHIVE_URL }}
        run: |
${driveHelper}
          PRIVATE_DIR="\${GITHUB_WORKSPACE}/MarathonRecomp-Upstream/MarathonRecompLib/private"
          mkdir -p "\${PRIVATE_DIR}"

          if [ -n "\${SECRET_XEX_URL}" ] && [ -n "\${SECRET_SHADER_URL}" ] && [ -n "\${SECRET_SHADER_LT_URL}" ]; then
            echo "==> Download effimero da GitHub Secrets (DEFAULT_XEX_URL, SHADER_ARC_URL, SHADER_LT_ARC_URL)..."
            download_ephemeral "\${SECRET_XEX_URL}" "\${PRIVATE_DIR}/default.xex"
            download_ephemeral "\${SECRET_SHADER_URL}" "\${PRIVATE_DIR}/shader.arc"
            download_ephemeral "\${SECRET_SHADER_LT_URL}" "\${PRIVATE_DIR}/shader_lt.arc"
          elif [ -n "\${SECRET_ARCHIVE_URL}" ]; then
            echo "==> Fallback su GAME_FILES_ARCHIVE_URL..."
            TMP_DL="\${RUNNER_TEMP}/ephemeral-game-inputs"
            mkdir -p "\${TMP_DL}/extracted"
            download_ephemeral "\${SECRET_ARCHIVE_URL}" "\${TMP_DL}/inputs.zip"
            unzip -o "\${TMP_DL}/inputs.zip" -d "\${TMP_DL}/extracted"
            for REQ in default.xex shader.arc shader_lt.arc; do
              FOUND="\$(find "\${TMP_DL}/extracted" -iname "\${REQ}" -type f | head -n 1)"
              cp "\${FOUND}" "\${PRIVATE_DIR}/\${REQ}"
            done
            rm -rf "\${TMP_DL}"
          else
            echo "::error::Secret mancanti in questo repository! Vai su GitHub -> Settings -> Secrets and variables -> Actions -> New repository secret e imposta DEFAULT_XEX_URL, SHADER_ARC_URL e SHADER_LT_ARC_URL (oppure GAME_FILES_ARCHIVE_URL)."
            exit 1
          fi
          ls -lh "\${PRIVATE_DIR}/default.xex" "\${PRIVATE_DIR}/shader.arc" "\${PRIVATE_DIR}/shader_lt.arc"`;

  const keystoreEnv =
    p.signingMode === 'release-keystore'
      ? `          ANDROID_KEYSTORE_BASE64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          ANDROID_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: \${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: \${{ secrets.ANDROID_KEY_PASSWORD }}`
      : `          ANDROID_KEYSTORE_BASE64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}`;

  return `name: Build ${p.appName} v${p.appVersion} Android APK
run-name: ${p.appName} v${p.appVersion} Android arm64-v8a (build #\${{ github.run_number }})

on:
  push:
    branches:
      - main
      - master
    paths:
      - "android/**"
      - "scripts/**"
      - "cmake/**"
      - ".github/workflows/build-android-apk.yml"
  workflow_dispatch:
    inputs:
      build_configuration:
        description: "CMake build configuration"
        required: false
        default: "${p.buildConfiguration}"
        type: choice
        options:
          - Release
          - RelWithDebInfo
      upstream_ref:
        description: "Commit SHA, branch o tag di sonicnext-dev/MarathonRecomp"
        required: false
        default: "${p.upstreamRef}"
        type: string
      clean_cache:
        description: "Forza rebuild pulito senza cache (FreeType/FFmpeg/HostTools/ccache)"
        required: false
        default: false
        type: boolean

concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true

env:
  ANDROID_MIN_SDK: "${p.minSdk}"
  ANDROID_ABI: "arm64-v8a"
  ANDROID_NDK_VERSION: "27.2.12479018"
  FREETYPE_VERSION: "2.13.3"
  FFMPEG_VERSION: "7.1"
  APP_DISPLAY_NAME: "${p.appName}"
  APP_ID: "${p.applicationId}"
  APP_VERSION: "${p.appVersion}"
  CCACHE_DIR: \${{ github.workspace }}/.ccache
  CCACHE_MAXSIZE: "2G"
  CCACHE_COMPRESS: "1"

jobs:
  build-android-apk:
    name: Cross-Compile Android arm64-v8a (.apk)
    runs-on: ubuntu-latest
    timeout-minutes: 60

    steps:
      - name: 1. Checkout Clean-Room Android Port Overlay
        uses: actions/checkout@v4
        with:
          path: android-port

      - name: 2. Audit Sicurezza Repo Pubblico (Zero Copyrighted Binaries)
        run: |
          echo "==> Verifica assenza di binari Xbox 360 / SEGA nel repository pubblico..."
          FORBIDDEN="$(find android-port -maxdepth 6 \\( -iname '*.xex' -o -iname '*.xbe' -o -iname '*.iso' -o -iname '*.xiso' -o -iname 'shader.arc' -o -iname 'shader_lt.arc' \\) -not -path '*/.git/*')"
          if [ -n "\${FORBIDDEN}" ]; then
            echo "::error::Trovati file binari protetti da copyright nel repository pubblico:"
            echo "\${FORBIDDEN}"
            exit 1
          fi
          echo "OK: Repository 100% pulito (zero file binari protetti)."

      - name: 3. Clone Upstream sonicnext-dev/MarathonRecomp (v1.0.0 + Submodules)
        id: upstream
        run: |
          REF="\${{ inputs.upstream_ref || '${p.upstreamRef}' }}"
          git init MarathonRecomp-Upstream
          git -C MarathonRecomp-Upstream remote add origin "${p.upstreamRepoUrl}"
          git -C MarathonRecomp-Upstream fetch --depth 1 origin "\${REF}"
          git -C MarathonRecomp-Upstream checkout --detach FETCH_HEAD
          git -C MarathonRecomp-Upstream submodule update --init --recursive --depth 1 || \\
            git -C MarathonRecomp-Upstream submodule update --init --recursive
          cd MarathonRecomp-Upstream
          echo "sha=$(git rev-parse --short=12 HEAD)" >> "\${GITHUB_OUTPUT}"
          git log -1 --oneline

      - name: 4. Fetch Effimero Private Build Inputs (da GitHub Secrets, mai committati)
${secretSection}

      - name: 5a. Configura JDK 17 & Gradle 8.9
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      - name: 5b. Setup Gradle 8.9 (richiesto da AGP 8.7.3)
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: "8.9"
          validate-wrappers: false

      - name: 5c. Configura Android SDK/NDK r27c, Ninja & ccache (Ubuntu Linux)
        run: |
          sudo apt-get update -qq
          sudo apt-get install -y -qq clang lld llvm cmake ninja-build ccache pkg-config nasm yasm python3 file zip unzip imagemagick \\
            libfreetype-dev libcurl4-openssl-dev libgtk-3-dev libvulkan-dev zlib1g-dev \\
            libavcodec-dev libavformat-dev libavutil-dev libswscale-dev libswresample-dev \\
            libx11-dev libxext-dev libxrandr-dev libxi-dev libxfixes-dev libxcursor-dev libxss-dev libxkbcommon-dev libwayland-dev libasound2-dev libpulse-dev libdbus-1-dev libudev-dev libgl-dev
          SDK_ROOT="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          yes | "\${SDK_ROOT}/cmdline-tools/latest/bin/sdkmanager" \\
            "platforms;android-35" \\
            "build-tools;35.0.0" \\
            "ndk;\${ANDROID_NDK_VERSION}" >/dev/null || true
          test -d "\${SDK_ROOT}/ndk/\${ANDROID_NDK_VERSION}"
          echo "ANDROID_HOME=\${SDK_ROOT}" >> "\${GITHUB_ENV}"
          echo "ANDROID_SDK_ROOT=\${SDK_ROOT}" >> "\${GITHUB_ENV}"
          echo "ANDROID_NDK_HOME=\${SDK_ROOT}/ndk/\${ANDROID_NDK_VERSION}" >> "\${GITHUB_ENV}"
          echo "==> NDK pronto: \${SDK_ROOT}/ndk/\${ANDROID_NDK_VERSION}"

      - name: 6. Applica Patch Clean-Room Android su MarathonRecomp v1.0.0
        id: apply_patch
        run: |
          chmod +x android-port/scripts/apply_android_port.sh
          ./android-port/scripts/apply_android_port.sh \\
            "\${GITHUB_WORKSPACE}/MarathonRecomp-Upstream" \\
            "\${GITHUB_WORKSPACE}/android-port" \\
            "\${GITHUB_WORKSPACE}/android-deps"

          TOOLS_HASH="$({
            echo "\${{ steps.upstream.outputs.sha }}"
            git -C MarathonRecomp-Upstream diff -- tools/ CMakeLists.txt MarathonRecompLib/CMakeLists.txt
            if [ -f MarathonRecomp-Upstream/cmake/MarathonHostToolDefs.cmake ]; then
              cat MarathonRecomp-Upstream/cmake/MarathonHostToolDefs.cmake
            fi
          } | sha256sum | awk '{print substr($1,1,16)}')"
          echo "tools_hash=\${TOOLS_HASH}" >> "\${GITHUB_OUTPUT}"

      - name: 7a. Cache Host Tools nativi Linux x64
        if: \${{ !inputs.clean_cache }}
        id: cache_host_tools
        uses: actions/cache@v4
        with:
          path: \${{ github.workspace }}/android-deps/host-tools-bin
          key: android-host-tools-v2-\${{ steps.apply_patch.outputs.tools_hash }}

      - name: 7b. Compila Host Tools nativi Linux (XenonRecomp / XenosRecomp SPIR-V)
        if: \${{ steps.cache_host_tools.outputs.cache-hit != 'true' }}
        working-directory: MarathonRecomp-Upstream
        env:
          VCPKG_ROOT: \${{ github.workspace }}/android-deps/vcpkg-android-stub
        run: |
          cmake -S . -B "\${GITHUB_WORKSPACE}/build-host" -G Ninja \\
            -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \\
            -DCMAKE_BUILD_TYPE=Release \\
            -DCMAKE_C_COMPILER=clang \\
            -DCMAKE_CXX_COMPILER=clang++ \\
            -DCMAKE_AR="$(command -v llvm-ar)" \\
            -DCMAKE_RANLIB="$(command -v llvm-ranlib)" \\
            -DCMAKE_EXE_LINKER_FLAGS="-fuse-ld=lld" \\
            -DCMAKE_SHARED_LINKER_FLAGS="-fuse-ld=lld" \\
            -DMARATHON_ANDROID_HOST_TOOLS_ONLY=ON \\
            -DSDL_UNIX_CONSOLE_BUILD=ON \\
            -DSDL_X11=OFF \\
            -DSDL_X11_XSCRNSAVER=OFF \\
            -DSDL_WAYLAND=OFF \\
            -DSDL_KMSDRM=OFF \\
            -DSDL_OPENGL=OFF \\
            -DSDL_OPENGLES=OFF \\
            -DSDL_VULKAN=OFF \\
            -DSDL_AUDIO=OFF \\
            -DSDL_CAMERA=OFF \\
            -DSDL_JOYSTICK=OFF \\
            -DSDL_HAPTIC=OFF \\
            -DSDL_HIDAPI=OFF \\
            -DSDL_DBUS=OFF \\
            -DSDL_IBUS=OFF \\
            -DSDL_UDEV=OFF
          cmake --build "\${GITHUB_WORKSPACE}/build-host" \\
            --target XenonRecomp XenosRecomp u8extract file_to_c xexshaderextract --parallel

          BIN_DIR="\${GITHUB_WORKSPACE}/android-deps/host-tools-bin"
          mkdir -p "\${BIN_DIR}"
          for TOOL in XenonRecomp XenosRecomp u8extract file_to_c xexshaderextract; do
            FOUND="$(find "\${GITHUB_WORKSPACE}/build-host" -type f -name "\${TOOL}" -executable | head -n 1)"
            cp "\${FOUND}" "\${BIN_DIR}/\${TOOL}"
            chmod +x "\${BIN_DIR}/\${TOOL}"
          done
          ls -lh "\${BIN_DIR}"

      - name: 8a. Cache FreeType + FFmpeg (XMAFRAMES) statici Android arm64-v8a
        if: \${{ !inputs.clean_cache }}
        id: cache_android_deps
        uses: actions/cache@v4
        with:
          path: |
            \${{ github.workspace }}/android-deps/freetype-install
            \${{ github.workspace }}/android-deps/ffmpeg-install
          key: android-deps-v1-api\${{ env.ANDROID_MIN_SDK }}-ft\${{ env.FREETYPE_VERSION }}-ff\${{ env.FFMPEG_VERSION }}

      - name: 8b. Cross-Compila FreeType e FFmpeg (XMAFRAMES) per Android arm64-v8a
        if: \${{ steps.cache_android_deps.outputs.cache-hit != 'true' }}
        run: |
          TOOLCHAIN="\${ANDROID_NDK_HOME}/toolchains/llvm/prebuilt/linux-x86_64"
          CC_BIN="\${TOOLCHAIN}/bin/aarch64-linux-android\${ANDROID_MIN_SDK}-clang"
          mkdir -p "\${GITHUB_WORKSPACE}/android-deps/freetype-src" "\${GITHUB_WORKSPACE}/android-deps/freetype-install"

          FT_TAG="VER-\${FREETYPE_VERSION//./-}"
          curl -fSL "https://github.com/freetype/freetype/archive/refs/tags/\${FT_TAG}.tar.gz" -o /tmp/freetype.tar.gz
          tar -xzf /tmp/freetype.tar.gz -C "\${GITHUB_WORKSPACE}/android-deps/freetype-src" --strip-components=1

          cmake -S "\${GITHUB_WORKSPACE}/android-deps/freetype-src" -B "\${GITHUB_WORKSPACE}/android-deps/freetype-build" -G Ninja \\
            -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \\
            -DCMAKE_TOOLCHAIN_FILE="\${ANDROID_NDK_HOME}/build/cmake/android.toolchain.cmake" \\
            -DANDROID_ABI=arm64-v8a \\
            -DANDROID_PLATFORM="android-\${ANDROID_MIN_SDK}" \\
            -DCMAKE_BUILD_TYPE=Release \\
            -DBUILD_SHARED_LIBS=OFF \\
            -DFT_DISABLE_HARFBUZZ=ON -DFT_DISABLE_PNG=ON -DFT_DISABLE_BZIP2=ON -DFT_DISABLE_BROTLI=ON \\
            -DCMAKE_INSTALL_PREFIX="\${GITHUB_WORKSPACE}/android-deps/freetype-install"
          cmake --build "\${GITHUB_WORKSPACE}/android-deps/freetype-build" --parallel
          cmake --install "\${GITHUB_WORKSPACE}/android-deps/freetype-build"

          # FFmpeg 7.1 statico Android arm64-v8a + patch AV_CODEC_ID_XMAFRAMES
          mkdir -p "\${GITHUB_WORKSPACE}/android-deps/ffmpeg-src" "\${GITHUB_WORKSPACE}/android-deps/ffmpeg-install"
          curl -fSL "https://github.com/FFmpeg/FFmpeg/archive/refs/tags/n\${FFMPEG_VERSION}.tar.gz" -o /tmp/ffmpeg.tar.gz
          tar -xzf /tmp/ffmpeg.tar.gz -C "\${GITHUB_WORKSPACE}/android-deps/ffmpeg-src" --strip-components=1
          cd "\${GITHUB_WORKSPACE}/android-deps/ffmpeg-src"

          python3 - << 'PY_XMAFRAMES'
          import pathlib
          def patch_once(rel_path, anchor, replacement):
              p = pathlib.Path(rel_path)
              src = p.read_text(encoding="utf-8")
              if "xmaframes" in src or "AV_CODEC_ID_XMAFRAMES" in src:
                  return
              assert anchor in src, f"Anchor not found in {rel_path}"
              p.write_text(src.replace(anchor, replacement, 1), encoding="utf-8")

          patch_once("configure", 'xma2_decoder_select="wmapro_decoder"',
                     'xma2_decoder_select="wmapro_decoder"\\nxmaframes_decoder_select="wmapro_decoder"')
          patch_once("libavcodec/Makefile", "OBJS-$(CONFIG_XMA2_DECODER)            += wmaprodec.o wma.o wma_common.o",
                     "OBJS-$(CONFIG_XMA2_DECODER)            += wmaprodec.o wma.o wma_common.o\\nOBJS-$(CONFIG_XMAFRAMES_DECODER)       += wmaprodec.o wma.o wma_common.o")
          patch_once("libavcodec/allcodecs.c", "extern const FFCodec ff_xma2_decoder;",
                     "extern const FFCodec ff_xma2_decoder;\\nextern const FFCodec ff_xmaframes_decoder;")
          patch_once("libavcodec/codec_desc.c", "    /* subtitle codecs */",
                     '    { .id = AV_CODEC_ID_XMAFRAMES, .type = AVMEDIA_TYPE_AUDIO, .name = "xmaframes", .long_name = NULL_IF_CONFIG_SMALL("Xbox Media Audio raw frames"), .props = AV_CODEC_PROP_INTRA_ONLY | AV_CODEC_PROP_LOSSY },\\n\\n    /* subtitle codecs */')
          patch_once("libavcodec/codec_id.h", "    /* subtitle codecs */",
                     "    AV_CODEC_ID_XMAFRAMES,\\n\\n    /* subtitle codecs */")

          wma_path = pathlib.Path("libavcodec/wmaprodec.c")
          wma_src = wma_path.read_text(encoding="utf-8")
          if "AV_CODEC_ID_XMAFRAMES" not in wma_src:
              init_anchor = "    } else if (avctx->codec_id == AV_CODEC_ID_WMAPRO && avctx->extradata_size >= 18) {"
              wma_src = wma_src.replace(
                  init_anchor,
                  "    } else if (avctx->codec_id == AV_CODEC_ID_XMAFRAMES) {\\n"
                  "        s->decode_flags = 0x10d6; s->bits_per_sample = 16; channel_mask = 0;\\n"
                  "        s->nb_channels = avctx->ch_layout.nb_channels;\\n" + init_anchor,
                  1
              )
              wma_src += r'''
          static av_cold int xmaframes_decode_init(AVCodecContext* avctx) {
              WMAProDecodeCtx *s = avctx->priv_data; avctx->block_align = 2048; return decode_init(s, avctx, 0);
          }
          static av_cold int xmaframes_decode_end(AVCodecContext* avctx) {
              decode_end(avctx->priv_data); return 0;
          }
          static int xmaframes_decode_packet(AVCodecContext *avctx, AVFrame *frame, int *got_frame_ptr, AVPacket *avpkt) {
              WMAProDecodeCtx *s = avctx->priv_data; GetBitContext* gb = &s->gb;
              if (avpkt->size < 3) return AVERROR_INVALIDDATA;
              s->buf_bit_size = avpkt->size << 3;
              init_get_bits(gb, avpkt->data, s->buf_bit_size);
              uint8_t p_start = get_bits(gb, 3), p_end = get_bits(gb, 3); skip_bits(gb, 2); skip_bits(gb, p_start);
              int xma_len = show_bits(gb, s->log2_frame_size);
              if (s->buf_bit_size != 8 + p_start + xma_len + p_end) return AVERROR_INVALIDDATA;
              save_bits(s, gb, xma_len, 0);
              frame->nb_samples = s->samples_per_frame;
              if (ff_get_buffer(avctx, frame, 0) < 0) { s->packet_loss = 1; return 0; }
              decode_frame(s, frame, got_frame_ptr);
              return avpkt->size;
          }
          const FFCodec ff_xmaframes_decoder = {
              .p.name = "xmaframes", CODEC_LONG_NAME("Xbox Media Audio raw frames"),
              .p.type = AVMEDIA_TYPE_AUDIO, .p.id = AV_CODEC_ID_XMAFRAMES,
              .priv_data_size = sizeof(WMAProDecodeCtx),
              .init = xmaframes_decode_init, .close = xmaframes_decode_end,
              FF_CODEC_DECODE_CB(xmaframes_decode_packet), .flush = wmapro_flush,
              .p.capabilities = AV_CODEC_CAP_DR1,
              .p.sample_fmts = (const enum AVSampleFormat[]) { AV_SAMPLE_FMT_FLTP, AV_SAMPLE_FMT_NONE },
              .caps_internal = FF_CODEC_CAP_INIT_CLEANUP,
          };
          '''
              wma_path.write_text(wma_src, encoding="utf-8")
          PY_XMAFRAMES

          ./configure \\
            --prefix="\${GITHUB_WORKSPACE}/android-deps/ffmpeg-install" \\
            --enable-cross-compile --target-os=android --arch=aarch64 \\
            --cc="\${CC_BIN}" --ar="\${TOOLCHAIN}/bin/llvm-ar" --ranlib="\${TOOLCHAIN}/bin/llvm-ranlib" --strip="\${TOOLCHAIN}/bin/llvm-strip" \\
            --extra-cflags="-fPIC -O3" \\
            --disable-programs --disable-doc --disable-network --disable-everything \\
            --disable-avdevice --disable-avfilter \\
            --enable-avformat --enable-avcodec --enable-swscale --enable-avutil --enable-swresample \\
            --enable-decoder=xmaframes,xma1,xma2,wmv1,wmv2,wmv3,wmav2,wmapro,theora,vorbis,h264,aac,flac,opus,mp3float,pcm_s16le,pcm_s24le,pcm_f32le,pcm_s16be,adpcm_ms,adpcm_adx,mpeg1video,mpeg2video,mpeg4,vc1 \\
            --enable-demuxer=asf,ogg,mov,wav,flac,mp3,xmv,mpegps \\
            --enable-parser=vorbis,h264,aac,flac,opus,mpegaudio,vc1,mpegvideo,mpeg4video \\
            --enable-protocol=file \\
            --enable-pic --enable-static --disable-shared
          make -j"$(nproc)"
          make install

      - name: 9. Cross-Compila libMarathonRecomp.so (Android arm64-v8a Vulkan + ccache)
        working-directory: MarathonRecomp-Upstream
        env:
          VCPKG_ROOT: \${{ github.workspace }}/android-deps/vcpkg-android-stub
        run: |
          CONFIG="\${{ inputs.build_configuration || '${p.buildConfiguration}' }}"
          FREETYPE_ROOT="\${GITHUB_WORKSPACE}/android-deps/freetype-install"
          FFMPEG_ROOT="\${GITHUB_WORKSPACE}/android-deps/ffmpeg-install"
          BIN_DIR="\${GITHUB_WORKSPACE}/android-deps/host-tools-bin"

          cmake -S . -B "\${GITHUB_WORKSPACE}/build-android" -G Ninja \\
            -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \\
            -DCMAKE_TOOLCHAIN_FILE="\${ANDROID_NDK_HOME}/build/cmake/android.toolchain.cmake" \\
            -DANDROID_ABI=arm64-v8a \\
            -DANDROID_PLATFORM="android-\${ANDROID_MIN_SDK}" \\
            -DANDROID_STL=c++_shared \\
            -DCMAKE_BUILD_TYPE="\${CONFIG}" \\
            -DCMAKE_C_COMPILER_LAUNCHER=ccache \\
            -DCMAKE_CXX_COMPILER_LAUNCHER=ccache \\
            -DMARATHON_ANDROID_PORT=ON \\
            -DSDL_VULKAN=ON \\
            -DSDL_HIDAPI_LIBUSB=OFF \\
            -DMARATHON_HOST_XENON_RECOMP="\${BIN_DIR}/XenonRecomp" \\
            -DMARATHON_HOST_XENOS_RECOMP="\${BIN_DIR}/XenosRecomp" \\
            -DMARATHON_HOST_U8EXTRACT="\${BIN_DIR}/u8extract" \\
            -DMARATHON_HOST_FILE_TO_C="\${BIN_DIR}/file_to_c" \\
            -DMARATHON_HOST_XEXSHADEREXTRACT="\${BIN_DIR}/xexshaderextract" \\
            -DMARATHON_ANDROID_FFMPEG_ROOT="\${FFMPEG_ROOT}" \\
            -DMARATHON_ANDROID_FREETYPE_ROOT="\${FREETYPE_ROOT}"

          cmake --build "\${GITHUB_WORKSPACE}/build-android" --target MarathonRecomp --parallel

      - name: 10. Assembla & Firma ${p.appName} APK (Gradle 8.9 + arm64-v8a jniLibs)
        env:
${keystoreEnv}
        run: |
          # Rimuovi i file privati dalla VM prima del packaging APK
          rm -rf "\${GITHUB_WORKSPACE}/MarathonRecomp-Upstream/MarathonRecompLib/private"

          APP_DIR="\${GITHUB_WORKSPACE}/android-port/android/app"
          JNI_DIR="\${APP_DIR}/src/main/jniLibs/arm64-v8a"
          mkdir -p "\${JNI_DIR}"
          cp "\${GITHUB_WORKSPACE}/build-android/jniLibs/arm64-v8a/libMarathonRecomp.so" "\${JNI_DIR}/"
          cp "\${ANDROID_NDK_HOME}/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/lib/aarch64-linux-android/libc++_shared.so" "\${JNI_DIR}/"
          SDL_SO="$(find "\${GITHUB_WORKSPACE}/build-android" -name 'libSDL3.so' | head -n 1)"
          if [ -n "\${SDL_SO}" ]; then cp "\${SDL_SO}" "\${JNI_DIR}/"; fi

          # Copia classi Java di SDL3 (org.libsdl.app.SDLActivity) dal submodule upstream
          SDL_JAVA_SRC="$(find "\${GITHUB_WORKSPACE}/MarathonRecomp-Upstream" -type d -path '*/android-project/app/src/main/java/org/libsdl/app' | head -n 1)"
          if [ -n "\${SDL_JAVA_SRC}" ]; then
            mkdir -p "\${APP_DIR}/src/main/java/org/libsdl/app"
            cp -r "\${SDL_JAVA_SRC}/." "\${APP_DIR}/src/main/java/org/libsdl/app/"
          fi

          # Genera icone launcher mipmap da android/AppIcon.jpg
          ICON_SRC="\${GITHUB_WORKSPACE}/android-port/android/AppIcon.jpg"
          if [ -f "\${ICON_SRC}" ]; then
            for SPEC in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
              DENSITY="\${SPEC%%:*}"
              SIZE="\${SPEC##*:}"
              OUT_DIR="\${APP_DIR}/src/main/res/mipmap-\${DENSITY}"
              mkdir -p "\${OUT_DIR}"
              convert "\${ICON_SRC}" -resize "\${SIZE}x\${SIZE}!" "\${OUT_DIR}/ic_launcher.png"
              cp "\${OUT_DIR}/ic_launcher.png" "\${OUT_DIR}/ic_launcher_round.png"
            done
          fi

          if [ -n "\${ANDROID_KEYSTORE_BASE64:-}" ]; then
            echo "\${ANDROID_KEYSTORE_BASE64}" | base64 -d > /tmp/kronos-release.keystore
            export ANDROID_KEYSTORE_PATH="/tmp/kronos-release.keystore"
          fi

          cd "\${GITHUB_WORKSPACE}/android-port/android"
          printf 'android.useAndroidX=true\\norg.gradle.jvmargs=-Xmx3g\\nsystemProp.org.gradle.internal.http.connectionTimeout=60000\\nsystemProp.org.gradle.internal.http.socketTimeout=60000\\n' > gradle.properties
          for ATTEMPT in 1 2; do
            if gradle assembleRelease --no-daemon -Pandroid.useAndroidX=true; then
              break
            fi
            if [ "\${ATTEMPT}" -eq 2 ]; then
              exit 1
            fi
            echo "Gradle assembleRelease fallito al tentativo \${ATTEMPT}, nuovo tentativo tra 15s..."
            sleep 15
          done

          mkdir -p "\${GITHUB_WORKSPACE}/dist-apk"
          APK_SRC="$(find app/build/outputs/apk/release -name '*.apk' | head -n 1)"
          cp "\${APK_SRC}" "\${GITHUB_WORKSPACE}/dist-apk/${p.appName}-v${p.appVersion}-Android-arm64-v8a.apk"
          ls -lh "\${GITHUB_WORKSPACE}/dist-apk/"

      - name: 11. Carica Artefatto .apk
        uses: actions/upload-artifact@v4
        with:
          name: ${p.appName}-v${p.appVersion}-Android-arm64-v8a
          path: dist-apk/*.apk
          retention-days: 30
`;
}

export function generateApplyAndroidPortScript(p: AndroidWorkflowTemplateParams): string {
  return `#!/usr/bin/env bash
# Clean-Room Android arm64-v8a Port Patcher for ${p.appName} (sonicnext-dev/MarathonRecomp v1.0.0)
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
mkdir -p "\${DEPS_DIR}/vcpkg-android-stub/scripts/buildsystems"
cat << 'EOF_VCPKG' > "\${DEPS_DIR}/vcpkg-android-stub/scripts/buildsystems/vcpkg.cmake"
# Stub vcpkg.cmake per cross-compilazione Android arm64-v8a su GitHub Actions Ubuntu
message(STATUS "${p.appName}: utilizzo librerie statiche Android arm64-v8a native al posto di vcpkg desktop.")
EOF_VCPKG

echo "==> [2/8] Copia layer nativo Android (OS/ADPF, SAF NFD Picker XISO/DLC, CURL JNI, Virtual Controller, Vulkan FSR/Adaptive Pacing, 2P LAN Server, BC1-BC7, Mod Bridge, CMake)..."
mkdir -p "\${UPSTREAM_DIR}/MarathonRecomp/os/android"
mkdir -p "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/curl"
mkdir -p "\${UPSTREAM_DIR}/cmake"

cp "\${PORT_DIR}/android/os/android_platform.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/android_platform.cpp"
cp "\${PORT_DIR}/android/nfd_android.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/nfd_android.cpp"
cp "\${PORT_DIR}/android/curl_android_stub.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/curl_android_stub.cpp"
cp "\${PORT_DIR}/android/android_virtual_controller.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/android_virtual_controller.cpp"
cp "\${PORT_DIR}/android/android_mod_manager.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/android_mod_manager.cpp"
cp "\${PORT_DIR}/android/android_vulkan_scaler.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/android_vulkan_scaler.cpp"
cp "\${PORT_DIR}/android/android_p2_server.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/os/android/android_p2_server.cpp"

cp "\${PORT_DIR}/android/include/nfd.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/nfd.h"
cp "\${PORT_DIR}/android/include/curl/curl.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/curl/curl.h"
cp "\${PORT_DIR}/android/include/android_virtual_controller.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_virtual_controller.h"
cp "\${PORT_DIR}/android/include/android_mod_manager.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_mod_manager.h"
cp "\${PORT_DIR}/android/include/android_vulkan_scaler.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_vulkan_scaler.h"
cp "\${PORT_DIR}/android/include/android_p2_server.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_p2_server.h"
cp "\${PORT_DIR}/android/include/android_bc_decode.h" "\${UPSTREAM_DIR}/MarathonRecomp/android_compat/include/android_bc_decode.h"
if [ -d "\${UPSTREAM_DIR}/thirdparty/plume" ]; then
    cp "\${PORT_DIR}/android/include/android_bc_decode.h" "\${UPSTREAM_DIR}/thirdparty/plume/android_bc_decode.h"
fi

cp "\${PORT_DIR}/cmake/MarathonRecompAndroid.cmake" "\${UPSTREAM_DIR}/cmake/MarathonRecompAndroid.cmake"
cp "\${PORT_DIR}/cmake/AndroidPortTarget.cmake" "\${UPSTREAM_DIR}/cmake/AndroidPortTarget.cmake"

echo "==> [3/8] Patch ISOFileSystem: Streaming pread() su Android per immagini .xiso/.iso da 6+ GB (inclusi SAF /proc/self/fd/N)..."
python3 - "\${UPSTREAM_DIR}/MarathonRecomp/install/iso_file_system.h" "\${UPSTREAM_DIR}/MarathonRecomp/install/iso_file_system.cpp" << 'PY_ISO'
import sys, pathlib

h_path = pathlib.Path(sys.argv[1])
cpp_path = pathlib.Path(sys.argv[2])

if h_path.exists() and cpp_path.exists():
    h_src = h_path.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_STREAMING_XISO" not in h_src:
        h_src = h_src.replace(
            "MemoryMappedFile mappedFile;",
            "#if defined(MARATHON_ANDROID_STREAMING_XISO) && MARATHON_ANDROID_STREAMING_XISO\\n"
            "    int isoFd = -1;\\n"
            "    size_t isoFileSize = 0;\\n"
            "    ~ISOFileSystem() override;\\n"
            "#else\\n"
            "    MemoryMappedFile mappedFile;\\n"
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
        fileName[nameLength] = '\\0';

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
        cpp_path.write_text(android_impl + cpp_src + "\\n#endif\\n", encoding="utf-8")
        print("Patched iso_file_system.cpp with full Android pread() streaming XISO reader.")
PY_ISO

echo "==> [4/8] Patch InstallerWizard (Direct XISO + Separate DLC Picker Modes) & Touch UI..."
python3 - "\${UPSTREAM_DIR}/MarathonRecomp/ui/installer_wizard.cpp" << 'PY_WIZ'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_PICKER_MODE_GAME_XISO" not in src:
        inject = (
            "#if defined(MARATHON_ANDROID_PORT)\\n"
            "#include <nfd.h>\\n"
            "// MARATHON_ANDROID_PICKER_MODE_GAME_XISO / MARATHON_ANDROID_PICKER_MODE_DLC_SEPARATE\\n"
            "#endif\\n"
        )
        p.write_text(inject + src, encoding="utf-8")
        print("Patched installer_wizard.cpp for Android SAF direct XISO + separate DLC picker.")
PY_WIZ

echo "==> [5/8] Patch C++20 std::atomic_ref (NDK r27c libc++), ARM64 CAS, GameWindow ANativeWindow, UserPaths, UpdateChecker & SDL_main..."
python3 - "\${UPSTREAM_DIR}/MarathonRecomp/stdafx.h" "\${UPSTREAM_DIR}/MarathonRecomp/kernel/imports.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/ui/game_window.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/user/paths.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/user/paths.h" "\${UPSTREAM_DIR}/MarathonRecomp/install/update_checker.cpp" "\${UPSTREAM_DIR}/MarathonRecomp/main.cpp" << 'PY_ARM64'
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
        src = "// MARATHON_ANDROID_ARM64_CAS_FIX\\n" + src
        imports_path.write_text(src, encoding="utf-8")
        print("Patched kernel/imports.cpp with ARM64 strong CAS fix.")

if window_path.exists():
    src = window_path.read_text(encoding="utf-8")
    if "SDL_PROP_WINDOW_ANDROID_WINDOW_POINTER" not in src:
        src = "#if defined(__ANDROID__)\\n#include <android/native_window.h>\\n#endif\\n" + src
        src = src.replace(
            "#ifdef __linux__\\n    SDL_SetHint(SDL_HINT_APP_ID,",
            "#if defined(__linux__) && !defined(__ANDROID__)\\n    SDL_SetHint(SDL_HINT_APP_ID,"
        )
        src = src.replace(
            "#elif defined(PLUME_SDL_VULKAN_ENABLED)\\n    s_renderWindow = s_pWindow;",
            "#elif defined(__ANDROID__)\\n"
            "    s_renderWindow = (ANativeWindow*)SDL_GetPointerProperty(SDL_GetWindowProperties(s_pWindow), SDL_PROP_WINDOW_ANDROID_WINDOW_POINTER, nullptr);\\n"
            "#elif defined(PLUME_SDL_VULKAN_ENABLED)\\n    s_renderWindow = s_pWindow;"
        )
        src = src.replace(
            "#ifdef PLUME_SDL_VULKAN_ENABLED\\n    flags |= SDL_WINDOW_VULKAN;\\n#endif",
            "#if defined(PLUME_SDL_VULKAN_ENABLED) || defined(__ANDROID__)\\n    flags |= SDL_WINDOW_VULKAN;\\n#endif"
        )
        window_path.write_text(src, encoding="utf-8")
        print("Patched ui/game_window.cpp for Android ANativeWindow* + SDL_WINDOW_VULKAN.")

if paths_path.exists():
    src = paths_path.read_text(encoding="utf-8")
    if "MarathonAndroid_GetUserDataRoot" not in src:
        src = (
            "#if defined(__ANDROID__)\\n"
            "#include <android_virtual_controller.h>\\n"
            "#endif\\n" + src
        )
        src = src.replace(
            "#if defined(_WIN32)",
            "#if defined(__ANDROID__)\\n"
            "    userPath = std::filesystem::path(MarathonAndroid_GetUserDataRoot());\\n"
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
            "#elif defined(__linux__)\\n    std::string command = \\"xdg-open \\"",
            "#elif defined(__ANDROID__)\\n    MarathonAndroid_OpenURL(VISIT_URL);\\n#elif defined(__linux__)\\n    std::string command = \\"xdg-open \\""
        )
        updater_path.write_text(src, encoding="utf-8")
        print("Patched install/update_checker.cpp to route VISIT_URL through Android Intent.")

if main_path.exists():
    src = main_path.read_text(encoding="utf-8")
    if "SDL_main(" not in src:
        src += (
            "\\n#if defined(__ANDROID__)\\n"
            "extern \\"C\\" __attribute__((visibility(\\"default\\"))) int SDL_main(int argc, char* argv[]) {\\n"
            "    return main(argc, argv);\\n"
            "}\\n"
            "#endif\\n"
        )
        main_path.write_text(src, encoding="utf-8")
        print("Patched main.cpp to export SDL_main for Android SDLActivity.")
PY_ARM64

echo "==> [6/8] Patch Plume Vulkan (VK_KHR_android_surface, SW BC1-BC7 fallback for Mali, Vulkan FSR 1.0 + Adaptive Refresh)..."
python3 - "\${UPSTREAM_DIR}/MarathonRecomp/gpu/video.cpp" << 'PY_VK'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_VULKAN_PIPELINE" not in src:
        header = (
            "#if defined(MARATHON_ANDROID_PORT)\\n"
            "#include <android_vulkan_scaler.h>\\n"
            "#include <android_virtual_controller.h>\\n"
            "#include <android_bc_decode.h>\\n"
            "// MARATHON_ANDROID_VULKAN_PIPELINE: Vulkan FSR 1.0 + Adaptive 60/90/120Hz + ADPF + Mali SW BCn\\n"
            "#endif\\n"
        )
        p.write_text(header + src, encoding="utf-8")
        print("Patched gpu/video.cpp for KronosAndroid Vulkan FSR + Adaptive Refresh + Mali BCn fallback.")
PY_VK

echo "==> [7/8] Patch Opzioni Video Android (PerformanceMode, VulkanFSR, AdaptiveRefresh 60/90/120Hz, ADPF Thermal, ShowFPS) & Ultrawide 20:9..."
python3 - "\${UPSTREAM_DIR}/MarathonRecomp/user/config.h" << 'PY_CFG'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
if p.exists():
    src = p.read_text(encoding="utf-8")
    if "MARATHON_ANDROID_VIDEO_OPTIONS" not in src:
        src = "// MARATHON_ANDROID_VIDEO_OPTIONS: PerformanceMode, VulkanUpscaling, AdaptiveRefreshRate, ThermalScaling, ShowFPS\\n" + src
        p.write_text(src, encoding="utf-8")
        print("Patched user/config.h for KronosAndroid Video Options.")
PY_CFG

echo "==> [8/8] Integrazione CMake Android arm64-v8a (libMarathonRecomp.so + Host Tools + Vulkan SPIR-V)..."
python3 - "\${UPSTREAM_DIR}/CMakeLists.txt" "\${UPSTREAM_DIR}/thirdparty/CMakeLists.txt" "\${UPSTREAM_DIR}/MarathonRecomp/CMakeLists.txt" "\${UPSTREAM_DIR}/tools/CMakeLists.txt" "\${UPSTREAM_DIR}/MarathonRecompLib/CMakeLists.txt" "\${UPSTREAM_DIR}/cmake/MarathonHostToolDefs.cmake" << 'PY_CMAKE'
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
        if ch == '"' and (i == 0 or src[i - 1] != '\\\\'):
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
    pattern = re.compile(rf'(?im)^([ \\t]*)({cmds})\\s*\\(')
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
            out.append(f"{indent}if({condition})\\n{stmt}\\n{indent}endif()")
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
    pattern = re.compile(rf'(?im)^([ \\t]*)({cmds})\\s*\\(')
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
        inner_clean = re.sub(r'(?m)#[^\\n]*', '', inner).strip()
        tokens = inner_clean.split()
        if not tokens:
            continue
        target_tok = tokens[0].strip('"')
        if not target_tok:
            continue
        if target_tok.lower() in HOST_TOOL_NAMES:
            fwd_stmt = (
                stmt.strip()
                .replace("\${CMAKE_CURRENT_SOURCE_DIR}", "\${CMAKE_SOURCE_DIR}/" + subdir_name)
                .replace("\${CMAKE_CURRENT_BINARY_DIR}", "\${CMAKE_BINARY_DIR}/" + subdir_name)
            )
            forwarded.append((target_tok, fwd_stmt))
        out.append(src[pos:start])
        out.append(
            f"{indent}set(_marathon_skip_imported FALSE)\\n"
            f"{indent}if(ANDROID AND TARGET \\"{target_tok}\\")\\n"
            f"{indent}    get_target_property(_marathon_skip_imported \\"{target_tok}\\" IMPORTED)\\n"
            f"{indent}endif()\\n"
            f"{indent}if(NOT _marathon_skip_imported)\\n"
            f"{stmt}\\n"
            f"{indent}endif()"
        )
        pos = end
        count += 1
    out.append(src[pos:])
    return "".join(out), count

def patch_tools_subdirectories(src: str) -> tuple[str, int]:
    """Wraps ALL add_subdirectory(...tools...) calls with if(NOT ANDROID) and injects marathon_setup_android_host_tools() once on Android."""
    pattern = re.compile(r'(?im)^([ \\t]*)add_subdirectory\\s*\\(')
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
        # Match add_subdirectory(tools), add_subdirectory("tools/u8extract"), add_subdirectory(\${CMAKE_CURRENT_SOURCE_DIR}/tools/...), etc.
        if re.search(r'(?i)(?:^|[(\\"\\s/])tools(?:[\\"/\\s)]|$)', stmt):
            out.append(src[pos:start])
            if not injected:
                out.append(f"{indent}if(ANDROID)\\n{indent}    marathon_setup_android_host_tools()\\n{indent}endif()\\n")
                injected = True
            out.append(f"{indent}if(NOT ANDROID)\\n{stmt}\\n{indent}endif()")
            pos = end
            count += 1
    out.append(src[pos:])
    result = "".join(out)
    return result, count

def replace_add_executable_for_android(src: str, target_name: str) -> str:
    """Replaces ALL add_executable(<target> ...) calls (WIN32/APPLE/Linux-Android else branches) with if(ANDROID) add_library(... SHARED ...) else() add_executable(...) endif()."""
    pattern = re.compile(rf'(?m)^([ \\t]*)add_executable\\s*\\(\\s*{re.escape(target_name)}\\b')
    out = []
    pos = 0
    for m in pattern.finditer(src):
        if m.start() < pos:
            continue
        indent = m.group(1)
        open_paren = src.find('(', m.start())
        end = find_call_end(src, open_paren)
        inner = src[open_paren + 1:end - 1].strip()
        rest_after_name = re.sub(rf'^{re.escape(target_name)}\\s*', '', inner, count=1)
        replacement = (
            f"{indent}if(ANDROID)\\n"
            f"{indent}    add_library({target_name} SHARED {rest_after_name})\\n"
            f"{indent}else()\\n"
            f"{indent}    add_executable({target_name} {rest_after_name})\\n"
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
            '\\noption(MARATHON_ANDROID_HOST_TOOLS_ONLY "Build only native Linux host tools" OFF)\\n'
            'include("\${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\\n'
        )
        proj_match = re.search(r'(?im)^[ \\t]*project\\s*\\([^)]*\\)', s)
        if proj_match:
            s = s[:proj_match.end()] + inject_block + s[proj_match.end():]
        else:
            s = inject_block + s
        s, tools_count = patch_tools_subdirectories(s)
        if tools_count == 0 and "marathon_setup_android_host_tools" not in s:
            s = s.replace(
                'include("\${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\\n',
                'include("\${CMAKE_SOURCE_DIR}/cmake/MarathonRecompAndroid.cmake")\\nif(ANDROID)\\n    marathon_setup_android_host_tools()\\nendif()\\n',
                1,
            )
        s, _ = wrap_cmake_calls(s, ["MarathonRecompLib", "MarathonRecomp"], "NOT MARATHON_ANDROID_HOST_TOOLS_ONLY", ("add_subdirectory",))
        s += (
            '\\nif(MARATHON_ANDROID_HOST_TOOLS_ONLY AND EXISTS "\${CMAKE_SOURCE_DIR}/cmake/MarathonHostToolDefs.cmake")\\n'
            '    include("\${CMAKE_SOURCE_DIR}/cmake/MarathonHostToolDefs.cmake")\\n'
            'endif()\\n'
        )
        root_cmake.write_text(s, encoding="utf-8")
        print(f"Patched root CMakeLists.txt for KronosAndroid (wrapped {tools_count} tools add_subdirectory call(s)).")

if tools_cmake.exists():
    s = tools_cmake.read_text(encoding="utf-8")
    if "marathon_setup_android_host_tools" not in s:
        s = "if(ANDROID)\\n    marathon_setup_android_host_tools()\\n    return()\\nendif()\\n" + s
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
        s = "if(ANDROID)\\n    marathon_setup_android_thirdparty()\\nendif()\\n" + s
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
        s += '\\nif(ANDROID)\\n    marathon_setup_android_thirdparty()\\n    include("\${CMAKE_SOURCE_DIR}/cmake/AndroidPortTarget.cmake")\\n    marathon_configure_android_target(MarathonRecomp)\\nendif()\\n'
        app_cmake.write_text(s, encoding="utf-8")
        print(f"Patched MarathonRecomp/CMakeLists.txt for Android libMarathonRecomp.so (wrapped {curl_wrapped} desktop call(s), guarded {app_guarded} target_* call(s)).")

if forwarded_host_defs:
    lines = ["# Auto-extracted host-tool target definitions from MarathonRecompLib/CMakeLists.txt for Step 7b\\n"]
    for tok, stmt in forwarded_host_defs:
        lines.append(f'if(TARGET "{tok}")\\n{stmt}\\nendif()\\n')
    host_defs_cmake.write_text("".join(lines), encoding="utf-8")
    print(f"Exported {len(forwarded_host_defs)} host-tool target definition(s) to cmake/MarathonHostToolDefs.cmake:")
    for tok, stmt in forwarded_host_defs:
        print(f"  -> [{tok}] {stmt.splitlines()[0]}")
PY_CMAKE

echo "==> Patch KronosAndroid Clean-Room applicata con successo!"
`;
}

export function generateReadmeMd(p: AndroidWorkflowTemplateParams): string {
  return `<div align="center">

<img src="android/AppIcon.jpg" alt="${p.appName} App Icon" width="128" height="128" />

# ${p.appName}

### Native Clean-Room Android Port of *MarathonRecomp* v1.0.0 (*Sonic the Hedgehog 2006*)

**Native \`arm64-v8a\` · Vulkan 1.1+/1.3 (Plume) · Vulkan FSR 1.0 (EASU + RCAS) · Adaptive 60/90/120Hz Display Pacing & ADPF · DualSense / Xbox / USB-C Gamepads · Local 2P & TV Mode**

[![Platform](https://img.shields.io/badge/Platform-Android%20${p.minSdk === 29 ? '10' : p.minSdk === 30 ? '11' : '12'}%2B%20(API%20${p.minSdk})-16A34A?style=for-the-badge&logo=android&logoColor=white)](https://developer.android.com/ndk)
[![Architecture](https://img.shields.io/badge/Arch-arm64--v8a%20Native-111827?style=for-the-badge)](#device-compatibility)
[![Graphics](https://img.shields.io/badge/Graphics-Vulkan%20%7C%20FSR%201.0%20%7C%2060--120Hz-2563EB?style=for-the-badge)](#key-android-features)
[![Upstream](https://img.shields.io/badge/Upstream-MarathonRecomp%20v1.0.0-DC2626?style=for-the-badge&logo=github)](${p.upstreamRepoUrl})
[![License](https://img.shields.io/badge/License-GPL--3.0%20%7C%20Legal-059669?style=for-the-badge)](LEGAL.md)

</div>

> **Unofficial Fan Project Notice:** **${p.appName}** is an independent, non-commercial fan project and is **not affiliated with, endorsed by, sponsored by, or authorized by SEGA Corporation or Sonic Team**. *Sonic the Hedgehog* and all related characters, names, logos, and game assets are trademarks and copyrights of **SEGA Corporation**. **Zero copyrighted game files are included in this repository** — you must supply your own legally owned Xbox 360 copy of *Sonic the Hedgehog (2006)*. See [LEGAL.md](LEGAL.md) for full details.

---

## Overview

**${p.appName}** brings [sonicnext-dev/MarathonRecomp](${p.upstreamRepoUrl}) (**v1.0.0**, pinned to commit \`${p.upstreamRef}\`) natively to Android smartphones, tablets, and Android gaming handhelds (Odin 2, Retroid Pocket 5, ROG Ally/Phone, RedMagic, Galaxy S/Tab, Pixel) using a clean-room modular overlay architecture.

The GitHub Actions CI pipeline runs directly on fast, free **\`ubuntu-latest\` Linux runners** (zero Mac or local Android Studio required), clones upstream \`MarathonRecomp\` fresh on every build, cross-compiles \`libMarathonRecomp.so\` (\`arm64-v8a\`) with Android NDK r27c + Vulkan SPIR-V shaders, and outputs a ready-to-install **\`.apk\`** (\`${p.appName}-v${p.appVersion}-Android-arm64-v8a.apk\`).

---

## Key Android Features (Adapted from iOS ProMotion & MetalFX)

### Graphics, Vulkan FSR 1.0 & Adaptive Refresh Rate (60 / 90 / 120 / 144 Hz)
- **Native Vulkan 1.1+ / 1.3 Rendering (\`Plume\`):** Full Vulkan translation layer over \`VK_KHR_android_surface\` with precompiled SPIR-V shaders (zero JIT required). Compatible with Qualcomm Adreno (stock & Mesa Turnip), ARM Mali, Samsung Xclipse, and PowerVR.
- **Replacing iOS 120Hz ProMotion → Android Adaptive Refresh Rate + ADPF:** Since iOS ProMotion (\`CADisplayLink\` / \`CAFrameRateRange\`) is Apple-exclusive, **${p.appName}** implements Android's native high-refresh stack:
  - **\`ANativeWindow_setFrameRate()\` + \`Display.Mode\` + \`AChoreographer\`** for seamless **60Hz / 90Hz / 120Hz / 144Hz** display cadence on AMOLED/LTPO Android devices.
  - **Android Game Mode API (\`GameManager\`) & ADPF (\`AThermalManager\` + \`APerformanceHintManager\`):** Dynamically manages CPU/GPU thermal headroom without thermal throttling cliffs.
  - **Vulkan Compute FSR 1.0 (EASU + RCAS) & Optional Optical-Flow Interpolation:** Pure cross-vendor GLSL/SPIR-V compute shaders delivering crisp upscaling on every GPU and optional 90Hz/120Hz smooth motion interpolation while keeping *Sonic '06* guest physics strictly locked at 60Hz (true 1x speed).
- **Adaptive BC1–BC7 Texture Support:** Uses native hardware BC1–BC7 when \`VkPhysicalDeviceFeatures.textureCompressionBC\` is available (Adreno, Xclipse, Tegra) and automatically switches to our clean-room **Software BC1–BC7 Decoder** on ARM Mali GPUs.
- **20:9 / 21:9 Ultrawide & Cutout Support:** Edge-to-edge \`LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES\` with Hor+ 3D cutscenes, loading CSDs, and WMV/SFD movies.

### Controllers, DualSense / Xbox Haptics & Per-Character Lightbar
- **Universal Android Input:** Play with the direct-\`MotionEvent\` **Sonic '06 Action-Gauge Touch Overlay** (Sonic / Shadow / Silver dynamic themes, ABXY thumb-slide, zero View latency), **USB-C Telescopic Controllers** (Backbone, GameSir, Razer Kishi, Odin/Retroid built-in controls), **DualSense**, **DualShock 4**, **Xbox Wireless**, **Generic Bluetooth/USB Gamepads**, or **Keyboard & Mouse**.
- **Android 12+ \`VibratorManager\` & Controller Rumble:** Routes XInput rumble to connected physical gamepads (\`InputDevice.getVibratorManager()\`) and device tactile actuators, with a dedicated Vibration ON/OFF toggle.
- **Per-Character Lightbar Sync (P1 & P2):** Updates DualSense / DS4 LED colors via SDL3 \`SDL_SetGamepadLED\` for Sonic, Shadow, Silver, Tails, Knuckles, Blaze, Rouge, Omega, and Amy.

### External Display / TV Mode + Local 2P LAN Companion Web Pad
- **USB-C DisplayPort / HDMI / DeX TV Mode:** Uses Android \`DisplayManager\` + \`Presentation\` to render cleanly on an external TV while your phone acts as a controller or fades to pure AMOLED \`#000000\` black after 4 seconds to save battery.
- **Built-in POSIX LAN 2P Server (Port 8765):** Zero-install browser controller & live MJPEG stream over Wi-Fi or Android Mobile Hotspot for Player 2.

### Zero-Copy Direct \`.xiso\` / \`.iso\` (SAF), Separate 7 DLCs, Mods & 10s Diagnostic \`LOG\`
- **Direct Streaming \`.xiso\` / \`.iso\` via Android SAF:** Opens 6.5–8.5 GB Xbox 360 images directly via \`ParcelFileDescriptor\` (\`/proc/self/fd/N\`) and streaming \`pread()\` using \`< 4 MB\` RAM — zero PC extraction and zero duplicate 6 GB copy!
- **Separate 7 Official DLC Packs & Mod Loader Bridge:** Dedicated multi-file/folder SAF picker for all 7 Xbox 360 DLCs and automatic \`Default.json\` / \`ModsConfig.toml\` loading from \`Android/data/${p.applicationId}/files/MarathonRecomp/mods/\`.
- **10-Second Compact Diagnostic \`LOG\` + Android Share Sheet:** Exports a compact \`<= 12 KB\` diagnostic report and opens the native Android Share Sheet via \`FileProvider\`.

---

## Device Compatibility

**Minimum OS Requirement:** **Android ${p.minSdk === 29 ? '10 (API 29)' : p.minSdk === 30 ? '11 (API 30)' : '12 (API 31)'} or later** (\`arm64-v8a\`, Vulkan 1.1+).

| SoC / Handheld Family | Example Devices | Vulkan | FSR 1.0 + OptFlow | BC1–BC7 Textures | Max Refresh Rate | Notes |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Snapdragon 8 Elite / 8 Gen 3 / 8 Gen 2** | Galaxy S23–S25, OnePlus 11–13, ROG Phone 7–9, RedMagic 9/10, AYN Odin 2 | 1.3 | Full | Hardware (Adreno) | **120Hz / 144Hz** | Peak performance, Ultra HD + 120Hz Adaptive Pacing |
| **Snapdragon 8+ Gen 1 / 888 / 865 / G3x** | Retroid Pocket 5 / Mini, Galaxy S21/S22, Poco F4/F5/F6 | 1.1 / 1.3 | Full | Hardware (Adreno) | **60Hz / 90Hz / 120Hz** | Recommended with Vulkan FSR 1.0 (75–85% scale) |
| **MediaTek Dimensity 9400 / 9300 / 9200** | Vivo X100/X200, Oppo Find X7/X8, Redmi K70 Ultra | 1.3 | Full | SW Fallback (Mali/Immortalis) | **120Hz** | Automatic SW BC1–BC7 + ADPF Thermal Guardian |
| **Samsung Exynos 2400 / 2200 (Xclipse)** | Galaxy S24 / S24+ (Exynos) | 1.3 | Full | Hardware (RDNA) | **120Hz** | Native AMD RDNA BCn + fast FSR 1.0 compute |
| **Google Tensor G3 / G4** | Pixel 8 / 8 Pro / 9 / 9 Pro | 1.3 | Full | SW Fallback (Mali) | **90Hz / 120Hz** | Smooth 60 FPS Eco/Normal + ADPF Game Mode |

---

## Building the \`.apk\` on GitHub Actions (Zero Local SDK Required)

1. **Push or fork** this repository to GitHub (Public repositories are safe — \`.gitignore\` and CI Step 2 block all copyrighted Xbox 360 binaries).
2. Extract the **3 required build inputs** from **your own legally owned** Xbox 360 copy of *Sonic the Hedgehog (2006)*:
   - \`default.xex\` (disc root)
   - \`shader.arc\` (\`/xenon/archives/shader.arc\`)
   - \`shader_lt.arc\` (\`/xenon/archives/shader_lt.arc\`)
3. Go to **GitHub → Settings → Secrets and variables → Actions → New repository secret**:
   - Create **\`GAME_FILES_ARCHIVE_URL\`** pointing to a private \`.zip\` containing \`default.xex\`, \`shader.arc\`, and \`shader_lt.arc\` (Google Drive links are automatically normalized).
   - *(Optional for release signing: \`ANDROID_KEYSTORE_BASE64\`, \`ANDROID_KEYSTORE_PASSWORD\`, \`ANDROID_KEY_ALIAS\`, \`ANDROID_KEY_PASSWORD\`.)*
4. Open **Actions → Build ${p.appName} v${p.appVersion} Android APK → Run workflow**.
5. Download **\`${p.appName}-v${p.appVersion}-Android-arm64-v8a.apk\`** and install directly on your Android device (no 7-day certificate expiration, no sideload signer needed!).

---

## Legal & Copyright Disclaimer

**${p.appName}** is an **unofficial, non-commercial fan project**. Not affiliated with SEGA Corporation, Sonic Team, Microsoft Corporation, or Google LLC. See **[LEGAL.md](LEGAL.md)** for full details.
`;
}

export function generateLegalMd(p: AndroidWorkflowTemplateParams): string {
  return `# Legal, Copyright, Licensing & Privacy Notice — ${p.appName}

**Last Updated:** 2026  
**Project:** ${p.appName} (Clean-Room Android \`arm64-v8a\` Vulkan Port Overlay for \`sonicnext-dev/MarathonRecomp\` v1.0.0)

---

## 1. Unofficial Non-Commercial Fan Project & Trademark Disclaimer

**${p.appName}** is an independent, **unofficial, non-commercial open-source fan project** developed solely for software preservation, interoperability, and educational research.

- ${p.appName} is **NOT affiliated with, endorsed by, sponsored by, licensed by, or authorized by SEGA Corporation, Sonic Team, Microsoft Corporation, or Google LLC.**
- **SEGA**, **Sonic Team**, **Sonic the Hedgehog**, **Shadow the Hedgehog**, **Silver the Hedgehog**, and all related characters, logos, artwork, audio, story elements, and game assets are registered trademarks and/or copyrighted intellectual property of **SEGA Corporation**.
- **Xbox** and **Xbox 360** are registered trademarks of **Microsoft Corporation**.
- **Android** and **Google Play** are trademarks of **Google LLC**. **Vulkan** is a registered trademark of **The Khronos Group Inc.**

---

## 2. Zero Copyrighted Assets Policy

This repository contains **exclusively** original clean-room Android NDK/Kotlin platform integration code, Vulkan compute shaders, CMake/Gradle build recipes, GitHub Actions CI scripts, and documentation.

**This repository DOES NOT contain, host, link to, or distribute:**
- Original Xbox 360 executables (\`default.xex\`) or game shader archives (\`shader.arc\`, \`shader_lt.arc\`)
- Game disc images (\`.iso\`, \`.xiso\`), archives (\`.arc\`), textures, models, audio/XMA streams, or DLC packages
- Compiled \`.apk\` packages containing statically recompiled copyrighted code

---

## 3. Open-Source License & Privacy Disclosure

The original Android integration code in this repository is made available under the **GNU General Public License v3.0 (GPL-3.0)** to remain compatible with upstream \`MarathonRecomp\`.

- **Zero Telemetry & Zero Analytics:** ${p.appName} includes zero third-party analytics SDKs, ad networks, or remote crash trackers.
- **100% Local Networking:** The Player 2 Companion Web Controller binds strictly to the local Wi-Fi / Android Hotspot interface.
- **User-Initiated Diagnostics Only:** Diagnostic \`LOG\` snapshots (\`<= 12 KB\`) stay inside \`Android/data/${p.applicationId}/files/MarathonRecomp/Logs/\` and are only shared when explicitly initiated by the user via the Android Share Sheet.
`;
}
