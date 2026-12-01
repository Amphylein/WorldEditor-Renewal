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
 // Mask comments and ordinary strings without changing source offsets.
 const masked=block.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g,m=>m.replace(/[^\r\n]/g,' '));
 const decl=/\b(?:const\s+)?JPH\s*::\s*BodyLockRead(?:\s+const)?\s+lock\b/g;
 const all=[...masked.matchAll(decl)];
 const regex=/^[ \t]*(?:const\s+)?JPH\s*::\s*BodyLockRead(?:\s+const)?\s+lock\s*(\(\s*m_impl\s*->\s*physicsSystem\s*->\s*GetBodyLockInterface\s*\(\s*\)\s*,\s*hit\s*\.\s*mBodyID\s*\)|\{\s*m_impl\s*->\s*physicsSystem\s*->\s*GetBodyLockInterface\s*\(\s*\)\s*,\s*hit\s*\.\s*mBodyID\s*\})\s*;[ \t]*(?:\r?\n|$)/gm;
 const matches=[...masked.matchAll(regex)];
 if(all.length===1&&matches.length===1)return source;
 if(all.length!==2||matches.length!==2)throw Error('Unrecognized RayCast declarations: '+all.length+' BodyLockRead lock, '+matches.length+' identical-body declarations');
 const [a,b]=matches;
 const scopeAt=n=>{
  const stack=[];
  for(let i=0;i<n;++i){
   if(masked[i]==='{')stack.push(i);
   else if(masked[i]==='}'){if(!stack.length)throw Error('Unbalanced scope');stack.pop();}
  }
  return stack.join(',');
 };
 if(scopeAt(a.index)!==scopeAt(b.index))throw Error('Read locks have different lexical scopes');
 const between=masked.slice(a.index+a[0].length,b.index);
 if(/^\s*#/m.test(between)||/\block\s*(?:\.|->)\s*(?:Release|Unlock|Reset)\b/.test(between)||/\block\s*=/.test(between))
  throw Error('Possible conditional or released lock; refusing automatic edit');
 // Preserve both normal calculations and all other statements. Only
 // the redundant acquisition is removed, with its indentation/newline.
 const updated=block.slice(0,b.index)+block.slice(b.index+b[0].length);
 return source.slice(0,start)+updated+source.slice(end);
}
if(process.argv[2]==='--self-test')throw Error('Pass the isolated checkout path');
const original=fs.readFileSync(file),source=original.toString('latin1');
let updated;
try{updated=repair(source);}
catch(error){
 console.error('[ERROR] '+error.message+'; no files changed.');
 const lines=source.split(/\r?\n/);
 const start=lines.findIndex(line=>line.includes('QueryHit PhysicsWorld::RayCast('));
 const end=lines.findIndex((line,i)=>i>start&&line.includes('QueryHit PhysicsWorld::ShapeCastCapsule('));
 if(start>=0)for(let i=start;i<(end>start?end:Math.min(start+70,lines.length));++i)
  console.error(String(i+1)+': '+lines[i]);
 process.exit(1);
}
if(updated===source){console.log('[OK] RayCast has one matching body lock already');process.exit(0);}
if(repair(updated)!==updated)throw Error('Repair not idempotent');
const backup=fs.mkdtempSync(path.join(root,'amphy-ray-lock-backup-'));
const saved=path.join(backup,'PhysicsWorld.cpp.bak');
fs.writeFileSync(saved,original);
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify([{path:file,backup:saved}],null,2));
try{fs.writeFileSync(file,Buffer.from(updated,'latin1'));}
catch(e){fs.writeFileSync(file,original);throw e;}
console.log('[OK] Removed redundant RayCast read-lock declaration; backup '+backup);
