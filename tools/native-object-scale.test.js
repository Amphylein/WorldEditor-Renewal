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

test('Area.cpp object loader anchors never patch the ambience loader',()=>{
 const {edits}=require('../native/object-scale-overlay.json');
 const area=edits.filter(e=>e.path.endsWith('/GameLib/Area.cpp'));
 const count=area.find(e=>e.neu.includes('Parsed data is')||e.neu.includes('Scaled data is parsed as one strict file'));
 const record=area.find(e=>e.neu.includes('if (rVector.size() < 4)'));
 assert.ok(count&&record);
 // Both loaders share the count and position prefix. Only the diagnostic
 // and the ambience range field distinguish their respective anchors.
 const countOld='\t\tTraceError(" CArea::__LoadObject File Format %s ERROR 2", c_szFileName);\n\t\treturn false;\n\t}\n\n\tconst std::string & c_rstrCount = stTokenVectorMap["objectcount"][0];\n\n\tconst DWORD dwCount = atoi(c_rstrCount.c_str());\n\n\tchar szObjectName[32+1];\n';
 const recordOld='\t\t\tcontinue;\n\n\t\tconst CTokenVector & rVector = stTokenVectorMap[szObjectName];\n\n\t\tconst std::string & c_rstrxPosition = rVector[0].c_str();\n\t\tconst std::string & c_rstryPosition = rVector[1].c_str();\n\t\tconst std::string & c_rstrzPosition = rVector[2].c_str();\n\t\tconst std::string & c_rstrCRC = rVector[3].c_str();\n\n\t\tTObjectData ObjectData;';
 const object=countOld+'\n'+recordOld;
 const ambience=countOld.replace('::__LoadObject','::__LoadAmbience')+'\n'+recordOld.replace('\n\n\t\tTObjectData','\n\t\tconst std::string & c_rstrRange = rVector[4].c_str();\n\n\t\tTObjectData');
 const input=object+'\n// ambience\n'+ambience;
 const patch=s=>[count,record].reduce(patchOne,s);
 const output=patch(input);
 assert.equal(output,count.neu+'\n'+record.neu+'\n// ambience\n'+ambience);
 assert.equal(patch(output),output);
 assert.throws(()=>patchOne(ambience,count),/anchor/);
 assert.throws(()=>patchOne(ambience,record),/anchor/);
 assert.throws(()=>patchOne(object+'\n'+object,count),/ambiguous/);
 assert.throws(()=>patchOne(object+'\n'+object,record),/ambiguous/);
});

test('legacy encoded MapAccessorArea.h comments are preserved byte for byte',()=>{
 const {edits}=require('../native/object-scale-overlay.json');
 assert.ok(edits.every(e=>/^[\x00-\x7f]+$/.test(e.old)&&/^[\x00-\x7f]+$/.test(e.neu)));
 const header=edits.filter(e=>e.path.endsWith('/DataCtrl/MapAccessorArea.h'));
 assert.equal(header.length,1);
 const edit=header[0];
 const anchor='\n\t\tvoid AddObject (const TObjectData * c_pObjectData);\n\t\tbool GetObjectPointer (DWORD dwIndex, TObjectData** ppObjectData);\n\n\t\tint GetPickedObjectIndex();';
 const legacy=Buffer.from([0xb0,0xa1,0xb3,0xaa,0xb4,0xd9]).toString('latin1');
 const tail='\n\t\t// '+legacy+'\n\t\tvoid ReloadBuildingTexture();\n';
 for(const comment of [legacy,Buffer.from('건물 텍스처','utf8').toString('latin1')]){
  const input='// '+comment+anchor+tail;
  const output=patchOne(input,edit);
  assert.equal(output,'// '+comment+edit.neu+tail);
  assert.equal(patchOne(output,edit),output);
  assert.throws(()=>patchOne(input+input,edit),/ambiguous/);
 }
});

