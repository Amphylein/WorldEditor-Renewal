'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./fix-playtest-ui-dispatch'),correction=require('./install-playtest-object-correction');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','mixed'])test('dispatch patch '+style,()=>{
 const src=fixture();
 if(style==='CRLF')for(const p in src)src[p]=src[p].replace(/\n/g,'\r\n');
 if(style==='mixed')src['WorldEditorView.cpp']=src['WorldEditorView.cpp'].replace(/\n/g,'\r\n');
 const out=stage.patchFiles(src);assert.deepEqual(stage.patchFiles(out),out);
});
test('active playtest commands reach the existing frame gate',()=>{
 const code=stage.edits.find(e=>e.path==='WorldEditorView.cpp').new;
 assert.match(code,/wParam==AmphyUI::PlayStop\|\|wParam==AmphyUI::PlayEditBegin/);
 assert.match(code,/if\(allowed\)/);
 assert.match(code,/frame->ModernExecute\(wParam,lParam\)/);
 assert.doesNotMatch(code,/scene->StopPlaytest\(\)/);
 const frame=correction.edits.find(e=>e.path==='MainFrm.cpp'&&e.new.includes('command==PlayEditBegin')).new;
 assert.match(frame,/if\(command==PlayStop\)scene->StopPlaytest\(\)/);
 assert.match(frame,/scene->BeginPlaytestObjectCorrection\(\)/);
});
test('mouse ownership controls pause, not generic widget activation',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/editingWithMouse=mouseUI\[0\]\|\|mouseUI\[1\]\|\|mouseUI\[2\]/);
 assert.match(code,/mouseScene\[index\]=mouseUI\[index\]=false/);
 assert.match(code,/if\(ui\)\{backend\(\);return true;\}/);
 assert.doesNotMatch(code,/ImGui::IsAnyItemActive/);
 assert.match(code,/post failed id=/);
});
