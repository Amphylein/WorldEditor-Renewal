// GPL-3.0. Real Jolt regression: unchanged bodies retain handles, rejected
// multi-instance operations never change the active geometry.
#include "M2Physics/PhysicsFacade.h"
#include <cmath>
#include <iostream>
#include <limits>
#include <stdexcept>
using namespace M2Physics;
namespace A=M2Physics::AmphyCol;
void check(bool v,const char* why){if(!v)throw std::runtime_error(why);}
A::Scene fixture(){
 A::Scene s;s.name="live_instance_test";s.cells.push_back({1,"cell"});
 A::Shape floor;floor.id=1;floor.kind=A::ShapeKind::Box;floor.dimensionsCm={4000,4000,20};
 floor.localTransform.translationCm={2000,2000,-10};
 A::Asset terrain;terrain.id=1;terrain.name="terrain";terrain.shapes.push_back(floor);
 A::Shape upper;upper.id=1;upper.kind=A::ShapeKind::Box;upper.dimensionsCm={200,100,20};
 upper.localTransform.translationCm={150,0,90};
 A::Asset prop;prop.id=2;prop.name="same_asset";prop.shapes.push_back(upper);
 s.assets={terrain,prop};
 s.instances.push_back({1,1,1,{}});
 s.instances.push_back({2,2,1,{{500,500,0},{}}});
 s.instances.push_back({3,2,1,{{1500,500,0},{}}});
 return s;
}
int main(){
 try{
  std::string error;auto scene=fixture();std::vector<std::byte> bytes;A::FileInfo file;
  check(A::Write(scene,bytes,&error),"fixture write");
  check(A::Read(bytes,scene,&file,&error),"fixture read");
  MapPhysicsManifest m;m.mapIndex=9001;m.assetMajor=file.major;m.assetMinor=file.minor;
  m.sceneHash=file.sceneHash;m.initialCellIds={1};
  RuntimePhysicsFacade facade;
  check(facade.ConfigureTestMap(9001,&error),"configure");
  check(facade.BeginActivation(m,file,scene,1,&error),"activation");
  check(facade.CommitInitialCells(1,&error),"cells");
  auto hit=[&](float x,float y,float z){
   const auto result=facade.GetReadyWorld()->RayCast({x,y,1000},{0,0,-2000},QueryMask::Ground);
   check(result.hit&&std::abs(result.position.z-z)<.25f,"unexpected ray height");
   return result.body.value;
  };
  auto* world=facade.GetReadyWorld();const auto floor=hit(100,100,0);
  const auto a=hit(650,500,100),b=hit(1650,500,100);
  check(a!=b&&a!=floor&&b!=floor,"initial identity");
  EditorStaticInstanceEdit move;move.id=2;move.transform={{500,500,200},{}};
  EditorStaticInstanceEdit bad=move;bad.id=999;
  check(!facade.EditStaticInstances({move,bad},1,&error),"unknown id accepted");
  check(!facade.EditStaticInstances({move,move},1,&error),"duplicate accepted");
  check(!facade.EditStaticInstances({move},2,&error),"stale generation accepted");
  bad=move;bad.transform.rotation={0,0,0,0};
  check(!facade.EditStaticInstances({bad},1,&error),"invalid rotation accepted");
  check(hit(650,500,100)==a&&hit(1650,500,100)==b,"failed edits mutated bodies");
  check(facade.EditStaticInstances({move},1,&error),"move failed");
  check(facade.GetReadyWorld()==world,"world rebuilt");
  hit(650,500,300);
  check(hit(1650,500,100)==b&&hit(100,100,0)==floor,"unrelated handles replaced");
  move.transform.rotation={0,0,.70710678118f,.70710678118f};
  check(facade.EditStaticInstances({move},1,&error),"rotation failed");
  hit(650,500,0);hit(500,650,300);
  check(hit(1650,500,100)==b,"rotation modified duplicate");
  EditorStaticInstanceEdit remove;remove.id=2;remove.remove=true;
  check(facade.EditStaticInstances({remove},1,&error),"remove failed");
  check(hit(500,650,0)==floor&&hit(1650,500,100)==b,"remove affected wrong body");
  check(!facade.EditStaticInstances({remove},1,&error),"deleted id reused");
  check(facade.GetLoadedBodyCount()==2,"body leak");
  A::Instance added{4,2,1,{{2000,500,50},{}}};
  check(facade.AddEditorStaticInstance(added,nullptr,1,&error),"cached asset insertion");
  hit(2150,500,150);
  check(hit(1650,500,100)==b&&hit(100,100,0)==floor,"insertion replaced unrelated bodies");
  check(!facade.AddEditorStaticInstance(added,nullptr,1,&error),"duplicate insertion accepted");
  auto extra=scene.assets[1];extra.id=3;extra.name="new_asset";
  A::Instance newInstance{5,3,1,{{2500,500,200},{}}};
  auto invalid=extra;invalid.shapes[0].dimensionsCm={-1,100,20};
  check(!facade.AddEditorStaticInstance(newInstance,&invalid,1,&error),"invalid asset accepted");
  check(hit(2650,500,0)==floor,"failed insert changed scene");
  check(facade.AddEditorStaticInstance(newInstance,&extra,1,&error),"new asset insertion");
  hit(2650,500,300);
  check(hit(1650,500,100)==b&&facade.GetReadyWorld()==world,"new asset rebuilt world");
  check(facade.GetLoadedBodyCount()==4,"insertion body count");
  check(facade.UnloadCell(1,1),"unload");
  check(facade.LoadCell(1,1,&error),"reload");
  hit(500,650,0);hit(1650,500,100);
  hit(2150,500,150);hit(2650,500,300);
  check(facade.GetLoadedBodyCount()==4,"deleted body resurrected or inserted body lost");
  std::cout<<"Live insertion, replacement, rotation, deletion, rejection, unchanged body IDs and reload passed\n";
  return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
