// GPL-3.0. Install after accepted transform gizmo milestone.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-live-physics-ui.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsAbi.h",
    "old": "using BridgeGroundProbeFn=",
    "neu": "// Optional live instance update; values are map-local cm + quaternion XYZW.\nstruct PhysicsInstanceEdit {\n    std::uint32_t crc,cell,remove;\n    float before[7],after[7];\n};\nstatic_assert(sizeof(PhysicsInstanceEdit)==68);\nusing BridgeAddTrackedFn=int(*)(void*,const wchar_t*,std::uint32_t,const float*,const float*,std::uint32_t,char*,std::uint32_t);\nusing BridgeWorldReadyFn=int(*)(void*);\nusing BridgeLiveReadyFn=int(*)(void*);\nusing BridgeLiveEditFn=int(*)(void*,const PhysicsInstanceEdit*,std::uint32_t,char*,std::uint32_t);\nusing BridgeGroundProbeFn="
  },
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsBridge.h",
    "old": "    bool Ready() const noexcept { return m_handle!=nullptr; }",
    "neu": "    bool LiveAvailable() const noexcept {\n        const auto fn=m_module?reinterpret_cast<BridgeLiveReadyFn>(GetProcAddress(m_module,\"AmphyEditorBridgeLiveReady\")):nullptr;\n        return Ready()&&fn&&fn(m_handle)==1;\n    }\n    bool LiveEdit(const PhysicsInstanceEdit* requests,std::uint32_t count,std::string& error) const {\n        const auto fn=m_module?reinterpret_cast<BridgeLiveEditFn>(GetProcAddress(m_module,\"AmphyEditorBridgeLiveEdit\")):nullptr;\n        if(!Ready()||!fn){error=\"Live edit export unavailable\";return false;}\n        char diagnostic[1024]{};\n        if(fn(m_handle,requests,count,diagnostic,sizeof(diagnostic))!=1){error=diagnostic;return false;}\n        return true;\n    }\n    bool Ready() const noexcept {\n        if(!m_handle)return false;\n        const auto fn=m_module?reinterpret_cast<BridgeWorldReadyFn>(GetProcAddress(m_module,\"AmphyEditorBridgeWorldReady\")):nullptr;\n        return !fn||fn(m_handle)==1;\n    }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool PlaytestActive() const { return m_playActive; }",
    "neu": "        bool PlaytestActive() const { return m_playActive; }\n        bool ModernLiveReady() const;\n        bool ModernSyncLive(unsigned long long before,AmphyEditor::PhysicsInstanceEdit* changes,unsigned count);\n        void ModernPlayCurrentScene();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::StartPlaytest(bool startAfterBuild,bool saveBeforeBuild)",
    "neu": "bool CSceneMap::ModernLiveReady() const {\n    return m_pMapManagerAccessor&&m_pMapManagerAccessor->IsMapReady()&&m_pMapManagerAccessor->IsAbsoluteObjectZ()&&\n        !PlaytestActive()&&!PlaytestPreparing()&&m_physicsGeneration==m_pMapManagerAccessor->GetCollisionOverlayGeneration()&&\n        m_physicsBridge.LiveAvailable();\n}\nbool CSceneMap::ModernSyncLive(unsigned long long before,AmphyEditor::PhysicsInstanceEdit* changes,unsigned count){\n    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()||!m_pMapManagerAccessor->IsAbsoluteObjectZ()||\n       PlaytestActive()||PlaytestPreparing()||!changes||!count||count>4096||\n       m_physicsGeneration!=before||!m_physicsBridge.LiveAvailable())return false;\n    auto fail=[&](const char* reason){\n        AmphyEditorDiag::Log(\"LIVEPHYSICS\",\"Reprepare required: %s\",reason);\n        m_physicsBridge.Reset();return false;\n    };\n    short width=0,height=0;m_pMapAccessor->GetTerrainCount(&width,&height);\n    if(width<=0||height<=0)return fail(\"Invalid map dimensions\");\n    for(unsigned i=0;i<count;++i){\n        auto& r=changes[i];const float x=r.before[0],y=r.before[1];\n        if(!std::isfinite(x)||!std::isfinite(y)||x<0||y<0||x>=width*25600.f||y>=height*25600.f)\n            return fail(\"Original instance outside map\");\n        r.cell=(static_cast<unsigned>(y)/25600u)*width+static_cast<unsigned>(x)/25600u+1;\n    }\n    std::string error;\n    if(!m_physicsBridge.LiveEdit(changes,count,error))return fail(error.c_str());\n    m_physicsGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();\n    AmphyEditorDiag::Log(\"LIVEPHYSICS\",\"Updated %u indexed instance(s); scene generation=%llu\",count,m_physicsGeneration);\n    return true;\n}\nvoid CSceneMap::ModernPlayCurrentScene(){\n    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()||!m_pMapManagerAccessor->IsAbsoluteObjectZ()||\n       PlaytestActive()||PlaytestPreparing()||!m_physicsBridge.PlayAvailable()||\n       m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration()){\n        AmphyEditorDiag::Log(\"LIVEPHYSICS\",\"Current scene playtest rejected: prepare a current scene first\");return;\n    }\n    m_modernPendingPlay=true;\n    AmphyEditorDiag::Log(\"LIVEPHYSICS\",\"Play current in-memory scene (no save or compile)\");\n}\nvoid CSceneMap::StartPlaytest(bool startAfterBuild,bool saveBeforeBuild)"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "inline float Degrees(float v)",
    "neu": "// Called after a successful synchronous editor mutation, while the OLD\n// physics generation is still loaded. If correspondence is unavailable,\n// retain the normal invalidation/reprepare path. No speculative pose math.\ninline void LivePose(const Entry& e,float (&pose)[7]){\n    const auto& t=e.transform;\n    D3DXQUATERNION q;\n    D3DXQuaternionRotationYawPitchRoll(&q,D3DXToRadian(t[4]),D3DXToRadian(t[5]),D3DXToRadian(t[6]));\n    pose[0]=t[0];pose[1]=-t[1];pose[2]=t[2]+t[3];\n    pose[3]=-q.x;pose[4]=q.y;pose[5]=-q.z;pose[6]=q.w;\n}\ninline bool SyncLive(CSceneMap& scene,CMapManagerAccessor& map,const Selection& before,\n                     unsigned long long generation,bool remove=false){\n    try{\n        if(before.empty())return false;\n        Selection after;\n        if(!remove&&(!Capture(map,after)||after.size()!=before.size()))return false;\n        std::vector<AmphyEditor::PhysicsInstanceEdit> requests;requests.reserve(before.size());\n        for(size_t i=0;i<before.size();++i){\n            const auto& old=before[i];\n            AmphyEditor::PhysicsInstanceEdit r{};\n            r.crc=old.crc;r.remove=remove?1u:0u;LivePose(old,r.before);\n            if(!remove){\n                const auto& now=after[i];\n                if(now.area!=old.area||now.index!=old.index||now.crc!=old.crc)return false;\n                if(now.transform==old.transform)continue;\n                LivePose(now,r.after);\n            }\n            requests.push_back(r);\n        }\n        if(requests.empty())return false;\n        return scene.ModernSyncLive(generation,requests.data(),static_cast<unsigned>(requests.size()));\n    }catch(...){\n        AmphyEditorDiag::Log(\"LIVEPHYSICS\",\"Editor sync failed; snapshot will invalidate\");\n        return false;\n    }\n}\ninline float Degrees(float v)"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "    AmphyEditorDiag::Phase(\"object transform dispatch\");\n    if(r.selected){",
    "neu": "    AmphyEditorDiag::Phase(\"object transform dispatch\");\n    bool liveUpdated=false;\n    if(r.selected){"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "        map->BackupObjectCurrent();\n        if(actual.size()==1&&r.height!=0){",
    "neu": "        map->BackupObjectCurrent();\n        liveUpdated=SyncLive(*scene,*map,actual,r.generation);\n        if(actual.size()==1&&r.height!=0){"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "    status=\"Transform applied\";",
    "neu": "    status=r.selected?(liveUpdated?\"Transform + live collision applied\":\"Transform applied; reprepare Jolt if needed\"):\"Transform applied\";"
  },
  {
    "p": "WorldEditor/ModernUI/TransformGizmo.h",
    "old": "  status=\"Rotation applied. Reprepare Jolt scene.\";",
    "neu": "  status=AmphyObjectTransform::SyncLive(scene,*map,actual,d.generation)?\n    \"Rotation + live collision applied\":\"Rotation applied. Reprepare Jolt scene.\";"
  },
  {
    "p": "WorldEditor/ModernUI/TransformGizmo.h",
    "old": " status=\"Move applied. Reprepare Jolt scene.\";",
    "neu": " status=AmphyObjectTransform::SyncLive(scene,*map,actual,d.generation)?\n   \"Move + live collision applied\":\"Move applied. Reprepare Jolt scene.\";"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\t\t\t\tm_pMapManagerAccessor->BackupObject();\n\t\t\t\tm_pMapManagerAccessor->DeleteSelectedObject();\n\t\t\t\tm_pMapManagerAccessor->BackupObjectCurrent();",
    "neu": "                const auto generation=m_pMapManagerAccessor->GetCollisionOverlayGeneration();\n                AmphyObjectTransform::Selection before;\n                const bool capture=ModernLiveReady()&&AmphyObjectTransform::Capture(*m_pMapManagerAccessor,before);\n                size_t totalBefore=0;\n                if(capture)for(BYTE i=0;i<9;++i){\n                    CAreaAccessor* area=nullptr;\n                    if(m_pMapManagerAccessor->GetArea(i,&area)&&area)totalBefore+=area->GetObjectDataCount();\n                }\n\t\t\t\tm_pMapManagerAccessor->BackupObject();\n\t\t\t\tm_pMapManagerAccessor->DeleteSelectedObject();\n\t\t\t\tm_pMapManagerAccessor->BackupObjectCurrent();\n                if(capture&&!before.empty()){\n                    size_t totalAfter=0;\n                    for(BYTE i=0;i<9;++i){\n                        CAreaAccessor* area=nullptr;\n                        if(m_pMapManagerAccessor->GetArea(i,&area)&&area)totalAfter+=area->GetObjectDataCount();\n                    }\n                    if(totalBefore==totalAfter+before.size())\n                        AmphyObjectTransform::SyncLive(*this,*m_pMapManagerAccessor,before,generation,true);\n                }"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.h",
    "old": "PlayStartAt, PlayChooseModel, PreparePhysics, PaintTexture, PaintWater, WaterHeight, PaintAttributes };",
    "neu": "PlayStartAt, PlayChooseModel, PreparePhysics, PaintTexture, PaintWater, WaterHeight, PaintAttributes, PlayCurrentScene };"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "    if(command==PlayStart||command==PreparePhysics) {",
    "neu": "    if(command==PlayCurrentScene){\n        if(ready&&scene&&doc->GetActiveMode()==ID_VIEW_MAP){\n            scene->ModernCancelObjectGesture();map->EditingEnd();scene->ModernPlayCurrentScene();\n        }\n        return;\n    }\n    if(command==PlayStart||command==PreparePhysics) {"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            button(\"Save and prepare Jolt scene\",PreparePhysics,inMap&&map->IsAbsoluteObjectZ()&&!scene->PlaytestPreparing());",
    "neu": "            button(\"Save and prepare Jolt scene\",PreparePhysics,inMap&&map->IsAbsoluteObjectZ()&&!scene->PlaytestPreparing());\n            ImGui::TextWrapped(\"Live collision: %s\",scene->ModernLiveReady()?\"ready (gizmo, inspector, delete)\":\"not ready; prepare with current compiler and bridge\");\n            button(\"Play current scene (no compile)\",PlayCurrentScene,canPlay&&!scene->PlaytestPreparing());"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"One undo step per Apply. Save and prepare Jolt scene again after changing placed objects.\");",
    "neu": "            ImGui::TextWrapped(\"One undo step per Apply. Indexed static collisions update live when ready. Unsupported edits require reprepare.\");"
  },
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsBridge.h",
    "old": "    bool Add(const std::filesystem::path& asset,std::uint32_t cell,\n             const float* p,const float* q,std::string& error) const",
    "neu": "    bool Add(const std::filesystem::path& asset,std::uint32_t cell,\n             const float* p,const float* q,std::string& error,std::uint32_t crc=0) const"
  },
  {
    "p": "WorldEditor/DataCtrl/EditorPhysicsBridge.h",
    "old": "        if (m_add(m_handle,asset.c_str(),cell,p,q,diagnostic,sizeof(diagnostic))!=1)",
    "neu": "        const auto tracked=m_module?reinterpret_cast<BridgeAddTrackedFn>(GetProcAddress(m_module,\"AmphyEditorBridgeAddTracked\")):nullptr;\n        const int result=tracked&&crc?tracked(m_handle,asset.c_str(),cell,p,q,crc,diagnostic,sizeof(diagnostic)):\n            m_add(m_handle,asset.c_str(),cell,p,q,diagnostic,sizeof(diagnostic));\n        if (result!=1)"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "        if (!m_physicsBridge.Add(collision,cell,p,q,error))",
    "neu": "        if (!m_physicsBridge.Add(collision,cell,p,q,error,crc))"
  },
  {
    "p": "WorldEditor/DataCtrl/MapCompilerLauncher.h",
    "old": "auto script=ToolPath(L\"compile-map.js\",L\"AMPHY_EDITOR_MAP_SCRIPT\");",
    "neu": "auto script=ToolPath(L\"compile-map-live.js\");\n    if(script.empty())script=ToolPath(L\"compile-map.js\",L\"AMPHY_EDITOR_MAP_SCRIPT\");"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "const auto dll=AmphyEditor::ToolPath(L\"amphy-editor-physics.dll\",L\"AMPHY_EDITOR_PHYSICS_DLL\");",
    "neu": "auto dll=AmphyEditor::ToolPath(L\"amphy-editor-physics-live.dll\");\n        if(dll.empty())dll=AmphyEditor::ToolPath(L\"amphy-editor-physics.dll\",L\"AMPHY_EDITOR_PHYSICS_DLL\");"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous diagnostic anchor: '+e.p+' '+e.old.slice(0,100));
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
if(!modified.length){console.log('[OK] Live physics UI already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-live-ui-backup-'));
const manifest=[];
for(const [file,e] of modified){
 if(!e.original){manifest.push({path:file,created:true});continue;}
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified){if(e.original)fs.writeFileSync(file,e.original);else if(fs.existsSync(file))fs.unlinkSync(file);}throw err;}
console.log('[OK] Live physics UI installed; backup '+backup);
console.log('Requires newly tested bridge DLL and updated compile-map.js for live edits. Older DLLs/packages still use fallback.');
