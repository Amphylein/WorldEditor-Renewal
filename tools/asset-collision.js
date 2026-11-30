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
async function runJob(args,runner=run){
 const [mode,modelArg,jobArg,...extra]=args;
 if(extra.length||!['mdatr','obj','preview'].includes(mode)||!modelArg||!jobArg)throw Error('Usage: asset-collision.js mdatr|obj|preview model.gr2 existing-job-folder');
 const model=await regular(path.resolve(modelArg)),job=await fs.realpath(jobArg);
 if(path.extname(model).toLowerCase()!=='.gr2')throw Error('Expected GR2 path');
 const log=path.join(job,'asset.log');
 await fs.writeFile(log,'Amphy asset collision job\n',{flag:'wx'});
 const base=model.slice(0,-4),out=base+'.amphycol';
 const converter=tool('amphycol-converter.exe');
 try{
  if(mode==='preview'){
   await regular(out);
   await runner(process.execPath,[tool('collision-preview.js'),tool('amphy-editor-collision-dump.exe'),out,path.join(job,'preview.html')],log);
   return;
  }
  try{await fs.lstat(out);throw Error('Existing AMPHYCOL will not be overwritten: '+out);}
  catch(e){if(e.code!=='ENOENT')throw e;}
  const source=await regular(base+'.'+mode);
  // Generate in a private directory on the same volume. Hard-link publication
  // is atomic, fails if destination exists, and never overwrites an asset.
  const stage=await fs.mkdtemp(path.join(path.dirname(model),'.amphy-collision-'));
  try{
   const candidate=path.join(stage,'candidate.amphycol');
   if(mode==='mdatr')await runner(converter,['convert',source,candidate],log);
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
