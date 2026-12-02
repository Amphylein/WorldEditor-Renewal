#pragma once
// Portable, bounded reader for bound WSPL v1. No D3D or platform dependencies.
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>
#include <utility>
namespace wow_splat {
constexpr std::size_t Side=258, Pixels=Side*Side, MaxBytes=8+Pixels+255*(2+1024)+16+255*(4+Pixels);
struct Plane { std::uint8_t index; std::vector<std::uint8_t> alpha; };
inline std::uint16_t u16(const std::uint8_t* p) { return std::uint16_t(p[0]) | (std::uint16_t(p[1])<<8); }
inline std::string canonical(std::string s) {
 for(auto& c:s) { if(c=='\\')c='/'; else if(c>='A'&&c<='Z')c=char(c-'A'+'a'); }
 return s;
}
inline bool decode(const std::uint8_t* bytes,std::size_t size,unsigned x,unsigned y,
 const std::uint8_t* tile,const std::vector<std::string>& paths,std::vector<Plane>& result) {
 result.clear();
 if(!bytes||!tile||size<8+Pixels+16||size>MaxBytes||paths.empty()||paths.size()>255||
    std::memcmp(bytes,"WSB1",4)||u16(bytes+4)!=1||u16(bytes+6)!=paths.size())return false;
 if(std::memcmp(bytes+8,tile,Pixels))return false;
 std::size_t p=8+Pixels;
 for(const auto& path:paths) {
  if(size-p<2)return false;
  const auto n=u16(bytes+p);p+=2;
  if(!n||n>1024||size-p<n||canonical(std::string(reinterpret_cast<const char*>(bytes+p),n))!=canonical(path))return false;
  p+=n;
 }
 if(size-p<16||std::memcmp(bytes+p,"WSPL",4)||u16(bytes+p+4)!=1||
    u16(bytes+p+6)!=x||u16(bytes+p+8)!=y||u16(bytes+p+10)!=Side||u16(bytes+p+12)!=Side)return false;
 const auto count=u16(bytes+p+14);p+=16;
 if(!count||count>paths.size()||size-p!=std::size_t(count)*(4+Pixels))return false;
 // Every sample must have at least one opaque contribution. This prevents
 // incomplete masks from being accepted as a valid replacement.
 std::vector<std::uint8_t> covered(Pixels,0);
 std::vector<Plane> planes;planes.reserve(count);
 unsigned last=0;
 for(unsigned i=0;i<count;++i) {
  const unsigned index=bytes[p];
  if(index<=last||index>paths.size()||bytes[p+1]||bytes[p+2]||bytes[p+3])return false;
  last=index;p+=4;
  Plane plane{static_cast<std::uint8_t>(index),std::vector<std::uint8_t>(bytes+p,bytes+p+Pixels)};
  bool any=false;
  for(std::size_t j=0;j<Pixels;++j){if(plane.alpha[j])any=true;if(plane.alpha[j]==255)covered[j]=1;}
  if(!any)return false;
  planes.push_back(std::move(plane));p+=Pixels;
 }
 for(auto b:covered)if(!b)return false;
 result.swap(planes);return true;
}
// Include conservative support for existing 3x3 prefilter and 5 mip levels.
// Patch interior is 32 native tile texels. Coordinates include one-cell gutter.
inline bool touchesPatch(const Plane& plane,unsigned px,unsigned py) {
 if(px>=8||py>=8||plane.alpha.size()!=Pixels)return false;
 const int x0=int(px)*32+1,y0=int(py)*32+1;
 const int left=x0>18?x0-18:0,top=y0>18?y0-18:0;
 const int right=x0+31+18<257?x0+31+18:257,bottom=y0+31+18<257?y0+31+18:257;
 for(int y=top;y<=bottom;++y)for(int x=left;x<=right;++x)if(plane.alpha[std::size_t(y)*Side+x])return true;
 return false;
}
}
