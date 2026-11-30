// GPL-3.0. Checked incremental W8 update; no restaging, no SDK overwrite.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const edits=[
  {
    "path": "Scene/SceneMap.h",
    "old": "        void StartPlaytest();",
    "new": "        void StartPlaytest();\n        void StartPlaytestAt(float x,float y,float floorZ);"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        float m_playAccumulator=0.0f;",
    "new": "        float m_playAccumulator=0.0f;\n        float m_playYaw=0.0f,m_playDistance=650.0f;\n        void StartPlaytestRay(const float* origin,const float* delta);"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::StartPlaytest()\n{",
    "new": "void CSceneMap::StartPlaytest()\n{\n    if(!ms_Camera)return;\n    const auto target=ms_Camera->GetTarget();\n    const float origin[]={target.x,-target.y,target.z+250.0f};\n    const float delta[]={0,0,-2000.0f};\n    StartPlaytestRay(origin,delta);\n}\nvoid CSceneMap::StartPlaytestAt(float x,float y,float floorZ)\n{\n    // Map-local positive Y, Z is expected floor height, not capsule center.\n    // Narrow probe deliberately cannot jump to another floor.\n    if(!std::isfinite(x)||!std::isfinite(y)||!std::isfinite(floorZ))return;\n    const float origin[]={x,y,floorZ+30.0f};\n    const float delta[]={0,0,-60.0f};\n    StartPlaytestRay(origin,delta);\n}\nvoid CSceneMap::StartPlaytestRay(const float* origin,const float* delta)\n{"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    const auto target=ms_Camera->GetTarget();\n    const float origin[]={target.x,-target.y,target.z+250.0f};\n    const float delta[]={0,0,-2000.0f};\n    if(!m_physicsBridge.PlayStart(origin,delta,m_playState))",
    "new": "    const auto target=ms_Camera->GetTarget();\n    if(!m_physicsBridge.PlayStart(origin,delta,m_playState))"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    { LogBox(\"[ERROR] No clear, walkable spawn near the camera target. Move the camera to open ground.\"); return; }",
    "new": "    { LogBox(\"[ERROR] No clear walkable spawn within probe. Check floor Z, slope and capsule clearance.\"); return; }"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    m_playActive=true;m_playTick=GetTickCount64();m_playAccumulator=0;",
    "new": "    m_playActive=true;m_playTick=GetTickCount64();m_playAccumulator=0;\n    m_playYaw=0.0f;m_playDistance=650.0f;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    const D3DXVECTOR3 eye(target.x,target.y+650.0f,target.z+300.0f);",
    "new": "    const D3DXVECTOR3 eye(target.x+m_playDistance*std::sin(m_playYaw),\n        target.y+m_playDistance*std::cos(m_playYaw),target.z+m_playDistance*(300.0f/650.0f));"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    if(len>0){x*=speed/len;y*=speed/len;}",
    "new": "    if(len>0){x*=speed/len;y*=speed/len;}\n    m_playYaw=std::remainder(m_playYaw+dt*1.6f*(float(key('E'))-float(key('Q'))),6.28318530718f);\n    m_playDistance=(std::max)(120.0f,(std::min)(1800.0f,m_playDistance+dt*700.0f*(float(key('F'))-float(key('R')))));\n    // Rotate screen-relative movement into positive-Y map coordinates.\n    const float c=std::cos(m_playYaw),s=std::sin(m_playYaw);\n    const float vx=x*c-y*s,vy=x*s+y*c;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "        if(!m_physicsBridge.PlayStep(x,y,step,m_playState)){",
    "new": "        if(!m_physicsBridge.PlayStep(vx,vy,step,m_playState)){"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "PlayStart, PlayStop, CreateMap };",
    "new": "PlayStart, PlayStop, CreateMap, PlayStartAt };"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "bool TakeNewMapRequest(NewMapRequest& request);",
    "new": "bool TakeNewMapRequest(NewMapRequest& request);\nstruct PlaySpawnRequest { float x=0,y=0,z=0; unsigned long long generation=0; };\nbool TakePlaySpawnRequest(PlaySpawnRequest& request);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "NewMapRequest newMap, pendingMap;",
    "new": "NewMapRequest newMap, pendingMap;\nfloat spawnXYZ[3]{};\nbool spawnPending=false;\nPlaySpawnRequest pendingSpawn;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakePlaySpawnRequest(PlaySpawnRequest& request){\n    if(!spawnPending)return false;\n    request=pendingSpawn;spawnPending=false;return true;\n}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "host=nullptr;newMapRequested=false;newMapPending=false;",
    "new": "host=nullptr;newMapRequested=false;newMapPending=false;spawnPending=false;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"WASD / arrows, Shift sprint, Esc stop. Map editing disabled.\");",
    "new": "            ImGui::Text(\"Feet Z: %.1f cm\",p.z-p.radius-p.halfHeight-p.skin);\n            ImGui::TextWrapped(\"WASD / arrows: move; Shift: sprint; Q/E: orbit; R/F: zoom; Esc: stop. Map editing disabled.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            button(\"Start Jolt playtest\",PlayStart,inMap&&map->IsAbsoluteObjectZ()&&scene->ModernPhysicsReady()&&scene->PlaytestAvailable());",
    "new": "            const bool canPlay=inMap&&map->IsAbsoluteObjectZ()&&scene->ModernPhysicsReady()&&scene->PlaytestAvailable();\n            button(\"Start Jolt playtest\",PlayStart,canPlay);\n            if(ImGui::TreeNode(\"Precise floor spawn\")) {\n                ImGui::TextWrapped(\"Map-local centimeters, positive Y. Z is the floor height. Probe only +/- 30 cm.\");\n                ImGui::InputFloat3(\"X / Y / floor Z\",spawnXYZ);\n                if(ImGui::Button(\"Use cursor coordinates\")) {\n                    spawnXYZ[0]=v.x;spawnXYZ[1]=-v.y;spawnXYZ[2]=v.z;\n                }\n                ImGui::BeginDisabled(!canPlay||spawnPending);\n                if(ImGui::Button(\"Play at coordinates\")) {\n                    pendingSpawn={spawnXYZ[0],spawnXYZ[1],spawnXYZ[2],map->GetCollisionOverlayGeneration()};\n                    spawnPending=true;post(PlayStartAt);\n                }\n                ImGui::EndDisabled();\n                ImGui::TreePop();\n            }"
  },
  {
    "path": "MainFrm.cpp",
    "old": "    if(command==PlayStart) {",
    "new": "    if(command==PlayStartAt) {\n        PlaySpawnRequest request;\n        if(TakePlaySpawnRequest(request)&&ready&&doc->GetActiveMode()==ID_VIEW_MAP&&\n            request.generation==map->GetCollisionOverlayGeneration())\n            scene->StartPlaytestAt(request.x,request.y,request.z);\n        return;\n    }\n    if(command==PlayStart) {"
  }
];
const rootArg=process.argv[2];if(!rootArg)throw Error('Usage: node tools/install-playtest-controls.js <AC_work-editor-test>');
const root=fs.realpathSync(rootArg);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use test checkout only');
const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
const originals=new Map(),changes=new Map();
for(const e of edits){
 const p=path.join(editor,e.path);
 if(!originals.has(p)){const b=fs.readFileSync(p);originals.set(p,b);changes.set(p,b.toString('latin1'));}
 let s=changes.get(p),crlf=s.includes('\r\n'),a=e.old,b=e.new;
 // Files modified by old installer can contain mixed line endings.
 const escape=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(escape(a),'g'),already=new RegExp(escape(b));
 const m=[...s.matchAll(old)];
 if(already.test(s))continue;
 if(m.length!==1)throw Error('Missing/ambiguous W8 anchor in '+e.path+': '+a.slice(0,100));
 b=b.replace(/\r?\n/g,crlf?'\r\n':'\n');
 changes.set(p,s.slice(0,m[0].index)+b+s.slice(m[0].index+m[0][0].length));
}
const backup=fs.mkdtempSync(path.join(root,'amphy-w8-controls-backup-'));
const manifest=[];
for(const [p,b] of originals){const dest=path.join(backup,String(manifest.length)+'.bak');fs.writeFileSync(dest,b);manifest.push({path:p,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [p,s] of changes)fs.writeFileSync(p,Buffer.from(s,'latin1'));}
catch(e){for(const [p,b] of originals)fs.writeFileSync(p,b);throw e;}
console.log('[OK] W8 floor spawn and orbit controls installed; backup '+backup);
console.log('Build new native bridge and full Debug x64 editor. Keep old EXE and DLL.');
