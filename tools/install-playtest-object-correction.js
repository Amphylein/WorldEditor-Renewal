// GPL-3.0. Apply to the isolated editor checkout after modern input,
// object transforms, gizmo, live physics and the current playtest overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.h",
    "old": "struct Asset { DWORD crc; std::string name; };",
    "new": "inline constexpr Command PlayEditBegin=static_cast<Command>(0x5a10);\ninline constexpr Command PlayEditResume=static_cast<Command>(0x5a11);\ninline constexpr Command PlayEditFinish=static_cast<Command>(0x5a12);\nstruct Asset { DWORD crc; std::string name; };"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        bool PlaytestActive() const { return m_playActive; }",
    "new": "        bool PlaytestActive() const { return m_playActive; }\n        bool PlaytestObjectCorrection() const noexcept {return m_playCorrection;}\n        bool PlaytestCorrectionHasGround() const noexcept {return m_playCorrectionGrounded;}\n        bool BeginPlaytestObjectCorrection();\n        void FinishPlaytestObjectCorrection() noexcept;\n        void ResumePlaytestObjectCorrection(bool precise);"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        bool m_playActive=false;",
    "new": "        bool m_playActive=false;\n        bool m_playCorrection=false,m_playCorrectionResume=false;\n        bool m_playCorrectionPrecise=false,m_playCorrectionGrounded=false;\n        std::string m_playCorrectionMap;\n        D3DXVECTOR3 m_playCorrectionSpawn{};"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::StopPlaytest(bool restoreCamera)",
    "new": "// Authoring mode entered from playtest. Simulation is stopped, not\n// allowed to run against stale collision while map transforms are edited.\nbool CSceneMap::BeginPlaytestObjectCorrection()\n{\n    if(!m_playActive||PlaytestPreparing()||!m_pMapManagerAccessor||\n       !m_pMapManagerAccessor->IsMapReady()||!m_pMapAccessor)return false;\n    const auto& p=m_playState;\n    const float floor=p.z-p.radius-p.halfHeight-p.skin;\n    m_playCorrectionMap=m_pMapAccessor->GetName();\n    m_playCorrectionGrounded=(p.flags&AmphyEditor::PlayGrounded)!=0&&\n        std::isfinite(p.x)&&std::isfinite(p.y)&&std::isfinite(floor);\n    m_playCorrectionSpawn=D3DXVECTOR3(p.x,p.y,floor);\n    // Keep the playtest camera. Stop releases player visual, input capture\n    // and (when installed) native moving-platform bindings.\n    StopPlaytest(false);\n    m_physicsBridge.Reset(); // never resume an old snapshot, even after Undo\n    ModernCancelObjectGesture();\n    m_pMapManagerAccessor->EditingEnd();\n    m_pMapManagerAccessor->SetHeightEditing(false);\n    m_pMapManagerAccessor->SetTextureEditing(false);\n    m_pMapManagerAccessor->SetWaterEditing(false);\n    m_pMapManagerAccessor->SetAttrEditing(false);\n    m_pMapManagerAccessor->SetMonsterAreaInfoEditing(false);\n    m_pMapManagerAccessor->CancelSelect();\n    ChangeCursor(0);\n    SetEditingMode(EDITING_MODE_OBJECT);\n    m_playCorrection=true;\n    m_playCorrectionResume=false;\n    m_playCorrectionPrecise=false;\n    AmphyEditorDiag::Log(\"PLAYEDIT\",\"Entered object correction with playtest camera\");\n    return true;\n}\nvoid CSceneMap::FinishPlaytestObjectCorrection() noexcept\n{\n    m_playCorrection=false;\n    m_playCorrectionResume=false;\n    m_playCorrectionPrecise=false;\n    m_playCorrectionGrounded=false;\n    m_playCorrectionMap.clear();\n}\nvoid CSceneMap::ResumePlaytestObjectCorrection(bool precise)\n{\n    if(!m_playCorrection||m_playActive||PlaytestPreparing()||\n        !m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()||\n        !m_pMapAccessor||m_playCorrectionMap!=m_pMapAccessor->GetName())return;\n    if(precise&&!m_playCorrectionGrounded)return;\n    // The existing one-click pipeline is the persistence boundary:\n    // SaveMap -> compile current authored map -> verify -> PlayStart.\n    ModernCancelObjectGesture();\n    m_pMapManagerAccessor->EditingEnd();\n    ChangeCursor(0);\n    m_playCorrectionPrecise=precise;\n    m_playCorrectionResume=true;\n    StartPlaytest(true,true);\n    if(!PlaytestPreparing())m_playCorrectionResume=false;\n}\n\nvoid CSceneMap::StopPlaytest(bool restoreCamera)"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::StartPreparedPlaytest()\n{\n    if(!ms_Camera)return;",
    "new": "void CSceneMap::StartPreparedPlaytest()\n{\n    if(!ms_Camera)return;\n    if(m_playCorrectionResume){\n        m_playCorrectionResume=false;\n        if(!m_playCorrection||!m_pMapAccessor||m_playCorrectionMap!=m_pMapAccessor->GetName()){\n            FinishPlaytestObjectCorrection();return;\n        }\n        if(m_playCorrectionPrecise){\n            StartPlaytestAt(m_playCorrectionSpawn.x,m_playCorrectionSpawn.y,m_playCorrectionSpawn.z);\n            return;\n        }\n        // Camera restart uses the existing normal spawn search below.\n    }"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    m_playActive=true;m_playTick=",
    "new": "    FinishPlaytestObjectCorrection();\n    m_playActive=true;m_playTick="
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    UpdatePlaytest();\n\tif (!m_pMapManagerAccessor->IsMapReady())",
    "new": "    if(m_playCorrection&&(!m_pMapManagerAccessor->IsMapReady()||!m_pMapAccessor||m_playCorrectionMap!=m_pMapAccessor->GetName()))\n        FinishPlaytestObjectCorrection();\n    if(m_playCorrectionResume&&!PlaytestPreparing())m_playCorrectionResume=false;\n    UpdatePlaytest();\n\tif (!m_pMapManagerAccessor->IsMapReady())"
  },
  {
    "path": "MainFrm.cpp",
    "old": "    if(scene && scene->PlaytestActive()) {\n        if(command==PlayStop)scene->StopPlaytest();\n        return;\n    }",
    "new": "    if(scene && scene->PlaytestActive()) {\n        if(command==PlayStop)scene->StopPlaytest();\n        else if(command==PlayEditBegin&&ready&&doc->GetActiveMode()==ID_VIEW_MAP){\n            if(scene->BeginPlaytestObjectCorrection()){\n                doc->SetEditingMapAttribute(false);\n                doc->SetEditingDirectionalLight(false);\n                // Keep the modern panels and leave the current camera alone.\n                ShowControlBar(&m_wndMapCtrlBar,FALSE,FALSE);\n                ShowControlBar(&m_wndObjectCtrlBar,FALSE,FALSE);\n                ShowControlBar(&m_wndEffectCtrlBar,FALSE,FALSE);\n                ShowControlBar(&m_wndFlyCtrlBar,FALSE,FALSE);\n                m_wndMapCtrlBar.m_pageTab.CheckDlgButton(IDC_MAP_TAB_OBJECT,BST_CHECKED);\n                for(UINT n:{IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE})\n                    m_wndMapCtrlBar.m_pageTab.CheckDlgButton(n,BST_UNCHECKED);\n            }\n        }\n        return;\n    }\n    if(command==PlayEditResume||command==PlayEditFinish){\n        if(!scene||scene->PlaytestPreparing())return;\n        if(command==PlayEditFinish)scene->FinishPlaytestObjectCorrection();\n        else if(ready&&doc->GetActiveMode()==ID_VIEW_MAP)scene->ResumePlaytestObjectCorrection(value!=0);\n        return;\n    }"
  },
  {
    "path": "MainFrm.cpp",
    "old": "void CMainFrame::RunLoadMapEvent()\n{\n\tm_wndMapCtrlBar.RunLoadMapEvent();",
    "new": "void CMainFrame::RunLoadMapEvent()\n{\n    if(auto* doc=static_cast<CWorldEditorDoc*>(GetActiveDocument()))\n        if(auto* scene=doc->GetSceneMap())scene->FinishPlaytestObjectCorrection();\n\tm_wndMapCtrlBar.RunLoadMapEvent();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            button(\"Stop playtest\",PlayStop);",
    "new": "            button(\"Pause & edit map objects\",PlayEditBegin);\n            button(\"Stop playtest\",PlayStop);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(ImGui::Begin(\"Workspace\")) {",
    "new": "    if(inMap&&scene&&scene->PlaytestObjectCorrection()){\n        ImGui::SetNextWindowSize(ImVec2(430,220),ImGuiCond_FirstUseEver);\n        if(ImGui::Begin(\"Playtest - Object Correction\")){\n            panelRect();\n            ImGui::TextColored(ImVec4(1.f,.77f,.35f,1.f),\"Simulation paused - editing the actual map\");\n            ImGui::TextWrapped(\"Click the object in the viewport. Use Move / Rotate in the object tools and drag the axis or ring. For a small height correction, use the selected-object height input.\");\n            ImGui::TextWrapped(\"Undo / Redo works as in the normal editor. Saving resumes only after fresh collision compilation.\");\n            if(scene->PlaytestPreparing())ImGui::TextWrapped(\"Saving / preparing the new Jolt scene...\");\n            ImGui::BeginDisabled(!ready||scene->PlaytestPreparing());\n            ImGui::BeginDisabled(!scene->PlaytestCorrectionHasGround());\n            if(ImGui::Button(\"Save & resume at previous position\"))post(PlayEditResume,1);\n            ImGui::EndDisabled();\n            if(ImGui::Button(\"Save & resume near camera\"))post(PlayEditResume,0);\n            button(\"Continue editing (no restart)\",PlayEditFinish);\n            ImGui::EndDisabled();\n            ImGui::TextDisabled(\"Previous position requires a walkable floor within the original narrow spawn probe.\");\n        } ImGui::End();\n    }\n    if(ImGui::Begin(\"Workspace\")) {"
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits)result[e.path]=patchText(result[e.path],e);return result;}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-playtest-object-correction.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const sources={},files={};
 for(const e of edits){
  const file=fs.realpathSync(path.join(editor,e.path));
  if(path.relative(root,file).startsWith('..'))throw Error('Path escapes checkout');
  files[e.path]=file;sources[e.path]=fs.readFileSync(file,'latin1');
 }
 if(!sources['Scene/SceneMap.cpp'].includes('void CSceneMap::ModernCancelObjectGesture()')||
    !sources['Scene/SceneMap.cpp'].includes('void CSceneMap::StartPlaytest(bool startAfterBuild,bool saveBeforeBuild)')||
    !sources['ModernUI/ModernUI.cpp'].includes('drawObjectTransforms(map,scene,')||
    !sources['ModernUI/ModernUI.cpp'].includes('ModernGizmoView('))
  throw Error('Install modern input, object transforms, transform gizmo and one-click playtest first');
 const out=patchFiles(sources);
 if(process.argv.includes('--check')){console.log('Playtest object correction preflight OK');return;}
 const changed=Object.keys(out).filter(p=>out[p]!==sources[p]);
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-playtest-object-correction-backup-'));
 for(const p of changed){const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,sources[p],'latin1');}
 try{for(const p of changed)fs.writeFileSync(files[p],out[p],'latin1');}
 catch(error){for(const p of changed)fs.writeFileSync(files[p],sources[p],'latin1');throw error;}
 console.log('Playtest object correction installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
