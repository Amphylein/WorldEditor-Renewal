// GPL-3.0. Deferred object edits on the existing editor scene, not a second map model.
#pragma once
#include "../DataCtrl/MapManagerAccessor.h"
#include "../DataCtrl/MapAccessorArea.h"
#include "../Scene/SceneMap.h"
#include "../../EterBase/EditorDiagnostics.h"
#include <array>
#include <vector>
#include <cmath>
#include <utility>
namespace AmphyObjectTransform {
inline constexpr WPARAM Command=0x7f01;
struct Entry {
    const CAreaAccessor* area=nullptr;
    DWORD index=0,crc=0;
    std::array<float,7> transform{};
    bool operator==(const Entry& other) const {
        return area==other.area&&index==other.index&&crc==other.crc&&transform==other.transform;
    }
};
using Selection=std::vector<Entry>;
inline bool Capture(CMapManagerAccessor& map,Selection& result){
    result.clear();
    // The existing editor edits all nine loaded areas, not just area 4.
    for(BYTE i=0;i<9;++i){
        CAreaAccessor* area=nullptr;
        if(!map.GetArea(i,&area)||!area)continue;
        for(const auto& item:area->ModernSelectedObjects()){
            CArea::TObjectData* data=nullptr;
            if(result.size()>=4096||!area->GetObjectPointer(item.dwIndex,&data)||!data||data->dwCRC!=item.dwCRC32)return false;
            Entry e{area,item.dwIndex,data->dwCRC,{data->Position.x,data->Position.y,data->Position.z,
                data->m_fHeightBias,data->m_fYaw,data->m_fPitch,data->m_fRoll}};
            for(float v:e.transform)if(!std::isfinite(v))return false;
            result.push_back(e);
        }
    }
    return true;
}
inline float Degrees(float v){const float r=std::fmod(std::round(v),360.f);return r<0?r+360.f:r;}
inline float DeltaAngle(float target,float current){
    const float d=Degrees(target)-std::fmod(current,360.f);
    return std::remainder(d,360.f);
}
struct Request {
    CMapManagerAccessor* map=nullptr;
    unsigned long long generation=0;
    DWORD crc=0;
    bool selected=false,grid=false,random=false;
    float height=0,yaw=0,pitch=0,roll=0,gridCm=100;
    DWORD ambienceCm=1000;
    Selection selection;
};
inline Request pending;
inline LPARAM sequence=0;
inline const char* status="Ready";
inline bool Post(HWND host,UINT message,Request request){
    if(!host||!request.map)return false;
    pending=std::move(request);
    if(sequence==0x7fffffff)sequence=0;
    ++sequence;
    if(!::PostMessageW(host,message,Command,sequence)){
        pending={};status="Could not queue transform";return false;
    }
    status="Transform queued";return true;
}
inline void Execute(LPARAM token,CMapManagerAccessor* map,CSceneMap* scene,bool allowed){
    if(token!=sequence||!pending.map)return;
    Request r=std::move(pending);pending={};
    auto reject=[](const char* reason){status=reason;AmphyEditorDiag::Log("TRANSFORM","Rejected: %s",reason);};
    if(!allowed||!map||!scene||map!=r.map||!map->IsMapReady()||scene->PlaytestActive()||
        scene->PlaytestPreparing()||map->GetCollisionOverlayGeneration()!=r.generation){
        reject("stale map or playtest");return;
    }
    const auto bounded=[](float v,float limit){return std::isfinite(v)&&std::abs(v)<=limit;};
    if(!bounded(r.height,5000)||!bounded(r.yaw,360)||!bounded(r.pitch,360)||!bounded(r.roll,360)){
        reject("invalid transform values");return;
    }
    AmphyEditorDiag::Phase("object transform dispatch");
    if(r.selected){
        Selection actual;
        if(!Capture(*map,actual)||actual.empty()||actual!=r.selection){reject("selection changed");return;}
        if(r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status="No changes";return;}
        AmphyEditorDiag::Log("TRANSFORM","Selected count=%zu dz=%.2f yaw=%.1f pitch=%.1f roll=%.1f",
            actual.size(),r.height,r.yaw,r.pitch,r.roll);
        map->BackupObject();
        if(r.height!=0)map->MoveSelectedObjectHeight(r.height);
        if(r.yaw!=0||r.pitch!=0||r.roll!=0)map->AddSelectedObjectRotation(r.yaw,r.pitch,r.roll);
        map->BackupObjectCurrent();
    }else{
        if(scene->GetCursorRenererPointer()->GetCurrentCRC()!=r.crc||!r.crc||
           !std::isfinite(r.gridCm)||r.gridCm<10||r.gridCm>10000||r.ambienceCm>10000){
            reject("stale cursor or invalid placement settings");return;
        }
        AmphyEditorDiag::Log("TRANSFORM","Placement crc=%lu height=%.2f yaw=%.1f pitch=%.1f roll=%.1f grid=%d gridCm=%.1f random=%d",
            static_cast<unsigned long>(r.crc),r.height,r.yaw,r.pitch,r.roll,int(r.grid),r.gridCm,int(r.random));
        scene->ModernSetPlacementTransform(r.height,Degrees(r.yaw),Degrees(r.pitch),Degrees(r.roll),r.grid,r.gridCm,r.random,r.ambienceCm);
    }
    status="Transform applied";
    AmphyEditorDiag::Log("TRANSFORM","END");
}
}
