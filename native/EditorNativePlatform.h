// GPL-3.0. Translation-only native M2 platform.
#pragma once
#include "M2Physics/AmphyCol.h"
#include "M2Physics/PhysicsWorld.h"
#include "NativeM2Platform.h"
#include <map>
#include <tuple>
#include <stdexcept>
#include <cmath>
#include <algorithm>
namespace AmphyEditor::Platform {
using namespace M2Physics;
namespace A=M2Physics::AmphyCol;
inline Vec3 Add(Vec3 a,Vec3 b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
inline Vec3 Sub(Vec3 a,Vec3 b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
inline Vec3 Scale(Vec3 a,float f){return {a.x*f,a.y*f,a.z*f};}
inline double Dot(Vec3 a,Vec3 b){return double(a.x)*b.x+double(a.y)*b.y+double(a.z)*b.z;}
inline Vec3 Cross(Vec3 a,Vec3 b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline bool Finite(Vec3 v){return std::isfinite(v.x)&&std::isfinite(v.y)&&std::isfinite(v.z);}
inline Vec3 Rotate(Quaternion q,Vec3 v){
 const Vec3 u{q.x,q.y,q.z};const auto t=Scale(Cross(u,v),2.f);
 return Add(v,Add(Scale(t,q.w),Cross(u,t)));
}
inline bool Unit(Quaternion q){const double n=double(q.x)*q.x+double(q.y)*q.y+double(q.z)*q.z+double(q.w)*q.w;return std::isfinite(n)&&std::abs(n-1.)<.001;}
inline Vec3 ModelToPhysics(Vec3 v){return {v.x,-v.y,v.z};}
inline bool Identity(const A::Transform& t){return t.translationCm.x==0&&t.translationCm.y==0&&t.translationCm.z==0&&t.rotation.x==0&&t.rotation.y==0&&t.rotation.z==0&&std::abs(t.rotation.w)==1;}
// Jolt MeshShape is static-only. Do not silently fill concave/open meshes.
inline std::vector<Vec3> ConvexVertices(const A::Scene& scene,unsigned expectedTriangles){
 if(scene.assets.size()!=1||scene.instances.size()!=1||scene.instances[0].assetId!=scene.assets[0].id||
    scene.instances[0].uniformScale!=1.f||!Identity(scene.instances[0].transform)||!expectedTriangles||expectedTriangles>2048)
  throw std::runtime_error("Expected bounded reusable platform-only collision");
 std::vector<Vec3> points;
 std::vector<std::array<unsigned,3>> faces;
 std::map<std::tuple<float,float,float>,unsigned> ids;
 for(const auto& shape:scene.assets[0].shapes){
  if(shape.kind!=A::ShapeKind::TriangleMesh||shape.flags<1||shape.flags>3||!Unit(shape.localTransform.rotation)||
     shape.indices.size()%3||shape.indices.size()/3>2048-faces.size())
   throw std::runtime_error("Unsupported platform geometry");
  auto vertex=[&](unsigned index){
   if(index>=shape.vertices.size())throw std::runtime_error("Bad platform index");
   const auto v=ModelToPhysics(Add(Rotate(shape.localTransform.rotation,shape.vertices[index]),shape.localTransform.translationCm));
   if(!Finite(v)||std::abs(v.x)>100000.f||std::abs(v.y)>100000.f||std::abs(v.z)>100000.f)
    throw std::runtime_error("Invalid platform vertex");
   auto [it,inserted]=ids.emplace(std::make_tuple(v.x,v.y,v.z),static_cast<unsigned>(points.size()));
   if(inserted){if(points.size()>=2048)throw std::runtime_error("Platform vertex limit");points.push_back(v);}
   return it->second;
  };
  for(size_t i=0;i<shape.indices.size();i+=3)
   faces.push_back({vertex(shape.indices[i]),vertex(shape.indices[i+1]),vertex(shape.indices[i+2])});
 }
 if(faces.size()!=expectedTriangles||points.size()<4)throw std::runtime_error("Platform triangle count mismatch");
 Vec3 center{};for(auto v:points)center=Add(center,v);center=Scale(center,1.f/float(points.size()));
 std::map<std::pair<unsigned,unsigned>,unsigned> edges;
 for(const auto& f:faces){
  auto a=points[f[0]],b=points[f[1]],c=points[f[2]];
  const auto normal=Cross(Sub(b,a),Sub(c,a));const double len=std::sqrt(Dot(normal,normal));
  if(len<.0001||!std::isfinite(len))throw std::runtime_error("Degenerate platform face");
  const double inward=Dot(normal,Sub(center,a))/len;
  if(std::abs(inward)<.001)throw std::runtime_error("Platform not a solid convex volume");
  for(auto p:points)if((inward>0?-1.:1.)*Dot(normal,Sub(p,a))/len>.01)
   throw std::runtime_error("Non-convex platform requires explicit decomposition");
  for(unsigned i=0;i<3;++i){
   const auto x=f[i],y=f[(i+1)%3];if(x==y)throw std::runtime_error("Degenerate platform edge");
   ++edges[{(std::min)(x,y),(std::max)(x,y)}];
  }
 }
 for(const auto& edge:edges)if(edge.second!=2)throw std::runtime_error("Open/nonmanifold platform collision");
 return points;
}
struct Track {
 NativeM2PlatformInfo info;
 BodyHandle body;
 Vec3 base{},delta{};
 Quaternion rotation{};
 float phase=0;
};
inline bool Sample(const Track& track,double elapsed,Vec3& delta,float& phase){
 std::array<float,3> model{};
 if(!track.info.SampleLoop(elapsed,model,&phase))return false;
 delta=Rotate(track.rotation,ModelToPhysics({model[0],model[1],model[2]}));return Finite(delta);
}
}
