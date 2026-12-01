'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-spawn-draft');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('spawn draft '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('original lines and unknown spawn types preserved',()=>{
    const code=stage.edits.find(e=>e.new.includes('namespace SpawnDraftIO')).new;
    assert.match(code,/d.original!=fresh.original/);
    assert.match(code,/row.raw!=before.raw/);
    assert.match(code,/!before.editable&&\(row.changed\|\|row.removed\)/);
    assert.match(code,/if\(!row.changed\)\{bytes\+=before.raw;continue;\}/);
    assert.match(code,/if\(input>>extra\)return false/);
    assert.match(code,/out.Commit\(false\)/);
    assert.match(code,/_stricmp\(request.output.c_str\(\),"regen"\)==0/);
});
test('bounded spawn data and map identity',()=>{
    const code=stage.edits.map(e=>e.new).join('\n');
    assert.match(code,/r.count>1000/);
    assert.match(code,/r.x\)\+r.rx>=width/);
    assert.match(code,/total>86400/);
    assert.match(code,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
    assert.match(code,/d.lines.size\(\)>20000/);
    assert.match(code,/size>4\*1024\*1024/);
});
