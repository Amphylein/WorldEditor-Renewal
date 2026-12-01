// GPL-3.0. Local DLL; all allocations/destruction remain in this module.
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsAbi.h"
#include "M2Physics/PhysicsFacade.h"
#include "M2Physics/GroundCharacterController.h"
#include "MapInputs.h"
#include "LiveInstanceIndex.h"
#include <sstream>
#include <iterator>
#include <span>
#include <set>
#include "EditorPlayProfile.h"
#include "EditorPlayNavigation.h"
#include <cstdlib>
#include <cstdio>
#include <fstream>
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
bool detailedStairsEnabled() noexcept {
 char value[8]{};size_t required=0;
 return getenv_s(&required,value,sizeof(value),"AMPHY_EDITOR_DETAILED_STAIRS")==0 &&
        required==2 && value[0]=='1';
}
bool adaptiveStairsEnabled() noexcept {
#ifdef AMPHY_EDITOR_ADAPTIVE_STAIRS
 char value[8]{};size_t required=0;
 return getenv_s(&required,value,sizeof(value),"AMPHY_EDITOR_ADAPTIVE_STAIRS")==0 &&
        required==2 && value[0]=='1';
#else
 return false;
#endif
}
struct State {
 CharacterProfile playProfile=EditorPlayProfile(detailedStairsEnabled(),adaptiveStairsEnabled());
 std::unique_ptr<RuntimePhysicsFacade> facade;
 std::unique_ptr<RuntimePhysicsFacade> labFacade;
 A::Scene scene;
 LiveInstanceIndex liveIndex;
 std::unordered_map<std::string,std::uint32_t> addedAssets;
 std::thread::id owner=std::this_thread::get_id();
 CharacterState player{};
 std::uint32_t navigationMode=PlayWalk;
 bool playing=false;
 std::uint32_t nextPlacedId=0;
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
  state->nextPlacedId=nextId(scene.instances);
  state->facade=activate(scene,file);state->scene=std::move(scene);
  message(output,outputSize,"");return state.release();
 }catch(const std::exception& e){message(output,outputSize,e.what());return nullptr;}
 catch(...){message(output,outputSize,"Unknown native error");return nullptr;}
}
// Strict UI path. The unverified Open above is retained for isolated generated
// fixtures. Never use it to load an authored map in the viewport.
extern "C" __declspec(dllexport) void* AmphyEditorBridgeOpenVerified(const wchar_t* path,const wchar_t* sourcePath,char* output,std::uint32_t outputSize) noexcept {
 try {
  if(!path||!*path||!sourcePath||!*sourcePath)throw std::runtime_error("Missing scene or saved-map path");
  namespace fs=std::filesystem;
  const fs::path scenePath(path),source=fs::canonical(fs::path(sourcePath));
  const auto client=scenePath.parent_path(),clientRoot=client.parent_path(),package=clientRoot.parent_path();
  if(scenePath.filename()!="map.amphycol"||clientRoot.filename()!="client"
   ||!fs::is_regular_file(package/"manifest.json")||fs::exists(package/"INCOMPLETE"))
   throw std::runtime_error("Select a completed compiler client map package");
  const auto index=client/"map.inputs";
  if(!fs::is_regular_file(index)||fs::file_size(index)>128*1024)
   throw std::runtime_error("Missing map.inputs; recompile with current editor");
  std::ifstream indexStream(index,std::ios::binary);
  const std::string inputBytes((std::istreambuf_iterator<char>(indexStream)),{});
  if(indexStream.bad()||inputBytes.size()>128*1024)throw std::runtime_error("Invalid map.inputs read");
  std::istringstream input(inputBytes);MapInputs entries;
  if(!ReadMapInputs(input,entries)||source.filename()!=fs::path(entries.map)||client.filename()!=fs::path(entries.map))
   throw std::runtime_error("Invalid map fingerprint or wrong map");
  A::Scene scene;A::FileInfo file;std::string error;const auto limits=Limits();
  if(!A::ReadFile(scenePath,scene,&file,&error,limits))throw std::runtime_error(error);
  if(scene.name!=entries.map||A::HashHex(file.sceneHash)!=entries.sceneHash)
   throw std::runtime_error("Scene hash does not match map.inputs");
  if(scene.cells.size()!=std::size_t(entries.width)*entries.height)
   throw std::runtime_error("Map cell count does not match map.inputs");
  for(const auto& entry:entries.files){
   const auto relative=fs::path(entry.name),full=source/relative;
   // Paths are a fixed list, not supplied by an arbitrary manifest author.
   // Reject reparse/symlink indirection via canonical path comparison.
   if(fs::canonical(full)!=full||!fs::is_regular_file(full))
    throw std::runtime_error("Invalid saved map input: "+entry.name);
   const auto size=fs::file_size(full);
   if(size>16ull*1024*1024)throw std::runtime_error("Oversized saved map input: "+entry.name);
   std::vector<std::byte> bytes(static_cast<std::size_t>(size));
   std::ifstream stream(full,std::ios::binary);
   if(!stream||!stream.read(reinterpret_cast<char*>(bytes.data()),static_cast<std::streamsize>(bytes.size()))||stream.peek()!=EOF||stream.bad())
    throw std::runtime_error("Unable to read saved map input: "+entry.name);
   if(A::HashHex(A::ComputeSha256(bytes))!=entry.hash)
    throw std::runtime_error("Map changed since compilation: "+entry.name);
  }
  auto state=std::make_unique<State>();
  // Old packages keep working, but optional live editing stays disabled.
  // Validate the correspondence against the actual loaded scene before use.
  try {
   const auto liveFile=client/"map.instances";
   if(fs::is_regular_file(liveFile)&&fs::file_size(liveFile)<=8ull*1024*1024){
    const auto inputHash=A::HashHex(A::ComputeSha256(std::as_bytes(std::span(inputBytes.data(),inputBytes.size()))));
    std::ifstream live(liveFile,std::ios::binary);
    LiveInstanceIndex candidate;
    if(ReadLiveInstanceIndex(live,entries,inputHash,candidate)&&
       candidate.rows.size()+scene.cells.size()==scene.instances.size()){
     bool valid=true;
     std::map<std::uint32_t,const A::Instance*> instances;
     for(const auto& item:scene.instances)instances.emplace(item.id,&item);
     for(const auto& row:candidate.rows){
      const auto found=instances.find(row.id);
      if(found==instances.end()||found->second->assetId!=row.asset||found->second->cellId!=row.cell){
       valid=false;break;
      }
     }
     if(valid)state->liveIndex=std::move(candidate);
    }
   }
  }catch(...){state->liveIndex={};} // failure never disables normal playtest
  state->nextPlacedId=nextId(scene.instances);
  state->facade=activate(scene,file);state->scene=std::move(scene);
  message(output,outputSize,"");return state.release();
 }catch(const std::exception& e){message(output,outputSize,e.what());return nullptr;}
 catch(...){message(output,outputSize,"Unknown snapshot verification error");return nullptr;}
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


namespace {
void playOutput(const CharacterState& s,const CharacterProfile& p,std::uint32_t flags,PhysicsPlayState& out) {
 out={s.positionCm.x,s.positionCm.y,s.positionCm.z,s.groundNormal.x,s.groundNormal.y,s.groundNormal.z,
      p.radiusCm,p.cylinderHalfHeightCm,p.skinWidthCm,flags|(s.grounded?PlayGrounded:0u)};
}
}
extern "C" __declspec(dllexport) int AmphyEditorBridgePlayStart(void* handle,const float* start,const float* delta,PhysicsPlayState* out) noexcept {
 try {
  auto* s=static_cast<State*>(handle);
  if(!s||!start||!delta||!out||s->owner!=std::this_thread::get_id())return 0;
  s->playing=false;
  const auto* world=(s->labFacade?s->labFacade:s->facade)->GetReadyWorld();
  const Vec3 origin{start[0],start[1],start[2]},direction{delta[0],delta[1],delta[2]};
  if(!world||!finite(origin)||!finite(direction)||std::hypot(direction.x,direction.y,direction.z)>100000.0f)return 0;
  const auto& profile=s->playProfile;
  const auto hit=world->RayCast(origin,direction,QueryMask::Ground);
  if(!hit.hit||!finite(hit.position)||!finite(hit.normal)||
     hit.normal.z<std::cos(profile.maxSlopeDegrees*3.14159265358979323846f/180.0f))return 0;
  const Vec3 center{hit.position.x,hit.position.y,hit.position.z+profile.cylinderHalfHeightCm+profile.radiusCm+profile.skinWidthCm};
  if(world->CapsuleOverlaps(center,profile.cylinderHalfHeightCm,profile.radiusCm,QueryMask::Blocker|QueryMask::Kinematic))return 0;
  s->player={center,true,hit.normal};s->navigationMode=PlayWalk;s->playing=true;
  std::fprintf(stderr,"[INFO] Playtest profile: step up %.1f cm, step down %.1f cm, radius %.1f cm, detailed descent %s\n",
               profile.maxStepUpCm,profile.maxStepDownCm,profile.radiusCm,profile.detailedStairDescent?"on":"off");
  std::fprintf(stderr,"[INFO] Adaptive stair assistance: %s\n",adaptiveStairsEnabled()?"on":"off");
  playOutput(s->player,profile,0,*out);return 1;
 }catch(...){return 0;}
}
extern "C" __declspec(dllexport) int AmphyEditorBridgePlayStep(void* handle,float vx,float vy,float dt,PhysicsPlayState* out) noexcept {
 try {
  auto* s=static_cast<State*>(handle);
  if(!s||!out||!s->playing||s->owner!=std::this_thread::get_id()||
     !std::isfinite(vx)||!std::isfinite(vy)||!std::isfinite(dt)||
     dt<=0||dt>0.1f||std::hypot(vx,vy)>1000.0f||s->navigationMode!=PlayWalk)return 0;
  const auto* world=(s->labFacade?s->labFacade:s->facade)->GetReadyWorld();if(!world)return 0;
  const auto& profile=s->playProfile;
  GroundCharacterController controller(*world,profile);
  const auto result=controller.SimulateVelocity(s->player,{vx,vy,0},dt);
  if(!finite(result.state.positionCm)||!finite(result.state.groundNormal)){s->playing=false;return 0;}
  s->player=result.state;
  std::uint32_t flags=0;
  if(result.blocked)flags|=PlayBlocked;
  if(result.wallSlide)flags|=PlaySlide;
  if(result.steppedUp)flags|=PlayStepUp;
  if(result.dropRejected)flags|=PlayDropRejected;
  if(result.ceilingContact)flags|=PlayCeiling;
  playOutput(s->player,profile,flags,*out);return 1;
 }catch(...){return 0;}
}

extern "C" __declspec(dllexport) int AmphyEditorBridgePlaySetMode(void* handle,std::uint32_t mode,PhysicsPlayState* out) noexcept {
 try{
  auto* s=static_cast<State*>(handle);
  if(!s||!out||!s->playing||s->owner!=std::this_thread::get_id())return 0;
  auto* facade=s->labFacade?s->labFacade.get():s->facade.get();
  const auto* world=facade?facade->GetReadyWorld():nullptr;
  if(!world||!Navigation::ChangeMode(*world,s->playProfile,s->player,s->navigationMode,mode))return 0;
  playOutput(s->player,s->playProfile,0,*out);return 1;
 }catch(...){return 0;}
}
extern "C" __declspec(dllexport) int AmphyEditorBridgePlayStepEx(void* handle,float vx,float vy,float vz,float dt,PhysicsPlayState* out) noexcept {
 try{
  auto* s=static_cast<State*>(handle);
  if(!s||!out||!s->playing||s->owner!=std::this_thread::get_id())return 0;
  auto* facade=s->labFacade?s->labFacade.get():s->facade.get();
  const auto* world=facade?facade->GetReadyWorld():nullptr;
  std::uint32_t flags=0;
  if(!world||!Navigation::Step(*world,s->playProfile,s->player,s->navigationMode,{vx,vy,vz},dt,flags))return 0;
  playOutput(s->player,s->playProfile,flags,*out);return 1;
 }catch(...){return 0;}
}
extern "C" __declspec(dllexport) int AmphyEditorBridgeWorldReady(void* handle) noexcept {
 auto* s=static_cast<State*>(handle);
 return s&&s->owner==std::this_thread::get_id()&&s->facade&&s->facade->GetReadyWorld()?1:0;
}
extern "C" __declspec(dllexport) int AmphyEditorBridgeLiveReady(void* handle) noexcept {
 auto* s=static_cast<State*>(handle);
#ifdef AMPHY_EDITOR_LIVE_INSTANCES
 return s&&s->owner==std::this_thread::get_id()&&s->liveIndex.width&&
        !s->labFacade&&s->facade&&s->facade->GetReadyWorld()?1:0;
#else
 (void)s;return 0;
#endif
}
extern "C" __declspec(dllexport) int AmphyEditorBridgeLiveEdit(void* handle,const PhysicsInstanceEdit* requests,
 std::uint32_t count,char* diagnostic,std::uint32_t diagnosticSize) noexcept {
#ifndef AMPHY_EDITOR_LIVE_INSTANCES
 (void)handle;(void)requests;(void)count;
 message(diagnostic,diagnosticSize,"Live instance backend not built");return 0;
#else
 try{
  auto* s=static_cast<State*>(handle);
  if(!AmphyEditorBridgeLiveReady(handle)||!requests||!count||count>4096)
   throw std::runtime_error("Live edit needs a verified indexed scene and no collision lab");
  auto& idx=s->liveIndex;
  std::map<std::uint32_t,const A::Instance*> instances;
  for(const auto& item:s->scene.instances)instances.emplace(item.id,&item);
  std::vector<EditorStaticInstanceEdit> edits;edits.reserve(count);
  std::set<std::uint32_t> used;
  // Resolve every request against the OLD scene before any mutation.
  for(std::uint32_t i=0;i<count;++i){
   const auto& r=requests[i];
   if(r.remove>1||!r.crc||!r.cell||
      LiveCell(r.before[0],r.before[1],idx.width,idx.height)!=r.cell||
      (!r.remove&&LiveCell(r.after[0],r.after[1],idx.width,idx.height)!=r.cell))
    throw std::runtime_error("Invalid live edit or cross-cell move");
   std::uint32_t id=0;
   for(const auto& row:idx.rows){
    if(row.crc!=r.crc||row.cell!=r.cell)continue;
    const auto it=instances.find(row.id);
    if(it==instances.end())continue;
    const auto& t=it->second->transform;
    const float pose[]={t.translationCm.x,t.translationCm.y,t.translationCm.z,
                        t.rotation.x,t.rotation.y,t.rotation.z,t.rotation.w};
    if(SameLivePose(pose,r.before)){
     if(id)throw std::runtime_error("Ambiguous coincident instances; recompile or edit separately");
     id=row.id;
    }
   }
   if(!id||!used.insert(id).second)throw std::runtime_error("No unique matching indexed instance");
   EditorStaticInstanceEdit edit;edit.id=id;edit.remove=r.remove!=0;
   if(!edit.remove){
    if(!SameLivePose(r.after,r.after))throw std::runtime_error("Invalid target pose");
    edit.transform={{r.after[0],r.after[1],r.after[2]},{r.after[3],r.after[4],r.after[5],r.after[6]}};
   }
   edits.push_back(edit);
  }
  auto next=s->scene.instances;
  auto rows=idx.rows;
  for(const auto& edit:edits){
   const auto it=std::find_if(next.begin(),next.end(),[&](const auto& value){return value.id==edit.id;});
   if(edit.remove){
    next.erase(it);
    rows.erase(std::remove_if(rows.begin(),rows.end(),[&](const auto& row){return row.id==edit.id;}),rows.end());
   }else it->transform=edit.transform;
  }
  std::string error;
  if(!s->facade->EditStaticInstances(edits,1,&error))throw std::runtime_error(error);
  s->scene.instances.swap(next);idx.rows.swap(rows);
  s->playing=false;
  message(diagnostic,diagnosticSize,"");return 1;
 }catch(const std::exception& e){message(diagnostic,diagnosticSize,e.what());return 0;}
 catch(...){message(diagnostic,diagnosticSize,"Unknown live edit error");return 0;}
#endif
}

namespace {
int addPlacedInstance(void* handle,const wchar_t* path,std::uint32_t cell,
 const float* p,const float* q,std::uint32_t crc,char* diagnostic,std::uint32_t diagnosticSize) noexcept {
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
  if(state->labFacade)throw std::runtime_error("Stop collision lab before editing map");
#ifndef AMPHY_EDITOR_LIVE_INSTANCES
  auto candidate=state->scene;
#endif
  auto cache=state->addedAssets;
  A::Asset pendingAsset;
  bool newAsset=false;
  std::uint32_t assetId;
  if(const auto found=cache.find(key);found!=cache.end())assetId=found->second;
  else{
   auto asset=std::move(source.assets[0]);asset.id=nextId(state->scene.assets);asset.name="editor-added-"+std::to_string(asset.id);
   if(asset.shapes.empty())throw std::runtime_error("Empty collision asset");
   for(auto& shape:asset.shapes){
    if(shape.flags<1||shape.flags>3)throw std::runtime_error("Unsupported collision role");
    // This UI path is explicitly for sidecars in the same basis as the GR2 renderer.
    flipY(shape);
   }
   assetId=asset.id;pendingAsset=std::move(asset);newAsset=true;cache.emplace(key,assetId);
  }
  A::Instance instance;
  instance.id=state->nextPlacedId?state->nextPlacedId:nextId(state->scene.instances);
  if(instance.id==std::numeric_limits<std::uint32_t>::max())throw std::runtime_error("Instance ID exhausted");
  instance.assetId=assetId;instance.cellId=cell;
  instance.transform={position,{q[0],q[1],q[2],q[3]}};
  // Preserve the session index for known CRCs. An old caller which does
  // not supply a CRC must disable matching, otherwise a newly placed
  // coincident object could be mistaken for an older indexed object.
  auto nextIndex=state->liveIndex;
  if(nextIndex.width){
   if(!crc||LiveCell(p[0],p[1],nextIndex.width,nextIndex.height)!=cell)nextIndex={};
   else nextIndex.rows.push_back({instance.id,crc,instance.assetId,cell});
  }
#ifdef AMPHY_EDITOR_LIVE_INSTANCES
  // Only metadata and the new asset are staged; no copies of the old
  // collision meshes and no full world activation.
  state->scene.instances.reserve(state->scene.instances.size()+1);
  if(newAsset)state->scene.assets.reserve(state->scene.assets.size()+1);
  if(!state->facade->AddEditorStaticInstance(instance,newAsset?&pendingAsset:nullptr,1,&error))
   throw std::runtime_error(error);
  if(newAsset)state->scene.assets.push_back(std::move(pendingAsset));
  state->scene.instances.push_back(instance);
#else
  if(newAsset)candidate.assets.push_back(std::move(pendingAsset));
  candidate.instances.push_back(instance);
  // Compatibility build: keep the original complete replacement path.
  std::vector<std::byte> bytes;
  if(!A::Write(candidate,bytes,&error,limits))throw std::runtime_error(error);
  A::Scene checked;A::FileInfo checkedFile;
  if(!A::Read(bytes,checked,&checkedFile,&error,limits))throw std::runtime_error(error);
  auto replacement=activate(checked,checkedFile);
  state->facade.swap(replacement);
  state->scene=std::move(checked);
#endif
  state->playing=false;state->nextPlacedId=instance.id+1;
  state->addedAssets.swap(cache);
  state->liveIndex=std::move(nextIndex);
  message(diagnostic,diagnosticSize,"");return 1;
 }catch(const std::exception& e){message(diagnostic,diagnosticSize,e.what());return 0;}
 catch(...){message(diagnostic,diagnosticSize,"Unknown placement failure");return 0;}
}
}
extern "C" __declspec(dllexport) int AmphyEditorBridgeAdd(void* handle,const wchar_t* path,std::uint32_t cell,
 const float* p,const float* q,char* diagnostic,std::uint32_t diagnosticSize) noexcept {
 return addPlacedInstance(handle,path,cell,p,q,0,diagnostic,diagnosticSize);
}
extern "C" __declspec(dllexport) int AmphyEditorBridgeAddTracked(void* handle,const wchar_t* path,std::uint32_t cell,
 const float* p,const float* q,std::uint32_t crc,char* diagnostic,std::uint32_t diagnosticSize) noexcept {
 return addPlacedInstance(handle,path,cell,p,q,crc,diagnostic,diagnosticSize);
}

