// GPL-3.0. Optional compiler-generated correspondence, not persistent map IDs.
#pragma once
#include "MapInputs.h"
#include <array>
#include <bit>
#include <charconv>
#include <utility>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <vector>
namespace AmphyEditor {
struct LiveInstanceRow { std::uint32_t id=0,crc=0,asset=0,cell=0; float scale=1.f; };
struct LiveInstanceIndex {
 unsigned width=0,height=0,version=1;
 std::vector<LiveInstanceRow> rows;
};
inline bool ReadLiveUnsigned(std::istream& in,std::uint32_t& value){
 std::string token;
 if(!(in>>token)||token.empty()||token.size()>10||token.find_first_not_of("0123456789")!=std::string::npos)return false;
 const auto result=std::from_chars(token.data(),token.data()+token.size(),value);
 return result.ec==std::errc{}&&result.ptr==token.data()+token.size();
}
inline bool ReadLiveScale(std::istream& in,float& scale){
 std::string token;
 if(!(in>>token)||token.size()!=16||token.compare(0,8,"scale32="))return false;
 std::uint32_t bits=0;
 for(unsigned i=8;i<16;++i){
  const char c=token[i];
  if(c>='0'&&c<='9')bits=(bits<<4)|unsigned(c-'0');
  else if(c>='a'&&c<='f')bits=(bits<<4)|unsigned(c-'a'+10);
  else return false;
 }
 const float value=std::bit_cast<float>(bits);
 if(!std::isfinite(value)||value<0.01f||value>100.f)return false;
 scale=value;return true;
}
inline bool ReadLiveInstanceIndex(std::istream& in,const MapInputs& inputs,const std::string& inputHash,LiveInstanceIndex& output){
 in.imbue(std::locale::classic());
 std::string magic,scene,source;unsigned version=0,width=0,height=0,count=0;
 if(!(in>>magic>>version>>scene>>source>>width>>height>>count)||
    magic!="AMPHYINSTANCES"||(version!=1&&version!=2)||scene!=inputs.sceneHash||source!=inputHash||
    !IsHexHash(scene)||!IsHexHash(source)||width!=inputs.width||height!=inputs.height||
    !width||!height||width>64||height>64||width*height>64||count>100000)return false;
 LiveInstanceIndex next;next.width=width;next.height=height;next.version=version;
 next.rows.reserve(count);std::map<std::uint32_t,std::uint32_t> crcAssets,assetCrcs;
 const auto sectors=width*height;
 for(unsigned i=0;i<count;++i){
  LiveInstanceRow r;
  if(!ReadLiveUnsigned(in,r.id)||!ReadLiveUnsigned(in,r.crc)||!ReadLiveUnsigned(in,r.asset)||!ReadLiveUnsigned(in,r.cell)||r.id!=sectors+i+1||!r.crc||
     r.asset<=sectors||r.asset>sectors+10000||!r.cell||r.cell>sectors)return false;
  if(version==2&&!ReadLiveScale(in,r.scale))return false;
  const auto a=crcAssets.emplace(r.crc,r.asset),b=assetCrcs.emplace(r.asset,r.crc);
  if(a.first->second!=r.asset||b.first->second!=r.crc)return false;
  next.rows.push_back(r);
 }
 in>>std::ws;if(!in.eof()||in.bad())return false;
 output=std::move(next);return true;
}
inline bool SameLivePose(const float* a,const float* b){
 for(int i=0;i<7;++i)if(!std::isfinite(a[i])||!std::isfinite(b[i]))return false;
 // 0.25 cm covers float quantization at the largest supported map size.
 // If several objects satisfy the tolerance, the caller must reject.
 for(int i=0;i<3;++i)if(std::abs(a[i]-b[i])>.25f)return false;
 double dot=0,aa=0,bb=0;
 for(int i=3;i<7;++i){dot+=double(a[i])*b[i];aa+=double(a[i])*a[i];bb+=double(b[i])*b[i];}
 return aa>.999&&aa<1.001&&bb>.999&&bb<1.001&&std::abs(dot)/std::sqrt(aa*bb)>1.-1e-7;
}
inline unsigned LiveCell(float x,float y,unsigned width,unsigned height){
 if(!std::isfinite(x)||!std::isfinite(y)||!width||!height||width>64||height>64||
    x<0||y<0||x>=width*25600.f||y>=height*25600.f)return 0;
 return (static_cast<unsigned>(y)/25600u)*width+static_cast<unsigned>(x)/25600u+1;
}
}
