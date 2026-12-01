// GPL-3.0. Property edit source contracts; not native Windows acceptance.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const edit=require('./install-imgui-property-edit');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
function fixture(){return Object.fromEntries([...new Set(edit.edits.map(e=>e.path))].map(p=>[p,edit.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));}
for(const style of ['LF','CRLF','diagnostics'])test('property edit '+style+' and repeated install',()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=edit.patchFiles(input);
    assert.deepEqual(edit.patchFiles(out),out);
    assert.match(out['ModernUI/ModernUI.cpp'],/propertyInspector\(inMap&&scene/);
});
test('existing identity, unknown tokens and no-map guard',()=>{
    const frame=edit.edits.find(e=>e.new.includes('namespace PropertyEditing')).new;
    assert.match(frame,/disk.EditorTokenRevision\(\)!=r.revision/);
    assert.match(frame,/auto tokens=disk.EditorTokens\(\)/);
    assert.match(frame,/verified->EditorTokens\(\)!=tokens/);
    assert.match(frame,/publish\(backup,original,false\)/);
    assert.match(frame,/publish\(source,bytes,true\)/);
    assert.match(frame,/current->AdoptVerifiedEditorTokens/);
    assert.ok(frame.indexOf('publish(backup,original,false)')<frame.indexOf('publish(source,bytes,true)'));
    const guard=edit.edits.find(e=>e.new.includes('case SaveEditorPropertyEdit:')).new;
    assert.match(guard,/\(!r.duplicate&&ready\)/);
    assert.match(edit.edits[0].new,/m_stTokenMap.swap\(verified.m_stTokenMap\)/);
});
test('variants use a fresh CRC and never overwrite source',()=>{
    const frame=edit.edits.find(e=>e.new.includes('namespace PropertyEditing')).new;
    assert.match(frame,/if\(r.duplicate\)\{/);
    assert.match(frame,/registry.GetUniqueCRC/);
    assert.match(frame,/publish\(target,bytes,false\)/);
    assert.match(frame,/registry.InsertNewEditorProperty/);
    assert.match(frame,/tokens\[keys\[r.kind\]\]=\{resource\}/);
    assert.match(frame,/FILE_ATTRIBUTE_REPARSE_POINT/);
    assert.doesNotMatch(frame,/registry\.Erase\(|registry\.Register\(|current->Save\(/);
});
test('ambiguous anchors refused',()=>{
    const input=fixture(),e=edit.edits[0];input[e.path]+='\n'+e.old;
    assert.throws(()=>edit.patchFiles(input),/Missing\/ambiguous/);
});
