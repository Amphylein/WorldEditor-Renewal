'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-property-folders');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('folder patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('directory operations are bounded, root scoped and nonrecursive',()=>{
    const code=stage.edits.find(e=>e.new.includes('namespace PropertyFolders')).new;
    assert.match(code,/PropertyCreation::validComponent\(part\)/);
    assert.match(code,/PropertyCreation::plainDirectory\(full\)/);
    assert.match(code,/scanned<20000/);
    assert.match(code,/children.size\(\)>=2000/);
    assert.match(code,/if\(folder.empty\(\)\)throw/);
    assert.match(code,/::RemoveDirectoryA\(full.c_str\(\)\)/);
    assert.doesNotMatch(code,/remove_all|DeleteFile|recursive_directory_iterator/);
});
test('new properties and variants inherit the chosen folder',()=>{
    assert.ok(stage.edits.some(e=>e.new.includes('copyPropertyFolder(propertyDraft.folder')));
    assert.ok(stage.edits.some(e=>e.new.includes('if(duplicate)copyPropertyFolder(r.folder')));
});
