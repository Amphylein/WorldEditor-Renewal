// GPL-3.0. Experimental rigid GR2 collision generation in render-local centimeters.
#include <granny.h>
#include "M2Physics/AmphyCol.h"
#include "M2Physics/PhysicsWorld.h"
#include <limits>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
// The client's two-UV vertex type is defined in EterGrnLib/Mesh.cpp,
 // not in the standalone Granny SDK. Only positions are needed here.
struct ProbePositionVertex { float Position[3]; };
static_assert(sizeof(ProbePositionVertex)==3*sizeof(float));
granny_data_type_definition ProbePositionType[] = {
    {GrannyReal32Member, GrannyVertexPositionName, nullptr, 3},
    {GrannyEndMember}
};
struct V { double x,y,z; };
namespace A=M2Physics::AmphyCol;
using M2Physics::Vec3;
constexpr double GroundMinZ=0.7071067811865476; // 45 degrees, conservative ground classification
unsigned role(V a,V b,V c) {
    const auto ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z;
    const auto vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
    const auto nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const double length=std::hypot(nx,ny,nz);
    if(!std::isfinite(length))throw std::runtime_error("Invalid triangle normal");
    if(length<=1e-5)return 0;
    return nz/length>=GroundMinZ?(A::Ground|A::Blocker):A::Blocker;
}
Vec3 toVertex(V v){
    if(!std::isfinite(v.x)||!std::isfinite(v.y)||!std::isfinite(v.z)||
       std::abs(v.x)>1e6||std::abs(v.y)>1e6||std::abs(v.z)>1e6)
        throw std::runtime_error("Transformed vertex out of bounds");
    return {float(v.x),float(v.y),float(v.z)};
}
double determinant(const float* m){
    return double(m[0])*(double(m[5])*m[10]-double(m[6])*m[9])
        -double(m[1])*(double(m[4])*m[10]-double(m[6])*m[8])
        +double(m[2])*(double(m[4])*m[9]-double(m[5])*m[8]);
}
V sub(V a,V b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V transform(const float* m,V v){
    // D3DX row-vector convention, same composite matrix as UpdateWorldMatrices.
    return {v.x*m[0]+v.y*m[4]+v.z*m[8]+m[12],
            v.x*m[1]+v.y*m[5]+v.z*m[9]+m[13],
            v.x*m[2]+v.y*m[6]+v.z*m[10]+m[14]};
}
bool intersect(V a,V b,V c,double x,double y,double& z,double& nz){
    const auto u=sub(b,a),v=sub(c,a),n=cross(u,v);
    if(std::abs(n.z)<1e-10)return false;
    const double dx=x-a.x,dy=y-a.y;
    const double s=(dx*v.y-dy*v.x)/n.z,t=(u.x*dy-u.y*dx)/n.z;
    if(s< -1e-7||t< -1e-7||s+t>1.0+1e-7)return false;
    z=a.z+s*u.z+t*v.z;
    nz=n.z/std::hypot(n.x,n.y,n.z);
    return std::isfinite(z)&&std::isfinite(nz);
}
template<typename T,typename D> auto owned(T* p,D d){
    if(!p)throw std::runtime_error("Granny allocation/read failed");
    return std::unique_ptr<T,D>(p,d);
}
void selfTest(){
    const float m[]={1,0,0,0,0,1,0,0,0,0,1,0,5,-2,7,1};
    const V a=transform(m,{0,0,10}),b=transform(m,{10,0,10}),c=transform(m,{0,10,10});
    double z=0,nz=0;
    if(!intersect(a,b,c,6,0,z,nz)||std::abs(z-17)>1e-9||std::abs(nz-1)>1e-9||
       !intersect(a,c,b,6,0,z,nz)||std::abs(nz+1)>1e-9||
       intersect(a,b,c,30,30,z,nz))throw std::runtime_error("Geometry self-test failed");
    if(role(a,b,c)!=(A::Ground|A::Blocker)||role(a,c,b)!=A::Blocker||
       role({0,0,0},{0,10,0},{0,10,20})!=A::Blocker||
       role(a,a,b)!=0||std::abs(determinant(m)-1.0)>1e-9)
        throw std::runtime_error("Role / degenerate self-test failed");
    const float mirror[]={-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1};
    if(determinant(mirror)>=0||role(transform(mirror,a),transform(mirror,c),transform(mirror,b))!=(A::Ground|A::Blocker))
        throw std::runtime_error("Mirrored transform test failed");
}
}
int wmain(int argc,wchar_t** argv){
 try{
    selfTest();
    if(argc==2&&std::wstring(argv[1])==L"--self-test"){
      // Actual Jolt ray tests for separate stair treads, a roof, and a riser.
      M2Physics::PhysicsWorld world;
      M2Physics::PhysicsConfig config;std::string error;
      if(!world.Initialize(config,&error))throw std::runtime_error(error);
      std::vector<M2Physics::Triangle> surfaces{
        {{0,0,10},{20,0,10},{20,20,10}},{{0,0,10},{20,20,10},{0,20,10}},
        {{20,0,30},{40,0,30},{40,20,30}},{{20,0,30},{40,20,30},{20,20,30}},
        {{0,0,200},{40,0,200},{40,20,200}},{{0,0,200},{40,20,200},{0,20,200}}};
      if(!world.AddStaticTriangleMesh(surfaces,M2Physics::CollisionRole::GroundAndBlocker).IsValid())
        throw std::runtime_error("Synthetic treads/roof creation failed");
      auto checkFloor=[&](float x,float origin,float expected){
        const auto hit=world.RayCast({x,10,origin},{0,0,-300},M2Physics::QueryMask::Ground);
        if(!hit.hit||std::abs(hit.position.z-expected)>.1f||hit.normal.z<.99f)
          throw std::runtime_error("Synthetic floor/roof height mismatch");
      };
      checkFloor(5,100,10);checkFloor(25,100,30);checkFloor(25,250,200);
      std::vector<M2Physics::Triangle> riser{{{20,0,10},{20,20,30},{20,20,10}},{{20,0,10},{20,0,30},{20,20,30}}};
      if(!world.AddStaticTriangleMesh(riser,M2Physics::CollisionRole::Blocker).IsValid())
        throw std::runtime_error("Synthetic stair riser creation failed");
      std::cout<<"Geometry and Jolt floor tests passed\n";return 0;
    }
    if(argc!=3)throw std::runtime_error("Usage: amphy-gr2-collision.exe input.gr2 output.amphycol");
    const std::filesystem::path output(argv[2]);
    if(std::filesystem::exists(output))throw std::runtime_error("Refusing to overwrite collision");
    std::ifstream input(std::filesystem::path(argv[1]),std::ios::binary|std::ios::ate);
    if(!input)throw std::runtime_error("Cannot open GR2");
    const auto size=input.tellg();
    if(size<=0||size>64*1024*1024)throw std::runtime_error("Invalid GR2 size");
    std::vector<unsigned char> bytes(static_cast<std::size_t>(size));
    input.seekg(0);
    if(!input.read(reinterpret_cast<char*>(bytes.data()),static_cast<std::streamsize>(size)))throw std::runtime_error("GR2 read failed");
    auto file=owned(GrannyReadEntireFileFromMemory(static_cast<granny_int32x>(bytes.size()),bytes.data()),&GrannyFreeFile);
    const auto* info=GrannyGetFileInfo(file.get());
    if(!info||info->ModelCount<1||info->ModelCount>256)throw std::runtime_error("Invalid model count");
    if(info->AnimationCount!=0)throw std::runtime_error("Animated GR2 unsupported");
    // Match the static renderer's default pose; no guessed skinning or LOD.
    if(info->ModelCount!=1)throw std::runtime_error("Experimental v1 requires exactly one model (no ambiguous LOD)");
    A::Shape ground,blocker;
    ground.id=1;ground.flags=A::Ground|A::Blocker;
    blocker.id=2;blocker.flags=A::Blocker;
    std::uint64_t totalVertices=0,totalTriangles=0,degenerate=0;
    int rigidCount=0;
    for(int mi=0;mi<info->ModelCount;++mi){
      const auto* model=info->Models[mi];
      if(!model||model->MeshBindingCount<0||model->MeshBindingCount>4096)throw std::runtime_error("Invalid model");
      if(!model->Skeleton||model->Skeleton->BoneCount<=0||model->Skeleton->BoneCount>4096){
        throw std::runtime_error("No supported skeleton");
      }
      auto inst=owned(GrannyInstantiateModel(model),&GrannyFreeModelInstance);
      const auto* skeleton=GrannyGetSourceSkeleton(inst.get());
      if(!skeleton||skeleton->BoneCount!=model->Skeleton->BoneCount)throw std::runtime_error("Unexpected source skeleton");
      auto local=owned(GrannyNewLocalPose(skeleton->BoneCount),&GrannyFreeLocalPose);
      auto world=owned(GrannyNewWorldPose(skeleton->BoneCount),&GrannyFreeWorldPose);
      GrannySampleModelAnimationsAccelerated(inst.get(),skeleton->BoneCount,nullptr,local.get(),world.get());
      const auto* matrices=GrannyGetWorldPoseComposite4x4Array(world.get());
      if(!matrices)throw std::runtime_error("No Granny composite matrices");
      for(int k=0;k<model->MeshBindingCount;++k){
        const auto* mesh=model->MeshBindings[k].Mesh;
        if(!mesh)throw std::runtime_error("Missing mesh");
        const std::string name=mesh->Name?mesh->Name:"(unnamed)";
        const int nv=GrannyGetMeshVertexCount(mesh),ni=GrannyGetMeshIndexCount(mesh);
        if(nv<=0||ni<=0||ni%3||nv>1000000||ni>3000000)throw std::runtime_error("Invalid mesh counts");
        totalVertices+=nv;totalTriangles+=ni/3;
        if(totalVertices>250000||totalTriangles>100000)throw std::runtime_error("Experimental asset geometry budget exceeded");
        if(!GrannyMeshIsRigid(mesh)||mesh->BoneBindingCount<1){
          throw std::runtime_error("Skinned or unbound mesh unsupported: "+name);
        }
        auto binding=owned(GrannyNewMeshBinding(mesh,model->Skeleton,model->Skeleton),&GrannyFreeMeshBinding);
        const auto* indices=GrannyGetMeshBindingToBoneIndices(binding.get());
        if(!indices||indices[0]<0||indices[0]>=skeleton->BoneCount)throw std::runtime_error("Invalid mesh bone index");
        const float* matrix=reinterpret_cast<const float*>(matrices+indices[0]);
        for(int j=0;j<16;++j)if(!std::isfinite(matrix[j]))throw std::runtime_error("Non-finite matrix");
        ++rigidCount;
        const double det=determinant(matrix);
        if(std::abs(det)<1e-10||std::abs(matrix[3])>1e-5||std::abs(matrix[7])>1e-5||
           std::abs(matrix[11])>1e-5||std::abs(matrix[15]-1)>1e-5)
            throw std::runtime_error("Invalid affine pose transform");
        std::cout<<"Mesh "<<name<<" triangles="<<ni/3<<" mirrored="<<(det<0)<<"\n";
        std::vector<ProbePositionVertex> vertices(static_cast<std::size_t>(nv));
        std::vector<std::uint32_t> idx(static_cast<std::size_t>(ni));
        GrannyCopyMeshVertices(mesh,ProbePositionType,vertices.data());
        GrannyCopyMeshIndices(mesh,sizeof(std::uint32_t),idx.data());
        auto raw=[&](std::uint32_t j){
          if(j>=vertices.size())throw std::runtime_error("Invalid triangle index");
          const auto& p=vertices[j].Position;
          if(!std::isfinite(p[0])||!std::isfinite(p[1])||!std::isfinite(p[2]))throw std::runtime_error("Non-finite vertex");
          return V{p[0],p[1],p[2]};
        };
        // Keep per-mesh vertex reuse for each collision role. Do not hull,
        // smooth, simplify, or invent ramps. Negative determinant reverses winding.
        std::vector<std::uint32_t> gmap(nv,UINT32_MAX),bmap(nv,UINT32_MAX);
        auto mapVertex=[&](A::Shape& shape,std::vector<std::uint32_t>& remap,std::uint32_t j,Vec3 v){
          if(remap[j]==UINT32_MAX){remap[j]=static_cast<std::uint32_t>(shape.vertices.size());shape.vertices.push_back(v);}
          return remap[j];
        };
        for(int j=0;j<ni;j+=3){
          const auto ia=idx[j],ib=idx[j+(det<0?2:1)],ic=idx[j+(det<0?1:2)];
          auto a=toVertex(transform(matrix,raw(ia))),b=toVertex(transform(matrix,raw(ib))),c=toVertex(transform(matrix,raw(ic)));
          const auto flags=role({a.x,a.y,a.z},{b.x,b.y,b.z},{c.x,c.y,c.z});
          if(!flags){++degenerate;continue;}
          auto& shape=flags==blocker.flags?blocker:ground;
          auto& remap=flags==blocker.flags?bmap:gmap;
          shape.indices.push_back(mapVertex(shape,remap,ia,a));
          shape.indices.push_back(mapVertex(shape,remap,ib,b));
          shape.indices.push_back(mapVertex(shape,remap,ic,c));
        }
      }
    }
    if(!rigidCount||ground.indices.empty())throw std::runtime_error("No upward walkable triangles; inspect asset winding");
    A::Scene scene;scene.name="experimental-gr2";
    A::Asset asset;asset.id=1;asset.name=scene.name;
    const auto groundCount=ground.indices.size()/3,blockerCount=blocker.indices.size()/3;
    asset.shapes.push_back(std::move(ground));
    if(!blocker.indices.empty())asset.shapes.push_back(std::move(blocker));
    scene.assets.push_back(std::move(asset));scene.cells.push_back({1,"default"});
    scene.instances.push_back({1,1,1,{}});
    std::string error;std::vector<std::byte> encoded;
    if(!A::Write(scene,encoded,&error))throw std::runtime_error(error);
    A::Scene checked;
    if(!A::Read(encoded,checked,nullptr,&error))throw std::runtime_error(error);
    // Verify that Jolt can create every generated triangle shape, not just
    // that the codec accepts it. Runtime walkability still needs playtest.
    M2Physics::PhysicsWorld physics;
    M2Physics::PhysicsConfig config;
    if(!physics.Initialize(config,&error))throw std::runtime_error(error);
    for(const auto& shape:checked.assets[0].shapes){
      std::vector<M2Physics::Triangle> tris;tris.reserve(shape.indices.size()/3);
      for(size_t j=0;j<shape.indices.size();j+=3)
        tris.push_back({shape.vertices[shape.indices[j]],shape.vertices[shape.indices[j+1]],shape.vertices[shape.indices[j+2]]});
      const auto role=shape.flags==A::Blocker?M2Physics::CollisionRole::Blocker:M2Physics::CollisionRole::GroundAndBlocker;
      if(!physics.AddStaticTriangleMesh(tris,role).IsValid())throw std::runtime_error("Jolt rejected generated mesh");
    }
    if(std::filesystem::exists(output))throw std::runtime_error("Output already exists");
    if(!A::WriteFile(output,checked,&error))throw std::runtime_error(error);
    std::cout<<"source="<<totalTriangles<<" ground+blocker="<<groundCount<<" blocker="<<blockerCount<<" degenerate skipped="<<degenerate<<"\n";
    return 0;
 }catch(const std::exception& e){std::cerr<<"ERROR "<<e.what()<<"\n";return 1;}
}
