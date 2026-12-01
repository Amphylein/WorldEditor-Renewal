'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-environment-sky');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('sky patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('sky layout and texture validation precede mutation',()=>{
    const code=stage.edits.find(e=>e.new.includes('bool ModernSkyLayoutValid')).new;
    assert.match(code,/d.SkyBoxGradientColorVector.size\(\)!=count/);
    assert.match(code,/current\[i\]!=original\[i\]/);
    assert.match(code,/if\(!ModernEnvironmentImage\(paths\[i\]\)\)return false/);
    assert.ok(code.indexOf('if(sky&&!ModernSkyLayoutValid')<code.indexOf('d.strSkyBoxFaceFileName[i]=paths[i]'));
    assert.match(code,/probe.GetTexturePointer\(\)->GetD3DTexture\(\)/);
});
test('cache hits still assign face and cloud paths',()=>{
    const changes=stage.edits.filter(e=>e.path==='../EterLib/SkyBox.cpp');
    assert.equal(changes.length,2);
    for(const e of changes)assert.ok(e.new.indexOf('= c_szFileName;')<e.new.indexOf('return;'));
});
test('character and cloud fields stay independent',()=>{
    const code=stage.edits.find(e=>e.new.includes('d.v2CloudScale=D3DXVECTOR2')).new;
    assert.match(code,/ENV_DIRLIGHT_CHARACTER/);
    assert.match(code,/d.v2CloudSpeed=D3DXVECTOR2\(values\[5\],values\[6\]\)/);
    assert.match(code,/if\(group>=6&&group<=8\)RefreshSkyBox\(\)/);
});
