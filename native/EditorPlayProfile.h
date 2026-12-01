// GPL-3.0. Editor-only opt-in traversal profile. Shared game defaults unchanged.
#pragma once
#include "M2Physics/GroundCharacterController.h"
namespace AmphyEditor {
inline M2Physics::CharacterProfile EditorPlayProfile(bool detailedStairs) noexcept {
    auto p=M2Physics::PlayerCharacterProfile();
    if(detailedStairs){
        p.maxStepUpCm=35.0f;
        p.detailedStairDescent=true;
    }
    return p;
}
}
