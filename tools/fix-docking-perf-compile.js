// GPL-3.0. Compile hotfix for the previously installed docking/perf patch.
// The legacy type is spelled TTerainSplat; handle both spellings and auto.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-docking-perf-compile.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use test checkout only');
const client=path.join(root,'metin2_client','Srcs','Client');
const specs=[
  {
    "p": "GameLib/AreaTerrain.cpp",
    "member": "m_MarkedSplatPatch",
    "marker": "Marked terrain texture allocation failed:"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorTerrain.cpp",
    "member": "m_RAWAttrSplatPatch",
    "marker": "Editor attr texture allocation failed:"
  }
];
const patch=(s,spec)=>{
 if(!s.includes(spec.marker))throw Error("Install docking/perf patch first: "+spec.p);
 const pattern=new RegExp("\\b(TTerrainSplat|TTerainSplat|auto)\\s*&\\s*(rAttrSplat|rSplat)\\s*=\\s*"+spec.member+"\\.Splats\\[0\\];","g");
 const matches=[...s.matchAll(pattern)];
 const names=matches.map(m=>m[2]).sort().join(",");
 if(names!=="rAttrSplat,rSplat")throw Error("Unexpected splat declarations in "+spec.p+": "+names);
 return s.replace(pattern,(_,type,name)=>"auto& "+name+" = "+spec.member+".Splats[0];");
};
const changes=[];
for(const spec of specs){
 const file=path.join(client,spec.p);
 const original=fs.readFileSync(file);
 const source=original.toString('latin1');
 const updated=patch(source,spec);
 if(updated!==source)changes.push({file,original,updated});
}
if(!changes.length){console.log('[OK] Terrain splat compile hotfix already applied');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-docking-compile-backup-'));
const manifest=[];
for(const c of changes){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,c.original);
 manifest.push({path:c.file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const c of changes)fs.writeFileSync(c.file,Buffer.from(c.updated,'latin1'));}
catch(e){for(const c of changes)fs.writeFileSync(c.file,c.original);throw e;}
console.log('[OK] Terrain splat compile hotfix installed; backup '+backup);
