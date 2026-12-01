// GPL-3.0. Install after W9 modern input (d3e54d8).
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-object-height-range.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/Scene/SceneMapCursor.h",
    "old": "\t\tvoid SetObjectHeight (float fHeight);",
    "neu": "\t\t// Signed editor offset, deliberately independent of terrain and model pivot.\n        static constexpr float HeightOffsetLimitCm=100000.0f;\n        void SetObjectHeight (float fHeight);"
  },
  {
    "p": "WorldEditor/Scene/SceneMapCursor.cpp",
    "old": "void CCursorRenderer::SetObjectHeight (float fHeight)\n{\n\tm_fObjectHeight = fHeight;\n\n\tm_fObjectHeight = fMAX (m_fObjectHeight, -5000.0f);\n\tm_fObjectHeight = fMIN (m_fObjectHeight, +5000.0f);\n}",
    "neu": "void CCursorRenderer::SetObjectHeight (float fHeight)\n{\n    if(!std::isfinite(fHeight))return;\n    m_fObjectHeight=(std::max)(-HeightOffsetLimitCm,(std::min)(HeightOffsetLimitCm,fHeight));\n}"
  },
  {
    "p": "WorldEditor/Scene/SceneMapCursor.cpp",
    "old": "#include \"SceneMapCursor.h\"",
    "neu": "#include \"SceneMapCursor.h\"\n#include <algorithm>\n#include <cmath>"
  },
  {
    "p": "WorldEditor/Scene/SceneMapCursor.cpp",
    "old": "\tm_fYaw = m_fPitch = m_fRoll = 0.0f;",
    "neu": "\tm_fYaw = m_fPitch = m_fRoll = 0.0f;\n    m_fObjectHeight=0.0f;"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "    if(!bounded(r.height,5000)||!bounded(r.yaw,360)||!bounded(r.pitch,360)||!bounded(r.roll,360)){\n        reject(\"invalid transform values\");return;\n    }",
    "neu": "    if(!bounded(r.height,CCursorRenderer::HeightOffsetLimitCm)){\n        reject(\"Height offset / change must be within +/-100000 cm\");return;\n    }\n    if(!bounded(r.yaw,360)||!bounded(r.pitch,360)||!bounded(r.roll,360)){\n        reject(\"Invalid rotation values\");return;\n    }"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "        map->BackupObjectCurrent();\n    }else{",
    "neu": "        map->BackupObjectCurrent();\n        if(actual.size()==1&&r.height!=0){\n            Selection after;\n            if(Capture(*map,after)&&after.size()==1&&after[0].area==actual[0].area&&after[0].index==actual[0].index){\n                const auto& a=after[0].transform;const auto& b=actual[0].transform;\n                AmphyEditorDiag::Log(\"TRANSFORM\",\"Height before=%.2f requested=%.2f actual=%.2f\",\n                    b[2]+b[3],b[2]+b[3]+r.height,a[2]+a[3]);\n            }\n        }\n    }else{"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "        scene->ModernSetPlacementTransform(r.height,Degrees(r.yaw),Degrees(r.pitch),Degrees(r.roll),r.grid,r.gridCm,r.random,r.ambienceCm);",
    "neu": "        scene->ModernSetPlacementTransform(r.height,Degrees(r.yaw),Degrees(r.pitch),Degrees(r.roll),r.grid,r.gridCm,r.random,r.ambienceCm);\n        AmphyEditorDiag::Log(\"TRANSFORM\",\"Placement height requested=%.2f applied=%.2f\",r.height,scene->GetCursorObjectHeight());"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        ImGui::InputFloat(\"Height offset (cm)\",&draft.height,10,100,\"%.2f\");",
    "neu": "        ImGui::InputFloat(\"Height offset (cm)\",&draft.height,100,1000,\"%.2f\");\n        ImGui::Text(\"Active offset: %.2f cm\",current.height);\n        ImGui::TextWrapped(\"Negative offsets lower the model pivot below the picked surface. Range: -100000 to +100000 cm. Click Apply placement.\");\n        if(AmphyEditorDiagUI::Button(\"Lower offset 1000 cm\"))\n            draft.height=(std::max)(-CCursorRenderer::HeightOffsetLimitCm,draft.height-1000.f);\n        ImGui::SameLine();\n        if(AmphyEditorDiagUI::Button(\"Raise offset 1000 cm\"))\n            draft.height=(std::min)(CCursorRenderer::HeightOffsetLimitCm,draft.height+1000.f);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::InputFloat(single?\"Target Z (cm)\":\"Move Z (cm)\",&values[0],10,100,\"%.2f\");",
    "neu": "            if(single)ImGui::Text(\"Current model pivot Z: %.2f cm\",t[2]+t[3]);\n            ImGui::InputFloat(single?\"Target Z (cm)\":\"Move Z (cm)\",&values[0],100,1000,\"%.2f\");\n            if(AmphyEditorDiagUI::Button(\"Lower 1000 cm\"))values[0]-=1000.f;\n            ImGui::SameLine();\n            if(AmphyEditorDiagUI::Button(\"Raise 1000 cm\"))values[0]+=1000.f;\n            if(single)ImGui::Text(\"Requested Z change: %+.2f cm\",values[0]-t[2]-t[3]);\n            ImGui::TextWrapped(\"Negative Z is allowed. Up to 100000 cm change per Apply; no terrain clamp in Jolt maps.\");"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const float z=hit.z+m_CursorRenderer.GetObjectHeight();",
    "neu": "    const float offset=m_CursorRenderer.GetObjectHeight();\n    const float z=hit.z+offset;\n    AmphyEditorDiag::Log(\"TRANSFORM\",\"Jolt placement crc=%lu surfaceZ=%.2f offset=%.2f targetZ=%.2f\",\n        static_cast<unsigned long>(crc),hit.z,offset,z);\n    if(!std::isfinite(z)){LogBox(\"[ERROR] Invalid placement height.\");return;}"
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
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Object height range already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-object-height-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Object height range installed; backup '+backup);
console.log('Rebuild WorldEditor only; no native physics DLL or assets changed.');
