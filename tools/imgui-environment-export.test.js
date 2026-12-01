'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-environment-export');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('MSENV patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('native readback before no-overwrite publication',()=>{
    const code=stage.edits.find(e=>e.new.includes('ModernEnvironmentScriptBytes')).new;
    assert.match(code,/output.Commit\(false\)/);
    assert.match(code,/LoadEnvironmentData\(stageName.c_str\(\),&verified\)/);
    assert.match(code,/ModernEnvironmentScriptBytes\(verified\)!=bytes/);
    assert.ok(code.indexOf('ModernEnvironmentScriptBytes(verified)!=bytes')<code.indexOf('::MoveFileExW'));
    assert.doesNotMatch(code,/MOVEFILE_REPLACE_EXISTING/);
    assert.match(code,/if\(owned\)::DeleteFileW/);
});
test('character light, alpha, density fog and wind retain distinct values',()=>{
    const code=stage.edits.find(e=>e.new.includes('ModernEnvironmentScriptBytes')).new;
    assert.match(code,/i<ENV_DIRLIGHT_NUM/);
    assert.match(code,/d.DirLights\[i\].Diffuse/);
    assert.match(code,/d.DirLights\[i\].Ambient/);
    assert.match(code,/scalar\(c.a\)/);
    assert.match(code,/flag\("IsDensity",d.bDensityFog\)/);
    assert.match(code,/number\("Random",d.fWindRandom\)/);
    assert.ok(stage.edits.some(e=>e.new.includes('GetTokenFloat("random", &envData.fWindRandom)')));
});
test('map assignment is optional and after successful export',()=>{
    const code=stage.edits.find(e=>e.new.includes('case ExportEnvironmentScript:')).new;
    assert.match(code,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
    assert.match(code,/if\(map->ModernExportEnvironmentScript\(r.newName,status\)&&r.assign\)/);
    assert.match(code,/outdoor->SetEnvironmentDataName\(r.newName\+".msenv"\)/);
});
test('fresh map defaults and staged native load',()=>{
    assert.ok(stage.edits.some(e=>e.new.includes('Environment_Init(m_EnvironmentData)')));
    assert.ok(stage.edits.some(e=>e.new.includes('InitializeEnvironmentData();')));
    assert.ok(stage.edits.some(e=>e.new.includes('LoadEnvironmentData(c_szFileName,&candidate)&&ModernSkyLayoutValid(candidate,true)')));
    assert.ok(stage.edits.some(e=>e.new.includes('pTokenVectorCloudColor->size()==8')));
});
