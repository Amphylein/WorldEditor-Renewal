// GPL-3.0. Exercise the same navigation routines as the editor bridge.
#include "EditorPlayNavigation.h"
#include "EditorPlayProfile.h"
#include <iostream>
#include <stdexcept>
#include <limits>
using namespace M2Physics;
using namespace AmphyEditor;
namespace Nav=AmphyEditor::Navigation;
void check(bool value,const char* why){if(!value)throw std::runtime_error(why);}
int main(){
 try{
  PhysicsWorld world;PhysicsConfig config;config.workerThreads=1;std::string error;
  check(world.Initialize(config,&error),"world initialization");
  check(world.AddStaticBox({0,0,-10},{2000,2000,10}).IsValid(),"floor");
  check(world.AddStaticBox({400,0,250},{10,300,250},{},CollisionRole::Blocker).IsValid(),"wall");
  check(world.AddStaticBox({0,0,400},{120,120,10},{},CollisionRole::Blocker).IsValid(),"ceiling");
  const auto p=EditorPlayProfile(true);
  const float h=p.radiusCm+p.cylinderHalfHeightCm+p.skinWidthCm;
  CharacterState state{{0,0,h},true,{0,0,1}};
  std::uint32_t mode=PlayWalk,flags=0;
  auto step=[&](Vec3 v,float dt=1.f/60.f){check(Nav::Step(world,p,state,mode,v,dt,flags),"step failed");};
  // Legacy walk still sweeps all substeps at high speed.
  for(int n=0;n<12;++n)step({10000,0,0});
  check(state.positionCm.x>300&&state.positionCm.x<355,"fast walk crossed wall or failed to move");
  state={{-700,0,h},true,{0,0,1}};
  step({6000,0,0},.1f);
  check(std::abs(state.positionCm.x+100)<2,"high-speed elapsed subdivision");
  state={{0,0,h},true,{0,0,1}};
  check(Nav::ChangeMode(world,p,state,mode,PlayFly),"flight activation");
  check(!state.grounded,"flight grounded");
  for(int n=0;n<12;++n)step({0,0,10000});
  check(state.positionCm.z>200&&state.positionCm.z<337,"flight crossed low ceiling");
  for(int n=0;n<12;++n)step({10000,0,0});
  check(state.positionCm.x>300&&state.positionCm.x<355,"flight crossed wall");
  check(Nav::ChangeMode(world,p,state,mode,PlayNoClip),"noclip activation");
  // Move into wall intentionally. Collision must not be reenabled here.
  state.positionCm={350,0,200};
  step({3000,0,0});
  check(std::abs(state.positionCm.x-400)<.1f,"noclip did not cross wall");
  check(!Nav::ChangeMode(world,p,state,mode,PlayFly)&&mode==PlayNoClip,"reenabled flight inside wall");
  check(!Nav::ChangeMode(world,p,state,mode,PlayWalk)&&mode==PlayNoClip,"reenabled walk inside wall");
  step({6000,0,0},.1f);
  check(std::abs(state.positionCm.x-1000)<.1f,"noclip speed wrong");
  step({0,0,6000},.1f);
  check(std::abs(state.positionCm.z-800)<.1f,"noclip vertical speed wrong");
  check(Nav::ChangeMode(world,p,state,mode,PlayFly),"collision restore in clear space");
  check(Nav::ChangeMode(world,p,state,mode,PlayWalk),"safe landing");
  check(state.grounded&&std::abs(state.positionCm.z-h)<.3f,"landing floor wrong");
  // A ground-only platform must also block downward free flight.
  check(world.AddStaticBox({-1000,0,250},{200,200,10},{},CollisionRole::Ground).IsValid(),"ground-only platform");
  state={{-1000,0,600},true,{0,0,1}};
  check(Nav::ChangeMode(world,p,state,mode,PlayFly),"flight above platform");
  for(int n=0;n<12;++n)step({0,0,-10000});
  check(state.positionCm.z>=260+h-1.f&&state.positionCm.z<260+h+2.f,"flight passed ground-only platform");
  check(Nav::ChangeMode(world,p,state,mode,PlayWalk),"land on ground-only platform");
  check(state.grounded&&std::abs(state.positionCm.z-(260+h))<.3f,"ground-only landing");
  check(Nav::ChangeMode(world,p,state,mode,PlayNoClip),"noclip restart");
  const auto before=state.positionCm;
  check(!Nav::Step(world,p,state,mode,{10001,0,0},1.f/60.f,flags),"overspeed accepted");
  check(!Nav::Step(world,p,state,mode,{0,0,std::numeric_limits<float>::quiet_NaN()},1.f/60.f,flags),"NaN accepted");
  check(!Nav::Step(world,p,state,mode,{0,0,0},.2f,flags),"long elapsed accepted");
  check(state.positionCm.x==before.x&&state.positionCm.z==before.z,"invalid request changed player");
  state.positionCm.z=h+3000;
  check(!Nav::ChangeMode(world,p,state,mode,PlayWalk)&&mode==PlayNoClip,"unbounded landing");
  std::cout<<"High-speed walk, swept flight, noclip, collision re-entry, bounded landing and invalid input PASS\n";
  return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<"\n";return 1;}
}
