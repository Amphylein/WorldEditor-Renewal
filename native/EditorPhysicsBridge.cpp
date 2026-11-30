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
#include <unordered_map>
#include <limits>
#include <utility>
using namespace M2Physics;
namespace A=M2Physics::AmphyCol;
using namespace AmphyEditor;
namespace {
struct State {
 std::unique_ptr<RuntimePhysicsFacade> facade;
 A::Scene scene;
 std::unordered_map<std::string,std::uint32_t> addedAssets;
 std::thread::id owner=std::this_thread::get_id();
};
void message(char* out,std::uint32_t size,const char* text) noexcept {
 if(!out||!size)return;
 const auto n=(std::min)(std::size_t(size-1),std::strlen(text));
 std::memcpy(out,text,n);out[n]='\0';
}
bool finite(Vec3 p){return std::isfinite(p.x)&&std::isfinite(p.y)&&std::isfinite(p.z);}
A::Limits Limits(){
 A::Limits limits;limits.maxFileBytes=512ull*1024*1024;limits.maxVertices=4000000;limits.maxIndices=12000000;
 return limits;
}
std::unique_ptr<RuntimePhysicsFacade> activate(const A::Scene& scene,const A::FileInfo& file){
 auto facade=std::make_unique<RuntimePhysicsFacade>();
 MapPhysicsManifest manifest;manifest.mapIndex=9001;manifest.assetMajor=file.major;manifest.assetMinor=file.minor;manifest.sceneHash=file.sceneHash;
 for(const auto& cell:scene.cells)manifest.initialCellIds.push_back(cell.id);
 std::string error;
 if(!facade->ConfigureTestMap(9001,&error)||!facade->BeginActivation(manifest,file,scene,1,&error)||!facade->CommitInitialCells(1,&error)||!facade->GetReadyWorld())
  throw std::runtime_error(error.empty()?"Physics activation failed":error);
 return facade;
}
template<class Range> std::uint32_t nextId(const Range& range){
 std::uint32_t max=0;for(const auto& item:range)max=(std::max)(max,item.id);
 if(max==std::numeric_limits<std::uint32_t>::max())throw std::runtime_error("ID overflow");
 return max+1;
}
bool identity(const A::Transform& t){
 return t.translationCm.x==0&&t.translationCm.y==0&&t.translationCm.z==0
 &&t.rotation.x==0&&t.rotation.y==0&&t.rotation.z==0&&std::abs(t.rotation.w)==1;
}
void flipY(A::Shape& s){
 s.localTransform.translationCm.y=-s.localTransform.translationCm.y;
 s.localTransform.rotation.x=-s.localTransform.rotation.x;
 s.localTransform.rotation.z=-s.localTransform.rotation.z;
 for(auto& v:s.vertices)v.y=-v.y;
 for(std::size_t n=0;n<s.indices.size();n+=3)std::swap(s.indices[n+1],s.indices[n+2]);
}
}
extern "C" __declspec(dllexport) std::uint32_t AmphyEditorBridgeVersion() noexcept {
 return PhysicsBridgeVersion;
}
extern "C" __declspec(dllexport) void* AmphyEditorBridgeOpen(const wchar_t* path,const char* map,char* output,std::uint32_t outputSize) noexcept {
 try {
  if(!path||!*path||!map||!*map)throw std::runtime_error("Missing scene path or map");
  A::Scene scene;A::FileInfo file;std::string error;const auto limits=Limits();
  if(!A::ReadFile(std::filesystem::path(path),scene,&file,&error,limits))throw std::runtime_error(error);
  if(scene.name!=map)throw std::runtime_error("Scene map name does not match");
  auto state=std::make_unique<State>();
  state->facade=activate(scene,file);state->scene=std::move(scene);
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
  const auto* world=state->facade->GetReadyWorld();
  if(!world)return -1;
  const auto hit=world->RayCast(origin,direction,QueryMask::Ground);
  if(!hit.hit)return 0;
  if(!finite(hit.position)||!finite(hit.normal))return -1;
  *output={hit.position.x,hit.position.y,hit.position.z,hit.normal.x,hit.normal.y,hit.normal.z};return 1;
 }catch(...){return -1;}
}

extern "C" __declspec(dllexport) int AmphyEditorBridgeAdd(void* handle,const wchar_t* path,std::uint32_t cell,
 const float* p,const float* q,char* diagnostic,std::uint32_t diagnosticSize) noexcept {
 try{
  auto* state=static_cast<State*>(handle);
  if(!state||!path||!*path||!p||!q||state->owner!=std::this_thread::get_id())throw std::runtime_error("Invalid placement request");
  const Vec3 position{p[0],p[1],p[2]};
  if(!finite(position)||!std::any_of(state->scene.cells.begin(),state->scene.cells.end(),[&](const auto& c){return c.id==cell;}))
   throw std::runtime_error("Invalid placement or cell");
  A::Scene source;A::FileInfo info;std::string error;const auto limits=Limits();
  if(!A::ReadFile(std::filesystem::path(path),source,&info,&error,limits))throw std::runtime_error(error);
  if(source.assets.size()!=1||source.instances.size()!=1||source.instances[0].assetId!=source.assets[0].id||!identity(source.instances[0].transform))
   throw std::runtime_error("Expected a single reusable asset with identity instance");
  const std::string key=A::HashHex(info.sceneHash);
  auto candidate=state->scene;
  auto cache=state->addedAssets;
  std::uint32_t assetId;
  if(const auto found=cache.find(key);found!=cache.end())assetId=found->second;
  else{
   auto asset=std::move(source.assets[0]);asset.id=nextId(candidate.assets);asset.name="editor-added-"+std::to_string(asset.id);
   if(asset.shapes.empty())throw std::runtime_error("Empty collision asset");
   for(auto& shape:asset.shapes){
    if(shape.flags<1||shape.flags>3)throw std::runtime_error("Unsupported collision role");
    // This UI path is explicitly for sidecars in the same basis as the GR2 renderer.
    flipY(shape);
   }
   assetId=asset.id;candidate.assets.push_back(std::move(asset));cache.emplace(key,assetId);
  }
  A::Instance instance;instance.id=nextId(candidate.instances);instance.assetId=assetId;instance.cellId=cell;
  instance.transform={position,{q[0],q[1],q[2],q[3]}};
  candidate.instances.push_back(instance);
  // Prepare a complete replacement world before swapping. Old world remains
  // intact on any failure. Deliberately bounded by shared codec limits.
  std::vector<std::byte> bytes;
  if(!A::Write(candidate,bytes,&error,limits))throw std::runtime_error(error);
  A::Scene checked;A::FileInfo checkedFile;
  if(!A::Read(bytes,checked,&checkedFile,&error,limits))throw std::runtime_error(error);
  auto replacement=activate(checked,checkedFile);
  state->facade.swap(replacement);
  state->scene=std::move(checked);state->addedAssets=std::move(cache);
  message(diagnostic,diagnosticSize,"");return 1;
 }catch(const std::exception& e){message(diagnostic,diagnosticSize,e.what());return 0;}
 catch(...){message(diagnostic,diagnosticSize,"Unknown placement failure");return 0;}
}