test('scale request fields preserve existing placement flags and dispatch',()=>{
 const {edits}=require('../native/object-scale-overlay.json');
 const transforms=edits.filter(e=>e.path.endsWith('/ModernUI/ObjectTransforms.h'));
 const request=transforms.find(e=>e.neu.includes('bool scaleEdit=false;'));
 const dispatch=transforms.find(e=>e.neu.includes('if(r.scaleEdit)'));
 assert.ok(request&&dispatch);
 for(const flags of [
  '    bool selected=false,grid=false,random=false;',
  '    bool selected=false,grid=false,random=false,extraExistingFlag=false;',
  '    bool selected = false;\n    bool grid = false;\n    bool random = false;'
 ]){
  const before='struct Request {\n'+flags+'\n    Selection selection;\n};\ninline Request pending;\n'+dispatch.old;
  const apply=s=>[request,dispatch].reduce(patchOne,s);
  const after=apply(before);
  assert.ok(after.includes(flags));
  assert.ok(after.includes('bool scaleEdit=false;\n    float scaleTarget=1.f;'));
  assert.ok(after.includes('if(r.scaleEdit)'));
  assert.equal(apply(after),after);
  assert.equal(after.replace(request.neu,request.old).replace(dispatch.neu,dispatch.old),before);
  assert.throws(()=>patchOne(before+before,request),/ambiguous/);
 }
});

test('scale dispatch is independent of existing no-change checks',()=>{
 const {edits}=require('../native/object-scale-overlay.json');
 const transforms=edits.filter(e=>e.path.endsWith('/ModernUI/ObjectTransforms.h'));
 const dispatch=transforms.find(e=>e.neu.includes('if(r.scaleEdit)'));
 const helper=transforms.find(e=>e.neu.includes('inline const char* ApplyScale'));
 assert.ok(dispatch&&helper);
 assert.ok(helper.neu.includes('!Capture(map,actual)||actual!=selected||!CanScale(actual,target)'));
 assert.ok(helper.neu.includes('map.GetCollisionOverlayGeneration()!=generation'));
 assert.ok(helper.neu.includes('scene.PlaytestActive()||scene.PlaytestPreparing()'));
 const phase='    AmphyEditorDiag::Phase("object transform dispatch");\n    if(r.selected){';
 const mapGuard='    if(!allowed||!map||!scene){reject("stale map or playtest");return;}\n';
 for(const noChange of [
  '        if(r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status="No changes";return;}',
  '        if(r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0&&!r.extraFlag){status="No changes";return;}',
  '        if (NothingToDo(r)) return;',
  ''
 ]){
  const before=mapGuard+phase+'\n        Selection actual;\n'+noChange+'\n        map->BackupObject();\n    }';
  const after=patchOne(before,dispatch);
  assert.equal(after.replace(dispatch.neu,dispatch.old),before);
  assert.ok(after.indexOf('if(r.scaleEdit)')>after.indexOf(mapGuard));
  assert.ok(after.indexOf('if(r.scaleEdit)')<after.indexOf('if(r.selected){'));
  assert.ok(after.includes('if(!r.selected){reject("scale requires a selected object");return;}'));
  assert.ok(after.includes('status=ApplyScale(*scene,*map,r.selection,r.generation,r.scaleTarget);'));
  assert.equal(patchOne(after,dispatch),after);
  assert.throws(()=>patchOne(before+before,dispatch),/ambiguous/);
 }
});

test('staged live transform dispatch retains deletion and XY movement guards',()=>{
 const {edits}=require('../native/object-scale-overlay.json');
 const dispatch=edits.find(e=>e.path.endsWith('/ModernUI/ObjectTransforms.h')&&e.neu.includes('if(r.scaleEdit)'));
 const before=[
  '    AmphyEditorDiag::Phase("object transform dispatch");',
  '    bool liveUpdated=false;',
  '    if(r.selected){',
  '        Selection actual;',
  '        if(!Capture(*map,actual)||actual.empty()||actual!=r.selection){reject("selection changed");return;}',
  '        if(r.remove){',
  '            scene->ModernDeleteSelection();',
  '            return;',
  '        }',
  '        if(r.dx==0&&r.dy==0&&r.height==0&&r.yaw==0&&r.pitch==0&&r.roll==0){status="No changes";return;}',
  '    }'
 ].join('\n')+'\n';
 const after=patchOne(before,dispatch);
 assert.equal(after.replace(dispatch.neu,dispatch.old),before);
 assert.ok(after.indexOf('if(r.scaleEdit)')<after.indexOf('bool liveUpdated=false;'));
 assert.ok(after.includes('status=ApplyScale(*scene,*map,r.selection,r.generation,r.scaleTarget);'));
 assert.equal(patchOne(after,dispatch),after);
 assert.throws(()=>patchOne(before+before,dispatch),/ambiguous/);
});
