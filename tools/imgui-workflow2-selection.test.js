'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-workflow2-selection');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('workflow selection '+style,()=>{
 const src=fixture();
 if(style==='CRLF')for(const p in src)src[p]=src[p].replace(/\n/g,'\r\n');
 if(style==='diagnostics')src['ModernUI/ModernUI.cpp']=wrap(src['ModernUI/ModernUI.cpp']);
 const out=stage.patchFiles(src);assert.deepEqual(stage.patchFiles(out),out);
});
test('preferences bounded and committed separately from map',()=>{
 const code=stage.edits.find(e=>e.new.includes('void saveWorkspacePreferences(){')).new;
 assert.match(code,/SafeFileOutput output/);
 assert.match(code,/output.Commit\(true\)/);
 assert.match(code,/size>128\*1024/);
 assert.match(code,/favorites>4096/);
 assert.match(code,/recent>64/);
 assert.ok(code.indexOf('if(input>>extra)')<code.indexOf('workspacePreset=preset'));
});
test('shift range validated completely before selection',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/r.range.size\(\)>512/);
 assert.match(code,/key.generation!=r.generation/);
 assert.match(code,/!=key.transform/);
 assert.match(code,/rangeSelection.push_back\(pair\)/);
 assert.match(code,/if\(!rangeSelection.empty\(\)\)\{map->CancelSelect\(\)/);
 assert.match(code,/last-first\+1>512/);
});
test('numeric delta snapping retains existing deferred validation',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/std::round\(r.dx\/deltaGrid\)\*deltaGrid/);
 assert.match(code,/std::round\(r.dy\/deltaGrid\)\*deltaGrid/);
 assert.match(code,/sceneOnlySelected\|\|row.selected/);
});
