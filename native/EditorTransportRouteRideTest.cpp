// GPL-3.0. Actual shared-M9/Jolt DLL deck ride acceptance.
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsBridge.h"
#include "M2Physics/AmphyCol.h"
#include <chrono>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <stdexcept>
namespace fs=std::filesystem;
namespace A=M2Physics::AmphyCol;
using namespace AmphyEditor;
static void check(bool ok,const std::string& msg){if(!ok)throw std::runtime_error(msg);}
struct Temp {
 fs::path path;
 Temp(){
  auto stamp=std::chrono::steady_clock::now().time_since_epoch().count();
  path=fs::temp_directory_path()/("amphy-route-"+std::to_string(GetCurrentProcessId())+"-"+std::to_string(stamp));
  check(fs::create_directory(path),"temp directory");
 }
 ~Temp(){std::error_code ec;fs::remove_all(path,ec);}
};
int wmain(int argc,wchar_t** argv){
 try{
  check(argc==2,"pass bridge DLL");Temp tmp;
  A::Shape ground;ground.id=1;ground.kind=A::ShapeKind::Box;
  ground.dimensionsCm={4000,4000,20};ground.localTransform.translationCm={2000,2000,-10};
  A::Scene scene;scene.name="route_fixture";scene.cells={{1,"cell"}};
  scene.assets={{1,"ground",{ground}}};scene.instances={{1,1,1,{}}};
  const auto file=tmp.path/"map.amphycol";std::string error;
  check(A::WriteFile(file,scene,&error),"write fixture");
  PhysicsBridge b;check(b.Open(fs::absolute(argv[1]),file,"route_fixture",error),"bridge open: "+error);
  const float half[]={200,200,20};
  // XYZ, incoming travel time, dwell, boarding
  const float keys[]={1000,1000,100,4,2,1,1800,1000,200,4,1,1};
  const float invalid[]={1000,1000,100,4,2,1,1800,1000,200,.01f,1,1};
  check(!b.RouteAdd(1,9001,half,invalid,2,true,error),"invalid speed accepted");
  const bool added=b.RouteAdd(1,9001,half,keys,2,true,error);check(added,"register: "+error);
  check(!b.RouteAdd(2,9001,half,keys,2,true,error),"second deck accepted");
  PhysicsRayHit ray{};const float spawn[]={1000,1000,250},down[]={0,0,-300};
  check(b.Ray(spawn,down,ray)==1&&std::abs(ray.z-120)<.5f,"initial deck ray");
  PhysicsPlayState player{};check(b.PlayStart(spawn,down,player),"spawn on deck");
  float baseZ=player.z,baseX=player.x;
  for(unsigned tick=1;tick<=660;++tick){
   const bool walking=tick>180&&tick<=240;
   check(b.PlayStep(walking?30.f:0.f,0,1.f/60.f,player),"ride step failed "+std::to_string(tick));
   float xyz[3]{};check(b.RoutePosition(xyz),"snapshot");
   const float local=player.x-xyz[0];
   check((player.flags&PlayGrounded)!=0&&std::abs((player.z-baseZ)-(xyz[2]-100))<1.5f,
      "rider vertical support "+std::to_string(tick));
   check(std::abs(local-(baseX-1000))<45.f,"rider left expected local bounds");
   if(tick==240)check(local>15.f&&local<45.f,"walking did not move relative to deck");
  }
  float xyz[3]{};check(b.RoutePosition(xyz),"final snapshot");
  check(std::abs(xyz[0]-1000)<5.f&&std::abs(xyz[2]-100)<2.f,"loop return");
  check(b.RouteClear(),"clear");
  check(!b.RoutePosition(xyz),"stale route");
  check(b.Ray(spawn,down,ray)==1&&std::abs(ray.z)<.5f,"deck collision not removed");
  std::cout<<"M9 deck ride, walking, loop, ray and cleanup: PASS\n";return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
