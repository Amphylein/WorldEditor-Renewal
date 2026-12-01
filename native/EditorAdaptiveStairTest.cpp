// GPL-3.0. Real Jolt staircase and safety regression fixtures.
#include "EditorPlayProfile.h"
#include <algorithm>
#include <cmath>
#include <iostream>
#include <stdexcept>
#include <vector>
using namespace M2Physics;
namespace {
void require(bool ok,const char* why){if(!ok)throw std::runtime_error(why);}
void init(PhysicsWorld& world){
 PhysicsConfig config;config.workerThreads=1;std::string error;
 require(world.Initialize(config,&error),"world initialization failed");
}
float half(const CharacterProfile& p){return p.cylinderHalfHeightCm+p.radiusCm+p.skinWidthCm;}
void floor(std::vector<Triangle>& tris,float a,float b,float z,float width){
 const Vec3 v0{a,-width,z},v1{b,-width,z},v2{b,width,z},v3{a,width,z};
 tris.push_back({v0,v1,v2});tris.push_back({v0,v2,v3});
}
void riser(std::vector<Triangle>& tris,float x,float low,float high,float width){
 const Vec3 a{x,-width,low},b{x,-width,high},c{x,width,high},d{x,width,low};
 tris.push_back({a,b,c});tris.push_back({a,c,d});
}
void flight(PhysicsWorld& world,float rise,float tread,bool reflect){
 std::vector<Triangle> treads,risers;
 floor(treads,-500,0,0,170);
 for(int i=0;i<4;++i){
  const float a=i*tread,b=i==3?4*tread+500.f:(i+1)*tread;
  floor(treads,a,b,(i+1)*rise,170);
  riser(risers,a,i*rise,(i+1)*rise,170);
 }
 if(reflect)for(auto* list:{&treads,&risers})for(auto& tri:*list){
  tri.a.x=-tri.a.x;tri.b.x=-tri.b.x;tri.c.x=-tri.c.x;
  std::swap(tri.b,tri.c);
 }
 require(world.AddStaticTriangleMesh(treads,CollisionRole::GroundAndBlocker).IsValid(),"tread mesh");
 require(world.AddStaticTriangleMesh(risers,CollisionRole::Blocker).IsValid(),"riser mesh");
}
CharacterState walk(const PhysicsWorld& world,const CharacterProfile& p,CharacterState state,float target,float speed){
 GroundCharacterController ctrl(world,p);
 int stalls=0;
 for(int n=0;n<2000;++n){
  const auto before=state.positionCm;
  const float dx=target-before.x;
  if(std::abs(dx)<.1f)return state;
  const float v=std::clamp(dx*60.f,-speed,speed);
  const auto result=ctrl.SimulateVelocity(state,{v,0,0},1.f/60.f);
  state=result.state;
  if(p.adaptiveStairs&&n%31==0&&state.grounded){
   const auto idle=ctrl.SimulateVelocity(state,{0,0,0},1.f/60.f).state;
   require(idle.grounded&&std::abs(idle.positionCm.z-state.positionCm.z)<1.5f,"idle stair support lost or drifted");
   state=idle;
  }
  if(std::abs(state.positionCm.x-before.x)<.01f){
   if(++stalls>=60){
    std::cout<<"STALL x="<<state.positionCm.x<<" feet="<<state.positionCm.z-half(p)
     <<" grounded="<<state.grounded<<" drop="<<result.dropRejected<<" step="<<result.steppedUp<<"\n";
    return state;
   }
  }else stalls=0;
 }
 return state;
}
bool replay(float rise,float tread,float speed,bool reflect,float y){
 PhysicsWorld world;init(world);flight(world,rise,tread,reflect);
 const float sign=reflect?-1.f:1.f,bottom=-180*sign,top=(4*tread+180)*sign;
 const auto p=AmphyEditor::EditorPlayProfile(true,true);
 CharacterState start{{bottom,y,half(p)},true,{0,0,1}};
 auto up=walk(world,p,start,top,speed);
 const bool asc=std::abs(up.positionCm.x-top)<1&&up.grounded&&
                std::abs(up.positionCm.z-half(p)-4*rise)<1.5f;
 // Independent top spawn: ascent failure cannot hide descent behavior.
 CharacterState upper{{top,y,4*rise+half(p)},true,{0,0,1}};
 auto down=walk(world,p,upper,bottom,speed);
 const bool desc=std::abs(down.positionCm.x-bottom)<1&&down.grounded&&
                 std::abs(down.positionCm.z-half(p))<1.5f;
 std::cout<<"rise="<<rise<<" tread="<<tread<<" speed="<<speed<<" mirror="<<reflect
  <<" lateral="<<y<<" ASCENT "<<(asc?"PASS":"FAIL")<<" DESCENT "<<(desc?"PASS":"FAIL")<<"\n";
 return asc&&desc;
}
void safety(){
 const auto p=AmphyEditor::EditorPlayProfile(true,true);
 {
  PhysicsWorld world;init(world);
  require(world.AddStaticBox({0,0,-10},{500,200,10}).IsValid(),"flat ground");
  require(world.AddStaticBox({120,0,35},{35,140,35}).IsValid(),"single high box");
  const auto state=walk(world,p,{{0,0,half(p)},true,{0,0,1}},300,200);
  require(state.positionCm.x<85&&std::abs(state.positionCm.z-half(p))<2,"isolated 70 cm obstacle crossed");
 }
 {
  PhysicsWorld world;init(world);
  require(world.AddStaticBox({-250,0,-10},{250,200,10}).IsValid(),"upper ground");
  require(world.AddStaticBox({250,0,-80},{250,200,10}).IsValid(),"lower ground");
  const auto state=walk(world,p,{{-180,0,half(p)},true,{0,0,1}},180,200);
  require(state.positionCm.x<50&&std::abs(state.positionCm.z-half(p))<2,"isolated 70 cm drop crossed");
 }
 {
  PhysicsWorld world;init(world);flight(world,60,100,false);
  require(world.AddStaticBox({0,0,220},{55,170,10},{},CollisionRole::Blocker).IsValid(),"low ceiling");
  const auto state=walk(world,p,{{-180,0,half(p)},true,{0,0,1}},250,200);
  require(state.positionCm.x<50,"adaptive stairs passed through ceiling");
 }
 {
  PhysicsWorld world;init(world);flight(world,70,100,false);
  const auto normal=AmphyEditor::EditorPlayProfile(true,false);
  const auto state=walk(world,normal,{{-180,0,half(normal)},true,{0,0,1}},580,200);
  require(state.positionCm.x<100,"ordinary step limit unexpectedly changed");
 }
 std::cout<<"Isolated obstacle, drop, low ceiling and opt-in isolation PASS\n";
}
}
int main(){
 try{
  require(!PlayerCharacterProfile().adaptiveStairs,"shared default changed");
  require(AmphyEditor::EditorPlayProfile(true,true).adaptiveStairs,"adaptive opt-in missing");
  safety();
  bool ok=true;
  for(float rise:{50.f,70.f,85.f})for(float speed:{200.f,450.f})
   for(bool reflect:{false,true})ok=replay(rise,100,speed,reflect,reflect?20.f:-20.f)&&ok;
  return ok?0:1;
 }catch(const std::exception& e){std::cerr<<e.what()<<"\n";return 2;}
}
