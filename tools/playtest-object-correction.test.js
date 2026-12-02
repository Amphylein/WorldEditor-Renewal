'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-playtest-object-correction');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('correction patch '+style,()=>{
 const input=fixture();
 if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
 if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
 const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('stop simulation, retain camera, use existing authored object tools',()=>{
 const code=stage.edits.find(e=>e.new.includes('bool CSceneMap::BeginPlaytestObjectCorrection()')).new;
 assert.ok(code.indexOf('StopPlaytest(false)')<code.indexOf('m_physicsBridge.Reset()'));
 assert.ok(code.indexOf('m_physicsBridge.Reset()')<code.indexOf('SetEditingMode(EDITING_MODE_OBJECT)'));
 assert.match(code,/ChangeCursor\(0\)/);
 assert.match(code,/m_pMapManagerAccessor->CancelSelect\(\)/);
 assert.match(code,/StartPlaytest\(true,true\)/);
 assert.doesNotMatch(code,/ModernPlayCurrentScene\(/);
});
test('restart precise position only after compile and map identity check',()=>{
 const code=stage.edits.find(e=>e.new.includes('void CSceneMap::StartPreparedPlaytest()')).new;
 assert.ok(code.indexOf('m_playCorrectionMap!=m_pMapAccessor->GetName()')<code.indexOf('StartPlaytestAt('));
 assert.match(code,/m_playCorrectionResume=false/);
 assert.match(stage.edits.map(e=>e.new).join('\n'),/FinishPlaytestObjectCorrection\(\);\n    m_playActive=true/);
});
test('map reload clears correction state; finish does not undo authored edits',()=>{
 const code=stage.edits.find(e=>e.new.includes('void CMainFrame::RunLoadMapEvent()')).new;
 assert.match(code,/FinishPlaytestObjectCorrection\(\)/);
 const methods=stage.edits.find(e=>e.new.includes('void CSceneMap::FinishPlaytestObjectCorrection()')).new;
 const finish=methods.slice(methods.indexOf('void CSceneMap::FinishPlaytestObjectCorrection()'),methods.indexOf('void CSceneMap::ResumePlaytestObjectCorrection('));
 assert.doesNotMatch(finish,/Undo|LoadMap|SaveMap/);
});
