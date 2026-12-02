// GPL-3.0. Actual DLL acceptance: stationary shaft + 400 cm platform.
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsBridge.h"
#include "M2Physics/AmphyCol.h"
#include <chrono>
#include <filesystem>
#include <cmath>
#include <iostream>
#include <stdexcept>
namespace fs=std::filesystem;
namespace A=M2Physics::AmphyCol;
using namespace AmphyEditor;
void check(bool value,const std::string& msg){if(!value)throw std::runtime_error(msg);}
struct Temp {
 fs::path path;
 Temp(){
  auto stamp=std::chrono::steady_clock::now().time_since_epoch().count();
  path=fs::temp_directory_path()/("amphy-elevator-"+std::to_string(GetCurrentProcessId())+"-"+std::to_string(stamp));
  check(fs::create_directory(path),"temp directory");
 }
 ~Temp(){std::error_code ec;fs::remove_all(path,ec);}
};
A::Shape mesh(unsigned id,float x,float y,float bottom,float top,float hx,float hy){
 A::Shape s;s.id=id;
 s.vertices={{x-hx,y-hy,bottom},{x+hx,y-hy,bottom},{x+hx,y+hy,bottom},{x-hx,y+hy,bottom},
             {x-hx,y-hy,top},{x+hx,y-hy,top},{x+hx,y+hy,top},{x-hx,y+hy,top}};
 s.indices={0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7};
 return s;
}
int wmain(int argc,wchar_t** argv){
 try{
  check(argc==2,"pass bridge DLL");
  Temp tmp;
  A::Shape ground;ground.id=1;ground.kind=A::ShapeKind::Box;
  ground.dimensionsCm={4000,4000,20};ground.localTransform.translationCm={2000,2000,-10};
  A::Scene scene;scene.name="elevator_fixture";scene.cells={{1,"cell"}};
  scene.assets={{1,"ground",{ground}},{2,"shaft",{mesh(1,0,200,0,600,200,20),mesh(2,0,-200,0,600,200,20)}}};
  scene.instances={{1,1,1,{}},{2,2,1,{{1000,1000,100},{}}}};
  std::string error;const auto file=tmp.path/"map.amphycol";
  check(A::WriteFile(file,scene,&error),"write stationary fixture");
  A::Scene moving;moving.name="platform";moving.cells={{1,"cell"}};
  moving.assets={{1,"platform",{mesh(1,0,0,-20,0,140,140)}}};moving.instances={{1,1,1,{}}};
  std::vector<std::byte> bytes;check(A::Write(moving,bytes,&error),"write moving sidecar");
  PhysicsBridge b;
  check(b.Open(fs::absolute(argv[1]),file,"elevator_fixture",error),"bridge open: "+error);
  check(b.PlatformAvailable()&&b.PlayAvailable(),"platform ABI missing");
  PhysicsPlatformDesc desc{};desc.bone=1;desc.clip=0;desc.staticTriangles=24;desc.movingTriangles=12;
  desc.collisionFlags=3;desc.keyCount=5;desc.duration=8;
  desc.position[0]=1000;desc.position[1]=1000;desc.position[2]=100;desc.rotation[3]=1;
  const float keys[]={0,0,0,0,1,0,0,0,4,0,0,400,5,0,0,400,8,0,0,0};
  unsigned id=0;
  auto wrong=desc;wrong.staticTriangles=36;
  check(!b.PlatformAdd(wrong,"M2_1_0",keys,bytes.data(),static_cast<unsigned>(bytes.size()),id,error),"stale combined shaft accepted");
  const bool added=b.PlatformAdd(desc,"M2_1_0",keys,bytes.data(),static_cast<unsigned>(bytes.size()),id,error);
  check(added,"register platform: "+error);
  auto hit=[&](float x,float y,float expected){
   PhysicsRayHit r{};const float start[]={x,y,900},down[]={0,0,-1000};
   check(b.Ray(start,down,r)==1&&std::abs(r.z-expected)<.5f&&r.nz>.95f,
         "ray mismatch at "+std::to_string(x)+","+std::to_string(y)+": "+std::to_string(r.z)+" vs "+std::to_string(expected));
  };
  hit(1000,1000,100);hit(1000,1200,700);
  PhysicsPlayState player{};const float spawn[]={1000,1000,250},down[]={0,0,-300};
  check(b.PlayStart(spawn,down,player),"board at bottom");
  const float startZ=player.z;
  for(unsigned tick=1;tick<=960;++tick){
   check(b.PlayStep(0,0,1.f/60.f,player),"ride step failed at "+std::to_string(tick));
   float phase=-1;check(b.PlatformPhase(id,phase),"phase read");
   const float t=float(tick%480)/60.f;
   const float dz=t<1?0:t<4?(t-1)*400/3:t<5?400:(8-t)*400/3;
   check(std::abs(phase-t)<.0002f,"phase mismatch");
   check((player.flags&PlayGrounded)!=0&&std::abs(player.z-startZ-dz)<1.f,
         "rider lost support at "+std::to_string(tick)+": "+std::to_string(player.z)+" expected "+std::to_string(startZ+dz));
   if(tick%30==0){hit(1000,1000,100+dz);hit(1000,1200,700);}
  }
  check(b.PlatformClear(),"clear platforms");
  float phase=0;check(!b.PlatformPhase(id,phase),"stale phase survived clear");
  hit(1000,1000,0);hit(1000,1200,700);
  std::cout<<"Two 8-second elevator cycles: phase, support, shaft and cleanup passed\n";
  return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
