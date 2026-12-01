// GPL-3.0. Apply after asset workspace; editor test checkout ONLY.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-experimental-gr2.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "inline bool open=false,first=false,jobGenerate=false;",
    "neu": "inline bool open=false,first=false,jobGenerate=false,experimental=false,pendingPhysicsInvalidation=false;\ninline std::wstring jobMode;"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "CloseHandle(pi.hThread);job=pi.hProcess;jobCRC=crc;jobModel=model;jobGenerate=std::wstring(mode)!=L\"preview\";status=\"Asset tool running...\";",
    "neu": "CloseHandle(pi.hThread);job=pi.hProcess;jobCRC=crc;jobModel=model;jobMode=mode;\n        jobGenerate=jobMode==L\"mdatr\"||jobMode==L\"obj\"||jobMode==L\"gr2\";\n        status=\"Asset tool running...\";"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "    if(!job)return;\n    const DWORD wait=",
    "neu": "    if(pendingPhysicsInvalidation&&scene){\n        scene->InvalidateAssetCollision();\n        pendingPhysicsInvalidation=false;\n    }\n    if(!job)return;\n    const DWORD wait="
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "    if(jobGenerate){\n        status=\"AMPHYCOL generated and validated. Review the geometry before use.\";\n        if(same){\n            LoadMesh();\n            reloadCRC=crc;reloadModel=model;\n        }\n    }else{",
    "neu": "    if(jobMode==L\"activate-gr2\"||jobMode==L\"restore-standard\"){\n        if(scene)scene->InvalidateAssetCollision();\n        else pendingPhysicsInvalidation=true;\n        status=jobMode==L\"activate-gr2\"?\"Experimental collision activated. Save and prepare Jolt scene again.\":\"Standard collision restored. Save and prepare Jolt scene again.\";\n        if(same){reloadCRC=crc;reloadModel=model;}\n    }else if(jobMode==L\"gr2\"){\n        status=\"Experimental candidate generated and validated. Preview it, then explicitly apply it. Active collision unchanged.\";\n    }else if(jobGenerate){\n        status=\"AMPHYCOL generated and validated. Review the geometry before use.\";\n        if(same){\n            LoadMesh();\n            reloadCRC=crc;reloadModel=model;\n        }\n    }else{"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "        ImGui::BeginDisabled(job||!gr2||amp||!mdatr);",
    "neu": "        ImGui::SeparatorText(\"Collision generator\");\n        ImGui::BeginDisabled(job!=nullptr);\n        ImGui::Checkbox(\"Experimental: exact GR2 mesh\",&experimental);\n        ImGui::EndDisabled();\n        const bool candidate=IsFile(Sidecar(L\".experimental.amphycol\"));\n        const bool standard=IsFile(Sidecar(L\".standard.amphycol\"));\n        ImGui::Text(\"Experimental candidate: %s | Standard backup: %s\",candidate?\"found\":\"missing\",standard?\"found\":\"not saved\");\n        ImGui::TextDisabled(\"Checkbox selects generation/preview mode; Apply changes the active file.\");\n        if(experimental){\n            ImGui::TextWrapped(\"Rigid static GR2, transformed vertices, real steps and roof. All faces can block; upward faces up to 45 degrees can support movement. Review before use.\");\n            ImGui::BeginDisabled(job||!gr2||candidate);\n            if(ImGui::Button(\"Generate experimental GR2 collision\"))Start(L\"gr2\");\n            ImGui::EndDisabled();\n            ImGui::BeginDisabled(job||!candidate);\n            if(ImGui::Button(\"Preview experimental collision\"))Start(L\"preview-gr2\");\n            ImGui::EndDisabled();\n            ImGui::BeginDisabled(job||!candidate||!canEdit);\n            if(ImGui::Button(\"Apply experimental collision\"))ImGui::OpenPopup(\"Apply collision variant\");\n            ImGui::EndDisabled();\n        }else{\n        ImGui::BeginDisabled(job||!gr2||amp||!mdatr);"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "        ImGui::BeginDisabled(job||!amp);\n        if(ImGui::Button(\"Open interactive collision preview\"))Start(L\"preview\");\n        ImGui::EndDisabled();\n        if(!amp&&!mdatr&&!obj)ImGui::TextWrapped(\"No collision source. Export a reviewed same-stem OBJ; direct GR2 generation is not available yet.\");",
    "neu": "        ImGui::BeginDisabled(job||!standard);\n        if(ImGui::Button(\"Preview preserved standard collision\"))Start(L\"preview-standard\");\n        ImGui::EndDisabled();\n        ImGui::BeginDisabled(job||!standard||!canEdit);\n        if(ImGui::Button(\"Restore standard collision\"))ImGui::OpenPopup(\"Restore standard variant\");\n        ImGui::EndDisabled();\n        if(!amp&&!mdatr&&!obj)ImGui::TextWrapped(\"No legacy collision source. Try the experimental GR2 mode.\");\n        }\n        for(const auto* label:{\"Apply collision variant\",\"Restore standard variant\"}){\n            if(ImGui::BeginPopupModal(label,nullptr,ImGuiWindowFlags_AlwaysAutoResize)){\n                const bool apply=std::string(label)==\"Apply collision variant\";\n                ImGui::TextWrapped(apply?\"Replace active same-stem AMPHYCOL with the reviewed candidate? Existing standard is preserved separately. Reprepare the map before playtest.\":\"Restore the preserved standard AMPHYCOL? Reprepare the map before playtest.\");\n                ImGui::BeginDisabled(job||!canEdit);\n                if(ImGui::Button(\"Confirm\")){Start(apply?L\"activate-gr2\":L\"restore-standard\");ImGui::CloseCurrentPopup();}\n                ImGui::EndDisabled();\n                ImGui::SameLine();if(ImGui::Button(\"Cancel\"))ImGui::CloseCurrentPopup();\n                ImGui::EndPopup();\n            }\n        }\n        ImGui::BeginDisabled(job||!amp);\n        if(ImGui::Button(\"Preview active collision\"))Start(L\"preview\");\n        ImGui::EndDisabled();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "\t\tvoid RefreshCursor();",
    "neu": "\t\tvoid RefreshCursor();\n        void InvalidateAssetCollision();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::RefreshCursor()\n{",
    "neu": "void CSceneMap::InvalidateAssetCollision()\n{\n    if(m_pMapManagerAccessor&&m_pMapManagerAccessor->IsMapReady())\n        m_pMapManagerAccessor->InvalidatePhysicsSnapshot();\n}\nvoid CSceneMap::RefreshCursor()\n{"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "    if(!ok){status=\"Asset job failed: \"+(jobFolder/L\"asset.log\").string();return;}",
    "neu": "    if(!ok){\n        if(jobMode==L\"activate-gr2\"||jobMode==L\"restore-standard\"){\n            if(scene)scene->InvalidateAssetCollision();else pendingPhysicsInvalidation=true;\n        }\n        status=\"Asset job failed: \"+(jobFolder/L\"asset.log\").string();return;\n    }"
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
if(!modified.length){console.log('[OK] Experimental GR2 collision already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-experimental-gr2-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Experimental GR2 collision installed; backup '+backup);
console.log('Build AmphyGr2Collision and WorldEditor; deploy generator and asset-collision.js only.');
