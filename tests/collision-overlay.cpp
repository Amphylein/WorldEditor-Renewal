// Compile as a standalone C++20 test; no MFC or private dependency.
#include "../ClientSource/WorldEditor/DataCtrl/CollisionOverlay.h"
#include <cassert>
#include <sstream>
int main()
{
    using namespace AmphyEditor;
    const auto head = std::string("AMPHYLINES 1 test_map ") + std::string(64,'a') + " flip ";
    CollisionOverlay out;
    auto read = [&](const std::string& value) {
        std::istringstream input(value);
        return ReadCollisionOverlay(input, out);
    };
    assert(read(head+"2\n1 0 -12 3 4 -5 6\n3 0 0 0 100 200 300\n"));
    assert(out.map=="test_map" && out.renderY=="flip" && out.lines.size()==2);
    assert(out.lines[0].xyz[1]==-12 && out.lines[1].role==3);
    assert(!read(head+"10001\n"));
    assert(!read(head+"1\n4 0 0 0 0 0 0"));
    assert(!read(head+"1\n1 0 0 0 0 0"));
    assert(!read(head+"1\n1 0 0 0 0 0 0 extra"));
    assert(!read(head+"1\n1 0 0 0 0 0 1e30"));
    assert(!read(head+"1\n1 0 0 nan 0 0 0"));
    assert(out.lines.size()==2 && out.map=="test_map");
    assert(!read("AMPHYLINES 2 test_map "+std::string(64,'a')+" flip 1\n1 0 0 0 0 0 0"));
}
