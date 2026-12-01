// GPL-3.0. Source contract tests for the multi-texture palette.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const palette=require('./install-imgui-texture-palette');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const e=palette.edits.find(e=>e.mixedOld);
function fixture(){return Object.fromEntries([...new Set(palette.edits.map(e=>e.path))].map(p=>[p,palette.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));}
for(const style of ['plain','diagnostics','mixed','CRLF'])test('palette '+style+' and repeated install',()=>{
    const input=fixture();
    if(style==='diagnostics')input[e.path]=wrap(input[e.path]);
    if(style==='mixed')input[e.path]=input[e.path].replace(e.old,e.mixedOld);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=palette.patchFiles(input);
    assert.deepEqual(palette.patchFiles(out),out);
    assert.doesNotMatch(out[e.path],/static int textureIndex=1/);
    assert.match(out[e.path],/texturePalette\(map,scene\);/);
});
test('reject duplicate mixed anchors',()=>{
    const input=fixture();input[e.path]+='\n'+e.mixedOld;
    assert.throws(()=>palette.patchFiles(input),/Missing\/ambiguous/);
});
test('request validates index identity before arming engine brush',()=>{
    const frame=palette.edits.find(e=>e.new.includes('case PaintTexturePalette:')).new;
    assert.match(frame,/r.indices.size\(\)>255/);
    assert.match(frame,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
    assert.match(frame,/index<=previous\|\|index>=r.count/);
    assert.match(frame,/r.filenames\[i\]!=set->GetTexture\(index\).stFilename/);
    assert.ok(frame.indexOf('index<=previous')<frame.indexOf('modernBrushMode('));
    assert.match(frame,/SetTextureBrushVector\(r.indices\)/);
    assert.match(frame,/SetDrawOnlyOnBlankTile\(!r.erase&&r.blankOnly\)/);
});
