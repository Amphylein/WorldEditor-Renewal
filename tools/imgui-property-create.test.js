// GPL-3.0. Property creation source contracts, not a native parser test.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const property=require('./install-imgui-property-create');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
function fixture(){return Object.fromEntries([...new Set(property.edits.map(e=>e.path))].map(p=>[p,property.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));}
for(const style of ['LF','CRLF','diagnostics'])test('property creation '+style+' and repeated install',()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=property.patchFiles(input);
    assert.deepEqual(property.patchFiles(out),out);
    assert.match(out['ModernUI/ModernUI.cpp'],/propertyCreationPanel\(inMap&&scene/);
});
test('native format validation before no-overwrite publication and unique insertion',()=>{
    const frame=property.edits.find(e=>e.new.includes('namespace PropertyCreation')).new;
    for(const type of ['Building','Tree','Effect','DungeonBlock','Ambience'])
        assert.match(frame,new RegExp('prt::Property'+type+'StringToData'));
    assert.match(frame,/FILE_ATTRIBUTE_REPARSE_POINT/);
    assert.match(frame,/GetUniqueCRC/);
    assert.match(frame,/property->GetCRC\(\)!=crc/);
    assert.match(frame,/out.Commit\(false\)/);
    assert.ok(frame.indexOf('ReadFromMemory')<frame.indexOf('out.Commit(false)'));
    assert.ok(frame.indexOf('out.Commit(false)')<frame.indexOf('InsertNewEditorProperty'));
    assert.doesNotMatch(frame,/registry\.Register\(|registry\.Erase\(|property->Save\(/);
    const registry=property.edits.find(e=>e.path.includes('PropertyManager.h')).new;
    assert.match(registry,/m_isFileMode&&crc!=0/);
    assert.match(registry,/m_ReservedCRCSet.find\(crc\)/);
    assert.match(registry,/m_PropertyByCRCMap.emplace\(crc,property\).second/);
});
test('unknown or duplicate anchors fail closed',()=>{
    const input=fixture(),e=property.edits[0];input[e.path]+='\n'+e.old;
    assert.throws(()=>property.patchFiles(input),/Missing\/ambiguous/);
});
