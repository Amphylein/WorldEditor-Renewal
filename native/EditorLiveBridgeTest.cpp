// GPL-3.0. Exercise the actual optional ABI against a verified map package.
#include "../ClientSource/WorldEditor/DataCtrl/EditorPhysicsAbi.h"
#include "MapInputs.h"
#include "M2Physics/AmphyCol.h"
#include <windows.h>
#include <filesystem>
#include <fstream>
#include <chrono>
#include <iostream>
#include <stdexcept>
#include <cmath>
#include <span>
#include <string>
namespace fs=std::filesystem;
namespace A=M2Physics::AmphyCol;
using namespace AmphyEditor;
void check(bool v,const std::string& reason){if(!v)throw std::runtime_error(reason);}
void writeText(const fs::path& path,const std::string& data){
 fs::create_directories(path.parent_path());std::ofstream out(path,std::ios::binary);
 out.write(data.data(),static_cast<std::streamsize>(data.size()));out.close();check(bool(out),"write fixture");
}
std::string hash(const std::string& s){return A::HashHex(A::ComputeSha256(std::as_bytes(std::span(s.data(),s.size()))));}
struct Temp {
 fs::path root;
 Temp(){
  auto dir=fs::temp_directory_path();
  for(int i=0;i<32;++i){
   root=dir/("amphy-live-abi-"+std::to_string(GetCurrentProcessId())+"-"+
     std::to_string(std::chrono::steady_clock::now().time_since_epoch().count())+"-"+std::to_string(i));
   if(fs::create_directory(root))return;
  }
  throw std::runtime_error("temp directory");
 }
 ~Temp(){std::error_code ec;fs::remove_all(root,ec);}
};
struct Module {
 HMODULE value;
 explicit Module(const fs::path& path):value(LoadLibraryExW(path.c_str(),nullptr,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_SYSTEM32)){
  check(value!=nullptr,"load bridge DLL");
 }
 ~Module(){FreeLibrary(value);}
 template<class T>T get(const char* name){
  auto fn=reinterpret_cast<T>(GetProcAddress(value,name));check(fn!=nullptr,std::string("missing export ")+name);return fn;
 }
};
struct Handle {
 void* value=nullptr;BridgeCloseFn close=nullptr;
 ~Handle(){if(value&&close)close(value);}
};
int wmain(int argc,wchar_t** argv){
 try{
  check(argc==2,"pass bridge DLL path");
  Temp tmp;const auto source=tmp.root/"test_map",package=tmp.root/"package",client=package/"client"/"test_map";
  fs::create_directories(client);
  A::Shape ground;ground.id=1;ground.kind=A::ShapeKind::Box;ground.dimensionsCm={4000,4000,20};
  ground.localTransform.translationCm={2000,2000,-10};
  A::Shape platform;platform.id=1;platform.kind=A::ShapeKind::Box;platform.dimensionsCm={100,100,20};
  platform.localTransform.translationCm={0,0,90};
  A::Scene scene;scene.name="test_map";scene.cells={{1,"cell"}};
  scene.assets={{1,"terrain",{ground}},{2,"prop",{platform}}};
  scene.instances={{1,1,1,{}},{2,2,1,{{500,500,0},{}}},{3,2,1,{{1500,500,0},{}}}};
  std::string error;const auto map=client/"map.amphycol",asset=tmp.root/"prop.amphycol";
  check(A::WriteFile(map,scene,&error),"map fixture");
  A::FileInfo file;check(A::ReadFile(map,scene,&file,&error),"read map fixture");
  A::Scene prop;prop.name="prop";prop.assets={{1,"prop",{platform}}};prop.cells={{1,"cell"}};prop.instances={{1,1,1,{}}};
  check(A::WriteFile(asset,prop,&error),"asset fixture");
  const auto sceneHash=A::HashHex(file.sceneHash);
  std::string inputs="AMPHYINPUTS 1 test_map 1 1 "+sceneHash+"\n";
  for(const auto& name:InputNames(1,1)){
   const auto bytes="test fixture "+name+"\n";
   writeText(source/name,bytes);inputs+=hash(bytes)+" "+name+"\n";
  }
  writeText(package/"manifest.json","{}\n");writeText(client/"map.inputs",inputs);
  const auto index="AMPHYINSTANCES 1 "+sceneHash+" "+hash(inputs)+" 1 1 2\n2 123 2 1\n3 123 2 1\n";
  writeText(client/"map.instances",index);
  Module dll(fs::absolute(argv[1]));
  auto open=dll.get<BridgeOpenVerifiedFn>("AmphyEditorBridgeOpenVerified");
  auto close=dll.get<BridgeCloseFn>("AmphyEditorBridgeClose");
  auto live=dll.get<BridgeLiveReadyFn>("AmphyEditorBridgeLiveReady");
  auto edit=dll.get<BridgeLiveEditFn>("AmphyEditorBridgeLiveEdit");
  auto add=dll.get<BridgeAddTrackedFn>("AmphyEditorBridgeAddTracked");
  auto legacyAdd=dll.get<BridgeAddFn>("AmphyEditorBridgeAdd");
  auto ray=dll.get<BridgeRayFn>("AmphyEditorBridgeRay");
  char diagnostic[1024]{};
  Handle handle{open(map.c_str(),source.c_str(),diagnostic,sizeof(diagnostic)),close};
  check(handle.value!=nullptr,diagnostic);check(live(handle.value)==1,"index not active");
  auto hit=[&](float x,float y,float z){
   float p[]={x,y,900},d[]={0,0,-1000};PhysicsRayHit result{};
   check(ray(handle.value,p,d,&result)==1&&std::abs(result.z-z)<.25f,"unexpected ray height");
  };
  auto request=[](float x,float y,float oldZ,float newZ){
   PhysicsInstanceEdit r{};r.crc=123;r.cell=1;
   r.before[0]=r.after[0]=x;r.before[1]=r.after[1]=y;r.before[2]=oldZ;r.after[2]=newZ;
   r.before[6]=r.after[6]=1;return r;
  };
  auto apply=[&](const PhysicsInstanceEdit& r){return edit(handle.value,&r,1,diagnostic,sizeof(diagnostic))==1;};
  hit(500,500,100);hit(1500,500,100);
  auto r=request(500,500,0,250);check(apply(r),diagnostic);
  hit(500,500,350);hit(1500,500,100);
  check(!apply(r),"stale pose accepted");hit(500,500,350);
  r=request(500,500,250,0);r.remove=1;check(apply(r),diagnostic);
  hit(500,500,0);hit(1500,500,100);
  const float p[]={2500,500,200},q[]={0,0,0,1};
  check(add(handle.value,asset.c_str(),1,p,q,123,diagnostic,sizeof(diagnostic))==1,diagnostic);
  hit(2500,500,300);
  r=request(2500,500,200,300);check(apply(r),diagnostic);hit(2500,500,400);
  const float duplicate[]={1500,500,0};
  check(add(handle.value,asset.c_str(),1,duplicate,q,123,diagnostic,sizeof(diagnostic))==1,diagnostic);
  r=request(1500,500,0,300);check(!apply(r),"coincident objects matched ambiguously");hit(1500,500,100);
  check(legacyAdd(handle.value,asset.c_str(),1,p,q,diagnostic,sizeof(diagnostic))==1,diagnostic);
  check(live(handle.value)==0,"legacy untracked insertion left index enabled");
  close(handle.value);handle.value=nullptr;
  writeText(client/"map.instances","invalid\n");
  handle.value=open(map.c_str(),source.c_str(),diagnostic,sizeof(diagnostic));
  check(handle.value!=nullptr,"invalid optional index blocked normal playtest");
  check(live(handle.value)==0,"invalid index enabled");
  hit(500,500,100);
  std::cout<<"Verified live ABI, unique matching, tracked insertion, ambiguity rejection and old-package fallback passed\n";
  return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
