// GPL-3.0. Restore the seven missing W9 UI features on an already integrated
// MAIN checkout (property folders required). Preflight all eight dependent
// stages in memory, then write once, preserving unrelated staged source.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const names=['environment-preview','environment-sky','environment-export','environment-gradient',
             'environment-load','optional-environment','spawn-draft','spawn-catalogue'];
const stages=names.map(name=>({name,...require('./install-imgui-'+name)}));
const files=[...new Set(stages.flatMap(stage=>stage.edits.map(e=>e.path)))];
const ui='ModernUI/ModernUI.cpp';
const {checks,audit}=require('./check-main-stage');
const finalMarkers=['environmentEditor','environmentLoadPanel','environmentTextureEditor',
 'Sky gradient bands','environmentExportPanel','None##newMapEnvironment','spawnEditor','regenCataloguePanel'];
function patchFiles(sources){
 const original=sources[ui]||'';
 if(!original.includes('propertyFolderPanel(inMap&&scene')||
    !(sources['MainFrm.cpp']||'').includes('case ManagePropertyFolder:'))
    throw Error('Property folder stage must already be installed.');
 const installed=finalMarkers.filter(marker=>original.includes(marker));
 if(installed.length===finalMarkers.length)return {...sources};
 if(installed.length)throw Error('Partial environment/spawn installation detected: '+installed.join(', ')+
  '. Do not reapply the sequence blindly; inspect the local source and installer backups.');
 if((sources['DataCtrl/MapManagerAccessor.h']||'').includes('ModernApplyEnvironmentGroup')||
    (sources['MainFrm.cpp']||'').includes('case ApplyEnvironmentPreview:'))
    throw Error('Partial native environment implementation detected. Inspect before updating.');
 let out={...sources};
 for(const stage of stages){
    try{out=stage.patchFiles(out);}
    catch(e){throw Error('Stage '+stage.name+': '+e.message+'; no source files written.');}
 }
 for(const marker of finalMarkers)if(!out[ui].includes(marker))throw Error('Missing final UI marker: '+marker);
 // Keep each pre-existing audit marker on every touched editor file.
 for(const [,file,markers] of checks){
    const prefix='metin2_client/Srcs/Client/WorldEditor/';
    if(!file.startsWith(prefix))continue;
    const rel=file.slice(prefix.length);
    if(typeof sources[rel]!=='string')continue;
    for(const marker of markers)if(sources[rel].includes(marker)&&!out[rel].includes(marker))
       throw Error('Existing feature marker removed: '+rel+' '+marker);
 }
 return out;
}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function main(){
 const [arg,flag,...rest]=process.argv.slice(2);
 if(!arg||(flag&&flag!=='--check')||rest.length)throw Error('Usage: node tools/install-main-ui-completion.js AC_work-editor-test [--check]');
 const root=fs.realpathSync(arg);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const base=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const source={},entries=[],byPath=new Map();
 for(const rel of files){
    const requested=path.join(base,rel),file=fs.realpathSync(requested),inside=path.relative(root,file);
    if(inside.startsWith('..')||path.isAbsolute(inside)||fs.lstatSync(requested).isSymbolicLink()||!fs.statSync(file).isFile())
       throw Error('Unsafe staged path: '+rel);
    const original=fs.readFileSync(file);
    source[rel]=original.toString('latin1');
    const entry={rel,file,original,inside};entries.push(entry);byPath.set(file.toLowerCase(),rel);
 }
 const out=patchFiles(source);
 const results=audit(rel=>{
    const file=fs.realpathSync(path.join(root,rel)),inside=path.relative(root,file);
    if(inside.startsWith('..')||path.isAbsolute(inside)||!fs.statSync(file).isFile())throw Error('Unsafe source path');
    const alias=byPath.get(file.toLowerCase());
    return alias===undefined?fs.readFileSync(file,'latin1'):out[alias];
 });
 const gaps=results.filter(x=>!x.ok);
 if(gaps.length)throw Error('Post-install audit still has gaps: '+gaps.map(x=>x.feature+' ('+x.missing.join(', ')+')').join('; '));
 const changed=entries.map(e=>({...e,updated:Buffer.from(out[e.rel],'latin1')})).filter(e=>!e.original.equals(e.updated));
 console.log('[OK] All '+stages.length+' dependent stages preflighted; '+results.length+'/'+results.length+' feature markers in candidate; '+changed.length+' files would change.');
 if(flag==='--check'||!changed.length)return;
 const backup=fs.mkdtempSync(path.join(root,'.amphy-main-ui-completion-backup-'));
 const manifest=[];
 for(const entry of changed){
    const dest=path.join(backup,'source',entry.inside);
    fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,entry.original,{flag:'wx'});
    if(sha(fs.readFileSync(dest))!==sha(entry.original))throw Error('Backup verification failed: '+entry.rel);
    manifest.push({file:entry.inside,before:sha(entry.original),after:sha(entry.updated)});
 }
 fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx'});
 for(const entry of entries)if(!fs.readFileSync(entry.file).equals(entry.original))
    throw Error('Source changed during preflight: '+entry.rel+'; no writes performed.');
 const attempted=[];
 try{
    for(const entry of changed){
       attempted.push(entry);
       fs.writeFileSync(entry.file,entry.updated);
       if(!fs.readFileSync(entry.file).equals(entry.updated))throw Error('Write verification failed: '+entry.rel);
    }
 }catch(error){
    const failures=[];
    for(const entry of attempted)try{
       fs.writeFileSync(entry.file,entry.original);
       if(!fs.readFileSync(entry.file).equals(entry.original))throw Error('verify');
    }catch(e){failures.push(entry.rel);}
    if(failures.length)throw Error(error.message+'; rollback failed for '+failures.join(', ')+'; backup '+backup);
    throw error;
 }
 console.log('[OK] UI completion installed; verified backup: '+backup);
}
if(require.main===module)try{main();}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={files,names,stages,patchFiles,finalMarkers};
