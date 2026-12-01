'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-environment-gradient');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('gradient patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('gradient validation and allocation before mutation',()=>{
    const code=stage.edits.find(e=>e.new.includes('bool CMapManagerAccessor::ModernApplyEnvironmentGradient')).new;
    assert.match(code,/upper\+lower>255/);
    assert.match(code,/colors.empty\(\)\|\|colors.size\(\)!=upper\+lower/);
    assert.match(code,/current!=oldColors/);
    assert.match(code,/!std::isfinite\(value\)\|\|value<0.f\|\|value>1.f/);
    assert.ok(code.indexOf('std::vector<TGradientColor> staged')<code.indexOf('d.SkyBoxGradientColorVector.swap(staged)'));
    assert.doesNotMatch(code,/InsertGradientUpper\(|InsertGradientLower\(/);
});
test('individual apply refreshes only the submitted group; global reload refreshes all',()=>{
    const text=stage.edits.map(e=>e.new).join('\n');
    assert.match(text,/if\(refresh\)environmentRefreshGroup=environmentLastGroup/);
    assert.match(text,/environmentRefreshGroup==static_cast<int>\(group\)/);
    assert.match(text,/environmentReload=true;environmentTexturesReload=true;environmentGradientReload=true/);
    assert.match(text,/if\(refresh\)environmentTexturesReload=true/);
    assert.match(text,/bool unapplied=environmentGradientEditor/);
});
test('gradient edits validate map identity and preserve last band',()=>{
    const code=stage.edits.find(e=>e.new.includes('case ApplyEnvironmentGradient:')).new;
    assert.match(code,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
    assert.match(code,/r.environmentName!=outdoor->GetEnvironmentDataName\(\)/);
    assert.ok(stage.edits.some(e=>e.new.includes('ImGui::BeginDisabled(d.colors.size()<=1)')));
});
