'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-workflow2-gallery');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('workflow gallery '+style,()=>{
 const src=fixture();
 if(style==='CRLF')for(const p in src)src[p]=src[p].replace(/\n/g,'\r\n');
 if(style==='diagnostics')src['ModernUI/ModernUI.cpp']=wrap(src['ModernUI/ModernUI.cpp']);
 const out=stage.patchFiles(src);assert.deepEqual(stage.patchFiles(out),out);
});
test('bounded cached thumbnails from independent preview only',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/browserThumbnails.size\(\)>=256/);
 assert.match(code,/constexpr size_t limit=160/);
 assert.match(code,/if\(!triangles.empty\(\)\)RememberBrowserThumbnail/);
 assert.match(code,/it->second.property!=property/);
 assert.match(code,/previewVertices=usedVertices/);
 const gallery=stage.edits.find(e=>e.new.includes('void drawWorkspaceAssetGrid')).new;
 assert.doesNotMatch(gallery,/GrannyReadEntireFileFromMemory|LoadMesh\(\)/);
});
test('read-only bounded log tail and explicit copy',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/constexpr LONGLONG cap=256\*1024/);
 assert.match(code,/workspaceConsoleLines.size\(\)>2000/);
 assert.match(code,/FILE_SHARE_READ\|FILE_SHARE_WRITE\|FILE_SHARE_DELETE/);
 assert.match(code,/GENERIC_READ/);
 assert.doesNotMatch(code,/GENERIC_WRITE|WriteFile\(/);
 assert.match(code,/SetClipboardText/);
});
