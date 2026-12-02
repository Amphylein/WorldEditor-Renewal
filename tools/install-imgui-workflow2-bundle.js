// GPL-3.0. All three W9 workflow stages preflight together; one backup.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const stages=[
 require('./install-imgui-workflow2'),
 require('./install-imgui-workflow2-gallery'),
 require('./install-imgui-workflow2-selection')
];
const files=[...new Set(stages.flatMap(s=>s.edits.map(e=>e.path)))];
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function patchFiles(sources){
 // Stages supersede anchors in earlier stages. Do not silently skip a
 // partially installed sequence. Existing individual backups can restore it.
 const ui=sources['ModernUI/ModernUI.cpp']||'';
 if(ui.includes('void saveWorkspacePreferences(){')||ui.includes('void drawWorkspaceAssetGrid(')||ui.includes('void workspaceSettings(){'))
  throw Error('Workflow stage already present; do not reapply the bundle over a partial or completed install.');
 let out={...sources};
 for(const stage of stages)out=stage.patchFiles(out);
 return out;
}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-imgui-workflow2-bundle.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const source={},absolute={};
 for(const key of files){
  const filename=fs.realpathSync(path.join(editor,key)),relative=path.relative(root,filename);
  if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Path escapes checkout: '+key);
  absolute[key]=filename;source[key]=fs.readFileSync(filename,'latin1');
 }
 const ui=source['ModernUI/ModernUI.cpp'];
 if(!ui.includes('refreshSceneObjectSnapshot')||!ui.includes('clipMax')||
    !ui.includes('Current model pivot Z:')||!source['ModernUI/AssetPreview.h'].includes('CopyPreviewGeometry(')||
    !source['ModernUI/ObjectTransforms.h'].includes('CCursorRenderer::HeightOffsetLimitCm'))
  throw Error('Current object explorer macro fix, signed height range and independent asset preview required.');
 const out=patchFiles(source);
 const changed=files.filter(key=>out[key]!==source[key]);
 if(process.argv.includes('--check')){
  console.log('All 3 workflow stages preflight OK. '+changed.length+' files would change.');return;
 }
 if(!changed.length){console.log('No changes');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-workflow2-bundle-backup-'));
 const manifest=[];
 for(const key of changed){
  const dest=path.join(backup,key);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const old=Buffer.from(source[key],'latin1'),next=Buffer.from(out[key],'latin1');
  fs.writeFileSync(dest,old);
  if(sha(fs.readFileSync(dest))!==sha(old))throw Error('Backup verification failed: '+key);
  manifest.push({file:key,before:sha(old),after:sha(next)});
 }
 fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(manifest,null,2));
 // Guard against another process editing files after preflight.
 for(const key of changed)if(fs.readFileSync(absolute[key],'latin1')!==source[key])
  throw Error('Source changed after preflight: '+key+'; no writes performed.');
 const attempted=[];
 try{
  for(const key of changed){
   attempted.push(key);fs.writeFileSync(absolute[key],out[key],'latin1');
   if(fs.readFileSync(absolute[key],'latin1')!==out[key])throw Error('Write verification failed: '+key);
  }
 }catch(error){
  const failures=[];
  for(const key of attempted)try{fs.writeFileSync(absolute[key],source[key],'latin1');if(fs.readFileSync(absolute[key],'latin1')!==source[key])throw Error('verify');}catch(e){failures.push(key);}
  if(failures.length)throw Error(error.message+'; rollback failed for '+failures.join(', ')+'; backup: '+backup);
  throw error;
 }
 console.log('All 3 workflow stages installed. SHA-256 verified source backup: '+backup);
}
if(require.main===module)main();
module.exports={files,patchFiles,stages};
