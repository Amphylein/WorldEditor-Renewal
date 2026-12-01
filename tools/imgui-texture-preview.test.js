// GPL-3.0. Source contract tests, not DX9 render tests.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const preview=require('./install-imgui-texture-preview');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=preview.edits.map(e=>e.old).join('\n// unrelated fixture\n');
for(const style of ['LF','CRLF','diagnostics'])test('preview '+style+' and repeated install',()=>{
    const s=style==='diagnostics'?wrap(fixture):style==='CRLF'?fixture.replace(/\n/g,'\r\n'):fixture;
    const out=preview.patchFiles({'ModernUI/ModernUI.cpp':s});
    assert.deepEqual(preview.patchFiles(out),out);
    assert.match(out['ModernUI/ModernUI.cpp'],/terrainTexturePreview\(set,i,56.f\)/);
    assert.match(out['ModernUI/ModernUI.cpp'],/terrainTexturePreview\(set,i,224.f\)/);
});
test('preview borrows current native texture and handles invalid entries',()=>{
    const s=preview.edits[0].new;
    assert.match(s,/index>0&&index<set->GetTextureCount\(\)/);
    assert.match(s,/texture->GetLevelDesc\(0,&desc\)/);
    assert.match(s,/reinterpret_cast<UINT_PTR>\(texture\)/);
    assert.match(s,/if\(!ImGui::IsItemVisible\(\)\)return/);
    assert.doesNotMatch(s,/CreateTexture\(|->AddRef\(|->Release\(|GetResourcePointer\(/);
});
test('stale properties cannot display wrong texture',()=>{
    const s=preview.edits.find(e=>e.new.includes('Preview unavailable')).new;
    assert.match(s,/d.generation==map->GetCollisionOverlayGeneration\(\)/);
    assert.match(s,/d.originalName==set->GetTexture\(d.index\).stFilename/);
});
