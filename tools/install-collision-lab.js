// GPL-3.0. Apply after asset workspace; editor test checkout ONLY.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-collision-lab.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsBridge.h",
    "old": "    bool Ready() const noexcept { return m_handle!=nullptr; }",
    "neu": "    bool SetLab(const float* boxes,std::uint32_t count,std::string& error) const\n    {\n        using SetLabFn=int(*)(void*,const float*,std::uint32_t,char*,std::uint32_t);\n        const auto fn=m_module?reinterpret_cast<SetLabFn>(GetProcAddress(m_module,\"AmphyEditorBridgeSetLab\")):nullptr;\n        if(!m_handle||!fn){error=\"Install the updated collision lab bridge DLL\";return false;}\n        char diagnostic[1024]{};\n        if(fn(m_handle,boxes,count,diagnostic,sizeof(diagnostic))!=1){error=diagnostic;return false;}\n        return true;\n    }\n    bool Ready() const noexcept { return m_handle!=nullptr; }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "#include \"../DataCtrl/EditorPhysicsBridge.h\"",
    "neu": "#include \"../DataCtrl/EditorPhysicsBridge.h\"\n#include <vector>"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool PlaytestActive() const { return m_playActive; }",
    "neu": "        struct LabBox { float x=1000,y=1000,z=10,sx=300,sy=300,sz=20,role=3; };\n        std::vector<LabBox>& LabBoxes(){return m_labBoxes;}\n        void LabRequestStart(float x,float y,float z);\n        bool LabPlaying() const {return m_labPlaying;}\n        const std::string& LabStatus() const {return m_labStatus;}\n        void LabSync();\n        bool PlaytestShowCapsule() const {return m_playShowCapsule;}\n        void SetPlaytestShowCapsule(bool value){m_playShowCapsule=value;}\n        bool PlaytestActive() const { return m_playActive; }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool m_playActive=false;",
    "neu": "        std::vector<LabBox> m_labBoxes;\n        std::string m_labMap,m_labStatus;\n        unsigned long long m_labGeneration=0;\n        bool m_labPlaying=false,m_labPending=false,m_playShowCapsule=false;\n        float m_labSpawn[3]{};\n        void RenderLab();\n        bool m_playActive=false;"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    PollPlaytestBuild();\n    UpdatePlaytest();",
    "neu": "    PollPlaytestBuild();\n    LabSync();\n    UpdatePlaytest();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\tif(m_playActive)RenderPlaytest();",
    "neu": "    RenderLab();\n\tif(m_playActive)RenderPlaytest();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    m_playActive=false;m_playAccumulator=0;\n    EndPlaytestOrbit();",
    "neu": "    m_playActive=false;m_playAccumulator=0;\n    if(m_labPlaying){\n        std::string error;\n        m_physicsBridge.SetLab(nullptr,0,error);\n        m_labPlaying=false;\n        m_labStatus=\"Test stopped; temporary shapes retained in editor only.\";\n    }\n    EndPlaytestOrbit();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "        m_playVisual->BlendRender();\n        return;\n    }\n    const float x=m_playDisplay.x",
    "neu": "        m_playVisual->BlendRender();\n        if(!m_playShowCapsule)return;\n    }\n    const float x=m_playDisplay.x"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::RenderPlaytest()\n{",
    "neu": "void CSceneMap::LabRequestStart(float x,float y,float z)\n{\n    if(m_playActive||m_playBuildProcess||m_labBoxes.empty()||\n       !std::isfinite(x)||!std::isfinite(y)||!std::isfinite(z))return;\n    m_labSpawn[0]=x;m_labSpawn[1]=y;m_labSpawn[2]=z;\n    m_labPending=true;m_labStatus=\"Preparing temporary collision test...\";\n}\nvoid CSceneMap::LabSync()\n{\n    const bool ready=m_pMapManagerAccessor&&m_pMapManagerAccessor->IsMapReady();\n    const std::string name=ready?m_pMapAccessor->GetName():std::string{};\n    const auto generation=ready?m_pMapManagerAccessor->GetCollisionOverlayGeneration():0ull;\n    if(name!=m_labMap||generation!=m_labGeneration){\n        if(m_labPlaying)StopPlaytest(false);\n        m_labBoxes.clear();m_labPending=false;\n        m_labMap=name;m_labGeneration=generation;\n        m_labStatus=\"Temporary lab cleared on map/geometry change.\";\n    }\n    if(!m_labPending)return;\n    m_labPending=false;\n    if(!ready||m_playActive||m_playBuildProcess||!ModernPhysicsReady()||!m_physicsBridge.PlayAvailable()){\n        m_labStatus=\"Prepare a current Jolt map before starting lab.\";return;\n    }\n    if(m_labBoxes.empty()||m_labBoxes.size()>128){m_labStatus=\"Add 1..128 test boxes.\";return;}\n    std::vector<float> payload;payload.reserve(m_labBoxes.size()*7);\n    for(const auto& b:m_labBoxes)payload.insert(payload.end(),{b.x,b.y,b.z,b.sx,b.sy,b.sz,b.role});\n    std::string error;\n    if(!m_physicsBridge.SetLab(payload.data(),static_cast<std::uint32_t>(m_labBoxes.size()),error)){\n        m_labStatus=error;return;\n    }\n    m_labPlaying=true;\n    StartPlaytestAt(m_labSpawn[0],m_labSpawn[1],m_labSpawn[2]);\n    if(!m_playActive){\n        m_physicsBridge.SetLab(nullptr,0,error);m_labPlaying=false;\n        m_labStatus=\"Spawn failed; set exact walkable floor Z.\";\n    }else m_labStatus=\"Temporary collision lab active.\";\n}\nvoid CSceneMap::RenderLab()\n{\n    if(m_labBoxes.empty()||!m_pMapManagerAccessor->IsMapReady())return;\n    STATEMANAGER.SetTransform(D3DTS_WORLD,&GetIdentityMatrix());\n    SetColorOperation();\n    STATEMANAGER.SaveRenderState(D3DRS_ZENABLE,TRUE);\n    STATEMANAGER.SaveRenderState(D3DRS_LIGHTING,FALSE);\n    STATEMANAGER.SaveRenderState(D3DRS_FOGENABLE,FALSE);\n    for(const auto& b:m_labBoxes){\n        if(b.role==1)SetDiffuseColor(.2f,1.f,.4f);\n        else if(b.role==2)SetDiffuseColor(1.f,.4f,.1f);\n        else SetDiffuseColor(.25f,.75f,1.f);\n        D3DXVECTOR3 v[8];\n        for(int i=0;i<8;++i)v[i]=D3DXVECTOR3(b.x+((i&1)?1:-1)*b.sx*.5f,\n            -b.y+((i&2)?1:-1)*b.sy*.5f,b.z+((i&4)?1:-1)*b.sz*.5f);\n        for(int i=0;i<8;++i)for(int bit:{1,2,4})if(!(i&bit)){\n            const auto& a=v[i];const auto& c=v[i|bit];\n            RenderLine3d(a.x,a.y,a.z,c.x,c.y,c.z);\n        }\n    }\n    STATEMANAGER.RestoreRenderState(D3DRS_FOGENABLE);\n    STATEMANAGER.RestoreRenderState(D3DRS_LIGHTING);\n    STATEMANAGER.RestoreRenderState(D3DRS_ZENABLE);\n}\nvoid CSceneMap::RenderPlaytest()\n{"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            if(*scene->PlaytestPauseReason())ImGui::TextWrapped(\"%s\",scene->PlaytestPauseReason());",
    "neu": "            if(*scene->PlaytestPauseReason())ImGui::TextWrapped(\"%s\",scene->PlaytestPauseReason());\n            if(scene->LabPlaying())ImGui::TextColored(ImVec4(.4f,.8f,1,1),\"TEMPORARY COLLISION LAB\");\n            bool capsule=scene->PlaytestShowCapsule();\n            if(ImGui::Checkbox(\"Show physics capsule\",&capsule))scene->SetPlaytestShowCapsule(capsule);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    if(ImGui::Begin(\"Build and diagnostics\")) {",
    "neu": "    if(ImGui::Begin(\"AMPHYCOL Builder / Test Lab\")) {\n        panelRect();\n        if(!ready||!inMap)ImGui::TextDisabled(\"Open a Jolt map first.\");\n        else{\n            ImGui::TextWrapped(\"Temporary collision boxes. No GR2 required. Not saved or exported with the map.\");\n            auto& boxes=scene->LabBoxes();\n            static CSceneMap::LabBox draft;\n            static float spawn[3]{1000,1000,0};\n            static int selected=-1,steps=6,stairDir=0;\n            static float rise=20,run=45,width=200;\n            const auto v=scene->GetMouseMapIntersect();\n            if(ImGui::Button(\"Use cursor for box base\")){\n                draft.x=v.x;draft.y=-v.y;draft.z=v.z+draft.sz*.5f;\n            }\n            ImGui::InputFloat(\"X (cm)\",&draft.x);\n            ImGui::InputFloat(\"Y (cm)\",&draft.y);\n            ImGui::InputFloat(\"Center Z (cm)\",&draft.z);\n            ImGui::DragFloat(\"Width X\",&draft.sx,5,2,20000,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::DragFloat(\"Depth Y\",&draft.sy,5,2,20000,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::DragFloat(\"Height Z\",&draft.sz,2,2,20000,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n            int role=draft.role==1?0:draft.role==2?1:2;\n            if(ImGui::Combo(\"Collision role\",&role,\"Ground\\0Blocker\\0Ground + blocker\\0\"))draft.role=float(role+1);\n            auto valid=[](const CSceneMap::LabBox& b){\n                return std::isfinite(b.x)&&std::isfinite(b.y)&&std::isfinite(b.z)&&\n                    std::isfinite(b.sx)&&std::isfinite(b.sy)&&std::isfinite(b.sz)&&\n                    std::abs(b.x)<=1e6f&&std::abs(b.y)<=1e6f&&std::abs(b.z)<=1e6f&&\n                    b.sx>=2&&b.sy>=2&&b.sz>=2&&b.sx<=20000&&b.sy<=20000&&b.sz<=20000;\n            };\n            ImGui::BeginDisabled(boxes.size()>=128||!valid(draft));\n            if(ImGui::Button(\"Add box\")){boxes.push_back(draft);selected=int(boxes.size())-1;}\n            ImGui::EndDisabled();\n            if(selected>=int(boxes.size()))selected=-1;\n            ImGui::BeginDisabled(selected<0||!valid(draft));\n            if(ImGui::Button(\"Update selected\"))boxes[size_t(selected)]=draft;\n            ImGui::EndDisabled();\n            ImGui::SameLine();\n            ImGui::BeginDisabled(selected<0);\n            if(ImGui::Button(\"Delete selected\")){boxes.erase(boxes.begin()+selected);selected=-1;}\n            ImGui::EndDisabled();\n            if(ImGui::Button(\"Clear all test boxes\")){boxes.clear();selected=-1;}\n            ImGui::SeparatorText(\"Stair flight\");\n            ImGui::SliderInt(\"Steps\",&steps,1,20);\n            ImGui::DragFloat(\"Rise (cm)\",&rise,1,2,100,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::DragFloat(\"Run (cm)\",&run,1,10,300,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::DragFloat(\"Stair width\",&width,5,80,1000,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n            ImGui::Combo(\"Direction\",&stairDir,\"+X\\0-X\\0+Y\\0-Y\\0\");\n            ImGui::BeginDisabled(boxes.size()+size_t(steps)>128||!valid(draft));\n            if(ImGui::Button(\"Add stair flight at box base\")){\n                const float baseZ=draft.z-draft.sz*.5f;\n                std::vector<CSceneMap::LabBox> flight;\n                for(int i=0;i<steps;++i){\n                    auto b=draft;\n                    b.sz=rise*float(i+1);b.z=baseZ+b.sz*.5f;b.role=3;\n                    const float offset=run*(float(i)+.5f);\n                    if(stairDir<2){b.x+=stairDir==0?offset:-offset;b.sx=run;b.sy=width;}\n                    else{b.y+=stairDir==2?offset:-offset;b.sx=width;b.sy=run;}\n                    if(!valid(b)){flight.clear();break;}\n                    flight.push_back(b);\n                }\n                boxes.insert(boxes.end(),flight.begin(),flight.end());\n            }\n            ImGui::EndDisabled();\n            ImGui::SeparatorText(\"Test geometry\");\n            ImGui::Text(\"%zu / 128 boxes\",boxes.size());\n            if(ImGui::BeginChild(\"lab-box-list\",ImVec2(0,110),true)){\n                for(size_t i=0;i<boxes.size();++i){\n                    const auto& b=boxes[i];ImGui::PushID(int(i));\n                    char label[128];snprintf(label,sizeof(label),\"Box %zu | %.0f %.0f %.0f\",i+1,b.x,b.y,b.z);\n                    if(ImGui::Selectable(label,selected==int(i))){selected=int(i);draft=b;}\n                    ImGui::PopID();\n                }\n            }ImGui::EndChild();\n            ImGui::SeparatorText(\"Playtest spawn\");\n            if(ImGui::Button(\"Use cursor for spawn\")){spawn[0]=v.x;spawn[1]=-v.y;spawn[2]=v.z;}\n            ImGui::BeginDisabled(selected<0);\n            if(ImGui::Button(\"Spawn on selected box top\")){\n                const auto& b=boxes[size_t(selected)];\n                spawn[0]=b.x;spawn[1]=b.y;spawn[2]=b.z+b.sz*.5f;\n            }\n            ImGui::EndDisabled();\n            ImGui::InputFloat3(\"X / Y / floor Z\",spawn);\n            ImGui::BeginDisabled(boxes.empty()||!scene->ModernPhysicsReady()||scene->PlaytestPreparing());\n            if(ImGui::Button(\"Start collision lab playtest\"))scene->LabRequestStart(spawn[0],spawn[1],spawn[2]);\n            ImGui::EndDisabled();\n            ImGui::TextWrapped(\"%s\",scene->LabStatus().c_str());\n            ImGui::TextDisabled(\"Green: ground | orange: blocker | blue: both\");\n        }\n    } ImGui::End();\n    if(ImGui::Begin(\"Build and diagnostics\")) {"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous playtest anchor: '+e.p+' '+e.old.slice(0,90));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};
const changes=new Map();
for(const e of edits){
 const p=path.join(root,e.p.startsWith('M2PhysicsLib/')?e.p:'metin2_client/Srcs/Client/'+e.p);
 if(!changes.has(p)){const original=fs.readFileSync(p);changes.set(p,{original,source:original.toString('latin1')});}
 const entry=changes.get(p);entry.source=apply(entry.source,e);
}
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Collision lab already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-collision-lab-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Collision lab installed; backup '+backup);
console.log('Rebuild native tools and WorldEditor; run native controller tests before deployment.');
