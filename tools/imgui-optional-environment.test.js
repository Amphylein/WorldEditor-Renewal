'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-optional-environment');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('optional environment '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('empty environment omitted from creation and save, cleared on load',()=>{
    const code=stage.edits.map(e=>e.new).join('\n');
    assert.match(code,/environment.empty\(\)\?std::string\{\}/);
    assert.match(code,/if \(!GetEnvironmentDataName\(\).empty\(\)\)/);
    assert.match(code,/m_settings_envDataName.clear\(\)/);
    assert.match(code,/if\(environmentName&&\*environmentName\)/);
    assert.match(code,/newMap.environment\[0\]=0/);
    assert.doesNotMatch(code,/&&newMap.environment\[0\]|\|\|!request.environment\[0\]/);
});
