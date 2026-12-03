'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {patchOne,patchLauncher}=require('./install-native-object-scale');
const {buildLines}=require('./collision-geometry');
test('strict anchors, idempotence and rejection',()=>{
 const edit={path:'fixture',old:'old',neu:'old\nscale'};
 assert.equal(patchOne('a\nold\nb',edit),'a\nold\nscale\nb');
 assert.equal(patchOne('a\nold\nscale\nb',edit),'a\nold\nscale\nb');
 assert.throws(()=>patchOne('old\nold',edit),/ambiguous/);
 assert.throws(()=>patchOne('absent',edit),/anchor/);
 assert.equal(patchLauncher('const auto compiler=ToolPath(L"old.exe");'),'const auto compiler=EnvPath(L"AMPHY_EDITOR_MAP_COMPILER");');
});
test('collision overlay scales mesh and local pivot together',()=>{
 const ident={p:[0,0,0],q:[0,0,0,1]},scene={version:1,assets:[{id:1,shapes:[{id:1,kind:1,flags:3,transform:{p:[10,0,0],q:[0,0,0,1]},vertices:[[0,0,0],[4,0,0],[0,2,0]],indices:[0,1,2]}]}],instances:[{id:1,asset:1,transform:{p:[100,200,300],q:[0,0,0,1]},scale:1.5}]};
 assert.deepEqual(buildLines(scene).bounds,{min:[115,200,300],max:[121,203,300]});
 scene.instances[0].scale=0;assert.throws(()=>buildLines(scene),/scale/);
});
