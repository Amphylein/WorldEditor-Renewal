// GPL-3.0. WorldEditor-only visual instance; no static placement or collision.
#pragma once
#include "TransportRouteDraft.h"
#include "../../EterGrnLib/Thing.h"
#include "../../EterGrnLib/ThingInstance.h"
#include "../../EterLib/ResourceManager.h"
#include "../../GameLib/Property.h"
#include "../../GameLib/PropertyManager.h"
#include <memory>

namespace AmphyEditor::TransportDraft {
inline CGraphicThing* ResolveModel(const Draft& d,std::string& error){
    error.clear();std::string path=d.modelResource;
    if(path.empty()){
        if(!d.propertyCrc){error="Choose a GR2 path or enter its building property CRC.";return nullptr;}
        CProperty* property=nullptr;prt::TPropertyBuilding building{};
        if(!CPropertyManager::Instance().Get(d.propertyCrc,&property)||!property||
           !prt::PropertyBuildingStringToData(property,&building)){
            error="Building property CRC not found.";return nullptr;
        }
        path=building.strFileName;
    }else if(!ValidModelResource(path)){error="Invalid GR2 path.";return nullptr;}
    if(path.size()<4||_stricmp(path.c_str()+path.size()-4,".gr2")){
        error="Expected a GR2 resource.";return nullptr;
    }
    auto& rm=CResourceManager::Instance();
    if(!rm.IsFileExist(path.c_str())){error="GR2 resource not found: "+path;return nullptr;}
    auto* res=rm.GetResourcePointer(path.c_str());
    if(!res||!res->IsType(CGraphicThing::Type())){error="Not a Granny model.";return nullptr;}
    return static_cast<CGraphicThing*>(res);
}
struct ClipInfo{std::string name;float duration=0;};
inline std::vector<ClipInfo> ReadClips(const Draft& draft,std::string& error){
    std::vector<ClipInfo> clips;
    auto* thing=ResolveModel(draft,error);if(!thing)return clips;
    CGraphicThing::TRef hold;hold.SetPointer(thing);
    if(!thing->CheckModelIndex(0)){error="GR2 has no usable model.";return clips;}
    const int count=thing->GetMotionCount();
    if(count<0||count>4096){error="Unsupported clip count.";return clips;}
    clips.reserve(static_cast<size_t>(count));
    for(int i=0;i<count;++i){
        const auto* motion=thing->CheckMotionIndex(i)?thing->GetMotionPointer(i):nullptr;
        const char* name=motion?motion->GetName():nullptr;
        clips.push_back({name&&*name?name:("Clip "+std::to_string(i)),motion?motion->GetDuration():0.f});
    }
    if(!thing->HasNativeM2Rig()&&count>0)
        error="Clips listed; deterministic sampling requires the native M2 GR2 rig.";
    return clips;
}
struct VisualDelete{
    void operator()(CGraphicThingInstance* p) const{if(p){p->Clear();delete p;}}
};
class RouteVisual {
    std::unique_ptr<CGraphicThingInstance,VisualDelete> instance;
    std::string map,resource;
    unsigned crc=0;
    bool attempted=false;
public:
    void Clear(){instance.reset();map.clear();resource.clear();crc=0;attempted=false;}
    bool Render(const Draft& d,Point center,VisualPhase phase,double manualTime,bool manual,std::string& error){
        if(!d.showModel||(d.modelResource.empty()&&!d.propertyCrc)){Clear();error.clear();return false;}
        if(!attempted||map!=d.map||resource!=d.modelResource||crc!=d.propertyCrc){
            Clear();map=d.map;resource=d.modelResource;crc=d.propertyCrc;attempted=true;
            auto* model=ResolveModel(d,error);if(!model)return false;
            CGraphicThing::TRef hold;hold.SetPointer(model);
            if(!model->CheckModelIndex(0)||!model->GetModelPointer(0)){
                error="GR2 model index 0 unavailable.";return false;
            }
            if(model->GetModelCount()!=1){error="This native M2 preview requires one GR2 model.";return false;}
            std::unique_ptr<CGraphicThingInstance,VisualDelete> next(new CGraphicThingInstance);
            next->ReserveModelThing(1);next->ReserveModelInstance(1);
            next->RegisterModelThing(0,model);
            if(!next->SetModelInstance(0,0,0)){error="GR2 instance creation failed.";return false;}
            next->Show();instance=std::move(next);error.clear();
        }
        if(!instance)return false;
        // The physics deck center stays unchanged. Offset maps the actual
        // GR2 pivot to the deck; it is in map-local cm (+Y maps to render -Y).
        instance->SetPosition(center[0]+d.visualOffsetCm[0],-center[1]-d.visualOffsetCm[1],center[2]+d.visualOffsetCm[2]);
        instance->SetScale(d.visualScale,d.visualScale,d.visualScale);
        instance->SetRotation(d.visualYaw);
        instance->Transform();instance->Update();
        auto duration=[&](int clip){return instance->GetNativeM2ClipDuration(clip);};
        auto choice=SelectClip(d,phase,duration);
        if(manual&&d.previewClip>=0){
            const auto n=duration(d.previewClip);
            choice=n>0?ClipSample{d.previewClip,std::fmod((std::max)(0.,manualTime),double(n)),false}:ClipSample{};
        }
        if(choice.clip>=0){
            if(!instance->SetNativeM2ClipPhase(choice.clip,static_cast<float>(choice.seconds))){
                error="Embedded animation sampling failed; model shown without assigned pose.";
                instance->ReleaseNativeM2ClipPhase();
            }else error.clear();
        }else instance->ReleaseNativeM2ClipPhase();
        instance->DeformAll();
        instance->Render();instance->BlendRender();return true;
    }
};
}
