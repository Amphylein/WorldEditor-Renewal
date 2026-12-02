'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-object-explorer');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('object explorer '+style,()=>{
 const src=fixture();
 if(style==='CRLF')for(const p in src)src[p]=src[p].replace(/\n/g,'\r\n');
 if(style==='diagnostics')src['ModernUI/ModernUI.cpp']=wrap(src['ModernUI/ModernUI.cpp']);
 const out=stage.patchFiles(src);assert.deepEqual(stage.patchFiles(out),out);
});
test('selection validates actual instance, not CRC alone',()=>{
 const code=stage.edits.find(e=>e.new.includes('if(command==SelectSceneObject)')).new;
 assert.match(code,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
 assert.match(code,/x==r.sectorX&&y==r.sectorY/);
 assert.match(code,/r.index>=r.count/);
 assert.match(code,/!=r.transform/);
 assert.match(code,/target->SelectObject\(r.index\)/);
 assert.match(code,/map->CancelSelect\(\)/);
 assert.match(code,/scene->ChangeCursor\(0\)/);
 assert.match(code,/if\(r.focus\)scene->ModernFocusSceneObject\(position\)/);
});
test('read-only projection and real selection, transform tool reuse',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/ImGuiSelectableFlags_AllowDoubleClick/);
 assert.match(code,/queueSceneObject\(row,ImGui::IsMouseDoubleClicked/);
 assert.match(code,/sceneObjectTransforms=true/);
 assert.match(code,/drawObjectTransforms\(map,scene,!scene->PlaytestPreparing\(\)\)/);
 assert.match(code,/draw->PushClipRect/);
 assert.match(code,/visible>=2500/);
 assert.match(code,/rows.size\(\)>=100000/);
 assert.match(code,/SetViewParams\(target\+offset,target/);
});

test('dense map snapshot and filter are cached; request still validated',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/snapshot.nextRefresh=now\+\.25/);
 assert.match(code,/snapshot.generation!=generation\|\|snapshot.sectors!=sectors/);
 assert.match(code,/!snapshot.filterValid\|\|snapshot.filter!=sceneSearch/);
 assert.match(code,/sceneObjectRefresh=true;\n    if\(selected\)/);
 assert.match(code,/queueSceneObject\(\*selectedRow,true\)/);
 assert.match(code,/!=r.transform/);
});

test('object explorer avoids Windows min/max macro names',()=>{
 const code=stage.edits.find(e=>e.new.includes('void drawSceneObjectIds')).new;
 assert.match(code,/const ImVec2 clipMin=central->Pos;/);
 assert.match(code,/const ImVec2 clipMax\(/);
 assert.match(code,/PushClipRect\(clipMin,clipMax,true\)/);
 assert.match(code,/p.x>clipMax.x/);
 assert.doesNotMatch(code,/\b(?:min|max)\s*\(/);
});
test('existing installed overlay is repaired to current installer output',()=>{
 const fix=require('./fix-object-explorer-winmacros');
 const key='ModernUI/ModernUI.cpp';
 const expected=stage.edits.find(e=>e.new.includes('void drawSceneObjectIds')).new;
 let old=expected;
 for(const e of fix.edits)old=old.replace(e.new,e.old);
 assert.notEqual(old,expected);
 for(const style of ['LF','CRLF','diagnostics']){
  let input=old,want=expected;
  if(style==='CRLF'){input=input.replace(/\n/g,'\r\n');want=want.replace(/\n/g,'\r\n');}
  if(style==='diagnostics'){input=wrap(input);want=wrap(want);}
  const out=fix.patchFiles({[key]:input});
  assert.equal(out[key],want);
  assert.deepEqual(fix.patchFiles(out),out);
 }
});
