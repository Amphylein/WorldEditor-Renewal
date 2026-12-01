// GPL-3.0. Local asset collision actions. No shell, no source modification or overwrite.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const exec=promisify(execFile);
const tool=name=>path.join(__dirname,name);
async function regular(p){
 const s=await fs.lstat(p);
 if(!s.isFile()||s.isSymbolicLink())throw Error('Not a regular file: '+p);
 return p;
}
async function run(exe,args,log){
 await regular(exe);
 await fs.appendFile(log,'\n'+path.basename(exe)+' '+args.map(JSON.stringify).join(' ')+'\n');
 try{const r=await exec(exe,args,{shell:false,windowsHide:true,timeout:120000,maxBuffer:8*1024*1024});
 await fs.appendFile(log,r.stdout+r.stderr);}
 catch(e){await fs.appendFile(log,(e.stdout||'')+(e.stderr||'')+'\n'+e.message+'\n');throw e;}
}
async function exists(p){try{await regular(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
async function equalFiles(a,b){
 const [x,y]=await Promise.all([fs.stat(a),fs.stat(b)]);
 if(x.size!==y.size)return false;
 if(x.size>128*1024*1024)throw Error('Asset exceeds switch size budget');
 return (await fs.readFile(a)).equals(await fs.readFile(b));
}
// Only explicit selection may change the active same-stem file. The
// independently copied standard is kept even after restoring it.
async function switchCollision(base,mode,runner,log){
 const active=base+'.amphycol',standard=base+'.standard.amphycol',experimental=base+'.experimental.amphycol';
 const wanted=mode==='activate-gr2'?experimental:standard;
 await regular(wanted);
 await runner(tool('amphycol-converter.exe'),['validate',wanted],log);
 const lock=base+'.amphy-switch.lock';
 const handle=await fs.open(lock,'wx');
 let stage;
 try{
  const hasActive=await exists(active),hasStandard=await exists(standard),hasExperimental=await exists(experimental);
  if(hasActive)await runner(tool('amphycol-converter.exe'),['validate',active],log);
  if(hasActive&&await equalFiles(active,wanted))return;
  if(mode==='restore-standard'&&hasActive&&(!hasExperimental||!await equalFiles(active,experimental)))
   throw Error('Active collision was changed externally; refusing to replace it');
  if(mode==='activate-gr2'&&hasActive&&hasStandard&&!await equalFiles(active,standard)&&
      (!hasExperimental||!await equalFiles(active,experimental)))
   throw Error('Active collision differs from saved standard and experimental; refusing to replace it');
  stage=await fs.mkdtemp(path.join(path.dirname(base),'.amphy-switch-'));
  if(mode==='activate-gr2'&&hasActive&&!hasStandard){
   const backup=path.join(stage,'standard.amphycol');
   await fs.copyFile(active,backup);
   await runner(tool('amphycol-converter.exe'),['validate',backup],log);
   await fs.link(backup,standard); // independent copy, no overwrite
  }
  const candidate=path.join(stage,'active.amphycol');
  await fs.copyFile(wanted,candidate);
  await runner(tool('amphycol-converter.exe'),['validate',candidate],log);
  if(hasActive){
   // Verify it is still a known variant before replacement.
   if(!(await exists(standard)&&await equalFiles(active,standard))&&
      !(await exists(experimental)&&await equalFiles(active,experimental)))
    throw Error('Active collision changed during switch');
   await fs.rename(candidate,active);
  }else await fs.link(candidate,active);
  await fs.appendFile(log,'\nACTIVE '+wanted+' -> '+active+'\n');
 }finally{
  try{if(stage)await fs.rm(stage,{recursive:true,force:true});}
  finally{await handle.close();await fs.unlink(lock);}
 }
}
async function runJob(args,runner=run){
 const [mode,modelArg,jobArg,...extra]=args;
 if(extra.length||!['mdatr','obj','preview','gr2','preview-gr2','preview-standard','activate-gr2','restore-standard'].includes(mode)||!modelArg||!jobArg)throw Error('Usage: asset-collision.js mdatr|obj|gr2|preview|preview-gr2|preview-standard|activate-gr2|restore-standard model.gr2 existing-job-folder');
 const model=await regular(path.resolve(modelArg)),job=await fs.realpath(jobArg);
 if(path.extname(model).toLowerCase()!=='.gr2')throw Error('Expected GR2 path');
 const log=path.join(job,'asset.log');
 await fs.writeFile(log,'Amphy asset collision job\n',{flag:'wx'});
 const base=model.slice(0,-4),out=base+(mode==='gr2'?'.experimental.amphycol':'.amphycol');
 const converter=tool('amphycol-converter.exe');
 try{
  if(mode==='activate-gr2'||mode==='restore-standard'){
   await switchCollision(base,mode,runner,log);return;
  }
  if(mode==='preview'||mode==='preview-gr2'||mode==='preview-standard'){
   const source=mode==='preview-gr2'?base+'.experimental.amphycol':
       mode==='preview-standard'&&await exists(base+'.standard.amphycol')?base+'.standard.amphycol':out;
   await regular(source);
   await runner(process.execPath,[tool('collision-preview.js'),tool('amphy-editor-collision-dump.exe'),source,path.join(job,'preview.html')],log);
   return;
  }
  try{await fs.lstat(out);throw Error('Existing AMPHYCOL will not be overwritten: '+out);}
  catch(e){if(e.code!=='ENOENT')throw e;}
  const source=mode==='gr2'?model:await regular(base+'.'+mode);
  // Generate in a private directory on the same volume. Hard-link publication
  // is atomic, fails if destination exists, and never overwrites an asset.
  const stage=await fs.mkdtemp(path.join(path.dirname(model),'.amphy-collision-'));
  try{
   const candidate=path.join(stage,'candidate.amphycol');
   if(mode==='gr2')await runner(tool('amphy-gr2-collision.exe'),[source,candidate],log);
   else if(mode==='mdatr')await runner(converter,['convert',source,candidate],log);
   else await runner(tool('m2-collision-generator.exe'),['exact',source,candidate,path.join(job,'generator-report.json')],log);
   await regular(candidate);
   await runner(converter,['validate',candidate],log);
   await fs.link(candidate,out);
   await fs.appendFile(log,'\nPUBLISHED '+out+'\n');
  }finally{await fs.rm(stage,{recursive:true,force:true});}
 }catch(e){await fs.appendFile(log,'\nERROR '+e.message+'\n');throw e;}
}
if(require.main===module)runJob(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={runJob};
