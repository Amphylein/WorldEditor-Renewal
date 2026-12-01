// GPL-3.0. Source/installer contract tests.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const files=require('./install-imgui-map-files'),display=require('./install-imgui-map-display');
const root=path.join(__dirname,'..');
function sources(){
    return {
        'ModernUI/ModernUI.h':fs.readFileSync(path.join(root,'ui','ModernUI.h'),'latin1'),
        'ModernUI/ModernUI.cpp':fs.readFileSync(path.join(root,'ui','ModernUI.cpp'),'latin1'),
        'MainFrm.cpp':fs.readFileSync(path.join(root,'ui','FrameHooks.inc'),'latin1'),
        'Scene/SceneMap.h':fs.readFileSync(path.join(root,'ClientSource','WorldEditor','Scene','SceneMap.h'),'latin1')
    };
}
for(const style of ['LF','CRLF','mixed'])test('map display and prior file installer '+style,()=>{
    const input=Object.fromEntries(Object.entries(sources()).map(([k,v])=>[k,v.replace(/\r?\n/g,(_,i)=>style==='CRLF'||style==='mixed'&&i%2===0?'\r\n':'\n')]));
    const out=display.patchFiles(files.patchFiles(input));
    assert.deepEqual(display.patchFiles(out),out);
    assert.deepEqual(files.patchFiles(out),out);
    assert.match(out['ModernUI/ModernUI.cpp'],/mapDisplayControls\(map,scene,inMap\)/);
    assert.match(out['ModernUI/ModernUI.cpp'],/outdoor->IsWireframe\(\)/);
    assert.match(out['MainFrm.cpp'],/map->SetWireframe\(enabled\)/);
    assert.match(out['MainFrm.cpp'],/scene->SetModernMapViewOption\(option,enabled\)/);
    assert.match(out['Scene/SceneMap.h'],/case ModernMapViewOption::GuildAreas:return m_bGuildAreaRenderingOn/);
    assert.match(out['MainFrm.cpp'],/static_assert\(sizeof\(ids\)\/sizeof\(ids\[0\]\)==static_cast<unsigned>\(Option::Count\)/);
});
test('refuse missing view anchors without mutating caller data',()=>{
    const input=files.patchFiles(sources());input['Scene/SceneMap.h']='changed';
    const before={...input};assert.throws(()=>display.patchFiles(input),/Missing\/ambiguous/);assert.deepEqual(input,before);
});
