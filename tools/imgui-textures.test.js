// GPL-3.0. Texture set source-contract tests.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const files=require('./install-imgui-map-files'),textures=require('./install-imgui-textures');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
for(const style of ['LF','CRLF','diagnostics'])test('texture anchors '+style,()=>{
    for(const e of textures.edits){
        let s=(style==='diagnostics'?'// AmphyEditorDiagUI::Button(\n':'// fixture\n')+(style==='diagnostics'?wrap(e.old):e.old)+'\n// tail\n';
        if(style==='CRLF')s=s.replace(/\n/g,'\r\n');
        const result=files.patchText(s,e);
        assert.notEqual(result,s);
        assert.equal(files.patchText(result,e),result);
    }
});
test('index-preserving texture editing and validation',()=>{
    const frame=textures.edits.find(e=>e.new.includes('case EditTerrainTexture:')).new;
    assert.match(frame,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
    assert.match(frame,/set->GetTexture\(r.index\).stFilename!=r.originalName/);
    assert.match(frame,/r.count>=256/);
    assert.match(frame,/probe.IsEmpty\(\)/);
    assert.match(frame,/set->SetTexture\(r.index/);
    assert.match(frame,/set->AddTexture\(/);
    assert.doesNotMatch(frame,/RemoveTexture\(|ResetTerrainTexture\(|DoModal\(/);
});
test('ambiguous anchors are refused',()=>{
    const e=textures.edits.find(e=>e.old==='void theme(HWND hwnd) {');
    assert.throws(()=>files.patchText(e.old+'\n'+e.old,e),/Missing\/ambiguous/);
});
