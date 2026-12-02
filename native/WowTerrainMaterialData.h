#pragma once
// Portable bounded WMT1 / WTX1 reader; no Direct3D or platform dependencies.
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>
#include <utility>
namespace wow_material {
constexpr std::size_t Header=20,TileBytes=258*258,PatchBytes=68,PatchCount=64;
constexpr unsigned MaskW=512,MaskH=512,TintW=128,TintH=256;
constexpr std::size_t MaskBytes=MaskW*MaskH*4,TintBytes=TintW*TintH*4;
constexpr std::size_t MaxSectorBytes=Header+TileBytes+255*(2+160)+PatchCount*PatchBytes+MaskBytes+TintBytes;
constexpr std::size_t MaxTextureBytes=384u*1024u*1024u;
inline std::uint16_t u16(const std::uint8_t* p) { return std::uint16_t(p[0])|(std::uint16_t(p[1])<<8); }
inline std::uint32_t u32(const std::uint8_t* p) { return std::uint32_t(p[0])|(std::uint32_t(p[1])<<8)|(std::uint32_t(p[2])<<16)|(std::uint32_t(p[3])<<24); }
inline float f32(const std::uint8_t* p) { const auto bits=u32(p);float f;std::memcpy(&f,&bits,4);return f; }
struct Layer { unsigned diffuse=0,height=0;float uv=0,scale=0,offset=0; };
struct Patch { unsigned count=0;std::array<Layer,4> layers{}; };
struct Sector { bool valid=false,modern=false;std::vector<std::string> paths;std::array<Patch,PatchCount> patches{};std::vector<std::uint8_t> mask,tint; };
struct Texture { unsigned width=0,height=0;std::vector<std::size_t> offsets; };
inline bool materialPath(const std::string& p) {
 const std::string prefix="d:/ymir work/wow/terrain_materials/mat_";
 if(p.size()<prefix.size()+1+1+64+4||p.size()>160||p.compare(0,prefix.size(),prefix))return false;
 auto at=prefix.size();const auto first=at;
 while(at<p.size()&&p[at]>='0'&&p[at]<='9')++at;
 if(at==first||at-first>10||at>=p.size()||p[at++]!='_'||p.size()-at!=68)return false;
 for(unsigned i=0;i<64;++i){const char c=p[at+i];if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')))return false;}
 return p.compare(at+64,4,".wtx")==0;
}
inline bool decodeSector(const std::uint8_t* b,std::size_t n,unsigned x,unsigned y,const std::uint8_t* tile,Sector& result) {
 result=Sector{};
 if(!b||!tile||n<Header+TileBytes+PatchCount*PatchBytes+MaskBytes+TintBytes||n>MaxSectorBytes||
    std::memcmp(b,"WMT1",4)||u16(b+4)!=1||u16(b+6)!=x||u16(b+8)!=y||u16(b+10)>1||
    !u16(b+12)||u16(b+12)>255||u16(b+14)!=PatchCount||u16(b+16)!=MaskW||u16(b+18)||
    std::memcmp(b+Header,tile,TileBytes))return false;
 Sector s;s.modern=u16(b+10)!=0;const unsigned count=u16(b+12);std::size_t p=Header+TileBytes;
 for(unsigned i=0;i<count;++i){
  if(n-p<2)return false;
  const auto len=u16(b+p);p+=2;
  if(!len||len>160||n-p<len)return false;
  std::string name(reinterpret_cast<const char*>(b+p),len);p+=len;
  if(!materialPath(name))return false;
  for(const auto& old:s.paths)if(old==name)return false;
  s.paths.push_back(std::move(name));
 }
 if(n-p!=PatchCount*PatchBytes+MaskBytes+TintBytes)return false;
 for(auto& patch:s.patches){
  patch.count=b[p];if(!patch.count||patch.count>4||b[p+1]||b[p+2]||b[p+3])return false;p+=4;
  for(unsigned i=0;i<4;++i,p+=16){
   if(i>=patch.count){for(unsigned j=0;j<16;++j)if(b[p+j])return false;continue;}
   auto& l=patch.layers[i];l.diffuse=u16(b+p);l.height=u16(b+p+2);l.uv=f32(b+p+4);l.scale=f32(b+p+8);l.offset=f32(b+p+12);
   if(!l.diffuse||l.diffuse>count||!l.height||l.height>count||!std::isfinite(l.uv)||l.uv<=0||l.uv>8||
      !std::isfinite(l.scale)||std::abs(l.scale)>1e6f||!std::isfinite(l.offset)||std::abs(l.offset)>1e6f)return false;
   if(!s.modern&&(l.height!=l.diffuse||l.scale!=0||l.offset!=1))return false;
  }
 }
 s.mask.assign(b+p,b+p+MaskBytes);p+=MaskBytes;s.tint.assign(b+p,b+p+TintBytes);s.valid=true;result=std::move(s);return true;
}
inline bool decodeTexture(const std::uint8_t* b,std::size_t n,Texture& result) {
 result=Texture{};
 if(!b||n<Header||n>MaxTextureBytes||std::memcmp(b,"WTX1",4)||u16(b+4)!=1||u32(b+16))return false;
 unsigned w=u32(b+8),h=u32(b+12),mips=u16(b+6);
 if(!w||!h||w>8192||h>8192||!mips||mips>14)return false;
 Texture t;t.width=w;t.height=h;std::size_t p=Header;
 for(unsigned i=0;i<mips;++i){
  const std::size_t bytes=std::size_t(w)*h*4;
  if(n-p<bytes)return false;
  t.offsets.push_back(p);p+=bytes;
  if(w==1&&h==1){if(i+1!=mips||p!=n)return false;result=std::move(t);return true;}
  w=w>1?w/2:1;h=h>1?h/2:1;
 }
 return false;
}
}
