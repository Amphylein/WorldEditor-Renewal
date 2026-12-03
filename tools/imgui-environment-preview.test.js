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

for(const style of ['LF','CRLF','mixed','diagnostics'])test('new object explorer hierarchy '+style,()=>{
    const input=fixture(),key='ModernUI/ModernUI.cpp';
    const explorer=require('./install-imgui-object-explorer');
    const hierarchy=explorer.edits.find(e=>e.old.startsWith('    if(ImGui::Begin("Scene hierarchy")) {'));
    assert.ok(hierarchy);
    input[key]=input[key].replace('    if(ImGui::Begin("Scene hierarchy")) {',hierarchy.new);
    if(style==='diagnostics')input[key]=wrap(input[key]);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    if(style==='mixed')for(const p in input)input[p]=input[p].replace(/\n/g,(_,i)=>i%2?'\n':'\r\n');
    const out=stage.patchFiles(input);
    assert.match(out[key],/environmentEditor\(map,scene,inMap\);\r?\n    const bool hierarchyOpen=ImGui::Begin\("Scene hierarchy"\);/);
    const normalized=out[key].replace(/\r\n/g,'\n');
    assert.ok(normalized.includes(style==='diagnostics'?wrap(hierarchy.new):hierarchy.new));
    assert.deepEqual(stage.patchFiles(out),out);
});
test('refuse ambiguous hierarchy hooks',()=>{
    const input=fixture();
    input['ModernUI/ModernUI.cpp']+='\n    const bool hierarchyOpen=ImGui::Begin("Scene hierarchy");';
    assert.throws(()=>stage.patchFiles(input),/ambiguous Scene hierarchy/);
});
