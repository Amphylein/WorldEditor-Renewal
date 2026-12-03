// GPL-3.0. Incremental object-scale stage for the isolated, existing WE checkout.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const overlay=require('../native/object-scale-overlay.json');
const toBytes=s=>Buffer.from(s,'utf8').toString('latin1');
function patchOne(s,e){
 const old=toBytes(e.old),neu=toBytes(e.neu);
 const positions=(t,p)=>{const a=[];let i=-1;while((i=t.indexOf(p,i+1))>=0)a.push(i);return a;};
 const a=positions(s,old),b=positions(s,neu);
 if(b.length===1&&(a.length===0||(a.length===1&&a[0]>=b[0]&&a[0]+old.length<=b[0]+neu.length)))return s;
 if(a.length!==1||b.length)throw Error('Missing/ambiguous scale anchor in '+e.path+': '+e.old.slice(0,100));
 return s.slice(0,a[0])+neu+s.slice(a[0]+old.length);
}
function patchLauncher(s){
 const done='const auto compiler=EnvPath(L"AMPHY_EDITOR_MAP_COMPILER");';
 if(s.includes(done))return s;
 const re=/\b(?:const\s+)?auto\s+compiler\s*=\s*(?:ToolPath|EnvPath)\([^;\n]*\);/g;
 const matches=[...s.matchAll(re)];
 if(matches.length!==1)throw Error('Cannot identify staged map compiler path; inspect MapCompilerLauncher.h');
 return s.replace(re,done);
}
function install(root,check=false){
 root=fs.realpathSync(root);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const entries=new Map();
 function safe(rel,mayCreate=false){
  if(!/^[A-Za-z0-9_./-]+$/.test(rel)||rel.split('/').includes('..'))throw Error('Invalid overlay path');
  const file=path.join(root,...rel.split('/'));
  if(mayCreate) {
   let dir=path.dirname(file);
   while(!fs.existsSync(dir))dir=path.dirname(dir);
   const real=fs.realpathSync(dir).toLowerCase(),base=root.toLowerCase();
   if((real!==base&&!real.startsWith(base+path.sep))||fs.lstatSync(dir).isSymbolicLink())throw Error('Unsafe parent '+dir);
  }
  if(fs.existsSync(file)){
   const st=fs.lstatSync(file),real=fs.realpathSync(file);
   if(!st.isFile()||st.isSymbolicLink()||!real.toLowerCase().startsWith(root.toLowerCase()+path.sep))throw Error('Unsafe file '+file);
  }else if(!mayCreate)throw Error('Missing staged source '+file);
  return file;
 }
 // Collect the first failure per source file without writing anything.
 // A failed edit makes subsequent anchors in that same file unreliable.
 const failed=new Set(),problems=[];
 for(const e of overlay.edits){
  if(failed.has(e.path))continue;
  try{
   if(!entries.has(e.path)){
    const file=safe(e.path),before=fs.readFileSync(file),text=before.toString('latin1');
    entries.set(e.path,{file,before,source:text.replace(/\r\n/g,'\n'),crlf:text.includes('\r\n')});
   }
   const v=entries.get(e.path);v.source=patchOne(v.source,e);
  }catch(error){failed.add(e.path);problems.push(error.message);}
 }
 if(problems.length)throw Error('Object scale preflight failed in '+failed.size+' source file(s); no files modified:\n'+problems.join('\n'));
 const launcher=entries.get('metin2_client/Srcs/Client/WorldEditor/DataCtrl/MapCompilerLauncher.h');
 launcher.source=patchLauncher(launcher.source);
 for(const e of overlay.files){
  const file=safe(e.path,true),after=Buffer.from(e.content,'utf8'),before=fs.existsSync(file)?fs.readFileSync(file):null;
  if(before&&!before.equals(after))throw Error('Conflicting new source '+file);
  entries.set(e.path,{file,before,after});
 }
 for(const v of entries.values())if(!v.after)v.after=Buffer.from(v.crlf?v.source.replace(/\n/g,'\r\n'):v.source,'latin1');
 const changed=[...entries].filter(([,v])=>!v.before||!v.before.equals(v.after));
 if(check){console.log('[CHECK] '+changed.length+' files need patching; no files modified');return changed.length;}
 if(!changed.length){console.log('[OK] Object scale already staged');return 0;}
 const backup=fs.mkdtempSync(path.join(path.dirname(root),'WE-ObjectScaleBackup-'));
 for(const [rel,v] of changed)if(v.before){
  const target=path.join(backup,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,v.before,{flag:'wx'});
 }
 fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(changed.map(([rel,v])=>({path:rel,existed:!!v.before})),null,2));
 const written=[];
 try{
  for(const [rel,v] of changed){
   if(v.before?!fs.readFileSync(safe(rel)).equals(v.before):fs.existsSync(v.file))throw Error('Source changed during install: '+rel);
   written.push(v);fs.mkdirSync(path.dirname(v.file),{recursive:true});fs.writeFileSync(v.file,v.after,v.before?{}:{flag:'wx'});
  }
 }catch(error){
  const failures=[];for(const v of written.reverse())try{if(v.before)fs.writeFileSync(v.file,v.before);else fs.rmSync(v.file,{force:true});}catch(e){failures.push(e.message);}
  throw Error(error.message+'; backup: '+backup+(failures.length?'; rollback: '+failures.join('; '):''));
 }
 console.log('[OK] Object scale staged; backup: '+backup);return changed.length;
}
if(require.main===module)try{
 const [root,flag,...rest]=process.argv.slice(2);
 if(!root||(flag&&flag!=='--check')||rest.length)throw Error('Usage: node tools/install-native-object-scale.js AC_work-editor-test [--check]');
 install(root,flag==='--check');
}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={patchOne,patchLauncher,install};
