'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-environment-preview');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('environment patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('environment preview validates snapshots before mutation',()=>{
    const code=stage.edits.find(e=>e.path==='DataCtrl/MapManagerEnvironment.cpp'&&e.new.includes('ModernApplyEnvironmentGroup')).new;
    assert.match(code,/current\[i\]!=original\[i\]\|\|!std::isfinite\(values\[i\]\)/);
    assert.match(code,/values\[2\]>=values\[3\]/);
    assert.match(code,/d.fWindStrength=values\[0\];d.fWindRandom=values\[1\]/);
    assert.match(code,/length2<1.e-6f/);
    assert.match(code,/if\(group<=1\)m_pMapAccessor->SetTerrainModified\(\)/);
    assert.doesNotMatch(code,/InvalidatePhysicsSnapshot\(|SaveEnvironmentScript\(/);
});
test('stale map, preparation and workspace changes refuse requests',()=>{
    const code=stage.edits.find(e=>e.new.includes('case ApplyEnvironmentPreview:')).new;
    assert.match(code,/scene->PlaytestPreparing\(\)/);
    assert.match(code,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
    assert.match(code,/r.environmentName!=outdoor->GetEnvironmentDataName\(\)/);
    assert.match(code,/ModernApplyEnvironmentGroup\(r.group,r.original.data\(\),r.values.data\(\)\)/);
});
