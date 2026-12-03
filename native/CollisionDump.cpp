// GPL-3.0. Local bridge to the supplied shared AMPHYCOL reader.
#include "M2Physics/AmphyCol.h"
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <limits>
#include <locale>
#include <stdexcept>
using namespace M2Physics;
namespace A = M2Physics::AmphyCol;

void Vec(std::ostream& out, const Vec3& p) {
 out << '[' << p.x << ',' << p.y << ',' << p.z << ']';
}
void Transform(std::ostream& out, const A::Transform& t) {
 out << "{\"p\":"; Vec(out,t.translationCm);
 out << ",\"q\":[" << t.rotation.x << ',' << t.rotation.y << ','
     << t.rotation.z << ',' << t.rotation.w << "]}";
}
template<class Range,class Fn> void Array(std::ostream& out,const Range& items,Fn fn) {
 out << '[';
 bool first=true;
 for(const auto& item:items) { if(!first)out<<',';first=false;fn(item); }
 out << ']';
}
void Dump(const std::filesystem::path& input) {
 A::Limits limits;
 limits.maxFileBytes=128ull*1024*1024;
 limits.maxVertices=1000000;limits.maxIndices=3000000;
 limits.maxInstances=100000;limits.maxShapes=100000;
 A::Scene scene;A::FileInfo info;std::string error;
 if(!A::ReadFile(input,scene,&info,&error,limits))throw std::runtime_error(error);
 auto& out=std::cout;
 out<<"{\"version\":1,\"hash\":\""<<A::HashHex(info.sceneHash)<<"\",\"assets\":";
 Array(out,scene.assets,[&](const auto& a){
  out<<"{\"id\":"<<a.id<<",\"shapes\":";
  Array(out,a.shapes,[&](const auto& s){
   out<<"{\"id\":"<<s.id<<",\"kind\":"<<static_cast<unsigned>(s.kind)
      <<",\"flags\":"<<s.flags<<",\"dimensions\":";
   Vec(out,s.dimensionsCm);out<<",\"transform\":";Transform(out,s.localTransform);
   out<<",\"vertices\":";Array(out,s.vertices,[&](const auto& v){Vec(out,v);});
   out<<",\"indices\":";Array(out,s.indices,[&](auto n){out<<n;});out<<'}';
  });out<<'}';
 });
 out<<",\"instances\":";
 Array(out,scene.instances,[&](const auto& i){
  out<<"{\"id\":"<<i.id<<",\"asset\":"<<i.assetId<<",\"cell\":"<<i.cellId<<",\"transform\":";
  Transform(out,i.transform);out<<",\"scale\":"<<i.uniformScale<<'}';
 });
 out<<"}\n";
 if(!out)throw std::runtime_error("output write failed");
}
#ifdef _WIN32
int wmain(int argc,wchar_t** argv)
#else
int main(int argc,char** argv)
#endif
{
 std::locale::global(std::locale::classic());
 std::cout.imbue(std::locale::classic());
 std::cout<<std::setprecision(std::numeric_limits<float>::max_digits10);
 if(argc!=2){std::cerr<<"usage: amphy-editor-collision-dump asset.amphycol\n";return 2;}
 try{Dump(std::filesystem::path(argv[1]));return 0;}
 catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
