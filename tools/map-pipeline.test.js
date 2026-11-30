// GPL-3.0. Saved-map staging tests and optional actual native compiler smoke test.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {prepare,validateBindings}=require('./compile-map');
const run=promisify(execFile);
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'amphy-map-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const map=path.join(root,'smoke_map'),sector=path.join(map,'000000');
 await fs.mkdir(sector,{recursive:true});
 await fs.writeFile(path.join(map,'amphy-editor-mode.txt'),'absolute-z-v1\n');
 await fs.writeFile(path.join(map,'Setting.txt'),'MapSize 1 1\nBasePosition 6400 12800\nCellScale 200\nHeightScale 0.5\n');
 await fs.writeFile(path.join(sector,'height.raw'),Buffer.alloc(131*131*2));
 const attr=Buffer.alloc(65542);attr.set([0x4a,0x0a,0,1,0,1]);
 attr[6]=0x35;attr[6+64]=2;attr[6+64*256]=4;
 await fs.writeFile(path.join(sector,'attr.atr'),attr);
 const area=path.join(sector,'AreaData.txt');
 await fs.writeFile(area,'AreaDataFile\nObjectCount 0\n');
 return {root,map,area};
}
const empty=()=>({version:1,attributePolicy:'3d-painted',assets:{}});
test('stage a whole saved map with two instances and painted attributes',async t=>{
 const {root,map,area}=await fixture(t),stage=path.join(root,'stage');
 await fs.mkdir(stage);
 // Only a staging sentinel, deliberately NOT a valid AMPHYCOL binary.
 await fs.writeFile(path.join(root,'asset.amphycol'),'staging-only');
 await fs.writeFile(area,'AreaDataFile\nStart Object000\n100 -200 300\n42\n0.000000#0.000000#0.000000\n0\nEnd Object\nStart Object001\n500 -600 700\n42\n90.000000#0.000000#0.000000\n25\nEnd Object\nObjectCount 2\n');
 const cfg=empty();cfg.assets['42']={collision:'asset.amphycol',basis:'render'};
 const info=await prepare(map,validateBindings(cfg),root,stage);
 assert.equal(info.objects,2);assert.equal(info.collisionInstances,2);assert.equal(info.assets.length,1);
 const plan=(await fs.readFile(path.join(stage,'plan.txt'),'utf8')).trim().split('\n');
 assert.equal(plan[0],'AMPHYMAPPLAN 1 smoke_map 1 1 1 2');
 assert.equal(plan[1],'render');assert.deepEqual(plan[2].split(' ').map(Number).slice(0,4),[1,100,200,300]);
 assert.deepEqual(plan[3].split(' ').map(Number).slice(0,4),[1,500,600,725]);
 const raw=await fs.readFile(path.join(stage,'server-attrs.raw'));
 assert.equal(raw.length,16*65536);
 for(const offset of [0,4,512,516])assert.equal(raw.readUInt32LE(offset),0x305);
 assert.equal(raw.readUInt32LE(8),0);
 assert.equal(raw.readUInt32LE(65536),2);
 assert.equal(raw.readUInt32LE(4*65536),4);
 assert.equal((await fs.stat(path.join(stage,'terrain-1.f32'))).size,129*129*4);
});
test('missing collision decision blocks staging',async t=>{
 const {root,map,area}=await fixture(t),stage=path.join(root,'stage');await fs.mkdir(stage);
 await fs.writeFile(area,'AreaDataFile\nStart Object000\n100 -200 300\n42\n0.000000#0.000000#0.000000\n0\nEnd Object\nObjectCount 1\n');
 await assert.rejects(prepare(map,empty(),root,stage),/Missing collision decision/);
 assert.throws(()=>validateBindings({...empty(),unresolved:[42]}),/Resolve every unresolved/);
});
test('actual native terrain compiler, Jolt activation, LZO readback and output copies',{skip:!process.env.AMPHY_EDITOR_MAP_COMPILER},async t=>{
 const {root,map}=await fixture(t),cfg=path.join(root,'bindings.json'),out=path.join(root,'build');
 await fs.writeFile(cfg,JSON.stringify(empty()));
 await run(process.execPath,[path.join(__dirname,'compile-map.js'),process.env.AMPHY_EDITOR_MAP_COMPILER,map,cfg,out],{timeout:600000,maxBuffer:4*1024*1024});
 const manifest=JSON.parse(await fs.readFile(path.join(out,'manifest.json'),'utf8'));
 assert.equal(manifest.native.joltActivation,'pass');assert.equal(manifest.native.attributeReadback,'pass');
 assert.equal(manifest.native.sectrees,16);assert.equal(manifest.native.assets,1);assert.equal(manifest.native.instances,1);
 const server=path.join(out,'server','smoke_map'),client=path.join(out,'client','smoke_map');
 assert.deepEqual(await fs.readFile(path.join(server,'map.amphycol')),await fs.readFile(path.join(client,'map.amphycol')));
 const attr=await fs.readFile(path.join(server,'server_attr'));
 assert.equal(attr.readUInt32LE(0),4);assert.equal(attr.readUInt32LE(4),4);
 let off=8;for(let i=0;i<16;i++){const n=attr.readUInt32LE(off);assert.ok(n>0&&n<=69699);off+=4+n;}assert.equal(off,attr.length);
 await assert.rejects(fs.stat(path.join(out,'INCOMPLETE')),e=>e.code==='ENOENT');
 await assert.rejects(run(process.execPath,[path.join(__dirname,'compile-map.js'),process.env.AMPHY_EDITOR_MAP_COMPILER,map,cfg,out]),/EEXIST/);
});

