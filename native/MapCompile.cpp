// GPL-3.0. Local map compilation against the owner's shared physics and LZO.
// The input directory is a private compiler staging area, not a game map.
#include "M2Physics/AmphyCol.h"
#include "M2Physics/InstanceScaling.h"
#include "M2Physics/PhysicsFacade.h"
#include "M2Physics/TerrainCollision.h"
#include "minilzo.h"
#include <algorithm>
#include <array>
#include <bit>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <locale>
#include <stdexcept>
#include <string>
#include <vector>

namespace fs = std::filesystem;
using namespace M2Physics;
namespace A = M2Physics::AmphyCol;
namespace {
constexpr unsigned SectorCm=25600, GridSide=129, TreeSide=128;
constexpr std::size_t AttrBytes=TreeSide*TreeSide*4;
void require(bool condition,const std::string& message) {
 if(!condition)throw std::runtime_error(message);
}
void requireStatus(bool condition,const char* stage,const std::string& error){
 if(!condition)throw std::runtime_error(std::string(stage)+": "+error);
}
template<class T> void readValue(std::istream& in,T& value) {
 require(bool(in>>value),"Malformed compile plan");
}
bool finite(const Vec3& p) {
 return std::isfinite(p.x)&&std::isfinite(p.y)&&std::isfinite(p.z)
 &&std::abs(p.x)<=1e8f&&std::abs(p.y)<=1e8f&&std::abs(p.z)<=1e8f;
}
bool identity(const A::Transform& t) {
 return t.translationCm.x==0&&t.translationCm.y==0&&t.translationCm.z==0
 &&t.rotation.x==0&&t.rotation.y==0&&t.rotation.z==0&&std::abs(t.rotation.w)==1;
}
void flipY(A::Shape& s) {
 s.localTransform.translationCm.y=-s.localTransform.translationCm.y;
 s.localTransform.rotation.x=-s.localTransform.rotation.x;
 s.localTransform.rotation.z=-s.localTransform.rotation.z;
 for(auto& v:s.vertices)v.y=-v.y;
 for(std::size_t n=0;n<s.indices.size();n+=3)std::swap(s.indices[n+1],s.indices[n+2]);
}
std::vector<float> readGrid(const fs::path& input) {
 std::vector<float> grid(GridSide*GridSide);
 std::ifstream in(input,std::ios::binary);
 require(bool(in.read(reinterpret_cast<char*>(grid.data()),grid.size()*sizeof(float)))&&in.peek()==EOF&&!in.bad(),"Invalid staged terrain grid");
 return grid;
}
void write32(std::ostream& out,std::uint32_t value) {
 const std::array<char,4> bytes{char(value&255),char((value>>8)&255),char((value>>16)&255),char(value>>24)};
 out.write(bytes.data(),bytes.size());
}
void writeAttributes(const fs::path& input,const fs::path& output,unsigned width,unsigned height) {
 require(lzo_init()==LZO_E_OK,"LZO initialization failed");
 std::ifstream in(input,std::ios::binary);
 std::ofstream out(output,std::ios::binary|std::ios::out);
 require(bool(in)&&bool(out),"Cannot open attribute streams");
 write32(out,width);write32(out,height);
 std::vector<unsigned char> raw(AttrBytes),compressed(AttrBytes+(AttrBytes>>4)+64+3),decoded(AttrBytes);
 std::vector<std::max_align_t> work((LZO1X_1_MEM_COMPRESS+sizeof(std::max_align_t)-1)/sizeof(std::max_align_t));
 for(unsigned y=0;y<height;++y)for(unsigned x=0;x<width;++x) {
  require(bool(in.read(reinterpret_cast<char*>(raw.data()),raw.size())),"Truncated server attribute input");
  lzo_uint count=static_cast<lzo_uint>(compressed.size());
  require(lzo1x_1_compress(raw.data(),static_cast<lzo_uint>(raw.size()),compressed.data(),&count,work.data())==LZO_E_OK&&count>0&&count<=compressed.size(),"LZO compression failed");
  lzo_uint actual=static_cast<lzo_uint>(decoded.size());
  require(lzo1x_decompress_safe(compressed.data(),count,decoded.data(),&actual,nullptr)==LZO_E_OK&&actual==raw.size()&&decoded==raw,"LZO roundtrip mismatch");
  write32(out,static_cast<std::uint32_t>(count));
  out.write(reinterpret_cast<const char*>(compressed.data()),count);
  require(bool(out),"Server attribute write failed");
 }
 require(in.peek()==EOF&&!in.bad(),"Trailing server attribute input");
 out.close();require(bool(out),"Server attribute close failed");
 // Read the published bytes back, including every chunk size and payload.
 std::ifstream check(output,std::ios::binary);in.clear();in.seekg(0);
 auto read32=[&](){
  std::array<unsigned char,4> bytes{};
  require(bool(check.read(reinterpret_cast<char*>(bytes.data()),4)),"Truncated server_attr");
  return std::uint32_t(bytes[0])|(std::uint32_t(bytes[1])<<8)|(std::uint32_t(bytes[2])<<16)|(std::uint32_t(bytes[3])<<24);
 };
 require(read32()==width&&read32()==height,"server_attr header mismatch");
 for(unsigned n=0;n<width*height;++n){
  const auto count=read32();
  require(count>0&&count<=compressed.size(),"Invalid compressed block length");
  require(bool(check.read(reinterpret_cast<char*>(compressed.data()),count))&&bool(in.read(reinterpret_cast<char*>(raw.data()),raw.size())),"Truncated attribute readback");
  lzo_uint actual=static_cast<lzo_uint>(decoded.size());
  require(lzo1x_decompress_safe(compressed.data(),count,decoded.data(),&actual,nullptr)==LZO_E_OK&&actual==raw.size()&&decoded==raw,"server_attr file readback mismatch");
 }
 require(check.peek()==EOF&&!check.bad(),"Trailing server_attr output");
}
void build(const fs::path& input,const fs::path& output) {
 require(std::endian::native==std::endian::little&&sizeof(float)==4,"Unsupported build host");
 require(fs::is_directory(input)&&fs::is_directory(output),"Expected prepared input and output directories");
 const auto acf=output/"map.amphycol",attr=output/"server_attr";
 require(!fs::exists(acf)&&!fs::exists(attr),"Refusing overwrite");
 std::ifstream plan(input/"plan.txt");plan.imbue(std::locale::classic());
 std::string magic,name;unsigned version,width,height,assetCount,objectCount;
 readValue(plan,magic);readValue(plan,version);readValue(plan,name);
 readValue(plan,width);readValue(plan,height);readValue(plan,assetCount);readValue(plan,objectCount);
 require(magic=="AMPHYMAPPLAN"&&(version==1||version==2)&&width>0&&height>0&&width<=64&&height<=64&&width*height<=64&&assetCount<=10000&&objectCount<=100000&&name.size()<=128&&name.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")==std::string::npos,"Invalid compile plan header");
 A::Scene scene;scene.name=name;
 std::string error;
 A::Limits limits;limits.maxFileBytes=512ull*1024*1024;limits.maxVertices=4000000;limits.maxIndices=12000000;
 const unsigned sectors=width*height;
 for(unsigned y=0;y<height;++y)for(unsigned x=0;x<width;++x){
  const unsigned id=y*width+x+1;
  scene.cells.push_back({id,"terrain-"+std::to_string(id)});
  const auto grid=readGrid(input/("terrain-"+std::to_string(id)+".f32"));
  A::Shape shape;
  TerrainHeightGrid source{GridSide,GridSide,200.0f,{0,0,0},grid};
  requireStatus(BuildTerrainShape(source,1,shape,&error),"Terrain",error);
  A::Asset asset;asset.id=id;asset.name="terrain-"+std::to_string(id);asset.shapes.push_back(std::move(shape));
  scene.assets.push_back(std::move(asset));
  A::Instance instance;instance.id=id;instance.assetId=id;instance.cellId=id;
  instance.transform.translationCm={float(x*SectorCm),float(y*SectorCm),0};
  scene.instances.push_back(instance);
 }
 for(unsigned i=0;i<assetCount;++i){
  std::string basis;readValue(plan,basis);
  require(basis=="render"||basis=="map-local","Invalid asset basis");
  A::Scene source;
  requireStatus(A::ReadFile(input/("asset-"+std::to_string(i+1)+".amphycol"),source,nullptr,&error,limits),"Asset read",error);
  require(source.assets.size()==1&&source.instances.size()==1&&source.instances[0].assetId==source.assets[0].id&&identity(source.instances[0].transform)&&source.instances[0].uniformScale==1.0f,"Expected reusable asset-local sidecar with one identity, unit-scale instance");
  auto asset=std::move(source.assets[0]);asset.id=sectors+i+1;
  asset.name="object-asset-"+std::to_string(i+1);
  require(!asset.shapes.empty(),"Empty collision asset");
  for(auto& shape:asset.shapes){
   require(shape.flags>=1&&shape.flags<=3,"Unsupported nonstatic collision shape");
   if(basis=="render")flipY(shape);
  }
  scene.assets.push_back(std::move(asset));
 }
 for(unsigned i=0;i<objectCount;++i){
  unsigned assetId;Vec3 p;Quaternion q;float scale=1.0f;
  readValue(plan,assetId);readValue(plan,p.x);readValue(plan,p.y);readValue(plan,p.z);
  readValue(plan,q.x);readValue(plan,q.y);readValue(plan,q.z);readValue(plan,q.w);
  if(version==2)readValue(plan,scale);
  require(InstanceScaling::Valid(scale),"Invalid uniform instance scale");
  require(assetId>0&&assetId<=assetCount&&finite(p)&&p.x>=0&&p.y>=0&&p.x<width*SectorCm&&p.y<height*SectorCm,"Object outside map or invalid asset");
  const auto cx=static_cast<unsigned>(p.x)/SectorCm,cy=static_cast<unsigned>(p.y)/SectorCm;
  A::Instance instance;instance.id=sectors+i+1;instance.assetId=sectors+assetId;instance.cellId=cy*width+cx+1;instance.transform={p,q};instance.uniformScale=scale;
  scene.instances.push_back(instance);
 }
 plan>>std::ws;require(plan.eof()&&!plan.bad(),"Trailing compile plan data");
 requireStatus(A::Validate(scene,&error,limits),"Scene invalid",error);
 requireStatus(A::WriteFile(acf,scene,&error,limits),"Scene write",error);
 A::Scene loaded;A::FileInfo file;
 requireStatus(A::ReadFile(acf,loaded,&file,&error,limits),"Scene readback",error);
 // Real Jolt activation, all cells. Editor and current test-map runtime
 // use full activation; cross-cell partial streaming is not certified.
 RuntimePhysicsFacade facade;MapPhysicsManifest manifest;manifest.mapIndex=9001;
 manifest.assetMajor=file.major;manifest.assetMinor=file.minor;manifest.sceneHash=file.sceneHash;
 for(const auto& cell:loaded.cells)manifest.initialCellIds.push_back(cell.id);
 requireStatus(facade.ConfigureTestMap(9001,&error),"Physics config",error);
 requireStatus(facade.BeginActivation(manifest,file,loaded,1,&error),"Physics activation",error);
 requireStatus(facade.CommitInitialCells(1,&error)&&facade.GetReadyWorld()!=nullptr,"Physics cells",error);
 const auto bodies=facade.GetLoadedBodyCount();
 require(bodies>0,"No physics bodies");
 writeAttributes(input/"server-attrs.raw",attr,width*4,height*4);
 std::cout<<"{\"sceneHash\":\""<<A::HashHex(file.sceneHash)<<"\",\"assets\":"<<file.assetCount
 <<",\"instances\":"<<file.instanceCount<<",\"cells\":"<<file.cellCount
 <<",\"bodies\":"<<bodies<<",\"sectrees\":"<<width*height*16
 <<",\"joltActivation\":\"pass\",\"attributeReadback\":\"pass\"}\n";
}
}
#ifdef _WIN32
int wmain(int argc,wchar_t** argv)
#else
int main(int argc,char** argv)
#endif
{
 std::locale::global(std::locale::classic());
 if(argc!=3){std::cerr<<"usage: amphy-editor-map-compile prepared-input-dir empty-output-dir\n";return 2;}
 try{build(fs::path(argv[1]),fs::path(argv[2]));return 0;}
 catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
