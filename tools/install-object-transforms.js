// GPL-3.0. Install object transform controls after editor diagnostics.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-object-transforms.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/Scene/SceneMapCursor.h",
    "old": "\t\tvoid SetGridDistance (float fDistance);",
    "neu": "\t\tvoid SetGridDistance (float fDistance);\n        bool ModernGridMode() const { return m_isGridMode!=FALSE; }\n        float ModernGridDistance() const { return m_fGridDistance; }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "\t\tvoid SetRandomRotation (bool bFlag);",
    "neu": "\t\tvoid SetRandomRotation (bool bFlag);\n        bool ModernRandomRotation() const { return m_isRandomRotation; }\n        // Unlike the legacy sliders, placement controls must not mutate\n        // existing selected objects or invalidate a prepared physics scene.\n        void ModernSetPlacementTransform(float height,float yaw,float pitch,float roll,\n            bool grid,float spacing,bool random,DWORD ambience){\n            m_CursorRenderer.SetObjectHeight(height);\n            m_CursorRenderer.SetCursorYaw(yaw);\n            m_CursorRenderer.SetCursorPitch(pitch);\n            m_CursorRenderer.SetCursorRoll(roll);\n            m_CursorRenderer.SetGridMode(grid?TRUE:FALSE);\n            m_CursorRenderer.SetGridDistance(spacing);\n            m_CursorRenderer.SetCursorScale(ambience);\n            SetRandomRotation(random);\n        }"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorArea.h",
    "old": "\t\tint GetSelectedObjectCount();",
    "neu": "\t\tint GetSelectedObjectCount();\n        const TSelectObjectList& ModernSelectedObjects() const { return m_SelectObjectList; }"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorArea.cpp",
    "old": "pObjectInstance->pThingInstance->SetPosition (rv3Position.x, rv3Position.y, rv3Position.z);",
    "neu": "// Preserve the same authored height bias as initial GR2 placement.\n            pObjectInstance->pThingInstance->SetPosition (rv3Position.x, rv3Position.y, rv3Position.z+pObjectData->m_fHeightBias);"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "#include \"../EterBase/EditorDiagnostics.h\"",
    "neu": "#include \"../EterBase/EditorDiagnostics.h\"\n#include \"ModernUI/ObjectTransforms.h\""
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "    auto* map=doc->GetMapManagerAccessor();auto* scene=doc->GetSceneMap();\n    const bool ready=map&&map->IsMapReady();",
    "neu": "    auto* map=doc->GetMapManagerAccessor();auto* scene=doc->GetSceneMap();\n    const bool ready=map&&map->IsMapReady();\n    if(command==AmphyObjectTransform::Command){\n        AmphyObjectTransform::Execute(value,map,scene,ready&&doc->GetActiveMode()==ID_VIEW_MAP);\n        return;\n    }"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "#include \"AssetPreview.h\"",
    "neu": "#include \"AssetPreview.h\"\n#include \"ObjectTransforms.h\""
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "void newMapDialog() {",
    "neu": "void drawObjectTransforms(CMapManagerAccessor* map,CSceneMap* scene,bool allowed) {\n    using namespace AmphyObjectTransform;\n    if(!map||!scene)return;\n    ImGui::SeparatorText(\"Object transforms\");\n    ImGui::BeginDisabled(!allowed);\n    const auto crc=scene->GetCursorRenererPointer()->GetCurrentCRC();\n    if(ImGui::TreeNodeEx(\"Placement transform\",ImGuiTreeNodeFlags_DefaultOpen)){\n        static Request draft,last;\n        Request current;\n        current.map=map;current.generation=map->GetCollisionOverlayGeneration();current.crc=crc;\n        current.height=scene->GetCursorObjectHeight();current.yaw=scene->GetCursorYaw();\n        current.pitch=scene->GetCursorPitch();current.roll=scene->GetCursorRoll();\n        current.grid=scene->GetCursorRenererPointer()->ModernGridMode();\n        current.gridCm=scene->GetCursorRenererPointer()->ModernGridDistance();\n        current.random=scene->ModernRandomRotation();current.ambienceCm=scene->GetCursorScale();\n        const auto same=[](const Request& a,const Request& b){\n            return a.map==b.map&&a.crc==b.crc&&a.height==b.height&&a.yaw==b.yaw&&\n                a.pitch==b.pitch&&a.roll==b.roll&&a.grid==b.grid&&a.gridCm==b.gridCm&&\n                a.random==b.random&&a.ambienceCm==b.ambienceCm;\n        };\n        if(!same(current,last)){draft=current;last=current;}\n        ImGui::TextDisabled(\"New placement only | CRC %lu\",static_cast<unsigned long>(crc));\n        ImGui::BeginDisabled(!crc);\n        ImGui::InputFloat(\"Height offset (cm)\",&draft.height,10,100,\"%.2f\");\n        ImGui::InputFloat(\"Yaw (deg)\",&draft.yaw,1,15,\"%.0f\");\n        ImGui::InputFloat(\"Pitch (deg)\",&draft.pitch,1,15,\"%.0f\");\n        ImGui::InputFloat(\"Roll (deg)\",&draft.roll,1,15,\"%.0f\");\n        AmphyEditorDiagUI::Checkbox(\"Random rotation (roll)\",&draft.random);\n        AmphyEditorDiagUI::Checkbox(\"Grid snapping (legacy placement)\",&draft.grid);\n        ImGui::BeginDisabled(!draft.grid);\n        ImGui::InputFloat(\"Grid spacing (cm)\",&draft.gridCm,10,50,\"%.0f\");\n        ImGui::TextDisabled(\"Allowed: 10 - 10000 cm\");\n        ImGui::EndDisabled();\n        if(ImGui::TreeNode(\"Ambience settings\")){\n            int radius=static_cast<int>(draft.ambienceCm);\n            if(ImGui::InputInt(\"Ambience radius (cm)\",&radius,100,500))\n                draft.ambienceCm=static_cast<DWORD>((std::max)(0,(std::min)(10000,radius)));\n            ImGui::TextDisabled(\"Sound range only, not GR2 scale.\");\n            ImGui::TreePop();\n        }\n        if(AmphyEditorDiagUI::Button(\"Reset placement\")){\n            draft.height=draft.yaw=draft.pitch=draft.roll=0;\n            draft.grid=false;draft.gridCm=100;draft.random=false;draft.ambienceCm=1000;\n        }\n        ImGui::SameLine();\n        if(AmphyEditorDiagUI::Button(\"Apply placement\")){\n            draft.map=map;draft.generation=current.generation;draft.crc=crc;\n            AmphyObjectTransform::Post(host,CommandMessage,draft);\n        }\n        ImGui::EndDisabled();\n        if(!crc)ImGui::TextDisabled(\"Choose an asset first.\");\n        if(map->IsAbsoluteObjectZ())ImGui::TextWrapped(\"Height is relative to the selected Jolt surface on physics placement. Grid snapping is for legacy placement.\");\n        ImGui::TreePop();\n    }\n    if(ImGui::TreeNodeEx(\"Selected objects\",ImGuiTreeNodeFlags_DefaultOpen)){\n        static Selection previous;\n        static CMapManagerAccessor* previousMap=nullptr;\n        static std::array<float,4> values{};\n        Selection selected;\n        const bool valid=Capture(*map,selected);\n        if(!valid){previous.clear();previousMap=nullptr;ImGui::TextDisabled(\"Invalid or too large selection (limit 4096).\");}\n        else if(selected.empty()){previous.clear();previousMap=nullptr;ImGui::TextDisabled(\"Select a placed object in the viewport.\");}\n        else{\n            const bool single=selected.size()==1;\n            const auto& t=selected.front().transform;\n            if(previousMap!=map||selected!=previous){\n                values=single?std::array<float,4>{t[2]+t[3],Degrees(t[4]),Degrees(t[5]),Degrees(t[6])}:std::array<float,4>{};\n                previous=selected;previousMap=map;\n            }\n            ImGui::Text(\"%zu selected | %s\",selected.size(),single?\"absolute target\":\"relative change\");\n            ImGui::InputFloat(single?\"Target Z (cm)\":\"Move Z (cm)\",&values[0],10,100,\"%.2f\");\n            ImGui::InputFloat(single?\"Target yaw\":\"Add yaw\",&values[1],1,15,\"%.0f\");\n            ImGui::InputFloat(single?\"Target pitch\":\"Add pitch\",&values[2],1,15,\"%.0f\");\n            ImGui::InputFloat(single?\"Target roll\":\"Add roll\",&values[3],1,15,\"%.0f\");\n            if(AmphyEditorDiagUI::Button(\"Reset selected fields\"))\n                values=single?std::array<float,4>{t[2]+t[3],Degrees(t[4]),Degrees(t[5]),Degrees(t[6])}:std::array<float,4>{};\n            ImGui::SameLine();\n            if(AmphyEditorDiagUI::Button(\"Apply selected transform\")){\n                Request r;r.map=map;r.generation=map->GetCollisionOverlayGeneration();r.selected=true;r.selection=selected;\n                r.height=single?values[0]-t[2]-t[3]:values[0];\n                r.yaw=single?DeltaAngle(values[1],t[4]):std::round(values[1]);\n                r.pitch=single?DeltaAngle(values[2],t[5]):std::round(values[2]);\n                r.roll=single?DeltaAngle(values[3],t[6]):std::round(values[3]);\n                if(AmphyObjectTransform::Post(host,CommandMessage,std::move(r))&&!single)values={};\n            }\n            ImGui::TextWrapped(\"One undo step per Apply. Save and prepare Jolt scene again after changing placed objects.\");\n        }\n        ImGui::TreePop();\n    }\n    ImGui::EndDisabled();\n    ImGui::TextWrapped(\"Transform: %s\",AmphyObjectTransform::status);\n}\nvoid newMapDialog() {"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::SeparatorText(\"Placement / physics\");",
    "neu": "            if(inMap)drawObjectTransforms(map,scene,!scene->PlaytestPreparing());\n            ImGui::SeparatorText(\"Placement / physics\");"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous transform anchor: '+e.p+' '+e.old.slice(0,100));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};
const changes=new Map();
for(const e of edits){
 const file=path.join(base,e.p);
 if(!changes.has(file)){const original=fs.readFileSync(file);changes.set(file,{original,source:original.toString('latin1')});}
 const entry=changes.get(file);entry.source=apply(entry.source,e);
}
const header=path.join(base,'WorldEditor','ModernUI','ObjectTransforms.h');
const desired=fs.readFileSync(path.join(__dirname,'..','ui','ObjectTransforms.h'));
const existingHeader=fs.existsSync(header)?fs.readFileSync(header):null;
const upgradeHeader=existingHeader&&!existingHeader.equals(desired);
if(upgradeHeader)
 throw Error('Existing transform header differs; preserve it and inspect before replacing');
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length&&fs.existsSync(header)&&!upgradeHeader){console.log('[OK] Object transforms already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-object-transforms-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
const createHeader=!fs.existsSync(header);
if(createHeader)manifest.push({path:header,created:true});
if(upgradeHeader){const dest=path.join(backup,'diagnostics-header.bak');fs.writeFileSync(dest,existingHeader);manifest.push({path:header,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{if(createHeader)fs.writeFileSync(header,desired,{flag:'wx'});else if(upgradeHeader)fs.writeFileSync(header,desired);for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);if(createHeader&&fs.existsSync(header))fs.unlinkSync(header);if(upgradeHeader)fs.writeFileSync(header,existingHeader);throw err;}
console.log('[OK] Object transforms installed; backup '+backup);
console.log('Rebuild WorldEditor only; no native physics DLL or asset changes.');
