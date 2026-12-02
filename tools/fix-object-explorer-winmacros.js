// GPL-3.0. Repair the already installed W9 object ID overlay.
// Avoid Windows min/max macros; do not change global preprocessor settings.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    const ImVec2 min=central->Pos,max(central->Pos.x+central->Size.x,central->Pos.y+central->Size.y);",
    "new": "    const ImVec2 clipMin=central->Pos;\n    const ImVec2 clipMax(central->Pos.x+central->Size.x,central->Pos.y+central->Size.y);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    draw->PushClipRect(min,max,true);",
    "new": "    draw->PushClipRect(clipMin,clipMax,true);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        if(p.x<min.x||p.y<min.y||p.x>max.x||p.y>max.y)continue;",
    "new": "        if(p.x<clipMin.x||p.y<clipMin.y||p.x>clipMax.x||p.y>clipMax.y)continue;"
  }
];
function patchFiles(sources){
 const result={...sources};
 const key='ModernUI/ModernUI.cpp';
 const source=result[key];
 if(typeof source!=='string')throw Error('Missing '+key);
 // Restrict changes to the exact overlay function, not other drawing code.
 const begin=source.indexOf('void drawSceneObjectIds(CSceneMap* scene,');
 const end=source.indexOf('\nvoid theme(HWND hwnd) {',begin);
 if(begin<0||end<0||source.indexOf('void drawSceneObjectIds(CSceneMap* scene,',begin+1)>=0)
  throw Error('Object explorer overlay not found; install current object explorer first');
 let block=source.slice(begin,end);
 for(const e of edits)block=patchText(block,e);
 result[key]=source.slice(0,begin)+block+source.slice(end);
 return result;
}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/fix-object-explorer-winmacros.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const key='ModernUI/ModernUI.cpp';
 const file=fs.realpathSync(path.join(root,'metin2_client','Srcs','Client','WorldEditor',key));
 const relative=path.relative(root,file);
 if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Path escapes checkout');
 const source=fs.readFileSync(file,'latin1');
 const out=patchFiles({[key]:source})[key];
 if(process.argv.includes('--check')){console.log('Object explorer Windows macro preflight OK');return;}
 if(out===source){console.log('Already fixed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-object-explorer-winmacros-backup-'));
 fs.writeFileSync(path.join(backup,'ModernUI.cpp'),source,'latin1');
 try{fs.writeFileSync(file,out,'latin1');}
 catch(error){fs.writeFileSync(file,source,'latin1');throw error;}
 console.log('Object explorer Windows macro fix installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
