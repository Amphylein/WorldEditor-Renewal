// GPL-3.0. Authoring/visual preview only, not a second gameplay runtime.
#pragma once
#include <array>
#include <cmath>
#include <iomanip>
#include <locale>
#include <sstream>
#include <string>
#include <vector>

namespace AmphyEditor::TransportDraft {
using Point = std::array<float,3>;
struct Stop { Point xyz{}; float dwell=0; bool boarding=false; };
struct Draft {
    std::string map;
    int mapIndex=9001, id=1, kind=0;
    unsigned propertyCrc=0;
    float speed=600.f;
    bool loop=true, visible=true, playing=false, physical=false;
    Point halfExtentsCm{200,200,20};
    double preview=0;
    std::vector<Stop> stops;
};
inline Draft& Current(){ static Draft draft; return draft; }
inline bool PlainMap(const std::string& value){
    return !value.empty() && value.size()<=120 &&
        value.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")==std::string::npos;
}
inline bool Finite(Point p){
    for(float v:p)if(!std::isfinite(v)||std::abs(v)>100000000.f)return false;
    return true;
}
inline double Distance(Point a,Point b){
    const double x=double(a[0])-b[0],y=double(a[1])-b[1],z=double(a[2])-b[2];
    return std::sqrt(x*x+y*y+z*z);
}
inline const char* Kind(int k){
    static constexpr const char* names[]={"airship","ship","elevator","platform","flight"};
    return k>=0&&k<5?names[k]:nullptr;
}
inline bool Validate(const Draft& d,std::string& error){
    error.clear();
    if(!PlainMap(d.map)||d.id<=0||d.mapIndex<=0||!Kind(d.kind)||
       !std::isfinite(d.speed)||d.speed<1.f||d.speed>100000.f||
       d.stops.size()<2||d.stops.size()>128){
        error="Map, ID, type, speed or waypoint count is invalid (2-128).";return false;
    }
    if(!Finite(d.halfExtentsCm)||d.halfExtentsCm[0]<60||d.halfExtentsCm[1]<60||
       d.halfExtentsCm[2]<5||d.halfExtentsCm[0]>5000||d.halfExtentsCm[1]>5000||d.halfExtentsCm[2]>500){
        error="Invalid test deck half extents (X/Y 60-5000, Z 5-500 cm).";return false;
    }
    for(size_t i=0;i<d.stops.size();++i){
        const auto& s=d.stops[i];
        if(!Finite(s.xyz)||!std::isfinite(s.dwell)||s.dwell<0||s.dwell>86400.f||
           (s.boarding&&s.dwell<=0)){
            error="Invalid waypoint coordinates, dwell or boarding without a halt.";return false;
        }
        if(i&&Distance(d.stops[i-1].xyz,s.xyz)<1.){
            error="Adjacent waypoints must be at least one cm apart.";return false;
        }
    }
    if(d.loop&&Distance(d.stops.back().xyz,d.stops.front().xyz)<1.){
        error="Loop closes automatically; remove the duplicate final point.";return false;
    }
    return true;
}
inline double Travel(const Draft& d,size_t to){
    if(to==0&&!d.loop)return 1.;
    const size_t from=to?to-1:d.stops.size()-1;
    return Distance(d.stops[from].xyz,d.stops[to].xyz)/d.speed;
}
inline double Duration(const Draft& d){
    double total=0;
    for(size_t i=0;i<d.stops.size();++i){
        total+=d.stops[i].dwell;
        if(i||d.loop)total+=Travel(d,i);
    }
    return total;
}
// Preview is purely an authoring ruler using linear travel seconds, not Jolt.
// M9 remains responsible for actual physical route movement and passengers.
inline Point Sample(const Draft& d,double time){
    if(d.stops.empty())return {};
    std::string error;
    if(!Validate(d,error)||!std::isfinite(time)||time<=0)return d.stops.front().xyz;
    const auto duration=Duration(d);
    if(d.loop)time=std::fmod(time,duration);
    for(size_t i=0;i<d.stops.size();++i){
        const auto& from=d.stops[i];
        if(time<=from.dwell)return from.xyz;
        time-=from.dwell;
        if(i+1==d.stops.size()&&!d.loop)return from.xyz;
        const size_t next=(i+1)%d.stops.size();
        const double travel=Travel(d,next);
        if(time<=travel){
            Point p{};const double alpha=time/travel;
            for(size_t axis=0;axis<3;++axis)
                p[axis]=float(double(from.xyz[axis])+(double(d.stops[next].xyz[axis])-from.xyz[axis])*alpha);
            return p;
        }
        time-=travel;
    }
    return d.loop?d.stops.front().xyz:d.stops.back().xyz;
}
inline bool Json(const Draft& d,std::string& output,std::string& error){
    if(!Validate(d,error))return false;
    std::ostringstream s;s.imbue(std::locale::classic());s<<std::setprecision(17);
    s<<"{\n  \"schemaVersion\": 1,\n  \"draftOnly\": true,\n  \"mapName\": \""<<d.map
     <<"\",\n  \"mapIndex\": "<<d.mapIndex<<",\n  \"transportId\": "<<d.id
     <<",\n  \"kind\": \""<<Kind(d.kind)<<"\",\n  \"propertyCrc\": "<<d.propertyCrc
     <<",\n  \"units\": \"cm\",\n  \"coordinateSystem\": \"map-local-z-up\",\n"
     <<"  \"interpolation\": \"linear\",\n  \"speedCmPerSecond\": "<<d.speed
     <<",\n  \"halfExtentsCm\": ["<<d.halfExtentsCm[0]<<", "<<d.halfExtentsCm[1]<<", "<<d.halfExtentsCm[2]<<"]"
     <<",\n  \"loop\": "<<(d.loop?"true":"false")<<",\n  \"route\": [\n";
    for(size_t i=0;i<d.stops.size();++i){
        const auto& p=d.stops[i];
        s<<"    {\"positionCm\": ["<<p.xyz[0]<<", "<<p.xyz[1]<<", "<<p.xyz[2]
         <<"], \"rotation\": [0, 0, 0, 1], \"travelSeconds\": "<<Travel(d,i)
         <<", \"dwellSeconds\": "<<p.dwell<<", \"permitsBoarding\": "<<(p.boarding?"true":"false")<<"}";
        if(i+1<d.stops.size())s<<",";
        s<<"\n";
    }
    s<<"  ]\n}\n";output=s.str();return true;
}
}
