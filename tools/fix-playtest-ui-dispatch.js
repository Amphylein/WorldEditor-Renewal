// GPL-3.0. Apply to the isolated editor checkout after modern input,
// object transforms, gizmo, live physics and the current playtest overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "WorldEditorView.cpp",
    "old": "            if(message==AmphyUI::CommandMessage){\n                if(wParam==AmphyUI::PlayStop)scene->StopPlaytest();\n                return 0;\n            }",
    "new": "            if(message==AmphyUI::CommandMessage){\n                // One reviewed dispatch route for playtest commands. Keep\n                // normal editor mutations blocked until playtest has stopped.\n                const bool allowed=wParam==AmphyUI::PlayStop||wParam==AmphyUI::PlayEditBegin;\n                AmphyEditorDiag::Log(\"PLAYUI\",\"command=%llu allowed=%d\",\n                    static_cast<unsigned long long>(wParam),int(allowed));\n                if(allowed){\n                    if(auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd()))\n                        frame->ModernExecute(wParam,lParam);\n                    else AmphyEditorDiag::Log(\"PLAYUI\",\"No main frame for playtest command\");\n                }\n                return 0;\n            }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        const bool scene=mouseScene[index],ui=mouseUI[index];\n        mouseScene[index]=mouseUI[index]=false;\n        if(ui){backend();return true;}\n        return !scene; // ignore unmatched releases, never start an action",
    "new": "        const bool scene=mouseScene[index],ui=mouseUI[index];\n        mouseScene[index]=mouseUI[index]=false;\n        AmphyEditorDiag::Log(\"INPUT\",\"button=%d up owner=%s\",index,ui?\"imgui\":scene?\"scene\":\"none\");\n        if(ui){backend();return true;}\n        return !scene; // ignore unmatched releases, never start an action"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(host) ::PostMessageW(host,CommandMessage,c,value);",
    "new": "    if(!host||!::PostMessageW(host,CommandMessage,c,value)){\n        AmphyEditorDiag::Log(\"COMMAND\",\"post failed id=%llu error=%lu\",\n            static_cast<unsigned long long>(c),static_cast<unsigned long>(host?::GetLastError():ERROR_INVALID_WINDOW_HANDLE));\n    }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        // Button/checkbox activation must not latch movement pause after release.\n        const bool editingWithMouse=ImGui::IsAnyItemActive()&&\n            (ImGui::IsMouseDown(0)||ImGui::IsMouseDown(1)||ImGui::IsMouseDown(2));\n        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantTextInput||editingWithMouse);",
    "new": "        // Pause only character input, never the UI event or command pump.\n        // Our Win32 gesture owner is cleared on release/capture loss.\n        // An ordinary button or slider must not latch movement after release.\n        const bool editingWithMouse=mouseUI[0]||mouseUI[1]||mouseUI[2];\n        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantTextInput||editingWithMouse);"
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits)result[e.path]=patchText(result[e.path],e);return result;}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/fix-playtest-ui-dispatch.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const sources={},files={};
 for(const e of edits){
  const file=fs.realpathSync(path.join(editor,e.path));
  if(path.relative(root,file).startsWith('..'))throw Error('Path escapes checkout');
  files[e.path]=file;sources[e.path]=fs.readFileSync(file,'latin1');
 }
 const header=fs.readFileSync(path.join(editor,'ModernUI','ModernUI.h'),'latin1');
 const frame=fs.readFileSync(path.join(editor,'MainFrm.cpp'),'latin1');
 if(!header.includes('PlayEditBegin=')||!frame.includes('scene->BeginPlaytestObjectCorrection()'))
  throw Error('Install playtest object correction first');
 const out=patchFiles(sources);
 if(process.argv.includes('--check')){console.log('Playtest UI dispatch preflight OK');return;}
 const changed=Object.keys(out).filter(p=>out[p]!==sources[p]);
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-playtest-ui-dispatch-backup-'));
 for(const p of changed){const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,sources[p],'latin1');}
 try{for(const p of changed)fs.writeFileSync(files[p],out[p],'latin1');}
 catch(error){for(const p of changed)fs.writeFileSync(files[p],sources[p],'latin1');throw error;}
 console.log('Playtest UI dispatch installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
