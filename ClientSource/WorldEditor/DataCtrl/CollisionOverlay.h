// GPL-3.0. Read-only interchange for collision debug lines, NOT map physics.
#pragma once
#include <array>
#include <cmath>
#include <cstddef>
#include <istream>
#include <locale>
#include <string>
#include <vector>

namespace AmphyEditor
{
struct CollisionDebugLine
{
    unsigned role = 0;
    std::array<float, 6> xyz{};
};
struct CollisionOverlay
{
    std::string map, hash, renderY;
    std::vector<CollisionDebugLine> lines;
};
inline bool ReadCollisionOverlay(std::istream& input, CollisionOverlay& output)
{
    input.imbue(std::locale::classic());
    std::string magic;
    unsigned version = 0;
    std::size_t count = 0;
    CollisionOverlay next;
    if (!(input >> magic >> version >> next.map >> next.hash >> next.renderY >> count)
        || magic != "AMPHYLINES" || version != 1 || count == 0 || count > 10000
        || next.map.empty() || next.map.size() > 128
        || next.map.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") != std::string::npos
        || next.hash.size() != 64 || next.hash.find_first_not_of("0123456789abcdef") != std::string::npos
        || (next.renderY != "same" && next.renderY != "flip"))
        return false;
    next.lines.reserve(count);
    for (std::size_t n = 0; n < count; ++n)
    {
        CollisionDebugLine line;
        if (!(input >> line.role) || line.role < 1 || line.role > 3)
            return false;
        for (auto& v : line.xyz)
            if (!(input >> v) || !std::isfinite(v) || std::abs(v) > 100000000.0f)
                return false;
        next.lines.push_back(line);
    }
    input >> std::ws;
    if (!input.eof() || input.bad())
        return false;
    output = std::move(next);
    return true;
}
}
