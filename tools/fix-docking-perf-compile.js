// GPL-3.0. Compile hotfix for the previously installed docking/perf patch.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=fs.realpathSync(process.argv[2]||'');
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use test checkout only');
const file=path.join(root,'metin2_client','Srcs','Client','GameLib','AreaTerrain.cpp');
const original=fs.readFileSync(file);
let source=original.toString('latin1');
if(!source.includes('Marked terrain texture allocation failed:'))throw Error('Install docking/perf patch first');
const pattern=/\bTTerrainSplat\s*&\s*(rAttrSplat|rSplat)\s*=\s*m_MarkedSplatPatch\.Splats\[0\];/g;
const matches=[...source.matchAll(pattern)];
const fixed=[...source.matchAll(/\bauto\s*&\s*(rAttrSplat|rSplat)\s*=\s*m_MarkedSplatPatch\.Splats\[0\];/g)];
const names=[...matches,...fixed].map(m=>m[1]).sort().join(',');
if(names!=='rAttrSplat,rSplat')throw Error('Unexpected marked-splat declarations: '+names);
if(!matches.length){console.log('[OK] Marked splat compile hotfix already applied');process.exit(0);}
source=source.replace(pattern,(_,name)=>'auto& '+name+' = m_MarkedSplatPatch.Splats[0];');
const backup=fs.mkdtempSync(path.join(root,'amphy-docking-compile-backup-'));
const dest=path.join(backup,'AreaTerrain.cpp.bak');
fs.writeFileSync(dest,original);
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify([{path:file,backup:dest}],null,2));
try{fs.writeFileSync(file,Buffer.from(source,'latin1'));}
catch(e){fs.writeFileSync(file,original);throw e;}
console.log('[OK] Marked splat compile hotfix installed; backup '+backup);
