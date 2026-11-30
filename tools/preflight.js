#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {solutionProjects,plan}=require('./preflight-core');
function main(){
 const args=process.argv.slice(2);
 if(args.length<1||args.length>2)throw Error('Usage: node tools/preflight.js <local AC_work root> [Debug|x64 or Release|x64]');
 const client=path.resolve(args[0],'metin2_client','Srcs','Client');
 const config=args[1]||'Debug|x64';
 if(!['Debug|x64','Release|x64'].includes(config))throw Error('Choose Debug|x64 or Release|x64');
 const read=file=>fs.readFileSync(file,'utf8');
 const editor=read(path.join(__dirname,'..','ClientSource','WorldEditor','WorldEditor.vcxproj'));
 const sln=read(path.join(client,'Metin2Client.sln'));
 const xml={};
 for(const p of solutionProjects(sln)){
  const file=path.resolve(client,p.path.replace(/\\/g,'/'));
  const relative=path.relative(client,file);
  if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Unexpected project outside client root');
  if(fs.existsSync(file))xml[p.path]=read(file);
 }
 const result=plan(editor,sln,xml,config);
 result.localDependencyFolders={
  externX64Include:fs.existsSync(path.resolve(client,'../Extern/x64/include')),
  externX64Lib:fs.existsSync(path.resolve(client,'../Extern/x64/lib')),
  physicsHeaders:fs.existsSync(path.resolve(args[0],'M2PhysicsLib/include/M2Physics')),
  editorAlreadyInClient:fs.existsSync(path.join(client,'WorldEditor'))
 };
 console.log(JSON.stringify(result,null,2));
 // Preflight is informational; successful execution is NOT a native-build pass.
}
try{main()}catch(e){console.error(e.message);process.exitCode=1;}
