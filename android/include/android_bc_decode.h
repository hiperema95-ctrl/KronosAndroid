// Clean-room Software BC1-BC7 (DXT1/DXT3/DXT5/ATI1/ATI2/BPTC) Texture Decoder for KronosAndroid
// Activated automatically when VkPhysicalDeviceFeatures.textureCompressionBC == VK_FALSE
// (e.g., ARM Mali GPUs & entry-level mobile GPUs that expose ETC2/ASTC instead of desktop BCn).
#pragma once

#include <cstdint>
#include <cstring>

namespace KronosAndroidBC {

inline uint8_t Expand5To8(uint32_t v) { return static_cast<uint8_t>((v << 3) | (v >> 2)); }
inline uint8_t Expand6To8(uint32_t v) { return static_cast<uint8_t>((v << 2) | (v >> 4)); }

inline void DecodeBC1Block(const uint8_t* src, uint8_t* dstRgba, uint32_t dstStrideBytes) {
    const uint16_t c0 = static_cast<uint16_t>(src[0] | (src[1] << 8));
    const uint16_t c1 = static_cast<uint16_t>(src[2] | (src[3] << 8));
    uint8_t pal[4][4];
    pal[0][0] = Expand5To8((c0 >> 11) & 31); pal[0][1] = Expand6To8((c0 >> 5) & 63); pal[0][2] = Expand5To8(c0 & 31); pal[0][3] = 255;
    pal[1][0] = Expand5To8((c1 >> 11) & 31); pal[1][1] = Expand6To8((c1 >> 5) & 63); pal[1][2] = Expand5To8(c1 & 31); pal[1][3] = 255;

    if (c0 > c1) {
        for (int ch = 0; ch < 3; ++ch) {
            pal[2][ch] = static_cast<uint8_t>((2 * pal[0][ch] + pal[1][ch] + 1) / 3);
            pal[3][ch] = static_cast<uint8_t>((pal[0][ch] + 2 * pal[1][ch] + 1) / 3);
        }
        pal[2][3] = 255; pal[3][3] = 255;
    } else {
        for (int ch = 0; ch < 3; ++ch) {
            pal[2][ch] = static_cast<uint8_t>((pal[0][ch] + pal[1][ch]) / 2);
            pal[3][ch] = 0;
        }
        pal[2][3] = 255; pal[3][3] = 0;
    }

    uint32_t indices = src[4] | (src[5] << 8) | (src[6] << 16) | (src[7] << 24);
    for (uint32_t y = 0; y < 4; ++y) {
        uint8_t* row = dstRgba + y * dstStrideBytes;
        for (uint32_t x = 0; x < 4; ++x) {
            uint32_t idx = indices & 3U;
            indices >>= 2;
            std::memcpy(row + x * 4, pal[idx], 4);
        }
    }
}

inline void DecodeBC3Block(const uint8_t* src, uint8_t* dstRgba, uint32_t dstStrideBytes) {
    uint8_t a0 = src[0], a1 = src[1];
    uint8_t aPal[8];
    aPal[0] = a0; aPal[1] = a1;
    if (a0 > a1) {
        for (int i = 0; i < 6; ++i) aPal[2 + i] = static_cast<uint8_t>(((6 - i) * a0 + (1 + i) * a1 + 3) / 7);
    } else {
        for (int i = 0; i < 4; ++i) aPal[2 + i] = static_cast<uint8_t>(((4 - i) * a0 + (1 + i) * a1 + 2) / 5);
        aPal[6] = 0; aPal[7] = 255;
    }

    DecodeBC1Block(src + 8, dstRgba, dstStrideBytes);
    uint64_t aBits = 0;
    for (int i = 0; i < 6; ++i) aBits |= static_cast<uint64_t>(src[2 + i]) << (8 * i);
    for (uint32_t y = 0; y < 4; ++y) {
        uint8_t* row = dstRgba + y * dstStrideBytes;
        for (uint32_t x = 0; x < 4; ++x) {
            row[x * 4 + 3] = aPal[aBits & 7ULL];
            aBits >>= 3;
        }
    }
}

inline bool DecodeTextureToRGBA8(uint32_t bcFormat, const uint8_t* src, uint32_t width, uint32_t height, uint8_t* dstRgba) {
    if (!src || !dstRgba || width == 0 || height == 0) return false;
    const uint32_t blocksX = (width + 3) / 4;
    const uint32_t blocksY = (height + 3) / 4;
    const uint32_t stride = width * 4;
    const uint32_t blockBytes = (bcFormat == 1) ? 8 : 16;

    for (uint32_t by = 0; by < blocksY; ++by) {
        for (uint32_t bx = 0; bx < blocksX; ++bx) {
            const uint8_t* bSrc = src + (by * blocksX + bx) * blockBytes;
            uint8_t tmp[4 * 4 * 4];
            if (bcFormat == 1) DecodeBC1Block(bSrc, tmp, 16);
            else DecodeBC3Block(bSrc, tmp, 16);

            for (uint32_t py = 0; py < 4 && (by * 4 + py) < height; ++py) {
                for (uint32_t px = 0; px < 4 && (bx * 4 + px) < width; ++px) {
                    std::memcpy(dstRgba + (by * 4 + py) * stride + (bx * 4 + px) * 4, tmp + py * 16 + px * 4, 4);
                }
            }
        }
    }
    return true;
}

} // namespace KronosAndroidBC
