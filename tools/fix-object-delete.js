// GPL-3.0. Install after accepted transform gizmo milestone.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-object-delete.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        void ModernPlayCurrentScene();",
    "neu": "        void ModernPlayCurrentScene();\n        bool ModernDeleteSelection();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "                const auto generation=m_pMapManagerAccessor->GetCollisionOverlayGeneration();\n                AmphyObjectTransform::Selection before;\n                const bool capture=ModernLiveReady()&&AmphyObjectTransform::Capture(*m_pMapManagerAccessor,before);\n                size_t totalBefore=0;\n                if(capture)for(BYTE i=0;i<9;++i){\n                    CAreaAccessor* area=nullptr;\n                    if(m_pMapManagerAccessor->GetArea(i,&area)&&area)totalBefore+=area->GetObjectDataCount();\n                }\n\t\t\t\tm_pMapManagerAccessor->BackupObject();\n\t\t\t\tm_pMapManagerAccessor->DeleteSelectedObject();\n\t\t\t\tm_pMapManagerAccessor->BackupObjectCurrent();\n                if(capture&&!before.empty()){\n                    size_t totalAfter=0;\n                    for(BYTE i=0;i<9;++i){\n                        CAreaAccessor* area=nullptr;\n                        if(m_pMapManagerAccessor->GetArea(i,&area)&&area)totalAfter+=area->GetObjectDataCount();\n                    }\n                    if(totalBefore==totalAfter+before.size())\n                        AmphyObjectTransform::SyncLive(*this,*m_pMapManagerAccessor,before,generation,true);\n                }",
    "neu": "                if(AmphyUI::Enabled()){\n                    if(AmphyUI::CanDeleteShortcut())ModernDeleteSelection();\n                }else {\n\t\t\t\tm_pMapManagerAccessor->BackupObject();\n\t\t\t\tm_pMapManagerAccessor->DeleteSelectedObject();\n\t\t\t\tm_pMapManagerAccessor->BackupObjectCurrent();\n                }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::ModernPlayCurrentScene(){",
    "neu": "bool CSceneMap::ModernDeleteSelection(){\n    using namespace AmphyObjectTransform;\n    auto reject=[](const char* reason){status=reason;AmphyEditorDiag::Log(\"DELETE\",\"Rejected: %s\",reason);return false;};\n    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()||!ModernObjectMode()||\n       PlaytestActive()||PlaytestPreparing())return reject(\"Delete requires object mode and a ready map\");\n    if(m_modernObjectMove||m_modernMarquee||AmphyGizmo::Active(*this))\n        return reject(\"Finish the current mouse gesture first\");\n    if(m_CursorRenderer.GetCurrentCRC())return reject(\"Disarm placement before deleting\");\n    auto& map=*m_pMapManagerAccessor;\n    Selection before;\n    if(!Capture(map,before)||before.empty())return reject(\"Select placed objects first\");\n    const auto generation=map.GetCollisionOverlayGeneration();\n    const bool live=ModernLiveReady();\n    auto count=[&map](){\n        size_t n=0;\n        for(BYTE i=0;i<9;++i){\n            CAreaAccessor* area=nullptr;\n            if(map.GetArea(i,&area)&&area)n+=area->GetObjectDataCount();\n        }\n        return n;\n    };\n    const auto totalBefore=count();\n    AmphyEditorDiag::Phase(\"delete selected objects\");\n    AmphyEditorDiag::Log(\"DELETE\",\"BEGIN count=%zu live=%d\",before.size(),int(live));\n    map.BackupObject();\n    map.DeleteSelectedObject();\n    map.BackupObjectCurrent();\n    const auto totalAfter=count();\n    if(totalBefore!=totalAfter+before.size())return reject(\"Unexpected deleted object count; check map and reprepare\");\n    const bool synced=live&&SyncLive(*this,map,before,generation,true);\n    status=synced?\"Objects deleted + live collision updated\":\"Objects deleted; reprepare Jolt if needed\";\n    AmphyEditorDiag::Log(\"DELETE\",\"END count=%zu live=%d\",before.size(),int(synced));\n    return true;\n}\nvoid CSceneMap::ModernPlayCurrentScene(){"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "    bool selected=false,grid=false,random=false;",
    "neu": "    bool selected=false,grid=false,random=false,remove=false;"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "        if(r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status=\"No changes\";return;}",
    "neu": "        if(r.remove){\n            scene->ModernDeleteSelection();\n            return;\n        }\n        if(r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status=\"No changes\";return;}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"One undo step per Apply. Indexed static collisions update live when ready. Unsupported edits require reprepare.\");",
    "neu": "            ImGui::Spacing();\n            ImGui::BeginDisabled(crc!=0);\n            if(AmphyEditorDiagUI::Button(\"Delete selected (Del)\",ImVec2(-1,0))){\n                Request r;r.map=map;r.generation=map->GetCollisionOverlayGeneration();\n                r.selected=true;r.remove=true;r.selection=selected;\n                AmphyObjectTransform::Post(host,CommandMessage,std::move(r));\n            }\n            ImGui::EndDisabled();\n            ImGui::TextWrapped(\"One undo step per Apply/Delete. Indexed static collisions update live when ready. Unsupported edits require reprepare.\");"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.h",
    "old": "bool DispatchingInput();",
    "neu": "bool DispatchingInput();\nbool CanDeleteShortcut();"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "bool mouseScene[3]{},mouseUI[3]{},dispatchingInput=false,uiFocusPending=false;",
    "neu": "bool mouseScene[3]{},mouseUI[3]{},dispatchingInput=false,uiFocusPending=false,sceneKeyboardFocus=false;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "mouseUI[0]=mouseUI[1]=mouseUI[2]=false;uiFocusPending=false;keyScene.fill(false);",
    "neu": "mouseUI[0]=mouseUI[1]=mouseUI[2]=false;uiFocusPending=false;sceneKeyboardFocus=false;keyScene.fill(false);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "bool DispatchingInput(){return dispatchingInput;}",
    "neu": "bool DispatchingInput(){return dispatchingInput;}\nbool CanDeleteShortcut(){\n    if(!Enabled()||!ctx||!sceneKeyboardFocus||uiFocusPending)return false;\n    ImGui::SetCurrentContext(ctx);\n    const auto& io=ImGui::GetIO();\n    return !io.WantTextInput&&!ImGui::IsAnyItemActive()&&\n        !mouseUI[0]&&!mouseUI[1]&&!mouseUI[2]&&!mouseScene[0]&&!mouseScene[1]&&!mouseScene[2];\n}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "if(msg!=WM_CAPTURECHANGED){keyScene.fill(false);uiFocusPending=false;}",
    "neu": "if(msg!=WM_CAPTURECHANGED){keyScene.fill(false);uiFocusPending=false;sceneKeyboardFocus=false;}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            uiFocusPending=mouseUI[index];\n            if(mouseUI[index])backend();",
    "neu": "            uiFocusPending=mouseUI[index];\n            sceneKeyboardFocus=mouseScene[index];\n            if(sceneKeyboardFocus&&!sceneDrag)ImGui::ClearActiveID();\n            if(mouseUI[index])backend();"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "    if (AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam))return 0;",
    "neu": "    if(message==WM_KEYDOWN&&wParam==VK_DELETE&&m_bInitialized&&AmphyUI::CanDeleteShortcut()&&\n       !(::GetKeyState(VK_CONTROL)&0x8000)&&!(::GetKeyState(VK_SHIFT)&0x8000)&&!(::GetKeyState(VK_MENU)&0x8000)){\n        auto* doc=GetDocument();\n        auto* scene=doc?doc->GetSceneMap():nullptr;\n        if(scene&&doc->GetActiveMode()==ID_VIEW_MAP&&scene->ModernObjectMode()){\n            if(!(lParam&(1LL<<30)))scene->ModernDeleteSelection();\n            return 0;\n        }\n    }\n    if (AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam))return 0;"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "    if (pMsg->hwnd==GetSafeHwnd() && pMsg->message>=WM_KEYFIRST && pMsg->message<=WM_KEYLAST &&",
    "neu": "    if(pMsg->hwnd==GetSafeHwnd()&&pMsg->message==WM_KEYDOWN&&pMsg->wParam==VK_DELETE&&\n       AmphyUI::CanDeleteShortcut()&&!(::GetKeyState(VK_CONTROL)&0x8000)&&\n       !(::GetKeyState(VK_SHIFT)&0x8000)&&!(::GetKeyState(VK_MENU)&0x8000)){\n        auto* doc=GetDocument();\n        if(doc&&doc->GetActiveMode()==ID_VIEW_MAP&&doc->GetSceneMap()&&doc->GetSceneMap()->ModernObjectMode()){\n            ::DispatchMessage(pMsg);return TRUE;\n        }\n    }\n    if (pMsg->hwnd==GetSafeHwnd() && pMsg->message>=WM_KEYFIRST && pMsg->message<=WM_KEYLAST &&"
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
if(!modified.length){console.log('[OK] Object deletion already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-object-delete-backup-'));
const manifest=[];
for(const [file,e] of modified){
 if(!e.original){manifest.push({path:file,created:true});continue;}
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified){if(e.original)fs.writeFileSync(file,e.original);else if(fs.existsSync(file))fs.unlinkSync(file);}throw err;}
console.log('[OK] Object deletion installed; backup '+backup);
console.log('Rebuild WorldEditor only. Existing physics DLL and compiler unchanged.');
