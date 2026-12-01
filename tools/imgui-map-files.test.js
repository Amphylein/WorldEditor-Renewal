// GPL-3.0. Source/installer contract tests, not native ImGui runtime tests.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {patchText,patchFiles,edits}=require('./install-imgui-map-files');
const root=path.join(__dirname,'..');
function sources(){
    return {
        'ModernUI/ModernUI.h':fs.readFileSync(path.join(root,'ui','ModernUI.h'),'latin1'),
        'ModernUI/ModernUI.cpp':fs.readFileSync(path.join(root,'ui','ModernUI.cpp'),'latin1'),
        'MainFrm.cpp':fs.readFileSync(path.join(root,'ui','FrameHooks.inc'),'latin1')
    };
}
for(const style of ['LF','CRLF','mixed'])test('fork hook anchors and repeat install '+style,()=>{
    const input=Object.fromEntries(Object.entries(sources()).map(([k,v])=>[k,v.replace(/\r?\n/g,(_,i)=>style==='CRLF'||style==='mixed'&&i%2===0?'\r\n':'\n')]));
    const out=patchFiles(input);
    assert.deepEqual(patchFiles(out),out);
    assert.match(out['ModernUI/ModernUI.h'],/FileExportMdc=0x5a00/);
    assert.match(out['ModernUI/ModernUI.cpp'],/BeginPopupModal\("Map file operation"/);
    assert.doesNotMatch(out['MainFrm.cpp'],/fileAction\(IDC_MAP_FILE_(LOAD|SAVE)\)/);
    assert.match(out['MainFrm.cpp'],/map->LoadMap\(resolved\)/);
    assert.match(out['MainFrm.cpp'],/map->SaveMap\(\)/);
    assert.match(out['MainFrm.cpp'],/map->SaveCollisionData\(resolved.c_str\(\)\)/);
    assert.match(out['MainFrm.cpp'],/scene->StartPlaytest\(false,false\)/);
    assert.match(out['MainFrm.cpp'],/request.generation!=map->GetCollisionOverlayGeneration\(\)/);
});
test('reject missing and ambiguous anchors',()=>{
    const e=edits[0];
    assert.throws(()=>patchText('unrelated',e),/Missing\/ambiguous/);
    assert.throws(()=>patchText(e.old+'\n'+e.old,e),/Missing\/ambiguous/);
    const original=sources();const broken={...original,'MainFrm.cpp':'changed local file'};
    assert.throws(()=>patchFiles(broken),/Missing\/ambiguous/);
    assert.equal(broken['ModernUI/ModernUI.h'],original['ModernUI/ModernUI.h']);
});
