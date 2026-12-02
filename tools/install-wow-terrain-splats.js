// GPL-3.0. Update the isolated staged editor and its shared client library.
// Never restage or replace the existing local physics/Granny/UI overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {shared,editor}=require('./wow-terrain-splat-patch.cjs');
function addGuard(source,re,guard,marker){
 if(source.includes(marker))return source;
 const nl=source.includes('\r\n')?'\r\n':'\n',s=source.replace(/\r\n/g,'\n');
 if([...s.matchAll(new RegExp(re.source,'g'))].length!==1)throw Error('Missing/ambiguous editor guard: '+re);
 return s.replace(re,m=>m+'\n'+guard).replace(/\n/g,nl);
}
function outdoorGuard(s){
 return addGuard(s,/void CMapOutdoorAccessor::DrawTextureBrush\s*\([^)]*\)\s*\{/,
 '    // AMPHY_WOW_SPLAT_MAP_READONLY\n    if (GetFileAttributesA((m_strName+"\\\\wow-splat-readonly.txt").c_str()) != INVALID_FILE_ATTRIBUTES) return;',
 'AMPHY_WOW_SPLAT_MAP_READONLY');
}
function frameGuard(s){
 if(!s.includes('case EditTerrainTexture:'))throw Error('Install current ImGui texture tools before this update');
 return addGuard(s,/case EditTerrainTexture:\s*\{\s*TerrainTextureRequest r;\s*if\s*\(!TakeTerrainTextureRequest\(r\)\)\s*return;/,
 '            // AMPHY_WOW_SPLAT_PALETTE_READONLY\n            if (GetFileAttributesA((r.mapName+"\\\\wow-splat-readonly.txt").c_str()) != INVALID_FILE_ATTRIBUTES) { SetTerrainTextureStatus("Imported WoW splat layers are read-only."); return; }',
 'AMPHY_WOW_SPLAT_PALETTE_READONLY');
}
function install(root,check=false){
 root=fs.realpathSync(root);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const client=path.join(root,'metin2_client','Srcs','Client');
 const files=['GameLib/AreaTerrain.h','GameLib/AreaTerrain.cpp','GameLib/WowTerrainSplat.h','WorldEditor/DataCtrl/MapAccessorTerrain.cpp','WorldEditor/DataCtrl/MapAccessorOutdoor.cpp','WorldEditor/MainFrm.cpp'];
 const target=files.map(rel=>path.join(client,...rel.split('/')));
 const previous=target.map((file,i)=>{
  if(i===2&&!fs.existsSync(file))return null;
  const st=fs.lstatSync(file),real=fs.realpathSync(file);
  if(!st.isFile()||st.isSymbolicLink()||!real.toLowerCase().startsWith(root.toLowerCase()+path.sep))throw Error('Unsafe source path: '+file);
  return fs.readFileSync(file);
 });
 const sources=previous.map(b=>b===null?null:b.toString('latin1'));
 const patched=shared(sources[0],sources[1]),header=fs.readFileSync(path.join(__dirname,'..','native','WowTerrainSplat.h'));
 if(previous[2]&&!previous[2].equals(header))throw Error('Different existing WowTerrainSplat.h; inspect before replacing');
 const next=[Buffer.from(patched.h,'latin1'),Buffer.from(patched.c,'latin1'),header,Buffer.from(editor(sources[3]),'latin1'),Buffer.from(outdoorGuard(sources[4]),'latin1'),Buffer.from(frameGuard(sources[5]),'latin1')];
 const changed=target.map((file,i)=>({file,rel:files[i],before:previous[i],after:next[i]})).filter(e=>!e.before||!e.before.equals(e.after));
 if(check){console.log('[CHECK] '+changed.length+' files need patching; no changes made');return;}
 if(!changed.length){console.log('[OK] WoW terrain splat patch already present');return;}
 const backup=fs.mkdtempSync(path.join(path.dirname(root),'WE-WowSplatBackup-'));
 for(const e of changed){
  if(e.before){const p=path.join(backup,...e.rel.split('/'));fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,e.before,{flag:'wx'});}
 }
 fs.writeFileSync(path.join(backup,'changed.json'),JSON.stringify(changed.map(e=>({path:e.rel,existed:!!e.before})),null,2));
 const written=[];
 try{
  for(const e of changed){
   if(e.before?!fs.readFileSync(e.file).equals(e.before):fs.existsSync(e.file))throw Error('Source changed during installation: '+e.file);
   written.push(e);fs.writeFileSync(e.file,e.after,e.before?{}:{flag:'wx'});
  }
 }catch(error){
  const failed=[];for(const e of written.reverse())try{if(e.before)fs.writeFileSync(e.file,e.before);else fs.rmSync(e.file,{force:true});}catch(e){failed.push(e.message);}
  throw Error(error.message+'; backup: '+backup+(failed.length?'; rollback errors: '+failed.join('; '):''));
 }
 console.log('[OK] Installed WoW splat source patch; backup: '+backup);
}
if(require.main===module)try{
 const [root,flag,...rest]=process.argv.slice(2);
 if(!root||flag&&flag!=='--check'||rest.length)throw Error('Usage: node tools/install-wow-terrain-splats.js AC_work-editor-test [--check]');
 install(root,flag==='--check');
}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={install,outdoorGuard,frameGuard};
