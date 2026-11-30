// GPL-3.0. Versioned C ABI between MFC editor and local shared-physics DLL.
#pragma once
#include <cstdint>
namespace AmphyEditor
{
constexpr std::uint32_t PhysicsBridgeVersion=1;
struct PhysicsRayHit { float x,y,z,nx,ny,nz; };
using BridgeVersionFn=std::uint32_t(*)();
using BridgeOpenFn=void*(*)(const wchar_t*,const char*,char*,std::uint32_t);
using BridgeCloseFn=void(*)(void*);
using BridgeRayFn=int(*)(void*,const float*,const float*,PhysicsRayHit*);
}
