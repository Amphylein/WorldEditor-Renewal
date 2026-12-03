// GPL-3.0. Versioned C ABI between MFC editor and local shared-physics DLL.
#pragma once
#include <cstdint>
namespace AmphyEditor
{
constexpr std::uint32_t PhysicsBridgeVersion=3;
struct PhysicsRayHit { float x,y,z,nx,ny,nz; };
// Optional additive ABI-3 exports; no C++ objects cross the DLL boundary.
enum PlayFlags : std::uint32_t { PlayGrounded=1, PlayBlocked=2, PlaySlide=4,
    PlayStepUp=8, PlayDropRejected=16, PlayCeiling=32 };
struct PhysicsPlayState {
    float x,y,z,nx,ny,nz,radius,halfHeight,skin;
    std::uint32_t flags;
};
static_assert(sizeof(PhysicsPlayState)==40);
// Optional read-only diagnostic; no change to the ABI-3 play state.
struct PhysicsGroundProbe {
    float feetZ,floorZ,floorNormalZ,contactZ,contactNormalZ,fraction;
    std::uint32_t floorBody,contactBody,flags;
};
static_assert(sizeof(PhysicsGroundProbe)==36);
// Optional live instance update; values are map-local cm + quaternion XYZW.
struct PhysicsInstanceEdit {
    std::uint32_t crc,cell,remove;
    float before[7],after[7];
};
static_assert(sizeof(PhysicsInstanceEdit)==68);
// Additive export, never pass this larger layout to the legacy ABI function.
struct PhysicsInstanceEditV2 { PhysicsInstanceEdit pose; float beforeScale=1.f,afterScale=1.f; };
static_assert(sizeof(PhysicsInstanceEditV2)==76);
using BridgeLiveEditV2Fn=int(*)(void*,const PhysicsInstanceEditV2*,std::uint32_t,char*,std::uint32_t);
using BridgeAddTrackedFn=int(*)(void*,const wchar_t*,std::uint32_t,const float*,const float*,std::uint32_t,char*,std::uint32_t);
using BridgeWorldReadyFn=int(*)(void*);
using BridgeLiveReadyFn=int(*)(void*);
using BridgeLiveEditFn=int(*)(void*,const PhysicsInstanceEdit*,std::uint32_t,char*,std::uint32_t);
using BridgeGroundProbeFn=int(*)(void*,PhysicsGroundProbe*);
using BridgePlayStartFn=int(*)(void*,const float*,const float*,PhysicsPlayState*);
using BridgePlayStepFn=int(*)(void*,float,float,float,PhysicsPlayState*);
 // Additive editor-only navigation API. Existing ABI-3 layout is unchanged.
enum PlayNavigationMode : std::uint32_t { PlayWalk=0, PlayFly=1, PlayNoClip=2 };
constexpr float PlayNavigationMaxSpeed=10000.0f;
using BridgePlayModeFn=int(*)(void*,std::uint32_t,PhysicsPlayState*);
using BridgePlayStepExFn=int(*)(void*,float,float,float,float,PhysicsPlayState*);
// Additive platform ABI: keys are [seconds,dx,dy,dz].
struct PhysicsPlatformDesc {
    std::uint32_t bone,clip,staticTriangles,movingTriangles,collisionFlags,keyCount;
    float duration;
    float position[3],rotation[4];
};
static_assert(sizeof(PhysicsPlatformDesc)==56);
using BridgePlatformAddFn=int(*)(void*,const PhysicsPlatformDesc*,const char*,const float*,const void*,std::uint32_t,std::uint32_t*,char*,std::uint32_t);
using BridgePlatformPhaseFn=int(*)(void*,std::uint32_t,float*);
using BridgePlatformClearFn=int(*)(void*);
using BridgeVersionFn=std::uint32_t(*)();
using BridgeOpenFn=void*(*)(const wchar_t*,const char*,char*,std::uint32_t);
using BridgeOpenVerifiedFn=void*(*)(const wchar_t*,const wchar_t*,char*,std::uint32_t);
using BridgeCloseFn=void(*)(void*);
using BridgeRayFn=int(*)(void*,const float*,const float*,PhysicsRayHit*);
using BridgeAddFn=int(*)(void*,const wchar_t*,std::uint32_t,const float*,const float*,char*,std::uint32_t);
}
