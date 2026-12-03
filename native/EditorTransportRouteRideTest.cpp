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
  // A pedestrian in the path must pause the vehicle, not terminate the
  // playtest. When clear, the same route clock resumes without a jump.
  const float sideKeys[]={1000,1000,100,4,1,1,1800,1000,100,4,1,1};
  check(b.RouteAdd(2,9001,half,sideKeys,2,true,error),"register contact fixture");
  const float sideSpawn[]={1450,1000,60},sideDown[]={0,0,-100};
  check(b.PlayStart(sideSpawn,sideDown,player),"spawn pedestrian");
  bool paused=false;
  unsigned phase=0,arrived=0,blocked=0,segment=0;float elapsed=0,duration=0;
  for(unsigned tick=1;tick<=300;++tick){
   check(b.PlayStep(0,0,1.f/60.f,player),"side contact aborted playtest");
   check(b.RouteTiming(phase,arrived,blocked,segment,elapsed,duration),"timing");
   if(blocked){paused=true;break;}
  }
  check(paused,"side contact never paused");
  float held[3]{};check(b.RoutePosition(held),"paused snapshot");
  const float pausedTime=elapsed;
  for(unsigned tick=0;tick<60;++tick){
   check(b.PlayStep(0,0,1.f/60.f,player),"blocked tick aborted");
   check(b.RoutePosition(xyz)&&std::abs(xyz[0]-held[0])<.1f,"blocked deck advanced");
   check(b.RouteTiming(phase,arrived,blocked,segment,elapsed,duration)&&blocked&&
         std::abs(elapsed-pausedTime)<.001f,"blocked clock advanced");
  }
  for(unsigned tick=0;tick<180;++tick)
   check(b.PlayStep(0,200,1.f/60.f,player),"clear obstruction");
  check(b.RouteTiming(phase,arrived,blocked,segment,elapsed,duration)&&!blocked,"route did not resume");
  check(b.RoutePosition(xyz)&&std::abs(xyz[0]-held[0])>20.f,"resumed route not moving");
  check(b.RouteClear(),"contact route cleanup");
  std::cout<<"M9 deck ride, walking, loop, ray, contact pause/resume and cleanup: PASS\n";return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
