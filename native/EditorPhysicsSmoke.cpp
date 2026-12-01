// GPL-3.0. Native acceptance gate for the actual editor DLL and compiler.
// Uses generated geometry only; no external game assets.
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsBridge.h"
#include "M2Physics/AmphyCol.h"
#include <chrono>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <string>
namespace fs=std::filesystem;
using namespace AmphyEditor;
namespace A=M2Physics::AmphyCol;
void check(bool value,const std::string& message){
 if(!value)throw std::runtime_error(message);
}
// Read diagnostics only after the operation has executed. Argument
// evaluation order must not discard the error returned by the DLL.
void checkStatus(bool value,const char* stage,const std::string& diagnostic){
 if(!value)throw std::runtime_error(std::string(stage)+": "+diagnostic);
}
A::Scene fixture(bool floor){
 A::Scene s;s.name=floor?"smoke_map":"asymmetric_asset";
 A::Shape shape;shape.id=1;shape.flags=A::Ground|A::Blocker;
 if(floor){
  shape.kind=A::ShapeKind::Box;shape.dimensionsCm={2000,2000,20};
  shape.localTransform.translationCm={1000,1000,-10};
 }else{
  // Renderer-space triangle. Reflection and winding reversal are required.
  shape.kind=A::ShapeKind::TriangleMesh;
  shape.vertices={{100,200,80},{300,200,80},{100,400,80}};
  shape.indices={0,1,2};
 }
 A::Asset asset;asset.id=1;asset.name=s.name;asset.shapes.push_back(shape);
 if(floor){
  A::Shape wall;wall.id=2;wall.kind=A::ShapeKind::Box;wall.flags=A::Blocker;
  wall.dimensionsCm={20,300,300};wall.localTransform.translationCm={1400,1000,150};
  asset.shapes.push_back(wall);
  A::Shape upper;upper.id=3;upper.kind=A::ShapeKind::Box;upper.flags=A::Ground|A::Blocker;
  upper.dimensionsCm={300,300,20};upper.localTransform.translationCm={1700,1700,310};
  asset.shapes.push_back(upper);
 }
 if(!floor){
  A::Shape blocker;blocker.id=2;blocker.kind=A::ShapeKind::Box;
  blocker.flags=A::Blocker;blocker.dimensionsCm={30,30,20};
  blocker.localTransform.translationCm={150,250,120};
  asset.shapes.push_back(blocker);
 }
 s.assets.push_back(asset);s.cells.push_back({1,"cell"});s.instances.push_back({1,1,1,{}});
 return s;
}
void write(const fs::path& path,bool floor){
 check(!fs::exists(path),"Refusing overwrite: "+path.string());
 std::string error;const bool ok=A::WriteFile(path,fixture(floor),&error);
 check(ok,"Fixture write: "+error);
}
void hit(PhysicsBridge& b,float x,float y,float startZ,float expected){
 const float origin[]={x,y,startZ},delta[]={0,0,-1000};
 PhysicsRayHit result{};
 check(b.Ray(origin,delta,result)==1,"Ground ray missed");
 check(std::abs(result.x-x)<0.2f&&std::abs(result.y-y)<0.2f&&std::abs(result.z-expected)<0.3f,
  "Incorrect ground hit at ("+std::to_string(x)+","+std::to_string(y)+"): Z="+std::to_string(result.z)+" expected "+std::to_string(expected));
 check(result.nz>0.95f,"Ground normal is not upward");
}
struct Temp {
 fs::path path;
 Temp(){
  const auto base=fs::temp_directory_path();
  for(unsigned i=0;i<32;++i){
   const auto stamp=std::chrono::steady_clock::now().time_since_epoch().count();
   path=base/("amphy-editor-smoke-"+std::to_string(GetCurrentProcessId())+"-"+std::to_string(stamp)+"-"+std::to_string(i));
   if(fs::create_directory(path))return;
  }
  throw std::runtime_error("Unable to create fixture directory");
 }
 ~Temp(){std::error_code ec;fs::remove_all(path,ec);}
};
void live(const fs::path& dll){
 Temp temp;const auto map=temp.path/"map.amphycol",asset=temp.path/"asset.amphycol";
 write(map,true);write(asset,false);
 PhysicsBridge b;std::string error;
 check(!b.Open(dll,map,"wrong_map",error)&&!b.Ready(),"Wrong map accepted");
 checkStatus(b.Open(dll,map,"smoke_map",error),"Open failed",error);
 hit(b,1250,1150,600,0);
 check(b.PlayAvailable(),"W8 exports missing");
 PhysicsPlayState player{};
 const float spawn[]={1000,1000,500},down[]={0,0,-1000};
 // Same XY, two storeys. A narrow floor probe must not select the other level.
 const float low[]={1700,1700,30},high[]={1700,1700,350},gap[]={1700,1700,180},shortDown[]={0,0,-60};
 check(b.PlayStart(low,shortDown,player),"Lower storey spawn rejected");
 check(std::abs(player.z-player.radius-player.halfHeight-player.skin)<0.3f,"Lower storey wrong");
 check(b.PlayStart(high,shortDown,player),"Upper storey spawn rejected");
 check(std::abs(player.z-player.radius-player.halfHeight-player.skin-320)<0.3f,"Upper storey wrong");
 check(!b.PlayStart(gap,shortDown,player),"Spawn probe selected a different floor");
 check(b.PlayStart(spawn,down,player),"Play spawn rejected");
 check((player.flags&PlayGrounded)!=0&&std::abs(player.z-player.radius-player.halfHeight-player.skin)<0.3f,"Spawn center incorrect");
 const auto startX=player.x;
 for(int i=0;i<60;++i)check(b.PlayStep(200,0,1.0f/60.0f,player),"Play step failed");
 check(player.x>startX+190&&player.x<startX+210,"Play movement wrong");
 check(!b.PlayStep(10000,0,1.0f/60.0f,player),"Oversized velocity accepted");
 check(!b.PlayStep(1,0,0.5f,player),"Oversized elapsed time accepted");
 bool blocked=false;
 for(int i=0;i<120;++i){
  check(b.PlayStep(200,0,1.0f/60.0f,player),"Wall approach failed");
  blocked=blocked||(player.flags&PlayBlocked)!=0;
 }
 check(blocked&&player.x<1390&&player.x>1200,"Player did not stop at blocker");
 const float insideWall[]={1400,1000,500};
 check(!b.PlayStart(insideWall,down,player),"Overlapping spawn accepted");
 check(b.PlayStart(spawn,down,player),"Restart after rejected spawn failed");
 // Exercise the optional lab API and verify that it cannot affect map rays.
 const float lab[]={1250,1150,40,120,120,80,3};
 checkStatus(b.SetLab(lab,1,error),"Lab overlay failed",error);
 hit(b,1250,1150,600,0); // normal ray must still use authored map
 const float labSpawn[]={1250,1150,110};
 check(b.PlayStart(labSpawn,shortDown,player),"Lab spawn failed");
 check(std::abs(player.z-player.radius-player.halfHeight-player.skin-80)<0.3f,"Lab floor not active");
 for(int i=0;i<120;++i)check(b.PlayStep(0,0,1.0f/60.0f,player),"Lab idle failed");
 check(std::abs(player.z-player.radius-player.halfHeight-player.skin-80)<1.0f,"Lab floor drift");
 PhysicsGroundProbe probe{};
 check(b.GroundProbe(probe)&&(probe.flags&3u)==3u&&!(probe.flags&4u),"Lab ground probe unavailable");
 check(std::abs(probe.floorZ-80)<0.3f&&std::abs(probe.feetZ-probe.floorZ)<1.0f,"Lab diagnostic floor mismatch");
 check(probe.floorNormalZ>0.99f&&std::abs(probe.contactZ-80)<1.0f,"Lab support contact mismatch");
 const float invalidLab[]={1250,1150,40,-120,120,80,3};
 check(!b.SetLab(invalidLab,1,error),"Invalid lab geometry accepted");
 check(b.PlayStep(0,0,1.0f/60.0f,player),"Failed lab replacement damaged active world");
 checkStatus(b.SetLab(nullptr,0,error),"Lab clear failed",error);
 check(!b.PlayStart(labSpawn,shortDown,player),"Temporary floor survived lab clear");
 check(b.PlayStart(spawn,down,player),"Normal playtest restart failed");
 const float h=std::sqrt(0.5f),q[]={0,0,h,h},p[]={1000,1000,100};
 checkStatus(b.Add(asset,1,p,q,error),"First Add failed",error);
 check(!b.PlayStep(200,0,1.0f/60.0f,player),"Play state survived world replacement");
 hit(b,1250,1150,600,180); // mirrored/rotated triangle, blocker above ignored
 hit(b,750,1150,600,0); // wrong handedness would hit here
 hit(b,1250,1150,160,0); // lower storey still available
 const float p2[]={400,400,200};
 checkStatus(b.Add(asset,1,p2,q,error),"Second Add failed",error);
 hit(b,650,550,600,280);hit(b,1250,1150,600,180);
 check(!b.Add(asset,999,p,q,error),"Invalid cell accepted");
 const float bad[]={0,0,0,0};
 check(!b.Add(asset,1,p,bad,error),"Invalid quaternion accepted");
 hit(b,650,550,600,280);hit(b,1250,1150,600,180);
 b.Reset();
 check(!b.Ready(),"Bridge not reset");
 PhysicsRayHit result{};
 check(b.Ray(p,p,result)==-1,"Closed bridge query accepted");
 checkStatus(b.Open(dll,map,"smoke_map",error),"Reopen failed",error);
 hit(b,1250,1150,600,0); // live inserts must not modify source map
 std::cout<<"PASS: native editor DLL placement, basis, layers, rollback and reopen\n";
}
void compiled(const fs::path& dll,const fs::path& map,const fs::path& source){
 PhysicsBridge b;std::string error;
 checkStatus(b.Open(dll,map,"smoke_map",error,source),"Verified compiled scene open failed",error);
 hit(b,1250,1150,600,180);
 hit(b,1250,1150,160,0);
 hit(b,750,1150,600,0);
 hit(b,650,550,600,280);
 std::cout<<"PASS: compiled map instances agree with live placement fixture\n";
}
int wmain(int argc,wchar_t** argv){
 try{
  if(argc==3&&std::wstring(argv[1])==L"--write-asset"){write(fs::path(argv[2]),false);return 0;}
  if(argc==5&&std::wstring(argv[1])==L"--verify-map"){compiled(fs::absolute(argv[2]),fs::absolute(argv[3]),fs::absolute(argv[4]));return 0;}
  if(argc==2){live(fs::absolute(argv[1]));return 0;}
  std::cerr<<"usage: amphy-editor-physics-smoke dll | --write-asset file | --verify-map dll map.amphycol saved-map-dir\n";return 2;
 }catch(const std::exception& e){std::cerr<<"FAIL: "<<e.what()<<'\n';return 1;}
}
