// GPL-3.0. Install after accepted transform gizmo milestone.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-playtest-navigation.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsAbi.h",
    "old": "using BridgePlayStepFn=int(*)(void*,float,float,float,PhysicsPlayState*);",
    "neu": "using BridgePlayStepFn=int(*)(void*,float,float,float,PhysicsPlayState*);\n // Additive editor-only navigation API. Existing ABI-3 layout is unchanged.\nenum PlayNavigationMode : std::uint32_t { PlayWalk=0, PlayFly=1, PlayNoClip=2 };\nconstexpr float PlayNavigationMaxSpeed=10000.0f;\nusing BridgePlayModeFn=int(*)(void*,std::uint32_t,PhysicsPlayState*);\nusing BridgePlayStepExFn=int(*)(void*,float,float,float,float,PhysicsPlayState*);"
  },
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsBridge.h",
    "old": "    int Ray(const float* origin,const float* direction,PhysicsRayHit& result) const noexcept",
    "neu": "    bool NavigationAvailable() const noexcept {\n        return PlayAvailable()&&m_module&&GetProcAddress(m_module,\"AmphyEditorBridgePlaySetMode\")&&GetProcAddress(m_module,\"AmphyEditorBridgePlayStepEx\");\n    }\n    bool PlaySetMode(std::uint32_t mode,PhysicsPlayState& state) const noexcept {\n        const auto fn=m_module?reinterpret_cast<BridgePlayModeFn>(GetProcAddress(m_module,\"AmphyEditorBridgePlaySetMode\")):nullptr;\n        return NavigationAvailable()&&fn&&fn(m_handle,mode,&state)==1;\n    }\n    bool PlayStepEx(float vx,float vy,float vz,float dt,PhysicsPlayState& state) const noexcept {\n        const auto fn=m_module?reinterpret_cast<BridgePlayStepExFn>(GetProcAddress(m_module,\"AmphyEditorBridgePlayStepEx\")):nullptr;\n        return NavigationAvailable()&&fn&&fn(m_handle,vx,vy,vz,dt,&state)==1;\n    }\n    int Ray(const float* origin,const float* direction,PhysicsRayHit& result) const noexcept"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        void SetPlaytestSpeed(float value);",
    "neu": "        void SetPlaytestSpeed(float value);\n        bool PlaytestNavigationAvailable() const { return m_physicsBridge.NavigationAvailable(); }\n        float PlaytestSpeedLimit() const { return !m_playActive||PlaytestNavigationAvailable()?5000.f:450.f; }\n        unsigned PlaytestMode() const { return m_playMode; }\n        const char* PlaytestModeStatus() const { return m_playModeStatus; }\n        void SetPlaytestMode(unsigned mode);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool m_playFasterHeld=false,m_playSlowerHeld=false;",
    "neu": "        bool m_playFasterHeld=false,m_playSlowerHeld=false;\n        unsigned m_playMode=AmphyEditor::PlayWalk;\n        bool m_playFlyHeld=false,m_playNoClipHeld=false;\n        const char* m_playModeStatus=\"\";"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    m_playFasterHeld=m_playSlowerHeld=false;\n    LoadPlaytestVisual();",
    "neu": "    m_playFasterHeld=m_playSlowerHeld=false;\n    m_playFlyHeld=m_playNoClipHeld=false;m_playMode=AmphyEditor::PlayWalk;m_playModeStatus=\"\";\n    SetPlaytestSpeed(m_playSpeed);\n    LoadPlaytestVisual();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const bool faster=key(VK_ADD)||key(VK_OEM_PLUS),slower=key(VK_SUBTRACT)||key(VK_OEM_MINUS);\n    if(faster&&!m_playFasterHeld)SetPlaytestSpeed(m_playSpeed+25.0f);\n    if(slower&&!m_playSlowerHeld)SetPlaytestSpeed(m_playSpeed-25.0f);",
    "neu": "    const bool flyKey=key(VK_F6),noClipKey=key(VK_F7);\n    if(flyKey&&!m_playFlyHeld)SetPlaytestMode(m_playMode==AmphyEditor::PlayFly?AmphyEditor::PlayWalk:AmphyEditor::PlayFly);\n    if(noClipKey&&!m_playNoClipHeld)SetPlaytestMode(m_playMode==AmphyEditor::PlayNoClip?AmphyEditor::PlayFly:AmphyEditor::PlayNoClip);\n    m_playFlyHeld=flyKey;m_playNoClipHeld=noClipKey;\n    const bool faster=key(VK_ADD)||key(VK_OEM_PLUS),slower=key(VK_SUBTRACT)||key(VK_OEM_MINUS);\n    const float speedStep=(std::max)(25.f,m_playSpeed*.25f);\n    if(faster&&!m_playFasterHeld)SetPlaytestSpeed(m_playSpeed+speedStep);\n    if(slower&&!m_playSlowerHeld)SetPlaytestSpeed(m_playSpeed-speedStep);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const float len=std::hypot(x,y);\n    const float speed=m_playSpeed*(key(VK_SHIFT)?2.0f:1.0f);\n    if(len>0){x*=speed/len;y*=speed/len;}",
    "neu": "    float z=m_playMode==AmphyEditor::PlayWalk?0.f:\n        float(key(VK_SPACE))-float(key(VK_CONTROL)||key('C'));\n    const float len=std::hypot(x,y,z);\n    const float speed=m_playSpeed*(key(VK_SHIFT)?2.0f:1.0f);\n    if(len>0){x*=speed/len;y*=speed/len;z*=speed/len;}"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const float vx=-x*c-y*s,vy=-x*s+y*c;",
    "neu": "    float vx=-x*c-y*s,vy=-x*s+y*c;\n    // Keep free traversal inside the loaded map's coordinate domain.\n    if(m_playMode!=AmphyEditor::PlayWalk&&!LabPlaying()){\n        short width=0,height=0;m_pMapAccessor->GetTerrainCount(&width,&height);\n        if(width>0&&height>0){\n            const float edge=1.f;\n            const float horizon=(std::max)(dt,1.f/60.f)+1.f/60.f;\n            const auto cap=[&](float v,float position,float limit){\n                if(v>0.f)return (std::min)(v,(std::max)(0.f,limit-edge-position)/horizon);\n                if(v<0.f)return (std::max)(v,-(std::max)(0.f,position-edge)/horizon);\n                return 0.f;\n            };\n            vx=cap(vx,m_playState.x,width*25600.f);\n            vy=cap(vy,m_playState.y,height*25600.f);\n        }\n    }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "        if(!m_physicsBridge.PlayStep(vx,vy,step,m_playState)){",
    "neu": "        const bool ok=PlaytestNavigationAvailable()?m_physicsBridge.PlayStepEx(vx,vy,z,step,m_playState):\n            m_physicsBridge.PlayStep(vx,vy,step,m_playState);\n        if(!ok){"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    if(std::isfinite(value))m_playSpeed=(std::max)(50.0f,(std::min)(450.0f,value));\n}",
    "neu": "    if(std::isfinite(value))m_playSpeed=(std::max)(50.0f,(std::min)(PlaytestSpeedLimit(),value));\n}\nvoid CSceneMap::SetPlaytestMode(unsigned mode)\n{\n    if(!m_playActive||mode>AmphyEditor::PlayNoClip||mode==m_playMode)return;\n    if(!PlaytestNavigationAvailable()){\n        m_playModeStatus=\"Navigation unavailable: install the updated physics DLL.\";return;\n    }\n    if(!m_physicsBridge.PlaySetMode(mode,m_playState)){\n        m_playModeStatus=mode==AmphyEditor::PlayWalk?\n            \"Cannot land here. Move to a clear space within 20 m of a walkable floor.\":\n            \"Cannot enable collision inside geometry. Fly clear in No collision first.\";\n        AmphyEditorDiag::Log(\"PLAYTEST\",\"Navigation switch rejected %u -> %u\",m_playMode,mode);\n        return;\n    }\n    m_playMode=mode;m_playModeStatus=\"\";m_playAccumulator=0;m_playMoving=false;\n    m_playPrevious=m_playDisplay=m_playState;\n    AmphyEditorDiag::Log(\"PLAYTEST\",\"Navigation mode=%u\",mode);\n}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextColored(ImVec4(.4f,.9f,.6f,1),\"Jolt ground controller active\");",
    "neu": "            const unsigned mode=scene->PlaytestMode();\n            const char* labels[]={\"Walk (Jolt)\",\"Fly (collision)\",\"No collision\"};\n            ImGui::TextColored(mode==AmphyEditor::PlayNoClip?ImVec4(1,.7f,.25f,1):ImVec4(.4f,.9f,.6f,1),\"%s\",labels[mode<=2?mode:0]);\n            ImGui::BeginDisabled(!scene->PlaytestNavigationAvailable());\n            int chosen=static_cast<int>(mode);\n            if(ImGui::Combo(\"Movement mode\",&chosen,labels,3))scene->SetPlaytestMode(static_cast<unsigned>(chosen));\n            ImGui::EndDisabled();\n            if(!scene->PlaytestNavigationAvailable())ImGui::TextWrapped(\"New navigation requires the updated physics DLL.\");\n            if(*scene->PlaytestModeStatus())ImGui::TextWrapped(\"%s\",scene->PlaytestModeStatus());"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            float speed=scene->PlaytestSpeed();\n            if(ImGui::DragFloat(\"Speed (cm/s)\",&speed,2.0f,50.0f,450.0f,\"%.0f\",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);\n            ImGui::TextWrapped(\"%s\",scene->PlaytestVisualStatus().c_str());",
    "neu": "            float speed=scene->PlaytestSpeed();\n            if(ImGui::DragFloat(\"Speed (cm/s)\",&speed,10.f,50.f,scene->PlaytestSpeedLimit(),\"%.0f\",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);\n            if(AmphyEditorDiagUI::Button(\"200\"))scene->SetPlaytestSpeed(200);\n            ImGui::SameLine();if(AmphyEditorDiagUI::Button(\"1000\"))scene->SetPlaytestSpeed(1000);\n            ImGui::SameLine();if(AmphyEditorDiagUI::Button(\"2500\"))scene->SetPlaytestSpeed(2500);\n            ImGui::SameLine();if(AmphyEditorDiagUI::Button(\"5000\"))scene->SetPlaytestSpeed(5000);\n            ImGui::TextWrapped(\"Shift doubles speed. Fly/No collision: Space up, Ctrl/C down.\");\n            ImGui::TextWrapped(\"%s\",scene->PlaytestVisualStatus().c_str());"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "                if(ImGui::DragFloat(\"Speed (cm/s)\",&speed,2.0f,50.0f,450.0f,\"%.0f\",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);\n                ImGui::TreePop();",
    "neu": "                if(ImGui::DragFloat(\"Speed (cm/s)\",&speed,10.f,50.f,scene->PlaytestSpeedLimit(),\"%.0f\",ImGuiSliderFlags_AlwaysClamp))scene->SetPlaytestSpeed(speed);\n                ImGui::TreePop();"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"WASD / arrows: move; Shift: sprint; +/-: speed; RMB drag / Q/E: orbit; wheel / R/F: zoom; Esc: stop. Map editing disabled.\");",
    "neu": "            ImGui::TextWrapped(\"WASD / arrows: move; F6: walk/fly; F7: no collision; Shift: sprint; +/-: speed; RMB drag / Q/E: orbit; wheel / R/F: zoom; Esc: stop. Map editing disabled.\");"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous navigation anchor: '+e.p+' '+e.old.slice(0,100));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};

const changes=new Map();
for(const e of edits){
 const file=path.join(base,e.p);
 if(!changes.has(file)){const original=fs.readFileSync(file);changes.set(file,{original,source:original.toString('latin1')});}
 const entry=changes.get(file);
 // Upgrade the exact previous generated block as well as clean installs.
 if(e.upgradeFrom){
  const escaped=e.upgradeFrom.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
  if(new RegExp(escaped).test(entry.source))
   entry.source=apply(entry.source,{p:e.p,old:e.upgradeFrom,neu:e.neu});
 }
 entry.source=apply(entry.source,e);
}
const modified=[...changes].filter(([p,e])=>!e.original||!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Playtest navigation already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-playtest-navigation-backup-'));
const manifest=[];
for(const [file,e] of modified){
 if(!e.original){manifest.push({path:file,created:true});continue;}
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified){if(e.original)fs.writeFileSync(file,e.original);else if(fs.existsSync(file))fs.unlinkSync(file);}throw err;}
console.log('[OK] Playtest navigation installed; backup '+backup);
console.log('Rebuild WorldEditor and the physics bridge. Existing map packages and assets unchanged.');
