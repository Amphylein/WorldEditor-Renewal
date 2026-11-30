// GPL-3.0. One-click catalogue regression; optional real native build.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {promisify}=require('node:util'),run=promisify(require('node:child_process').execFile);
const tool=name=>path.join(__dirname,name);
const empty=()=>({version:1,attributePolicy:'3d-painted',assets:{}});
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'amphy-play-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const map=path.join(root,'map_test'),sector=path.join(map,'000000'),prop=path.join(root,'property');
 await fs.mkdir(sector,{recursive:true});
 await fs.writeFile(path.join(map,'Setting.txt'),'MapSize 1 1\nBasePosition 0 0\nCellScale 200\nHeightScale 0.5\n');
 await fs.writeFile(path.join(map,'amphy-editor-mode.txt'),'absolute-z-v1\n');
 await fs.writeFile(path.join(sector,'height.raw'),Buffer.alloc(131*131*2));
 const attr=Buffer.alloc(65542);attr.set([0x4a,0x0a,0,1,0,1]);await fs.writeFile(path.join(sector,'attr.atr'),attr);
 const area=path.join(sector,'AreaData.txt');
 await fs.writeFile(area,'AreaDataFile\nObjectCount 0\n');
 const out=path.join(root,'resolved.json'),explicit=path.join(map,'collision-bindings.json');
 const generate=extra=>run(process.execPath,[tool('generate-bindings.js'),map,prop,root,out,...extra]);
 const object=()=>fs.writeFile(area,'AreaDataFile\nStart Object000\n100 -200 300\n42\n0.000000#0.000000#0.000000\n0\nEnd Object\nObjectCount 1\n');
 return {root,map,prop,out,explicit,generate,object};
}
test('empty map works without property folder or explicit bindings',async t=>{
 const f=await fixture(t);await f.generate([]);
 assert.deepEqual(JSON.parse(await fs.readFile(f.out,'utf8')),empty());
});
test('reviewed explicit decision retained even without catalogue',async t=>{
 const f=await fixture(t);await f.object();
 const cfg=empty();cfg.assets[42]={collision:'house.amphycol',basis:'map-local'};
 await fs.writeFile(f.explicit,JSON.stringify(cfg));await f.generate([f.explicit]);
 const result=JSON.parse(await fs.readFile(f.out,'utf8'));
 assert.deepEqual(result.assets[42],{collision:path.join(f.map,'house.amphycol'),basis:'map-local'});
});
test('missing building sidecar fails closed, then resolves automatically',async t=>{
 const f=await fixture(t);await f.object();await fs.mkdir(f.prop);
 await fs.writeFile(path.join(f.prop,'unrelated.prb'),Buffer.concat([Buffer.from('YPRT\n99\n'),Buffer.from([255])]));
 await fs.writeFile(path.join(f.prop,'house.prb'),'YPRT\n42\nPropertyType "Building"\nBuildingFile "d:/ymir work/house.gr2"\n');
 await fs.writeFile(path.join(f.root,'house.gr2'),'test sentinel');
 await assert.rejects(f.generate([]),e=>e.code===2);
 let cfg=JSON.parse(await fs.readFile(f.out,'utf8'));assert.match(cfg.unresolved[0].reason,/No collision sidecar/);
 await fs.unlink(f.out);await fs.writeFile(path.join(f.root,'house.amphycol'),'test sentinel');
 await f.generate([]);cfg=JSON.parse(await fs.readFile(f.out,'utf8'));
 assert.deepEqual(cfg.assets[42],{collision:'house.amphycol',basis:'render'});
});
test('one-click native terrain-only package',{skip:!process.env.AMPHY_EDITOR_MAP_COMPILER},async t=>{
 const f=await fixture(t),work=path.join(f.root,'run');await fs.mkdir(work);
 const out=path.join(work,'package');
 await run(process.execPath,[tool('prepare-playtest.js'),process.env.AMPHY_EDITOR_MAP_COMPILER,f.map,f.explicit,out],{timeout:660000});
 const m=JSON.parse(await fs.readFile(path.join(out,'manifest.json'),'utf8'));
 assert.equal(m.native.joltActivation,'pass');assert.equal(m.native.attributeReadback,'pass');assert.equal(m.objects,0);
 await assert.rejects(fs.stat(path.join(out,'INCOMPLETE')),e=>e.code==='ENOENT');
 assert.match(await fs.readFile(path.join(work,'playtest.log'),'utf8'),/PLAYTEST PACKAGE READY/);
});
