// GPL-3.0; neutral legacy attr.atr header and payload helpers.
#pragma once
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <vector>

namespace AmphyEditor
{
constexpr std::uint16_t LegacyAttrMagic = 2634;
inline std::array<unsigned char, 6> AttrHeader(std::uint16_t width, std::uint16_t height)
{
    return {static_cast<unsigned char>(LegacyAttrMagic & 255),
        static_cast<unsigned char>(LegacyAttrMagic >> 8),
        static_cast<unsigned char>(width & 255),
        static_cast<unsigned char>(width >> 8),
        static_cast<unsigned char>(height & 255),
        static_cast<unsigned char>(height >> 8)};
}
inline bool WriteAttr(FILE* file, std::uint16_t width, std::uint16_t height,
    const unsigned char* data, std::size_t count)
{
    if (!file || !width || !height || !data || count != std::size_t(width) * height)
        return false;
    const auto header = AttrHeader(width, height);
    return fwrite(header.data(), 1, header.size(), file) == header.size()
        && fwrite(data, 1, count, file) == count && !ferror(file);
}
inline bool ReadAttr(FILE* file, std::uint16_t width, std::uint16_t height,
    std::vector<unsigned char>& output)
{
    if (!file || !width || !height)
        return false;
    const auto expected = AttrHeader(width, height);
    std::array<unsigned char, 6> header{};
    if (fread(header.data(), 1, header.size(), file) != header.size() || header != expected)
        return false;
    const auto count = std::size_t(width) * height;
    if (count > 16 * 1024 * 1024)
        return false;
    std::vector<unsigned char> data(count);
    if (fread(data.data(), 1, count, file) != count || fgetc(file) != EOF || ferror(file))
        return false;
    output.swap(data);
    return true;
}
inline void ClearLegacyEventBits(std::vector<unsigned char>& data)
{
    for (auto& value : data)
        value &= 0x0F;
}
}
