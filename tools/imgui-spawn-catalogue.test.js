'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-spawn-catalogue'),draft=require('./install-imgui-spawn-draft');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('catalogue patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('regen draft does not collide with existing playtest spawn names',()=>{
    const code=draft.edits.map(e=>e.new).join('\n');
    assert.doesNotMatch(code,/\bspawnPending\b|\bpendingSpawn\b/);
    assert.match(code,/\bregenDraftPending\b|\bpendingRegenDraft\b/);
});
test('one-pass catalogue and bounded overview',()=>{
    const code=stage.edits.map(e=>e.new).join('\n');
    assert.match(code,/VisitEditorMobs/);assert.match(code,/VisitEditorGroups/);
    assert.doesNotMatch(code,/GetVIDByMapIndex\(/);
    assert.match(code,/size\(\)>=100000/);
    assert.match(code,/drawn\+\+>=5000/);
    assert.match(code,/regenCatalogueFilter.PassFilter/);
    assert.match(code,/draft.x=static_cast<int>/);
    assert.match(code,/draft.y=static_cast<int>/);
});
