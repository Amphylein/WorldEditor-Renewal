// GPL-3.0. Portable route heading calculation.
#pragma once
#include "TransportRouteDraft.h"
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
            return RouteYaw(d,i,false,i!=0);
        time-=d.stops[i].dwell;
        const double leg=Travel(d,(i+1)%d.stops.size());
        if(time<leg)return RouteYaw(d,i,true,false);
        time-=leg;
    }
    return RouteYaw(d,d.loop?0:d.stops.size()-1,false,true);
}
}
