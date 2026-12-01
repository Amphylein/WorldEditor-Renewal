// GPL-3.0. Map creation source contracts, not native runtime tests.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const files=require('./install-imgui-map-files'),newMap=require('./install-imgui-new-map');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'latin1');
function sources(){return {
    'DataCtrl/MapManagerAccessor.h':read('ClientSource/WorldEditor/DataCtrl/MapManagerAccessor.h'),
    'DataCtrl/MapManagerAccessor.cpp':read('ClientSource/WorldEditor/DataCtrl/MapManagerAccessor.cpp'),
    'ModernUI/ModernUI.h':read('ui/ModernUI.h'),
    'ModernUI/ModernUI.cpp':read('ui/ModernUI.cpp'),
    'MainFrm.cpp':read('ui/FrameHooks.inc')
};}
for(const style of ['LF','CRLF','mixed'])test('explicit new-map resources and repeat installation '+style,()=>{
    const input=Object.fromEntries(Object.entries(sources()).map(([k,v])=>[k,v.replace(/\r?\n/g,(_,i)=>style==='CRLF'||style==='mixed'&&i%2===0?'\r\n':'\n')]));
    const out=newMap.patchFiles(files.patchFiles(input));
    assert.deepEqual(newMap.patchFiles(out),out);
    assert.deepEqual(files.patchFiles(out),out);
    const manager=out['DataCtrl/MapManagerAccessor.cpp'],frame=out['MainFrm.cpp'];
    assert.match(manager,/return CreateNewOutdoorMap\(absoluteZ,nullptr,nullptr,nullptr\)/);
    assert.match(manager,/texture=ValidateExplicitMapResource\("textureset","txt",textureName\)/);
    assert.match(manager,/environment=ValidateExplicitMapResource\("D:\/ymir work\/environment","msenv",environmentName\)/);
    assert.match(manager,/fs::equivalent\(selected.parent_path\(\),root\)/);
    assert.match(manager,/MoveFileExW\(staging.c_str\(\), destination.c_str\(\), MOVEFILE_WRITE_THROUGH\)/);
    assert.match(frame,/request.texture,request.environment,&status/);
    assert.doesNotMatch(frame,/fileAction\(/);
    assert.match(out['ModernUI/ModernUI.cpp'],/chooseNewMapResource\("Texture set"/);
    assert.match(out['ModernUI/ModernUI.cpp'],/chooseNewMapResource\("Environment"/);
});
test('refuse changed backend anchor',()=>{
    const input=files.patchFiles(sources());input['DataCtrl/MapManagerAccessor.cpp']='unknown backend';
    const copy={...input};assert.throws(()=>newMap.patchFiles(input),/Missing\/ambiguous/);assert.deepEqual(input,copy);
});
