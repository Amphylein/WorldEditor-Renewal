// GPL-3.0. Update the isolated staged editor and its shared client library.
// Never restage or replace the existing local physics/Granny/UI overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {upgrade}=require('./wow-terrain-material-patch.cjs');
function install(root,check=false){
 root=fs.realpathSync(root);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const client=path.join(root,'metin2_client','Srcs','Client');
 const keys=['AreaTerrain.h','AreaTerrain.cpp','TerrainPatch.h','MapOutdoorRenderHTP.cpp','MapOutdoorRenderSTP.cpp'];
 const headers=['WowTerrainMaterialData.h','WowTerrainMaterialGpu.h'];
 const safe=p=>{const real=fs.realpathSync(p);if(!real.toLowerCase().startsWith(root.toLowerCase()+path.sep)||fs.lstatSync(p).isSymbolicLink())throw Error('Unsafe path '+p);return p;};
 const read=p=>{safe(p);if(!fs.lstatSync(p).isFile())throw Error('Not a file '+p);return fs.readFileSync(p);};
 for(const [rel,marker] of [['DataCtrl/MapAccessorTerrain.cpp','AMPHY_WOW_SPLAT_READONLY'],['DataCtrl/MapAccessorOutdoor.cpp','AMPHY_WOW_SPLAT_MAP_READONLY'],['MainFrm.cpp','AMPHY_WOW_SPLAT_PALETTE_READONLY']]){
  if(!read(path.join(client,'WorldEditor',rel)).toString('latin1').includes(marker))throw Error('Install WSB1 editor guards first with tools/install-wow-terrain-splats.js');
 }
 const game=safe(path.join(client,'GameLib'));
 const previous=keys.map(k=>read(path.join(game,k)));
 const next=upgrade(Object.fromEntries(keys.map((k,i)=>[k,previous[i].toString('latin1')])));
 const entries=keys.map((k,i)=>({rel:k,file:path.join(game,k),before:previous[i],after:Buffer.from(next[k],'latin1')}));
 for(const k of headers){
  const file=path.join(game,k),after=fs.readFileSync(path.join(__dirname,'..','native',k)),before=fs.existsSync(file)?read(file):null;
  if(before&&!before.equals(after))throw Error('Different existing '+k+'; inspect before replacing');
  entries.push({rel:k,file,before,after});
 }
 const changed=entries.filter(e=>!e.before||!e.before.equals(e.after));
 if(check){console.log('[CHECK] '+changed.length+' files need patching; no changes made');return changed.length;}
 if(!changed.length){console.log('[OK] WoW terrain material patch already present');return 0;}
 const backup=fs.mkdtempSync(path.join(path.dirname(root),'WE-WowMaterialBackup-'));
 for(const e of changed)if(e.before)fs.writeFileSync(path.join(backup,e.rel),e.before,{flag:'wx'});
 fs.writeFileSync(path.join(backup,'changed.json'),JSON.stringify(changed.map(e=>({path:e.rel,existed:!!e.before})),null,2));
 const written=[];
 try{
  for(const e of changed){
   if(e.before?!read(e.file).equals(e.before):fs.existsSync(e.file))throw Error('Source changed during installation: '+e.file);
   written.push(e);fs.writeFileSync(e.file,e.after,e.before?{}:{flag:'wx'});
  }
 }catch(error){
  const failed=[];for(const e of written.reverse())try{if(e.before)fs.writeFileSync(e.file,e.before);else fs.rmSync(e.file,{force:true});}catch(e){failed.push(e.message);}
  throw Error(error.message+'; backup: '+backup+(failed.length?'; rollback errors: '+failed.join('; '):''));
 }
 console.log('[OK] Installed WoW material source patch; backup: '+backup);return changed.length;
}
if(require.main===module)try{
 const [root,flag,...rest]=process.argv.slice(2);
 if(!root||flag&&flag!=='--check'||rest.length)throw Error('Usage: node tools/install-wow-terrain-materials.js AC_work-editor-test [--check]');
 install(root,flag==='--check');
}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={install};
