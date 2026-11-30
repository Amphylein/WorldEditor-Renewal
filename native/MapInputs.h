// GPL-3.0. Strict map input fingerprint parser, independent of Windows/Jolt.
#pragma once
#include <cstddef>
#include <iomanip>
#include <istream>
#include <locale>
#include <sstream>
#include <string>
#include <vector>
namespace AmphyEditor
{
struct MapInputEntry { std::string name, hash; };
struct MapInputs { std::string map, sceneHash; unsigned width=0,height=0; std::vector<MapInputEntry> files; };
inline bool IsHexHash(const std::string& value){
 return value.size()==64&&value.find_first_not_of("0123456789abcdef")==std::string::npos;
}
inline std::vector<std::string> InputNames(unsigned width,unsigned height){
 std::vector<std::string> names{"Setting.txt","amphy-editor-mode.txt"};
 if(!width||!height||width>64||height>64||width*height>64)return {};
 for(unsigned y=0;y<height;++y)for(unsigned x=0;x<width;++x){
  std::ostringstream sector;sector.imbue(std::locale::classic());
  sector<<std::setfill('0')<<std::setw(6)<<(x*1000+y);
  for(const char* name:{"height.raw","attr.atr","AreaData.txt"})names.push_back(sector.str()+"/"+name);
 }
 return names;
}
inline bool ReadMapInputs(std::istream& in,MapInputs& output){
 in.imbue(std::locale::classic());
 MapInputs next;std::string magic;unsigned version=0;
 if(!(in>>magic>>version>>next.map>>next.width>>next.height>>next.sceneHash)
  ||magic!="AMPHYINPUTS"||version!=1||next.map.empty()||next.map.size()>128
  ||next.map.find_first_not_of("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-")!=std::string::npos
  ||!IsHexHash(next.sceneHash))return false;
 const auto names=InputNames(next.width,next.height);
 if(names.empty())return false;
 for(const auto& name:names){
  MapInputEntry entry;
  if(!(in>>entry.hash>>entry.name)||entry.name!=name||!IsHexHash(entry.hash))return false;
  next.files.push_back(std::move(entry));
 }
 in>>std::ws;if(!in.eof()||in.bad())return false;
 output=std::move(next);return true;
}
}
