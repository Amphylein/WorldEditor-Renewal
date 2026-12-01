'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-environment-load');
const wrap=s=>s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');
const fixture=()=>Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated fixture\n')]));
for(const style of ['LF','CRLF','diagnostics'])test('load patch '+style,()=>{
    const input=fixture();
    if(style==='diagnostics')input['ModernUI/ModernUI.cpp']=wrap(input['ModernUI/ModernUI.cpp']);
    if(style==='CRLF')for(const p in input)input[p]=input[p].replace(/\n/g,'\r\n');
    const out=stage.patchFiles(input);assert.deepEqual(stage.patchFiles(out),out);
});
test('bounded catalogue, header and parser validation before mutation',()=>{
    const code=stage.edits.find(e=>e.new.includes('bool CMapManagerAccessor::ModernLoadEnvironmentFile')).new;
    assert.match(code,/scanned<20000&&files.size\(\)<2000/);
    assert.match(code,/FILE_ATTRIBUTE_REPARSE_POINT/);
    assert.match(code,/length>1024\*1024/);
    assert.match(code,/depth>16/);
    assert.match(code,/Environment_Init\(candidate\)/);
    assert.ok(code.indexOf('ModernEnvironmentScriptBytes(candidate)')<code.indexOf('m_EnvironmentData=std::move(candidate)'));
    assert.ok(code.indexOf('ModernEnvironmentImage(candidate.strCloudTextureFileName)')<code.indexOf('m_EnvironmentData=std::move(candidate)'));
    assert.match(code,/SetEnvironmentDataName\(filename\)/);
});
test('blend fields and explicit discard confirmation',()=>{
    const code=stage.edits.map(e=>e.new).join('\n');
    assert.match(code,/source\?11.f:10.f/);
    assert.match(code,/byFilteringAlphaSrc=static_cast<BYTE>\(values\[5\]\)/);
    assert.match(code,/byFilteringAlphaDest=static_cast<BYTE>\(values\[6\]\)/);
    assert.match(code,/!environmentLoadConfirmed\|\|environmentLoadSelection.empty\(\)/);
    assert.match(code,/r.generation!=map->GetCollisionOverlayGeneration\(\)/);
});
test('clearing textures and zero gradient do not reuse old sky geometry',()=>{
    const code=stage.edits.filter(e=>e.path.includes('SkyBox.cpp')||e.path.includes('MapOutdoor.cpp')).map(e=>e.new).join('\n');
    assert.match(code,/face.m_SkyObjectQuadVector.clear\(\)/);
    assert.match(code,/if \(!\*c_szFileName\)return/);
    assert.match(code,/m_GraphicImageInstanceMap.find\(m_FaceCloud.m_strfacename\)/);
    assert.match(code,/gradientCount==mc_pEnvironmentData->SkyBoxGradientColorVector.size\(\)/);
});
