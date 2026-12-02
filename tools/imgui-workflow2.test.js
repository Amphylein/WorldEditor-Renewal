'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-workflow2');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('workflow 2 '+style,()=>{
 const src=fixture();
 if(style==='CRLF')for(const p in src)src[p]=src[p].replace(/\n/g,'\r\n');
 if(style==='diagnostics')src['ModernUI/ModernUI.cpp']=wrap(src['ModernUI/ModernUI.cpp']);
 const out=stage.patchFiles(src);assert.deepEqual(stage.patchFiles(out),out);
});
test('layout restoration and noncumulative theme scaling',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/amphy-editor-layout.ini/);
 assert.match(code,/DockBuilderGetCentralNode\(id\)\)initialLayout=false/);
 assert.match(code,/s=ImGuiStyle\(\)/);
 assert.match(code,/if\(workspaceStyleDirty\)\{theme\(hwnd\)/);
});
test('asset browsing does not automatically arm placement on single click',()=>{
 const code=stage.edits.find(e=>e.new.includes('const auto caption=(workspaceFavorites')).new;
 assert.match(code,/AssetPreview::Select/);
 assert.match(code,/IsMouseDoubleClicked\(ImGuiMouseButton_Left\)&&ready&&inMap/);
 assert.match(stage.edits.map(e=>e.new).join('\n'),/workspaceRecent.size\(\)>64/);
});
test('selection bounded and uses real instance selection',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/same.size\(\)>=512/);
 assert.match(code,/ModernToggleObjectSelection\(r.index\)/);
 assert.match(code,/target->SelectObject\(r.index\)/);
 assert.match(code,/GetIO\(\).KeyCtrl/);
});
test('numeric XY validation occurs before authored mutation',()=>{
 const code=stage.edits.find(e=>e.new.includes('Move crosses sector boundary; no transform applied')).new;
 assert.match(code,/item.transform\[0\]\+r.dx/);
 assert.match(code,/py=-\(item.transform\[1\]\+r.dy\)/);
 assert.match(code,/reject\("Move crosses sector boundary; no transform applied"\);return/);
 assert.match(stage.edits.map(e=>e.new).join('\n'),/map->MoveSelectedObject\(r.dx,r.dy\)/);
});
