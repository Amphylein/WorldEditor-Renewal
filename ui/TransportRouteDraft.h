// GPL-3.0. Authoring/visual preview only, not a second gameplay runtime.
#pragma once
#include <array>
#include <algorithm>
#include <charconv>
#include <limits>
#include <string_view>
#include <cmath>
#include <iomanip>
#include <locale>
#include <sstream>
#include <string>
#include <vector>
#include <utility>

namespace AmphyEditor::TransportDraft {
using Point = std::array<float,3>;
struct Stop { Point xyz{}; float dwell=0; bool boarding=false; };
struct Draft {
    std::string map;
    int mapIndex=9001, id=1, kind=0;
    unsigned propertyCrc=0;
    std::string modelResource; // optional explicit local GR2 resource path, forward slashes
    // The model is a separate preview resource, not a placed static object.
    Point visualOffsetCm{0,0,0};
    float visualYaw=0,visualScale=1;
    // idle, takeoff, flight, landing, stop; -1 = no assigned clip.
    std::array<int,5> clips{-1,-1,-1,-1,-1};
    int previewClip=-1; // transient manual override (edit mode only)
    double animationPreview=0;
    bool showModel=true;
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
inline bool ValidModelResource(const std::string& p){
    if(p.empty())return true;
    if(p.size()>511||p.size()<5||p.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-. /:")!=std::string::npos||
       p.find("..")!=std::string::npos||p.rfind("//",0)==0)return false;
    const auto suffix=p.substr(p.size()-4);
    if(suffix!=".gr2"&&suffix!=".GR2")return false;
    const auto colon=p.find(':');
    return colon==std::string::npos||(colon==1&&p.size()>3&&p[2]=='/'&&p.find(':',2)==std::string::npos);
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
    if(!ValidModelResource(d.modelResource)){error="Invalid GR2 resource path (use local ASCII path).";return false;}
    if(!Finite(d.visualOffsetCm)||!std::isfinite(d.visualYaw)||std::abs(d.visualYaw)>360.f||
       !std::isfinite(d.visualScale)||d.visualScale<.01f||d.visualScale>100.f){
        error="Invalid visual transform.";return false;
    }
    for(int clip:d.clips)if(clip< -1||clip>4095){error="Invalid embedded clip index.";return false;}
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
    s<<"{\n  \"schemaVersion\": 2,\n  \"draftOnly\": true,\n  \"mapName\": \""<<d.map
     <<"\",\n  \"mapIndex\": "<<d.mapIndex<<",\n  \"transportId\": "<<d.id
     <<",\n  \"kind\": \""<<Kind(d.kind)<<"\",\n  \"propertyCrc\": "<<d.propertyCrc
     <<",\n  \"modelResource\": \""<<d.modelResource<<"\""
     <<",\n  \"visualOffsetCm\": ["<<d.visualOffsetCm[0]<<", "<<d.visualOffsetCm[1]<<", "<<d.visualOffsetCm[2]<<"]"
     <<",\n  \"visualYaw\": "<<d.visualYaw<<",\n  \"visualScale\": "<<d.visualScale
     <<",\n  \"clips\": ["<<d.clips[0]<<", "<<d.clips[1]<<", "<<d.clips[2]<<", "<<d.clips[3]<<", "<<d.clips[4]<<"]"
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
// Strict importer for our own version-1/2 draft format. Field order is fixed;
// unknown versions, keys, escaped strings and edited travel durations fail closed.
// This deliberately is not a general JSON library or a game-server config loader.
namespace Detail {
class Reader {
    std::string_view text;size_t pos=0;
    void Skip(){while(pos<text.size()&&(text[pos]==' '||text[pos]=='\t'||text[pos]=='\r'||text[pos]=='\n'))++pos;}
    static bool Digit(char c){return c>='0'&&c<='9';}
public:
    explicit Reader(std::string_view s):text(s){}
    bool Take(char c){Skip();if(pos>=text.size()||text[pos]!=c)return false;++pos;return true;}
    bool Literal(std::string_view s){Skip();if(text.substr(pos,s.size())!=s)return false;pos+=s.size();return true;}
    bool End(){Skip();return pos==text.size();}
    bool String(std::string& value){
        if(!Take('"'))return false;
        const size_t start=pos;
        while(pos<text.size()&&text[pos]!='"'){
            const auto c=static_cast<unsigned char>(text[pos]);
            if(c<32||c>126||c=='\\')return false;
            ++pos;
        }
        if(pos>=text.size())return false;
        value=std::string(text.substr(start,pos-start));++pos;return true;
    }
    bool Key(std::string_view key){std::string value;return String(value)&&value==key&&Take(':');}
    bool Next(std::string_view key){return Take(',')&&Key(key);}
    bool Number(double& value){
        Skip();const size_t start=pos;
        if(pos<text.size()&&text[pos]=='-')++pos;
        if(pos==text.size()||!Digit(text[pos]))return false;
        if(text[pos]=='0')++pos;
        else while(pos<text.size()&&Digit(text[pos]))++pos;
        if(pos<text.size()&&text[pos]=='.'){
            ++pos;const size_t digits=pos;
            while(pos<text.size()&&Digit(text[pos]))++pos;
            if(digits==pos)return false;
        }
        if(pos<text.size()&&(text[pos]=='e'||text[pos]=='E')){
            ++pos;if(pos<text.size()&&(text[pos]=='+'||text[pos]=='-'))++pos;
            const size_t digits=pos;while(pos<text.size()&&Digit(text[pos]))++pos;
            if(digits==pos)return false;
        }
        const char* end=text.data()+pos;
        const auto result=std::from_chars(text.data()+start,end,value,std::chars_format::general);
        return result.ec==std::errc{}&&result.ptr==end&&std::isfinite(value);
    }
    bool Float(float& value){
        double n=0;if(!Number(n)||std::abs(n)>100000000.)return false;
        value=static_cast<float>(n);return true;
    }
    bool Unsigned(unsigned& value){
        double n=0;if(!Number(n)||n<0||n>double((std::numeric_limits<unsigned>::max)())||std::floor(n)!=n)return false;
        value=static_cast<unsigned>(n);return true;
    }
    bool ClipIndex(int& value){
        double n=0;if(!Number(n)||n< -1||n>4095||std::floor(n)!=n)return false;
        value=static_cast<int>(n);return true;
    }
    bool Clips(std::array<int,5>& values){
        if(!Take('['))return false;
        for(size_t i=0;i<values.size();++i)if((i&&!Take(','))||!ClipIndex(values[i]))return false;
        return Take(']');
    }
    bool PositiveInt(int& value){
        unsigned n=0;if(!Unsigned(n)||!n||n>static_cast<unsigned>((std::numeric_limits<int>::max)()))return false;
        value=static_cast<int>(n);return true;
    }
    bool Bool(bool& value){
        if(Literal("true")){value=true;return true;}
        if(Literal("false")){value=false;return true;}return false;
    }
    bool Vec(Point& p){return Take('[')&&Float(p[0])&&Take(',')&&Float(p[1])&&Take(',')&&Float(p[2])&&Take(']');}
    bool Identity(){
        double a=0,b=0,c=0,d=0;
        return Take('[')&&Number(a)&&Take(',')&&Number(b)&&Take(',')&&Number(c)&&Take(',')&&Number(d)&&Take(']')&&
               a==0&&b==0&&c==0&&d==1;
    }
};
}
inline bool ReadJson(std::string_view json,const std::string& expectedMap,Draft& output,std::string& error){
    error.clear();
    auto fail=[&](const char* message){error=message;return false;};
    if(json.empty()||json.size()>262144||!PlainMap(expectedMap))return fail("Invalid or oversized draft.");
    Detail::Reader r(json);Draft d;unsigned version=0;bool draftOnly=false;
    std::string kind,units,coord,interpolation;
    if(!r.Take('{')||!r.Key("schemaVersion")||!r.Unsigned(version)||(version!=1&&version!=2)||
       !r.Next("draftOnly")||!r.Bool(draftOnly)||!draftOnly||
       !r.Next("mapName")||!r.String(d.map)||d.map!=expectedMap||
       !r.Next("mapIndex")||!r.PositiveInt(d.mapIndex)||
       !r.Next("transportId")||!r.PositiveInt(d.id)||
       !r.Next("kind")||!r.String(kind)||
       !r.Next("propertyCrc")||!r.Unsigned(d.propertyCrc))
        return fail("Unsupported draft format, version or map. Use the original exported field order.");
    if(version==2&&(!r.Next("modelResource")||!r.String(d.modelResource)||!r.Next("visualOffsetCm")||!r.Vec(d.visualOffsetCm)||
       !r.Next("visualYaw")||!r.Float(d.visualYaw)||!r.Next("visualScale")||!r.Float(d.visualScale)||
       !r.Next("clips")||!r.Clips(d.clips)))return fail("Invalid visual or embedded clip configuration.");
    if(!r.Next("units")||!r.String(units)||units!="cm"||
       !r.Next("coordinateSystem")||!r.String(coord)||coord!="map-local-z-up"||
       !r.Next("interpolation")||!r.String(interpolation)||interpolation!="linear"||
       !r.Next("speedCmPerSecond")||!r.Float(d.speed)||
       !r.Next("halfExtentsCm")||!r.Vec(d.halfExtentsCm)||
       !r.Next("loop")||!r.Bool(d.loop)||!r.Next("route")||!r.Take('['))
        return fail("Unsupported draft format, version or map. Use the original exported field order.");
    d.kind=-1;for(int k=0;k<5;++k)if(kind==Kind(k)){d.kind=k;break;}
    std::vector<double> travel;
    if(!r.Take(']'))for(;;){
        if(d.stops.size()>=128)return fail("Too many waypoints.");
        Stop stop;double seconds=0;
        if(!r.Take('{')||!r.Key("positionCm")||!r.Vec(stop.xyz)||
           !r.Next("rotation")||!r.Identity()||
           !r.Next("travelSeconds")||!r.Number(seconds)||seconds<=0||
           !r.Next("dwellSeconds")||!r.Float(stop.dwell)||
           !r.Next("permitsBoarding")||!r.Bool(stop.boarding)||!r.Take('}'))
            return fail("Invalid waypoint or non-identity rotation.");
        d.stops.push_back(stop);travel.push_back(seconds);
        if(r.Take(']'))break;
        if(!r.Take(','))return fail("Expected waypoint separator.");
    }
    if(!r.Take('}')||!r.End())return fail("Unexpected trailing content.");
    if(!Validate(d,error))return false;
    for(size_t i=0;i<travel.size();++i){
        const double expected=Travel(d,i);
        if(std::abs(travel[i]-expected)>1.e-6+std::abs(expected)*1.e-7)
            return fail("Travel duration disagrees with route speed and distance.");
    }
    output=std::move(d);return true;
}

// Timeline metadata for the visual preview. The physics runtime publishes
// its own authoritative phase timing in Playtest instead of using this ruler.
struct VisualPhase { bool moving=false, arrived=false; double elapsed=0, duration=0; bool departing=true, landing=true; };
inline VisualPhase PreviewPhase(const Draft& d,double time){
    std::string error;
    if(!Validate(d,error)||!std::isfinite(time))return {};
    time=(std::max)(0.,time);
    const double total=Duration(d);
    const bool wrapped=d.loop&&time>=total;
    if(d.loop)time=std::fmod(time,total);
    for(size_t i=0;i<d.stops.size();++i){
        const auto& stop=d.stops[i];
        if(time<stop.dwell||(!d.loop&&i+1==d.stops.size()))
            return {false,wrapped||i!=0,time,stop.dwell};
        time-=stop.dwell;
        const double travel=Travel(d,(i+1)%d.stops.size());
        if(time<travel){
            const size_t next=(i+1)%d.stops.size();
            return {true,false,time,travel,i==0||stop.dwell>0,d.stops[next].dwell>0||(!d.loop&&next+1==d.stops.size())};
        }
        time-=travel;
    }
    return {false,true,0,0};
}
enum ClipSlot { IdleClip, TakeoffClip, FlightClip, LandingClip, StopClip };
struct ClipSample { int clip=-1; double seconds=0; bool once=false; };
// Clip selection is based on route time, not render FPS. Landing receives
// the last part of the movement interval; takeoff never extends route time.
template<class DurationFn>
inline ClipSample SelectClip(const Draft& d,VisualPhase p,DurationFn duration){
    auto length=[&](int slot){const int clip=d.clips[slot];const double n=clip>=0?duration(clip):0.;return std::isfinite(n)&&n>0?n:0.;};
    auto loop=[&](int slot,double seconds)->ClipSample{
        const double n=length(slot);return n>0?ClipSample{d.clips[slot],std::fmod((std::max)(0.,seconds),n),false}:ClipSample{};
    };
    if(p.moving){
        const double landing=p.landing?(std::min)(length(LandingClip),p.duration):0.;
        const double takeoff=p.departing?(std::min)(length(TakeoffClip),(std::max)(0.,p.duration-landing)):0.;
        if(takeoff>0&&p.elapsed<takeoff)
            return {d.clips[TakeoffClip],p.elapsed,true};
        if(landing>0&&p.elapsed>=p.duration-landing)
            return {d.clips[LandingClip],(std::max)(0.,p.elapsed-(p.duration-landing)),true};
        auto clip=loop(FlightClip,p.elapsed-takeoff);
        return clip.clip>=0?clip:loop(IdleClip,p.elapsed);
    }
    const double stop=p.arrived?length(StopClip):0.;
    if(stop>0&&p.elapsed<stop)return {d.clips[StopClip],p.elapsed,true};
    return loop(IdleClip,p.elapsed-stop);
}
}
