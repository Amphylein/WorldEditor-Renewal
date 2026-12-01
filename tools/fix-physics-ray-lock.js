// GPL-3.0. Repair a duplicated RayCast body-read lock in the staged editor checkout.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-physics-ray-lock.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const file=path.join(root,'M2PhysicsLib','src','PhysicsWorld.cpp');
function repair(source){
 const start=source.indexOf('QueryHit PhysicsWorld::RayCast(');
 const end=source.indexOf('QueryHit PhysicsWorld::ShapeCastCapsule(',start);
 if(start<0||end<=start)throw Error('RayCast boundaries not found');
 const block=source.slice(start,end);
 // Both declarations must lock the identical BodyID through the same
 // interface. Reuse the first lock instead of taking it recursively.
 const regex=/^[ \t]*(?:const[ \t]+)?JPH::BodyLockRead[ \t]+lock\s*\(\s*m_impl->physicsSystem->GetBodyLockInterface\(\)\s*,\s*hit\.mBodyID\s*\)\s*;[ \t]*(?:\r?\n|$)/gm;
 const matches=[...block.matchAll(regex)];
 if(matches.length===1)return source;
 if(matches.length!==2)throw Error('Unrecognized RayCast lock layout. Inspect lines 410-445; no files changed.');
 const a=matches[0],b=matches[1];
 // The two locks must be in the same lexical block. Refuse ambiguous
 // edits (comments containing braces are conservatively rejected).
 const depthAt=(n)=>{
  let depth=0;for(let i=0;i<n;++i){if(block[i]==='{')++depth;else if(block[i]==='}')--depth;}return depth;
 };
 const between=block.slice(a.index+a[0].length,b.index);
 if(depthAt(a.index)!==depthAt(b.index)||/[{}]/.test(between.replace(/\{hit\.mBodyID\.GetIndexAndSequenceNumber\(\)\}/g,'')))
  throw Error('Read locks not proven to be in the same scope; no files changed.');
 const updated=block.slice(0,b.index)+block.slice(b.index+b[0].length);
 return source.slice(0,start)+updated+source.slice(end);
}
if(process.argv[2]==='--self-test')throw Error('Pass the isolated checkout path');
const original=fs.readFileSync(file),source=original.toString('latin1');
const updated=repair(source);
if(updated===source){console.log('[OK] RayCast has one matching body lock already');process.exit(0);}
if(repair(updated)!==updated)throw Error('Repair not idempotent');
const backup=fs.mkdtempSync(path.join(root,'amphy-ray-lock-backup-'));
const saved=path.join(backup,'PhysicsWorld.cpp.bak');
fs.writeFileSync(saved,original);
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify([{path:file,backup:saved}],null,2));
try{fs.writeFileSync(file,Buffer.from(updated,'latin1'));}
catch(e){fs.writeFileSync(file,original);throw e;}
console.log('[OK] Removed redundant RayCast read-lock declaration; backup '+backup);
