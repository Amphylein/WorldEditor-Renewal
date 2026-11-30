// GPL-3.0. Correct Jolt placement ray to match the legacy forward ray.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-jolt-placement-ray.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const file=path.join(root,'metin2_client','Srcs','Client','WorldEditor','Scene','SceneMap.cpp');
const edits=[
  {
    "old": "    float direction[]={tx-ox,oy-ty,tz-oz};",
    "neu": "    // CScreen::SetCursorPosition uses -ms_vtPickRayDir for ms_Ray.\n    // GetPickingPosition returns the unnegated legacy vector.\n    // Match the forward terrain ray, then reflect render Y into map Y.\n    float direction[]={ox-tx,ty-oy,oz-tz};"
  },
  {
    "old": "    if (m_physicsBridge.Ray(origin,direction,hit)!=1 || hit.nz<=0.0f)\n    {\n        LogBox(\"[ERROR] No upward-facing Jolt ground surface; no terrain fallback.\");\n        return;\n    }",
    "neu": "    const int rayResult=m_physicsBridge.Ray(origin,direction,hit);\n    if (rayResult!=1 || hit.nz<=0.0f)\n    {\n        TraceError(\"Jolt placement ray: result=%d origin=(%.2f,%.2f,%.2f) delta=(%.2f,%.2f,%.2f) hit=(%.2f,%.2f,%.2f) normalZ=%.4f\",\n            rayResult,origin[0],origin[1],origin[2],direction[0],direction[1],direction[2],hit.x,hit.y,hit.z,hit.nz);\n        LogBox(\"[ERROR] Jolt placement: no upward-facing ground. See syserr for ray diagnostics.\");\n        return;\n    }"
  }
];
const patch=function patch(s){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 for(const e of edits){
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(a.length===0&&b.length===1)continue;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous placement anchor: '+e.old.slice(0,100));
 const m=a[0];s=s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
 }
 return s;
};
const original=fs.readFileSync(file),source=original.toString('latin1'),updated=patch(source);
if(updated===source){console.log('[OK] Jolt placement ray fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-placement-ray-backup-'));
const dest=path.join(backup,'SceneMap.cpp.bak');
fs.writeFileSync(dest,original);
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify([{path:file,backup:dest}],null,2));
try{fs.writeFileSync(file,Buffer.from(updated,'latin1'));}
catch(e){fs.writeFileSync(file,original);throw e;}
console.log('[OK] Jolt placement ray fix installed; backup '+backup);
console.log('Rebuild WorldEditor Debug x64. No Jolt DLL ABI changes.');
