#pragma once
// Experimental shared D3D9 material pass. Included in AreaTerrain.cpp only.
#include "WowTerrainMaterialData.h"
#include <d3d9.h>
#include <d3dx9.h>
#include <memory>
#include <unordered_map>
#include "../EterPack/EterPackManager.h"
#include "../eterlib/StateManager.h"
namespace wow_material_gpu {
inline constexpr char VertexSource[]=R"HLSL(
row_major float4x4 gWorldViewProj : register(c0);
float4 gViewZ : register(c4);
float4 gFog : register(c5);
struct VOut { float4 position:POSITION0; float2 uv:TEXCOORD0; float4 color:COLOR0; };
VOut main(float3 position:POSITION0) {
 VOut o;float4 p=float4(position,1);
 o.position=mul(p,gWorldViewProj);
 o.uv=position.xy*float2(1.0/640.0,-1.0/640.0);
 float distanceZ=dot(p,gViewZ);
 if(gFog.w>0.5)distanceZ=o.position.z/max(abs(o.position.w),0.000001);
 float fog=saturate((gFog.y-distanceZ)/max(gFog.y-gFog.x,0.001));
 o.color=float4(1,1,1,lerp(1,fog,gFog.z));
 return o;
}
)HLSL";
inline constexpr char PixelSource[]=R"HLSL(
sampler2D d0:register(s0); sampler2D d1:register(s1);
sampler2D d2:register(s2); sampler2D d3:register(s3);
sampler2D h0:register(s4); sampler2D h1:register(s5);
sampler2D h2:register(s6); sampler2D h3:register(s7);
sampler2D maskTex:register(s8); sampler2D tintTex:register(s9);
float4 uvFrequency:register(c0);
float4 heightScale:register(c1);
float4 heightOffset:register(c2);
float4 gActive:register(c3);
float4 gPatch:register(c4); // world MCNK X,Y and local atlas patch X,Y
float4 settings:register(c5); // modern height mode, fog
float4 fogColor:register(c6);
float3 mccv(float2 uv) {
 float2 p=saturate(uv)*8;
 float2 cell=min(floor(p),7);
 float2 f=p-cell;
 float2 base=gPatch.zw*float2(16,32)+float2(cell.x,cell.y*2)+0.5;
 float2 inv=float2(1.0/128,1.0/256);
 float3 a=tex2D(tintTex,base*inv).rgb;
 float3 b=tex2D(tintTex,(base+float2(1,0))*inv).rgb;
 float3 d=tex2D(tintTex,(base+float2(0,2))*inv).rgb;
 float3 e=tex2D(tintTex,(base+float2(1,2))*inv).rgb;
 float3 m=tex2D(tintTex,(base+float2(0,1))*inv).rgb;
 float x=f.x,y=f.y;
 if(y<=x&&y<=1-x)return a*(1-x-y)+b*(x-y)+m*2*y;
 if(x>=y&&x>=1-y)return b*(x-y)+e*(x+y-1)+m*2*(1-x);
 if(y>=x&&y>=1-x)return d*(y-x)+e*(x+y-1)+m*2*(1-y);
 return a*(1-x-y)+d*(y-x)+m*2*x;
}
float4 main(float2 globalUV:TEXCOORD0,float4 diffuse:COLOR0):COLOR0 {
 float2 uv=saturate(globalUV*0.2-gPatch.xy);
 float2 maskUV=(gPatch.zw*64+clamp(uv*64,0.5,63.5))/512;
 float3 a=tex2D(maskTex,maskUV).rgb*gActive.yzw;
 float2 t0=uv*uvFrequency.x,t1=uv*uvFrequency.y,t2=uv*uvFrequency.z,t3=uv*uvFrequency.w;
 float4 heights=float4(tex2D(h0,t0).a,tex2D(h1,t1).a,tex2D(h2,t2).a,tex2D(h3,t3).a);
 float4 w;
 if(settings.x>0.5) {
  w=float4(1-saturate(a.x+a.y+a.z),a)*(heights*heightScale+heightOffset)*gActive;
  float maximum=max(0,max(max(w.x,w.y),max(w.z,w.w)));
  w*=1-saturate(maximum-w);
  float sum=dot(w,float4(1,1,1,1));
  if(sum>0)w/=sum;
 }else{
  w=float4((1-a.x)*(1-a.y)*(1-a.z),a.x*(1-a.y)*(1-a.z),a.y*(1-a.z),a.z);
 }
 float3 rgb=tex2D(d0,t0).rgb*w.x+tex2D(d1,t1).rgb*w.y+tex2D(d2,t2).rgb*w.z+tex2D(d3,t3).rgb*w.w;
 rgb*=mccv(uv)*2;
 float fog=lerp(1,saturate(diffuse.a),settings.y);
 return float4(lerp(fogColor.rgb,rgb,fog),1);
}
)HLSL";
struct TextureHandle {
 IDirect3DDevice9* device=nullptr;IDirect3DTexture9* texture=nullptr;std::size_t bytes=0;
 ~TextureHandle(){if(texture)texture->Release();}
};
using TexturePtr=std::shared_ptr<TextureHandle>;
inline TexturePtr upload(IDirect3DDevice9* device,unsigned w,unsigned h,const std::uint8_t* data,const std::vector<std::size_t>& offsets){
 if(!device||!data||offsets.empty())return {};
 auto t=std::make_shared<TextureHandle>();t->device=device;
 if(FAILED(device->CreateTexture(w,h,static_cast<UINT>(offsets.size()),D3DUSAGE_DYNAMIC,D3DFMT_A8R8G8B8,D3DPOOL_DEFAULT,&t->texture,nullptr)))return {};
 for(unsigned level=0;level<offsets.size();++level){
  D3DLOCKED_RECT lock{};
  if(FAILED(t->texture->LockRect(level,&lock,nullptr,0)))return {};
  if(!lock.pBits||lock.Pitch<static_cast<int>(w*4)){t->texture->UnlockRect(level);return {};}
  for(unsigned y=0;y<h;++y){
   auto* dst=static_cast<std::uint8_t*>(lock.pBits)+std::size_t(y)*lock.Pitch;
   const auto* src=data+offsets[level]+std::size_t(y)*w*4;
   for(unsigned x=0;x<w;++x){dst[x*4]=src[x*4+2];dst[x*4+1]=src[x*4+1];dst[x*4+2]=src[x*4];dst[x*4+3]=src[x*4+3];}
  }
  if(FAILED(t->texture->UnlockRect(level)))return {};
  t->bytes+=std::size_t(w)*h*4;w=w>1?w/2:1;h=h>1?h/2:1;
 }
 return t;
}
inline TexturePtr sourceTexture(IDirect3DDevice9* device,const std::string& path){
 // Render-thread-only weak cache. No ownership after the last terrain unload.
 static std::unordered_map<std::string,std::weak_ptr<TextureHandle>> cache;
 if(cache.size()>512)for(auto i=cache.begin();i!=cache.end();){if(i->second.expired())i=cache.erase(i);else ++i;}
 const auto hit=cache.find(path);
 if(hit!=cache.end())if(auto old=hit->second.lock())if(old->device==device)return old;
 CMappedFile mapped;LPCVOID bytes=nullptr;wow_material::Texture meta;
 if(!CEterPackManager::Instance().Get(mapped,path.c_str(),&bytes)||
    !wow_material::decodeTexture(static_cast<const std::uint8_t*>(bytes),mapped.Size(),meta))return {};
 auto t=upload(device,meta.width,meta.height,static_cast<const std::uint8_t*>(bytes),meta.offsets);
 if(t)cache[path]=t;
 return t;
}
struct Program {
 IDirect3DDevice9* device=nullptr;IDirect3DVertexShader9* vs=nullptr;IDirect3DPixelShader9* ps=nullptr;TexturePtr white;
 ~Program(){if(vs)vs->Release();if(ps)ps->Release();}
};
inline LPD3DXBUFFER compile(const char* source,const char* profile){
 LPD3DXBUFFER code=nullptr,errors=nullptr;
 const HRESULT hr=D3DXCompileShader(source,static_cast<UINT>(std::strlen(source)),nullptr,nullptr,"main",profile,D3DXSHADER_PACKMATRIX_ROWMAJOR,&code,&errors,nullptr);
 if(FAILED(hr)){TraceError("WoW material: %s compile failed: %s",profile,errors?static_cast<const char*>(errors->GetBufferPointer()):"no compiler message");if(code)code->Release();code=nullptr;}
 if(errors)errors->Release();return code;
}
inline std::shared_ptr<Program> programFor(IDirect3DDevice9* device){
 static std::weak_ptr<Program> cache;
 if(auto old=cache.lock())if(old->device==device)return old;
 D3DCAPS9 caps{};
 if(FAILED(device->GetDeviceCaps(&caps))||caps.PixelShaderVersion<D3DPS_VERSION(3,0)||caps.VertexShaderVersion<D3DVS_VERSION(3,0))return {};
 auto p=std::make_shared<Program>();p->device=device;
 auto vs=compile(VertexSource,"vs_3_0");
 if(!vs)return {};
 const HRESULT vh=device->CreateVertexShader(static_cast<const DWORD*>(vs->GetBufferPointer()),&p->vs);vs->Release();
 if(FAILED(vh))return {};
 auto ps=compile(PixelSource,"ps_3_0");
 if(!ps)return {};
 const HRESULT ph=device->CreatePixelShader(static_cast<const DWORD*>(ps->GetBufferPointer()),&p->ps);ps->Release();
 if(FAILED(ph))return {};
 const std::uint8_t white[4]={255,255,255,255};p->white=upload(device,1,1,white,{0});
 if(!p->white)return {};
 cache=p;return p;
}
struct Resources {
 IDirect3DDevice9* device=nullptr;bool attempted=false,ready=false;
 std::shared_ptr<Program> program;
 std::vector<TexturePtr> textures;
 TexturePtr mask,tint;
};
inline bool prepare(Resources& r,IDirect3DDevice9* device,const wow_material::Sector& s){
 if(r.device!=device)r=Resources{};
 if(r.attempted)return r.ready;
 r.device=device;r.attempted=true;
 auto program=programFor(device);if(!program)return false;
 std::vector<TexturePtr> textures;std::size_t bytes=0;
 for(const auto& path:s.paths){
  auto t=sourceTexture(device,path);if(!t)return false;
  bytes+=t->bytes;if(bytes>512u*1024u*1024u)return false;
  textures.push_back(std::move(t));
 }
 auto mask=upload(device,wow_material::MaskW,wow_material::MaskH,s.mask.data(),{0});
 auto tint=upload(device,wow_material::TintW,wow_material::TintH,s.tint.data(),{0});
 if(!mask||!tint)return false;
 r.program=std::move(program);r.textures=std::move(textures);r.mask=std::move(mask);r.tint=std::move(tint);r.ready=true;return true;
}
// Use direct device calls only inside a captured state scope. The native
// StateManager cache is deliberately untouched; Apply restores actual state.
struct RestoreState {
 IDirect3DStateBlock9* state=nullptr;
 ~RestoreState(){if(state){if(FAILED(state->Apply()))TraceError("WoW material: device state restore failed");state->Release();}}
};
inline bool draw(Resources& r,const wow_material::Sector& s,IDirect3DDevice9* device,
 unsigned sx,unsigned sy,unsigned patchIndex,IDirect3DVertexBuffer9* vertexBuffer,UINT stride,D3DPRIMITIVETYPE primitive,UINT vertices,UINT primitives,
 bool fog,DWORD fogColor,float fogNear,float fogFar,const D3DXMATRIX* softwareWvp){
 if(!r.ready||patchIndex>=wow_material::PatchCount||!primitives||!vertexBuffer)return false;
 RestoreState saved;if(FAILED(device->CreateStateBlock(D3DSBT_ALL,&saved.state))||!saved.state)return false;
 // CreateStateBlock(D3DSBT_ALL) captures current state immediately.
 if(FAILED(device->SetRenderState(D3DRS_ALPHABLENDENABLE,FALSE))||
    FAILED(device->SetRenderState(D3DRS_ALPHATESTENABLE,FALSE))||
    FAILED(device->SetRenderState(D3DRS_FOGENABLE,FALSE))||
    FAILED(device->SetRenderState(D3DRS_SRGBWRITEENABLE,FALSE))||
    FAILED(device->SetFVF(D3DFVF_XYZ|D3DFVF_NORMAL))||
    FAILED(device->SetStreamSource(0,vertexBuffer,0,stride))||
    FAILED(device->SetVertexShader(r.program->vs))||
    FAILED(device->SetPixelShader(r.program->ps)))return false;
 const auto& patch=s.patches[patchIndex];float c[7][4]{};
 for(unsigned i=0;i<4;++i){
  const bool active=i<patch.count;const auto& layer=patch.layers[active?i:0];
  c[0][i]=active?layer.uv:1;c[1][i]=active?layer.scale:0;c[2][i]=active?layer.offset:0;c[3][i]=active?1.f:0.f;
  if(FAILED(device->SetTexture(i,r.textures[layer.diffuse-1]->texture))||
     FAILED(device->SetTexture(i+4,r.textures[layer.height-1]->texture)))return false;
 }
 c[4][0]=float(sx*8+patchIndex%8);c[4][1]=float(sy*8+patchIndex/8);
 c[4][2]=float(patchIndex%8);c[4][3]=float(patchIndex/8);
 c[5][0]=s.modern?1.f:0.f;c[5][1]=fog?1.f:0.f;
 c[6][0]=float((fogColor>>16)&255)/255;c[6][1]=float((fogColor>>8)&255)/255;c[6][2]=float(fogColor&255)/255;c[6][3]=1;
 if(FAILED(device->SetPixelShaderConstantF(0,&c[0][0],7))||
    FAILED(device->SetTexture(8,r.mask->texture))||FAILED(device->SetTexture(9,r.tint->texture)))return false;
 for(DWORD i=0;i<10;++i){
  const DWORD filter=i==9?D3DTEXF_POINT:D3DTEXF_LINEAR,address=i<8?D3DTADDRESS_WRAP:D3DTADDRESS_CLAMP;
  if(FAILED(device->SetSamplerState(i,D3DSAMP_ADDRESSU,address))||FAILED(device->SetSamplerState(i,D3DSAMP_ADDRESSV,address))||
     FAILED(device->SetSamplerState(i,D3DSAMP_MINFILTER,filter))||FAILED(device->SetSamplerState(i,D3DSAMP_MAGFILTER,filter))||
     FAILED(device->SetSamplerState(i,D3DSAMP_MIPFILTER,i<8?D3DTEXF_LINEAR:D3DTEXF_NONE))||
     FAILED(device->SetSamplerState(i,D3DSAMP_SRGBTEXTURE,FALSE))||
     FAILED(device->SetSamplerState(i,D3DSAMP_MAXMIPLEVEL,0)))return false;
 }
 {
  D3DXMATRIX world,view,projection,wv,wvp;
  STATEMANAGER.GetTransform(D3DTS_WORLD,&world);STATEMANAGER.GetTransform(D3DTS_VIEW,&view);STATEMANAGER.GetTransform(D3DTS_PROJECTION,&projection);
  D3DXMatrixMultiply(&wv,&world,&view);D3DXMatrixMultiply(&wvp,&wv,&projection);
  if(softwareWvp)wvp=*softwareWvp;
  const float viewZ[4]={wv._13,wv._23,wv._33,wv._43},fogParams[4]={fogNear,fogFar,fog?1.f:0.f,softwareWvp?1.f:0.f};
  if(FAILED(device->SetVertexShaderConstantF(0,&wvp._11,4))||FAILED(device->SetVertexShaderConstantF(4,viewZ,1))||
     FAILED(device->SetVertexShaderConstantF(5,fogParams,1)))return false;
 }
 return SUCCEEDED(device->DrawIndexedPrimitive(primitive,0,0,vertices,0,primitives));
}
}
