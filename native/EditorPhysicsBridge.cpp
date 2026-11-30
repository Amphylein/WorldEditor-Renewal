// GPL-3.0. Local DLL; all allocations/destruction remain in this module.
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsAbi.h"
#include "M2Physics/PhysicsFacade.h"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <filesystem>
#include <memory>
#include <stdexcept>
#include <thread>
using namespace M2Physics;
namespace A=M2Physics::AmphyCol;
using namespace AmphyEditor;
namespace {
struct State {
 RuntimePhysicsFacade facade;
 std::thread::id owner=std::this_thread::get_id();
};
void message(char* out,std::uint32_t size,const char* text) noexcept {
 if(!out||!size)return;
 const auto n=(std::min)(std::size_t(size-1),std::strlen(text));
 std::memcpy(out,text,n);out[n]='\0';
}
bool finite(Vec3 p){return std::isfinite(p.x)&&std::isfinite(p.y)&&std::isfinite(p.z);}
}
extern "C" __declspec(dllexport) std::uint32_t AmphyEditorBridgeVersion() noexcept {
 return PhysicsBridgeVersion;
}
extern "C" __declspec(dllexport) void* AmphyEditorBridgeOpen(const wchar_t* path,const char* map,char* output,std::uint32_t outputSize) noexcept {
 try {
  if(!path||!*path||!map||!*map)throw std::runtime_error("Missing scene path or map");
  A::Scene scene;A::FileInfo file;std::string error;A::Limits limits;
  limits.maxFileBytes=512ull*1024*1024;limits.maxVertices=4000000;limits.maxIndices=12000000;
  if(!A::ReadFile(std::filesystem::path(path),scene,&file,&error,limits))throw std::runtime_error(error);
  if(scene.name!=map)throw std::runtime_error("Scene map name does not match");
  auto state=std::make_unique<State>();
  MapPhysicsManifest manifest;manifest.mapIndex=9001;manifest.assetMajor=file.major;manifest.assetMinor=file.minor;manifest.sceneHash=file.sceneHash;
  for(const auto& cell:scene.cells)manifest.initialCellIds.push_back(cell.id);
  if(!state->facade.ConfigureTestMap(9001,&error)||!state->facade.BeginActivation(manifest,file,scene,1,&error)||!state->facade.CommitInitialCells(1,&error)||!state->facade.GetReadyWorld())
   throw std::runtime_error(error.empty()?"Physics activation failed":error);
  message(output,outputSize,"");return state.release();
 }catch(const std::exception& e){message(output,outputSize,e.what());return nullptr;}
 catch(...){message(output,outputSize,"Unknown native error");return nullptr;}
}
extern "C" __declspec(dllexport) void AmphyEditorBridgeClose(void* handle) noexcept {
 // Contract: same owner thread; editor calls only from main thread.
 delete static_cast<State*>(handle);
}
extern "C" __declspec(dllexport) int AmphyEditorBridgeRay(void* handle,const float* start,const float* delta,PhysicsRayHit* output) noexcept {
 try{
  auto* state=static_cast<State*>(handle);
  if(!state||!start||!delta||!output||state->owner!=std::this_thread::get_id())return -1;
  const Vec3 origin{start[0],start[1],start[2]},direction{delta[0],delta[1],delta[2]};
  if(!finite(origin)||!finite(direction)||std::hypot(direction.x,direction.y,direction.z)>100000.0f)return -1;
  const auto* world=state->facade.GetReadyWorld();
  if(!world)return -1;
  const auto hit=world->RayCast(origin,direction,QueryMask::Ground);
  if(!hit.hit)return 0;
  if(!finite(hit.position)||!finite(hit.normal))return -1;
  *output={hit.position.x,hit.position.y,hit.position.z,hit.normal.x,hit.normal.y,hit.normal.z};return 1;
 }catch(...){return -1;}
}
