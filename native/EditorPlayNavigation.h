// GPL-3.0. Editor-only navigation. The shared gameplay controller is unchanged.
#pragma once
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsAbi.h"
#include "M2Physics/GroundCharacterController.h"
#include <algorithm>
#include <cmath>

namespace AmphyEditor::Navigation {
using namespace M2Physics;
inline bool Finite(Vec3 v){return std::isfinite(v.x)&&std::isfinite(v.y)&&std::isfinite(v.z);}
inline Vec3 Add(Vec3 a,Vec3 b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
inline Vec3 Sub(Vec3 a,Vec3 b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
inline Vec3 Scale(Vec3 a,float t){return {a.x*t,a.y*t,a.z*t};}
inline float Length(Vec3 v){return std::hypot(v.x,v.y,v.z);}
inline bool InBounds(Vec3 v){return Finite(v)&&std::abs(v.x)<=10000000.f&&std::abs(v.y)<=10000000.f&&std::abs(v.z)<=1000000.f;}
inline bool Clear(const PhysicsWorld& w,const CharacterProfile& p,Vec3 position){
 return !w.CapsuleOverlaps(position,p.cylinderHalfHeightCm,p.radiusCm,QueryMask::All);
}
// A colliding mode may never be enabled inside geometry. Returning to
// walking requires an actual nearby floor and an unobstructed landing.
// No teleport back to another dungeon level or a remembered position.
inline bool ChangeMode(const PhysicsWorld& w,const CharacterProfile& p,CharacterState& state,
                       std::uint32_t& current,std::uint32_t requested){
 if(requested>PlayNoClip||!InBounds(state.positionCm))return false;
 if(requested==current)return true;
 if(requested==PlayNoClip){current=requested;state.grounded=false;state.groundNormal={0,0,1};return true;}
 if(!Clear(w,p,state.positionCm))return false;
 if(requested==PlayFly){current=requested;state.grounded=false;state.groundNormal={0,0,1};return true;}
 const auto start=state.positionCm;
 const float slope=std::cos(p.maxSlopeDegrees*3.14159265358979323846f/180.f);
 const Vec3 origin{start.x,start.y,start.z-p.cylinderHalfHeightCm};
 constexpr float maxDrop=2000.f;
 const auto floor=w.RayCast(origin,{0,0,-(maxDrop+p.radiusCm)},QueryMask::Ground);
 if(!floor.hit||floor.fraction<=1e-5f||!Finite(floor.position)||!Finite(floor.normal)||floor.normal.z<slope)return false;
 const Vec3 target{start.x,start.y,floor.position.z+p.cylinderHalfHeightCm+
                    (p.radiusCm+p.skinWidthCm)/floor.normal.z};
 const auto delta=Sub(target,start);
 if(!InBounds(target)||delta.z>2.f||delta.z< -maxDrop||!Clear(w,p,target))return false;
 if(std::abs(delta.z)>.01f){
  const auto hit=w.ShapeCastCapsule(start,p.cylinderHalfHeightCm,p.radiusCm,delta,QueryMask::All,-2.f,true);
  if(hit.hit&&hit.fraction<.999f)return false;
 }
 state.positionCm=target;state.grounded=true;state.groundNormal=floor.normal;current=requested;return true;
}
inline bool Step(const PhysicsWorld& world,const CharacterProfile& p,CharacterState& player,
                 std::uint32_t mode,Vec3 velocity,float elapsed,std::uint32_t& flags){
 if(mode>PlayNoClip||!Finite(velocity)||!std::isfinite(elapsed)||elapsed<=0||elapsed>.1f||
    Length(velocity)>PlayNavigationMaxSpeed+.1f||!InBounds(player.positionCm)||
    (mode==PlayWalk&&std::abs(velocity.z)>.001f))return false;
 CharacterState next=player;flags=0;
 // Even high speed keeps the ordinary controller's substep budget.
 // At 10000 cm/s a 60 Hz tick is 166.7 cm (< 8 x 25 cm).
 const int ticks=std::max(1,static_cast<int>(std::ceil(elapsed*60.f-1e-5f)));
 const float dt=elapsed/static_cast<float>(ticks);
 if(mode==PlayWalk){
  GroundCharacterController controller(world,p);
  for(int i=0;i<ticks;++i){
   const auto result=controller.SimulateVelocity(next,velocity,dt);next=result.state;
   if(result.blocked)flags|=PlayBlocked;
   if(result.wallSlide)flags|=PlaySlide;
   if(result.steppedUp)flags|=PlayStepUp;
   if(result.dropRejected)flags|=PlayDropRejected;
   if(result.ceilingContact)flags|=PlayCeiling;
  }
 }else{
  next.grounded=false;next.groundNormal={0,0,1};
  if(mode==PlayNoClip){
   const auto target=Add(next.positionCm,Scale(velocity,elapsed));
   if(!InBounds(target)){flags|=PlayBlocked;return true;}
   next.positionCm=target;
  }else{
   // Sweep every small displacement against all collision roles. A
   // collided flight step stops before the surface; no step-up/snap.
   const float distance=Length(velocity)*elapsed;
   const int count=std::max(1,static_cast<int>(std::ceil(distance/25.f)));
   const auto step=Scale(velocity,elapsed/static_cast<float>(count));
   for(int i=0;i<count;++i){
    const auto start=next.positionCm;
    auto target=Add(start,step);
    if(!InBounds(target)||!Clear(world,p,start)){flags|=PlayBlocked;break;}
    if(Length(step)>.0001f){
     const auto hit=world.ShapeCastCapsule(start,p.cylinderHalfHeightCm,p.radiusCm,step,QueryMask::All,-2.f,true);
     if(hit.hit){
      const float safe=std::clamp(hit.fraction-p.skinWidthCm/Length(step),0.f,1.f);
      target=Add(start,Scale(step,safe));flags|=PlayBlocked;
      if(step.z>0&&hit.normal.z<-.25f)flags|=PlayCeiling;
     }
    }
    if(!Clear(world,p,target)){flags|=PlayBlocked;break;}
    next.positionCm=target;
    if(flags&PlayBlocked)break;
   }
  }
 }
 if(!InBounds(next.positionCm)||!Finite(next.groundNormal))return false;
 player=next;return true;
}
}
