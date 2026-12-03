// GPL-3.0. Conservative capsule vs swept axis-aligned deck contact test.
// Translation only. No penetration is introduced by an advancing test deck.
#pragma once
#include <algorithm>
#include <cmath>
namespace AmphyEditor::RouteContact {
template<class V> inline bool IntersectsSweptDeck(V player,float halfHeight,float radius,
                                              V from,V to,V half,float margin){
    const auto gap=[](float p,float low,float high){
        return p<low?low-p:p>high?p-high:0.f;
    };
    const float x=gap(player.x,(std::min)(from.x,to.x)-half.x,(std::max)(from.x,to.x)+half.x);
    const float y=gap(player.y,(std::min)(from.y,to.y)-half.y,(std::max)(from.y,to.y)+half.y);
    const float low=(std::min)(from.z,to.z)-half.z,high=(std::max)(from.z,to.z)+half.z;
    const float z=(std::max)(0.f,(std::max)(low-(player.z+halfHeight),(player.z-halfHeight)-high));
    const float r=radius+margin;
    return x*x+y*y+z*z<r*r;
}
}
