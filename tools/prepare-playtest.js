// GPL-3.0. Local one-click playtest; no deployment or source-map edits.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {spawn}=require('node:child_process');
async function run(script,args,log){
 const file=await fs.open(log,'a');
 try{
  await file.writeFile('\n=== '+script+' ===\n');
  await new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,[path.join(__dirname,script),...args],
    {shell:false,windowsHide:true,stdio:['ignore',file.fd,file.fd]});
   child.once('error',reject);
   child.once('exit',(code,signal)=>code===0?resolve():reject(Error(script+' failed: '+(signal||code))));
  });
 }finally{await file.close();}
}
async function main(){
 const a=process.argv.slice(2);
 if(a.length!==4)throw Error('Usage: prepare-playtest.js compiler map explicit-bindings output');
 const [compiler,map,explicit,out]=a.map(x=>path.resolve(x));
 const log=path.join(path.dirname(out),'playtest.log');
 await fs.writeFile(log,'Amphy local playtest\n',{flag:'wx'});
 try{
  if((await fs.readFile(path.join(map,'amphy-editor-mode.txt'),'utf8')).trim()!=='absolute-z-v1')throw Error('Explicit Jolt map required');
  const root=path.dirname(map),generated=path.join(path.dirname(out),'resolved-bindings.json');
  const args=[map,path.join(root,'property'),root,generated];
  try{const st=await fs.lstat(explicit);if(!st.isFile()||st.isSymbolicLink())throw Error('Invalid explicit bindings');args.push(explicit);}
  catch(e){if(e.code!=='ENOENT')throw e;}
  const flags=process.env.AMPHY_EDITOR_OBJECT_SCALE==='1'?['--experimental-object-scale']:[];
  await run('generate-bindings.js',[...args,...flags],log);
  await run('compile-map.js',[compiler,map,generated,out,...flags],log);
  if(!(await fs.stat(path.join(out,'manifest.json'))).isFile())throw Error('Missing build manifest');
  try{await fs.lstat(path.join(out,'INCOMPLETE'));throw Error('Build marked INCOMPLETE');}
  catch(e){if(e.code!=='ENOENT')throw e;}
  await fs.appendFile(log,'\nPLAYTEST PACKAGE READY\n');
 }catch(e){await fs.appendFile(log,'\nERROR: '+e.message+'\n');throw e;}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
