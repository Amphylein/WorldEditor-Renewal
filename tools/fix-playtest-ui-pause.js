// GPL-3.0. Apply after asset workspace; editor test checkout ONLY.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-playtest-ui-pause.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantTextInput||ImGui::IsAnyItemActive());",
    "neu": "        // Button/checkbox activation must not latch movement pause after release.\n        const bool editingWithMouse=ImGui::IsAnyItemActive()&&\n            (ImGui::IsMouseDown(0)||ImGui::IsMouseDown(1)||ImGui::IsMouseDown(2));\n        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantTextInput||editingWithMouse);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    if(m_playInputBlocked){pause(\"Paused: active UI control\");return;}\n    m_playPauseReason=\"\";",
    "neu": "    if(m_playInputBlocked){pause(\"Movement paused while editing UI\");return;}\n    m_playPauseReason=\"\";"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            if(*scene->PlaytestPauseReason())ImGui::TextWrapped(\"%s\",scene->PlaytestPauseReason());\n            if(scene->LabPlaying())ImGui::TextColored(ImVec4(.4f,.8f,1,1),\"TEMPORARY COLLISION LAB\");\n            bool capsule=scene->PlaytestShowCapsule();\n            if(ImGui::Checkbox(\"Show physics capsule\",&capsule))scene->SetPlaytestShowCapsule(capsule);\n            AmphyEditor::PhysicsGroundProbe probe{};\n            if(scene->PlaytestGroundProbe(probe)){\n                if(probe.flags&1u){\n                    ImGui::Text(\"Actual floor Z %.2f | feet gap %.2f cm\",probe.floorZ,probe.feetZ-probe.floorZ);\n                    ImGui::Text(\"Floor normal Z %.3f | body %u\",probe.floorNormalZ,probe.floorBody);\n                    if(probe.flags&4u)ImGui::TextColored(ImVec4(1,.65f,.2f,1),\"Ray starts inside collision; floor Z is not reliable.\");\n                }else ImGui::TextDisabled(\"No center ray ground within 400 cm\");\n                if(probe.flags&2u)\n                    ImGui::Text(\"Sweep contact Z %.2f | normal %.3f | body %u\",probe.contactZ,probe.contactNormalZ,probe.contactBody);\n                else ImGui::TextDisabled(\"No valid support sweep\");\n                if(ImGui::Button(\"Log ground diagnostics\")){\n                    TraceError(\"Ground probe v2: pos=(%.3f,%.3f,%.3f) feet=%.3f floor=%.3f floorNormalZ=%.4f floorBody=%u contact=%.3f contactNormalZ=%.4f contactBody=%u fraction=%.6f flags=%u playFlags=%u\",\n                        p.x,p.y,p.z,probe.feetZ,probe.floorZ,probe.floorNormalZ,probe.floorBody,probe.contactZ,probe.contactNormalZ,probe.contactBody,probe.fraction,probe.flags,p.flags);\n                }\n            }else ImGui::TextDisabled(\"Ground diagnostics unavailable: check physics DLL version.\");",
    "neu": "            if(*scene->PlaytestPauseReason())ImGui::TextWrapped(\"%s\",scene->PlaytestPauseReason());\n            if(scene->LabPlaying())ImGui::TextColored(ImVec4(.4f,.8f,1,1),\"TEMPORARY COLLISION LAB\");\n            bool capsule=scene->PlaytestShowCapsule();\n            if(ImGui::Checkbox(\"Show physics capsule\",&capsule))scene->SetPlaytestShowCapsule(capsule);\n            AmphyEditor::PhysicsGroundProbe probe{};\n            if(scene->PlaytestGroundProbe(probe)){\n                if(probe.flags&1u){\n                    ImGui::Text(\"Actual floor Z %.2f | feet gap %.2f cm\",probe.floorZ,probe.feetZ-probe.floorZ);\n                    ImGui::Text(\"Floor normal Z %.3f | body %u\",probe.floorNormalZ,probe.floorBody);\n                    if(probe.flags&4u)ImGui::TextColored(ImVec4(1,.65f,.2f,1),\"Ray starts inside collision; floor Z is not reliable.\");\n                }else ImGui::TextDisabled(\"No center ray ground within 400 cm\");\n                if(probe.flags&2u)\n                    ImGui::Text(\"Sweep contact Z %.2f | normal %.3f | body %u\",probe.contactZ,probe.contactNormalZ,probe.contactBody);\n                else ImGui::TextDisabled(\"No valid support sweep\");\n                static unsigned probeLogCount=0;\n                if(ImGui::Button(\"Log ground diagnostics\")){\n                    ++probeLogCount;\n                    TraceError(\"Ground probe v2: pos=(%.3f,%.3f,%.3f) feet=%.3f floor=%.3f floorNormalZ=%.4f floorBody=%u contact=%.3f contactNormalZ=%.4f contactBody=%u fraction=%.6f flags=%u playFlags=%u\",\n                        p.x,p.y,p.z,probe.feetZ,probe.floorZ,probe.floorNormalZ,probe.floorBody,probe.contactZ,probe.contactNormalZ,probe.contactBody,probe.fraction,probe.flags,p.flags);\n                }\n                if(probeLogCount)ImGui::TextDisabled(\"Ground probe written to console/syserr (%u).\",probeLogCount);\n            }else ImGui::TextDisabled(\"Ground diagnostics unavailable: check physics DLL version.\");"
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
if(!modified.length){console.log('[OK] Playtest UI pause fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-playtest-ui-pause-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Playtest UI pause fix installed; backup '+backup);
console.log('Rebuild WorldEditor only; no native physics changes.');
