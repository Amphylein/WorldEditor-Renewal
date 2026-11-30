#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {solutionProjects,plan}=require('./preflight-core');
const {makeProject,terrainIncludes}=require('./prepare-core');
function main(){
 const args=process.argv.slice(2);
 if(args.length<1||args.length>2||(args[1]&&args[1]!=='--stage'))
  throw Error('Usage: node tools/prepare-x64.js <DISPOSABLE local AC_work checkout> [--stage]');
 const client=path.resolve(args[0],'metin2_client','Srcs','Client');
 const src=path.resolve(__dirname,'../ClientSource/WorldEditor'),dest=path.join(client,'WorldEditor');
 const read=p=>fs.readFileSync(p,'utf8');
 const sln=read(path.join(client,'Metin2Client.sln')),editor=read(path.join(src,'WorldEditor.vcxproj'));
 const projects={};
 for(const p of solutionProjects(sln)){
  const target=path.resolve(client,p.path.replace(/\\/g,'/'));
  const relative=path.relative(client,target);
  if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Unexpected project outside checkout');
  if(fs.existsSync(target))projects[p.path]=read(target);
 }
 const audit=plan(editor,sln,projects),bad=audit.references.filter(r=>!['reference-compatible','reference-remap-needed'].includes(r.status));
 if(bad.length)throw Error('Target references not usable in Debug x64: '+JSON.stringify(bad));
 const candidate=makeProject(editor,sln);
 console.log(JSON.stringify({mode:args[1]?'stage':'dry-run',target:dest,configuration:'Debug|x64',references:candidate.references,
 warnings:['Candidate only; native build unverified','Use only Debug x64 in overlay','No solution edits or SDK/DLL copying','Runtime D: asset paths remain','Use a separate disposable client checkout']},null,2));
 if(!args[1])return;
 // Refuse existing destination. No original project files are overwritten.
 function verify(dir){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   if(e.isSymbolicLink())throw Error('Unexpected source symlink');
   if(e.isDirectory())verify(path.join(dir,e.name));
  }
 }
 verify(src);fs.mkdirSync(dest);
 try{
  for(const entry of fs.readdirSync(src,{withFileTypes:true}))
   fs.cpSync(path.join(src,entry.name),path.join(dest,entry.name),{recursive:true,force:false,errorOnExist:true});
  fs.writeFileSync(path.join(dest,'WorldEditor.vcxproj'),candidate.xml,'utf8');
  function visit(dir){
   for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    const p=path.join(dir,e.name);
    if(e.isDirectory())visit(p);
    else if(e.isFile()&&/\.(h|hpp|cpp|c)$/i.test(e.name)){
     const old=fs.readFileSync(p).toString('latin1'),next=terrainIncludes(old);
     if(next!==old)fs.writeFileSync(p,Buffer.from(next,'latin1'));
    }
   }
  }
  visit(dest);
 }catch(e){console.error('Staging incomplete; inspect only newly created editor directory: '+dest);throw e;}
 console.log('Candidate staged. Native compile is still required.');
}
try{main()}catch(e){console.error(e.message);process.exitCode=1;}