// Temporary collision test overlay. Only play queries use the replacement.
// Normal placement/ray queries and the verified authored snapshot stay intact.
extern "C" __declspec(dllexport) int AmphyEditorBridgeSetLab(void* handle,const float* boxes,
 std::uint32_t count,char* diagnostic,std::uint32_t diagnosticSize) noexcept {
 try{
  auto* state=static_cast<State*>(handle);
  if(!state||state->owner!=std::this_thread::get_id())throw std::runtime_error("Invalid lab request");
  if(count==0){state->playing=false;state->labFacade.reset();return 1;}
  if(!boxes||count>128||state->scene.cells.empty())throw std::runtime_error("Lab requires 1..128 boxes and a current map");
  auto candidate=state->scene;
  A::Asset asset;asset.id=nextId(candidate.assets);asset.name="temporary-editor-lab";
  for(std::uint32_t i=0;i<count;++i){
   const float* b=boxes+7*i;
   for(int k=0;k<7;++k)if(!std::isfinite(b[k]))throw std::runtime_error("Non-finite lab box");
   if(std::abs(b[0])>1e6f||std::abs(b[1])>1e6f||std::abs(b[2])>1e6f||
      b[3]<2||b[4]<2||b[5]<2||b[3]>20000||b[4]>20000||b[5]>20000||
      (b[6]!=1&&b[6]!=2&&b[6]!=3))throw std::runtime_error("Invalid lab box dimensions, position or role");
   A::Shape shape;shape.id=i+1;shape.kind=A::ShapeKind::Box;
   shape.flags=static_cast<std::uint32_t>(b[6]);
   shape.dimensionsCm={b[3],b[4],b[5]};
   shape.localTransform.translationCm={b[0],b[1],b[2]};
   asset.shapes.push_back(std::move(shape));
  }
  const auto id=asset.id;candidate.assets.push_back(std::move(asset));
  A::Instance instance;instance.id=nextId(candidate.instances);instance.assetId=id;
  instance.cellId=candidate.cells.front().id;candidate.instances.push_back(instance);
  std::vector<std::byte> bytes;std::string error;const auto limits=Limits();
  if(!A::Write(candidate,bytes,&error,limits))throw std::runtime_error(error);
  A::Scene checked;A::FileInfo file;
  if(!A::Read(bytes,checked,&file,&error,limits))throw std::runtime_error(error);
  auto replacement=activate(checked,file);
  state->playing=false;state->labFacade=std::move(replacement);
  message(diagnostic,diagnosticSize,"");return 1;
 }catch(const std::exception& e){message(diagnostic,diagnosticSize,e.what());return 0;}
 catch(...){message(diagnostic,diagnosticSize,"Unknown lab error");return 0;}
}

