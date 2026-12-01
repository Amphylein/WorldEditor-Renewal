// GPL-3.0. Regression for the real diagnostic staging transformation.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const files=require('./install-imgui-map-files');
const stages=[
    files,require('./install-imgui-map-display'),require('./install-imgui-terrain'),
    require('./install-imgui-assets'),require('./install-imgui-new-map')
];
// Identical to install-editor-diagnostics.js's widget transformation.
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
for(const [i,stage] of stages.entries())for(const style of ['plain','diagnostics','diagnostics CRLF'])
    test('stage '+(i+1)+' UI anchors '+style,()=>{
        for(const edit of stage.edits.filter(e=>e.path==='ModernUI/ModernUI.cpp')){
            const old=style==='plain'?edit.old:wrap(edit.old);
            const next=old===edit.old?edit.new:wrap(edit.new);
            const prefix=style==='plain'?'// fixture\n':'// AmphyEditorDiagUI::Button(\n';
            let input=prefix+old+'\n// tail\n',expected=prefix+next+'\n// tail\n';
            if(style.endsWith('CRLF')){input=input.replace(/\n/g,'\r\n');expected=expected.replace(/\n/g,'\r\n');}
            const actual=files.patchText(input,edit);
            assert.equal(actual,expected);
            assert.equal(files.patchText(actual,edit),actual);
        }
    });
test('ambiguous plain and diagnostic brush anchors are refused',()=>{
    const brush=stages[2].edits.find(e=>e.old.includes('int size=map->GetBrushSize()'));
    assert.throws(()=>files.patchText(brush.old+'\n'+wrap(brush.old),brush),/Missing\/ambiguous/);
});
test('unknown brush changes are not silently accepted',()=>{
    const brush=stages[2].edits.find(e=>e.old.includes('int size=map->GetBrushSize()'));
    assert.throws(()=>files.patchText(wrap(brush.old).replace('BrushType,i','OtherCommand,i'),brush),/Missing\/ambiguous/);
});
test('CRC zero remains the explicit select/move sentinel',()=>{
    const edit=stages[3].edits.find(e=>e.new.includes('Property is no longer registered'));
    assert.match(edit.new,/if\(command==ChooseAsset&&value!=0\)/);
});
