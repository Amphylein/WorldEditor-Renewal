// GPL-3.0. W14B visual heading and safe draft replacement.
#pragma once
#include "TransportRouteDraft.h"
#include "SafeFileOutput.h"
#include <fstream>
namespace AmphyEditor::TransportDraft {
// Map Y is negated for rendering, and Granny's SetRotation(float) is Z yaw.
// A model facing +X at zero rotation needs no correction.
inline float LegYaw(const Draft& d,size_t from,size_t to,float fallback){
    const auto& a=d.stops[from].xyz;const auto& b=d.stops[to].xyz;
    const double x=double(b[0])-a[0],y=double(b[1])-a[1];
    if(std::hypot(x,y)<.001)return fallback;
    return static_cast<float>(std::atan2(-y,x)*180./3.14159265358979323846);
}
inline float RouteYaw(const Draft& d,size_t segment,bool moving,bool arrived){
    const size_t count=d.stops.size();if(count<2||segment>=count)return 0.f;
    size_t from=segment;
    if(!moving&&arrived)from=(segment+count-1)%count;
    // At a purely vertical segment keep the preceding horizontal heading.
    for(size_t n=0;n<count;++n){
        if(!d.loop&&from+1>=count){if(!from)break;--from;continue;}
        const float yaw=LegYaw(d,from,(from+1)%count,(std::numeric_limits<float>::quiet_NaN)());
        if(std::isfinite(yaw))return yaw;
        if(!d.loop&&from==0)break;
        from=(from+count-1)%count;
    }
    // A route beginning vertically may look toward its first horizontal leg.
    for(size_t i=0;i+1<count;++i){
        const float yaw=LegYaw(d,i,i+1,(std::numeric_limits<float>::quiet_NaN)());
        if(std::isfinite(yaw))return yaw;
    }
    return 0.f;
}
inline float PreviewYaw(const Draft& d,double time){
    std::string error;if(!Validate(d,error)||!std::isfinite(time))return 0.f;
    time=(std::max)(0.,time);const double total=Duration(d);
    if(d.loop)time=std::fmod(time,total);
    for(size_t i=0;i<d.stops.size();++i){
        if(time<d.stops[i].dwell||(!d.loop&&i+1==d.stops.size()))
            return RouteYaw(d,i,false,i!=0||d.loop);
        time-=d.stops[i].dwell;
        const double leg=Travel(d,(i+1)%d.stops.size());
        if(time<leg)return RouteYaw(d,i,true,false);
        time-=leg;
    }
    return RouteYaw(d,d.loop?0:d.stops.size()-1,false,true);
}
// Existing route ID is replaced only after a complete new write. Preserve
// the previous contents as .bak; refuse reparse points, directories and
// unexpected file errors rather than following an arbitrary destination.
inline bool SaveDraft(const Draft& d,std::string& filename,std::string& error){
    std::string json;if(!Json(d,json,error))return false;
    const auto dir=std::filesystem::path(d.map);
    const DWORD dirAttr=GetFileAttributesW(dir.c_str());
    if(dirAttr==INVALID_FILE_ATTRIBUTES||!(dirAttr&FILE_ATTRIBUTE_DIRECTORY)||(dirAttr&FILE_ATTRIBUTE_REPARSE_POINT)){
        error="Map folder missing or linked. Save refused.";return false;
    }
    filename=d.map+"/transport-"+std::to_string(d.id)+".draft.json";
    const auto target=std::filesystem::path(filename);
    auto backup=target;backup+=L".bak";
    const DWORD attr=GetFileAttributesW(target.c_str());
    const DWORD targetError=attr==INVALID_FILE_ATTRIBUTES?GetLastError():ERROR_SUCCESS;
    const bool exists=attr!=INVALID_FILE_ATTRIBUTES;
    const auto unsafe=[](DWORD a){return a!=INVALID_FILE_ATTRIBUTES&&(a&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT));};
    if(unsafe(attr)||(!exists&&targetError!=ERROR_FILE_NOT_FOUND)){
        error="Unsafe or inaccessible transport file. Save refused.";return false;
    }
    if(exists){
        const DWORD backAttr=GetFileAttributesW(backup.c_str());
        if(unsafe(backAttr)||(backAttr==INVALID_FILE_ATTRIBUTES&&GetLastError()!=ERROR_FILE_NOT_FOUND)){
            error="Unsafe or inaccessible backup path. Save refused.";return false;
        }
        std::ifstream input(target,std::ios::binary);
        std::string previous(262145,'\0');
        input.read(previous.data(),static_cast<std::streamsize>(previous.size()));
        const auto count=input.gcount();
        if(input.bad()||count<=0||count>262144){error="Cannot back up previous draft. Save refused.";return false;}
        input.close();
        AmphyEditor::SafeFileOutput out{backup};
        FILE* file=out.Get();
        if(!file||fwrite(previous.data(),1,static_cast<size_t>(count),file)!=static_cast<size_t>(count)||!out.Commit(true)){
            error="Backup failed. Previous draft unchanged.";return false;
        }
    }
    AmphyEditor::SafeFileOutput out{target};
    FILE* file=out.Get();
    if(!file||fwrite(json.data(),1,json.size(),file)!=json.size()||!out.Commit(exists)){
        error="Save failed. Previous draft unchanged.";return false;
    }
    error.clear();return true;
}
}