// Read-only independent probe from the actual active play world, not the
// authored scene's editor picking ray. No controller state is changed.
extern "C" __declspec(dllexport) int AmphyEditorBridgeGroundProbe(void* handle,PhysicsGroundProbe* out) noexcept {
 try{
  auto* s=static_cast<State*>(handle);
  if(!s||!out||!s->playing||s->owner!=std::this_thread::get_id())return 0;
  const auto* world=(s->labFacade?s->labFacade:s->facade)->GetReadyWorld();
  if(!world)return 0;
  const auto& p=s->playProfile;
  const auto center=s->player.positionCm;
  const float slope=std::cos(p.maxSlopeDegrees*3.14159265358979323846f/180.0f);
  PhysicsGroundProbe result{};
  result.feetZ=center.z-p.cylinderHalfHeightCm-p.radiusCm-p.skinWidthCm;
  const Vec3 origin{center.x,center.y,center.z-p.cylinderHalfHeightCm};
  const auto floor=world->RayCast(origin,{0,0,-400},QueryMask::Ground);
  if(floor.hit){
   result.floorZ=floor.position.z;result.floorNormalZ=floor.normal.z;result.floorBody=floor.body.value;
   result.flags|=1u;
   if(floor.fraction<=1e-5f)result.flags|=4u;
  }
  const Vec3 raised{center.x,center.y,center.z+p.maxStepUpCm};
  const auto sweep=world->ShapeCastCapsule(raised,p.cylinderHalfHeightCm,p.radiusCm,
      {0,0,-(p.maxStepUpCm+p.maxStepDownCm+p.groundSnapCm)},QueryMask::Ground,slope);
  if(sweep.hit){
   result.contactZ=sweep.position.z;result.contactNormalZ=sweep.normal.z;
   result.contactBody=sweep.body.value;result.fraction=sweep.fraction;result.flags|=2u;
  }
  *out=result;return 1;
 }catch(...){return 0;}
}
