// GPL-3.0. Filesystem orchestration regression; native generator mocked.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {runJob}=require('./asset-collision');
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'amphy gr2 test '));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const base=path.join(root,'model'),model=base+'.gr2',active=base+'.amphycol',
 standard=base+'.standard.amphycol',experimental=base+'.experimental.amphycol';
 await fs.writeFile(model,'original GR2');await fs.writeFile(active,'corrected standard');
 const calls=[];
 const runner=async (exe,args)=>{
  calls.push([path.basename(exe),...args]);
  if(path.basename(exe)==='amphy-gr2-collision.exe')await fs.writeFile(args[1],'generated GR2 collision',{flag:'wx'});
  else if(args[0]==='validate')assert.ok((await fs.stat(args[1])).isFile());
  else if(path.basename(args[0])==='collision-preview.js')await fs.writeFile(args[3],'<html>preview</html>',{flag:'wx'});
  else throw Error('unexpected command');
 };
 const job=async(mode,run=runner)=>runJob([mode,model,await fs.mkdtemp(path.join(root,'job-'))],run);
 return {root,active,standard,experimental,model,calls,job,runner};
}
test('candidate generation does not touch the corrected standard',async t=>{
 const f=await fixture(t);await f.job('gr2');
 assert.equal(await fs.readFile(f.active,'utf8'),'corrected standard');
 assert.equal(await fs.readFile(f.experimental,'utf8'),'generated GR2 collision');
 await assert.rejects(f.job('gr2'),/will not be overwritten/);
 await f.job('preview-gr2');
 assert.ok(f.calls.some(c=>c[3]===f.experimental));
});
test('explicit activate and restore preserve original bytes and independent variants',async t=>{
 const f=await fixture(t);await f.job('gr2');await f.job('activate-gr2');
 assert.equal(await fs.readFile(f.standard,'utf8'),'corrected standard');
 assert.equal(await fs.readFile(f.active,'utf8'),'generated GR2 collision');
 await f.job('restore-standard');
 assert.equal(await fs.readFile(f.active,'utf8'),'corrected standard');
 assert.equal(await fs.readFile(f.experimental,'utf8'),'generated GR2 collision');
 await f.job('activate-gr2');await f.job('restore-standard');
 assert.equal(await fs.readFile(f.standard,'utf8'),'corrected standard');
});
test('externally changed active file is not clobbered',async t=>{
 const f=await fixture(t);await f.job('gr2');await f.job('activate-gr2');
 await fs.writeFile(f.active,'external edit');
 await assert.rejects(f.job('restore-standard'),/changed externally/);
 await assert.rejects(f.job('activate-gr2'),/differs from saved/);
 assert.equal(await fs.readFile(f.active,'utf8'),'external edit');
 assert.equal(await fs.readFile(f.standard,'utf8'),'corrected standard');
 assert.equal(await fs.readFile(f.experimental,'utf8'),'generated GR2 collision');
});
test('failed candidate validation never publishes candidate or touches active',async t=>{
 const f=await fixture(t);
 await assert.rejects(f.job('gr2',async(exe,args)=>{if(args[0]==='validate')throw Error('invalid candidate');return f.runner(exe,args);}),/invalid candidate/);
 await assert.rejects(fs.stat(f.experimental),{code:'ENOENT'});
 assert.equal(await fs.readFile(f.active,'utf8'),'corrected standard');
});
test('no legacy sidecar required, no fictitious standard created',async t=>{
 const f=await fixture(t);await fs.unlink(f.active);await f.job('gr2');await f.job('activate-gr2');
 assert.equal(await fs.readFile(f.active,'utf8'),'generated GR2 collision');
 await assert.rejects(fs.stat(f.standard),{code:'ENOENT'});
 await assert.rejects(f.job('restore-standard'),{code:'ENOENT'});
});
