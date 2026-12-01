// GPL-3.0. Read-only static GR2 surface probe using the locally licensed Granny SDK.
#include <granny.h>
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
struct Hit { double z,nz; int model,mesh,tri; std::string name; };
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
}
}
int wmain(int argc,wchar_t** argv){
 try{
    selfTest();
    if(argc==2&&std::wstring(argv[1])==L"--self-test"){std::cout<<"Geometry self-test passed\n";return 0;}
    if(argc!=4)throw std::runtime_error("Usage: amphy-granny-probe.exe file.gr2 localRenderX localRenderY");
    auto parse=[](const wchar_t* a){std::size_t n=0;std::wstring s(a);double v=std::stod(s,&n);if(n!=s.size()||!std::isfinite(v))throw std::runtime_error("Invalid coordinate");return v;};
    const double x=parse(argv[2]),y=parse(argv[3]);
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
    std::cout<<std::fixed<<std::setprecision(5)<<"local render XY "<<x<<" "<<y<<"\n";
    std::cout<<"models "<<info->ModelCount<<" animations "<<info->AnimationCount<<"\n";
    if(info->AnimationCount!=0)std::cout<<"WARNING: default pose only; animations not evaluated\n";
    std::vector<Hit> rawHits,poseHits;
    std::uint64_t totalVertices=0,totalTriangles=0;
    int skipped=0,rigidCount=0;
    for(int mi=0;mi<info->ModelCount;++mi){
      const auto* model=info->Models[mi];
      if(!model||model->MeshBindingCount<0||model->MeshBindingCount>4096)throw std::runtime_error("Invalid model");
      if(!model->Skeleton||model->Skeleton->BoneCount<=0||model->Skeleton->BoneCount>4096){
        std::cout<<"SKIP model "<<mi<<": no supported skeleton\n";++skipped;continue;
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
        if(totalVertices>2000000||totalTriangles>2000000)throw std::runtime_error("Geometry budget exceeded");
        if(!GrannyMeshIsRigid(mesh)||mesh->BoneBindingCount<1){
          std::cout<<"SKIP mesh "<<mi<<"/"<<k<<" "<<name<<": skinned or unbound\n";++skipped;continue;
        }
        auto binding=owned(GrannyNewMeshBinding(mesh,model->Skeleton,model->Skeleton),&GrannyFreeMeshBinding);
        const auto* indices=GrannyGetMeshBindingToBoneIndices(binding.get());
        if(!indices||indices[0]<0||indices[0]>=skeleton->BoneCount)throw std::runtime_error("Invalid mesh bone index");
        const float* matrix=reinterpret_cast<const float*>(matrices+indices[0]);
        for(int j=0;j<16;++j)if(!std::isfinite(matrix[j]))throw std::runtime_error("Non-finite matrix");
        ++rigidCount;
        std::cout<<"MESH "<<mi<<"/"<<k<<" "<<name<<" bone="<<indices[0]<<" vertices="<<nv<<" triangles="<<ni/3<<" matrix=";
        for(int j=0;j<16;++j)std::cout<<" "<<matrix[j];std::cout<<"\n";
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
        auto add=[&](std::vector<Hit>& hits,V a,V b,V c,int t){
          double z,nz;if(intersect(a,b,c,x,y,z,nz)){
            if(hits.size()>=100000)throw std::runtime_error("Hit budget exceeded");
            hits.push_back({z,nz,mi,k,t,name});
          }
        };
        for(int j=0;j<ni;j+=3){
          const auto a=raw(idx[j]),b=raw(idx[j+1]),c=raw(idx[j+2]);
          add(rawHits,a,b,c,j/3);
          add(poseHits,transform(matrix,a),transform(matrix,b),transform(matrix,c),j/3);
        }
      }
    }
    auto print=[](const char* title,std::vector<Hit>& hits){
      std::sort(hits.begin(),hits.end(),[](const Hit& a,const Hit& b){return a.z<b.z;});
      std::cout<<title<<" hits="<<hits.size()<<"\n";
      for(const auto& h:hits)std::cout<<"z="<<h.z<<" normalZ="<<h.nz<<" mesh="<<h.model<<"/"<<h.mesh<<" triangle="<<h.tri<<" name="<<h.name<<"\n";
    };
    print("RAW",rawHits);print("RENDER DEFAULT POSE",poseHits);
    std::cout<<"rigid meshes="<<rigidCount<<" skipped="<<skipped<<"\n";
    if(skipped||!rigidCount)std::cout<<"WARNING: incomplete geometry; do not infer missing surfaces\n";
    return rigidCount?0:2;
 }catch(const std::exception& e){std::cerr<<"ERROR "<<e.what()<<"\n";return 1;}
}
