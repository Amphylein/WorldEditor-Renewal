// GPL-3.0. Read-only replay for the exact experimental staircase sidecar.
#include "EditorPlayProfile.h"
#include "M2Physics/AmphyCol.h"
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <vector>
using namespace M2Physics;
namespace A=M2Physics::AmphyCol;
namespace {
void require(bool ok,const char* why){if(!ok)throw std::runtime_error(why);}
bool identity(const A::Transform& t){
 return t.translationCm.x==0&&t.translationCm.y==0&&t.translationCm.z==0&&
 t.rotation.x==0&&t.rotation.y==0&&t.rotation.z==0&&std::abs(t.rotation.w)==1;
}
bool replay(const A::Scene& scene,bool detailed,float speed,bool reflect,float xOffset=0,float phase=0,float drift=0){
 PhysicsWorld world; PhysicsConfig config;config.workerThreads=1;std::string error;
 require(world.Initialize(config,&error),"world initialization failed");
 constexpr float base=16383.5f;
 const float sign=reflect?-1.f:1.f;
 require(world.AddStaticBox({0,0,base-10},{2000,2000,10},{},CollisionRole::GroundAndBlocker).IsValid(),"terrain failed");
 for(const auto& shape:scene.assets[0].shapes){
  require(shape.kind==A::ShapeKind::TriangleMesh&&identity(shape.localTransform),"expected render-local identity mesh");
  std::vector<Triangle> triangles;
  auto vertex=[&](std::uint32_t i){
   auto v=shape.vertices.at(i);v.y*=sign;v.z+=base;return v;
  };
  for(size_t i=0;i<shape.indices.size();i+=3)
   triangles.push_back({vertex(shape.indices[i]),vertex(shape.indices[i+(reflect?2:1)]),vertex(shape.indices[i+(reflect?1:2)])});
  const auto role=(shape.flags&A::Ground)?CollisionRole::GroundAndBlocker:CollisionRole::Blocker;
  require(world.AddStaticTriangleMesh(triangles,role).IsValid(),"stair mesh creation failed");
 }
 const auto p=AmphyEditor::EditorPlayProfile(detailed);
 const float half=p.radiusCm+p.cylinderHalfHeightCm+p.skinWidthCm;
 GroundCharacterController ctrl(world,p);
 const float bottomY=-1000+phase,topY=700+phase;
 CharacterState state{{xOffset,bottomY*sign,base+half},true,{0,0,1}};
 std::cout<<"profile="<<p.maxStepUpCm<<" edgeDescent="<<p.detailedStairDescent<<" speed="<<speed<<" reflected="<<reflect<<" x="<<xOffset<<" phase="<<phase<<" drift="<<drift<<"\n";
 auto traverse=[&](float target,float direction){
  int stuck=0,maxStuck=0,stalledTicks=0,ticks=0;
  const float startY=state.positionCm.y*sign;
  const float startX=state.positionCm.x;
  auto summary=[&](){std::cout<<"MOTION ticks="<<ticks<<" stalledTicks="<<stalledTicks<<" maxConsecutiveStall="<<maxStuck<<"\n";};
  const int limit=static_cast<int>(std::ceil(3000.f/speed*60.f))+180;
  for(int n=0;n<limit;++n){
   const auto before=state.positionCm;
   float remain=(target-before.y*sign)*direction;
   if(remain<.05f){summary();return state.grounded&&(!detailed||maxStuck<=2);}
   const float v=std::min(speed,remain*60.f);
   const float wantedX=startX+drift*(before.y*sign-startY);
   const float vx=std::clamp((wantedX-before.x)*60.f+drift*direction*v,-speed*.1f,speed*.1f);
   auto moved=ctrl.SimulateVelocity(state,{vx,sign*direction*v,0},1.f/60.f);
   state=moved.state;
   ++ticks;
   if(std::abs(state.positionCm.y-before.y)<.01f){
    ++stuck;++stalledTicks;maxStuck=std::max(maxStuck,stuck);
    if(stuck==3)std::cout<<"STALL x="<<state.positionCm.x<<" y="<<state.positionCm.y*sign
       <<" feet="<<state.positionCm.z-half-base<<" blocked="<<moved.blocked
       <<" step="<<moved.steppedUp<<" slide="<<moved.wallSlide<<" drop="<<moved.dropRejected<<"\n";
   }else stuck=0;
   if(stuck>=30){
    std::cout<<"STUCK y="<<state.positionCm.y*sign<<" feet="<<state.positionCm.z-half-base
      <<" grounded="<<state.grounded<<" blocked="<<moved.blocked
      <<" step="<<moved.steppedUp<<" slide="<<moved.wallSlide<<" drop="<<moved.dropRejected<<"\n";
    summary();return false;
   }
  }
  summary();std::cout<<"TIMEOUT y="<<state.positionCm.y*sign<<" feet="<<state.positionCm.z-half-base<<"\n";return false;
 };
 std::cout<<"ASCENT\n";
 const bool reachedTop=traverse(topY,1);
 const float topX=xOffset+drift*(topY-bottomY);
 const auto top=world.RayCast({topX,topY*sign,base+1000},{0,0,-1000},QueryMask::Ground);
 require(top.hit&&top.position.z>base+100.f,"top floor missing");
 const float topGap=state.positionCm.z-half-top.position.z;
 std::cout<<"TOP feet="<<state.positionCm.z-half-base<<" gap="<<topGap<<"\n";
 const bool ascentOk=reachedTop&&std::abs(topGap)<=1.f;
 // Always test descent independently, including if ascent has regressed.
 state={{topX,topY*sign,top.position.z+half},true,top.normal};
 require(!world.CapsuleOverlaps(state.positionCm,p.cylinderHalfHeightCm,p.radiusCm,
           QueryMask::Blocker|QueryMask::Kinematic),"top spawn overlaps");
 std::cout<<"DESCENT\n";
 const bool reachedBottom=traverse(bottomY,-1);
 std::cout<<"BOTTOM feet="<<state.positionCm.z-half-base<<"\n";
 const bool descentOk=reachedBottom&&std::abs(state.positionCm.z-half-base)<=1.f;
 std::cout<<"ASCENT "<<(ascentOk?"PASS":"FAIL")<<" DESCENT "<<(descentOk?"PASS":"FAIL")<<"\n";
 return ascentOk&&descentOk;
}
}
namespace {
void safety(){
 const auto p=AmphyEditor::EditorPlayProfile(true);
 const float h=p.radiusCm+p.cylinderHalfHeightCm+p.skinWidthCm;
 PhysicsConfig config;config.workerThreads=1;std::string error;
 {
  PhysicsWorld world;require(world.Initialize(config,&error),"safety world init");
  require(world.AddStaticBox({-100,0,-10},{100,200,10}).IsValid(),"upper ground");
  require(world.AddStaticBox({100,0,-110},{100,200,10}).IsValid(),"lower ground");
  GroundCharacterController ctrl(world,p);
  CharacterState state{{-100,0,h},true,{0,0,1}};
  for(int n=0;n<180;++n)state=ctrl.SimulateVelocity(state,{100,0,0},1.f/60.f).state;
  require(state.positionCm.x<35.f&&std::abs(state.positionCm.z-h)<2.f,"unsafe 100 cm drop accepted");
 }
 {
  PhysicsWorld world;require(world.Initialize(config,&error),"wall world init");
  require(world.AddStaticBox({0,0,-10},{500,200,10}).IsValid(),"flat ground");
  require(world.AddStaticBox({100,0,100},{10,200,100},{},CollisionRole::Blocker).IsValid(),"wall");
  GroundCharacterController ctrl(world,p);
  CharacterState state{{0,0,h},true,{0,0,1}};
  for(int n=0;n<180;++n)state=ctrl.SimulateVelocity(state,{100,0,0},1.f/60.f).state;
  require(state.positionCm.x<70.f&&std::abs(state.positionCm.z-h)<2.f,"wall crossed");
 }
 std::cout<<"Detailed profile wall/drop safety passed\n";
}
}
int wmain(int argc,wchar_t** argv){
 try{
  require(argc==2,"Usage: amphy-editor-stair-replay.exe ob-12-03stair.experimental.amphycol");
  A::Scene scene;std::string error;
  if(!A::ReadFile(std::filesystem::path(argv[1]),scene,nullptr,&error))throw std::runtime_error(error);
  require(scene.assets.size()==1&&scene.instances.size()==1&&identity(scene.instances[0].transform),"expected one identity asset");
  const auto standard=AmphyEditor::EditorPlayProfile(false),detail=AmphyEditor::EditorPlayProfile(true);
  require(standard.maxStepUpCm==25.f&&detail.maxStepUpCm==35.f&&standard.radiusCm==detail.radiusCm&&standard.maxStepDownCm==detail.maxStepDownCm&&!standard.detailedStairDescent&&detail.detailedStairDescent,"profile isolation failed");
  safety();
  const bool baseline=replay(scene,false,200,false);
  std::cout<<"BASELINE "<<(baseline?"PASS":"BLOCKED")<<"\n";
  bool ok=true;
  for(bool reflect:{false,true})for(float speed:{200.f,450.f}){
    for(int variant=0;variant<3;++variant){
      // Change initial phase relative to tread edges and include a mild
      // diagonal path. Exact 60 Hz movement is otherwise deterministic.
      const float x=variant==0?0.f:variant==1?-30.f:30.f;
      const float phase=variant==0?0.f:variant==1?1.7f:3.1f;
      const float drift=variant==2?-0.025f:0.f;
      const bool pass=replay(scene,true,speed,reflect,x,phase,drift);
      std::cout<<(pass?"PASS":"FAIL")<<"\n";ok=pass&&ok;
    }
  }
  return ok?0:1;
 }catch(const std::exception& e){std::cerr<<e.what()<<"\n";return 2;}
}
