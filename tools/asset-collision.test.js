// GPL-3.0. Native codec is stubbed here; test only orchestration and publication.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {runJob}=require('./asset-collision');
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'amphy asset test '));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const model=path.join(root,'model.gr2'),mdatr=path.join(root,'model.mdatr'),obj=path.join(root,'model.obj'),out=path.join(root,'model.amphycol');
 await fs.writeFile(model,'original GR2');await fs.writeFile(mdatr,'original MDATR');await fs.writeFile(obj,'original OBJ');
 const job=await fs.mkdtemp(path.join(root,'job-'));
 return {root,model,mdatr,obj,out,job};
}
function fake(options={}){
 const calls=[];
 const runner=async (exe,args,log)=>{
  calls.push([path.basename(exe),...args]);
  if(args[0]==='convert'||args[0]==='exact'){
   await fs.writeFile(args[2],'validated candidate',{flag:'wx'});
   if(args[0]==='exact')await fs.writeFile(args[3],'{}',{flag:'wx'});
  }else if(args[0]==='validate'){
   if(options.invalid)throw Error('invalid candidate');
   if(options.race)await fs.writeFile(options.race,'racing publisher',{flag:'wx'});
  }else if(path.basename(args[0])==='collision-preview.js')await fs.writeFile(args[3],'<html>preview</html>',{flag:'wx'});
  else throw Error('unexpected command');
 };
 return {calls,runner};
}
test('MDATR conversion validates before publication and leaves original files intact',async t=>{
 const f=await fixture(t),{calls,runner}=fake();
 await runJob(['mdatr',f.model,f.job],runner);
 assert.deepEqual(calls.map(c=>c[1]),['convert','validate']);
 assert.equal(await fs.readFile(f.out,'utf8'),'validated candidate');
 assert.equal(await fs.readFile(f.model,'utf8'),'original GR2');
 assert.equal(await fs.readFile(f.mdatr,'utf8'),'original MDATR');
 assert.equal((await fs.readdir(f.root)).filter(n=>n.startsWith('.amphy-collision-')).length,0);
});
test('OBJ uses exact generator and records report',async t=>{
 const f=await fixture(t),{calls,runner}=fake();
 await runJob(['obj',f.model,f.job],runner);
 assert.equal(calls[0][0],'m2-collision-generator.exe');
 assert.equal(calls[0][1],'exact');
 assert.equal(await fs.readFile(path.join(f.job,'generator-report.json'),'utf8'),'{}');
});
test('existing sidecar is never overwritten',async t=>{
 const f=await fixture(t),{calls,runner}=fake();
 await fs.writeFile(f.out,'original collision');
 await assert.rejects(runJob(['mdatr',f.model,f.job],runner),/will not be overwritten/);
 assert.equal(await fs.readFile(f.out,'utf8'),'original collision');
 assert.equal(calls.length,0);
});
test('failed validation leaves no final or staging file',async t=>{
 const f=await fixture(t),{runner}=fake({invalid:true});
 await assert.rejects(runJob(['mdatr',f.model,f.job],runner),/invalid candidate/);
 await assert.rejects(fs.stat(f.out),{code:'ENOENT'});
 assert.equal((await fs.readdir(f.root)).filter(n=>n.startsWith('.amphy-collision-')).length,0);
});
test('concurrent publication cannot overwrite an existing asset',async t=>{
 const f=await fixture(t),{runner}=fake({race:f.out});
 await assert.rejects(runJob(['mdatr',f.model,f.job],runner),{code:'EEXIST'});
 assert.equal(await fs.readFile(f.out,'utf8'),'racing publisher');
});
test('preview is read-only and writes only the job folder',async t=>{
 const f=await fixture(t),{runner}=fake();
 await fs.writeFile(f.out,'collision');
 await runJob(['preview',f.model,f.job],runner);
 assert.equal(await fs.readFile(f.out,'utf8'),'collision');
 assert.match(await fs.readFile(path.join(f.job,'preview.html'),'utf8'),/preview/);
});