test('native saved map contains rotated asset instances with live-placement-equivalent rays',{
 skip:!process.env.AMPHY_EDITOR_MAP_COMPILER||!process.env.AMPHY_EDITOR_PHYSICS_DLL||!process.env.AMPHY_EDITOR_PHYSICS_SMOKE
},async t=>{
 const {root,map,area}=await fixture(t),cfg=path.join(root,'bindings.json'),out=path.join(root,'build');
 const asset=path.join(root,'asset.amphycol'),smoke=process.env.AMPHY_EDITOR_PHYSICS_SMOKE,dll=process.env.AMPHY_EDITOR_PHYSICS_DLL;
 await run(smoke,['--write-asset',asset],{timeout:120000});
 const original=await fs.readFile(asset);
 await fs.writeFile(area,'AreaDataFile\nStart Object000\n1000 -1000 100\n42\n0.000000#0.000000#270.000000\n0\nEnd Object\nStart Object001\n400 -400 175\n42\n0.000000#0.000000#270.000000\n25\nEnd Object\nObjectCount 2\n');
 const bindings=empty();bindings.assets['42']={collision:'asset.amphycol',basis:'render'};
 await fs.writeFile(cfg,JSON.stringify(bindings));
 await run(process.execPath,[path.join(__dirname,'compile-map.js'),process.env.AMPHY_EDITOR_MAP_COMPILER,map,cfg,out],{timeout:600000,maxBuffer:4*1024*1024});
 const manifest=JSON.parse(await fs.readFile(path.join(out,'manifest.json'),'utf8'));
 assert.equal(manifest.native.assets,2);assert.equal(manifest.native.instances,3);assert.equal(manifest.collisionInstances,2);
 const client=path.join(out,'client','smoke_map','map.amphycol'),server=path.join(out,'server','smoke_map','map.amphycol');
 assert.deepEqual(await fs.readFile(client),await fs.readFile(server));
 assert.deepEqual(await fs.readFile(asset),original);
 const result=await run(smoke,['--verify-map',dll,client,map],{timeout:120000});
 assert.match(result.stdout,/PASS: compiled map instances/);
 const saved=await fs.readFile(area);
 // A byte-level saved-map change invalidates the package even if the
 // old file would still parse as a geometrically equivalent scene.
 await fs.appendFile(area,'\n');
 await assert.rejects(run(smoke,['--verify-map',dll,client,map],{timeout:120000}),/Map changed since compilation/);
 await fs.writeFile(area,saved);
 await fs.writeFile(path.join(out,'INCOMPLETE'),'test');
 await assert.rejects(run(smoke,['--verify-map',dll,client,map],{timeout:120000}),/completed compiler client map package/);
 await fs.unlink(path.join(out,'INCOMPLETE'));
 await run(smoke,['--verify-map',dll,client,map],{timeout:120000});
});
