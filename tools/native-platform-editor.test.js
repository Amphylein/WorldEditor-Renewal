'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-native-platform-editor');
for(const crlf of [false,true])test('native platform staged editor patch '+(crlf?'CRLF':'LF'),()=>{
 const sources=Object.fromEntries([...new Set(stage.edits.map(e=>e.path))].map(p=>[p,stage.edits.filter(e=>e.path===p).map(e=>e.old).join('\n// unrelated\n')]));
 if(crlf)for(const p in sources)sources[p]=sources[p].replace(/\n/g,'\r\n');
 const out=stage.patchFiles(sources);assert.deepEqual(stage.patchFiles(out),out);
});
test('native metadata and physics-owned phase, no retained render pointer',()=>{
 const code=stage.edits.map(e=>e.new).join('\n');
 assert.match(code,/ReadNativeM2Platform\(info\)/);
 assert.match(code,/SampleLoop\(phase,delta\)/);
 assert.match(code,/SetNativeM2ClipPhase\(info.clipIndex,phase\)/);
 assert.match(code,/ReadNativeM2Bone/);
 assert.match(code,/PlatformPhase\(binding.id,phase\)/);
 assert.match(code,/\.platform\.amphycol/);
 assert.match(code,/CEterPackManager::Instance\(\).Get/);
 assert.match(code,/ReleaseNativeM2ClipPhase/);
 assert.match(code,/if\(!m_nativePlatforms.empty\(\)\)m_playDisplay=m_playState/);
 assert.doesNotMatch(stage.edits.find(e=>e.new.includes('struct NativePlatformBinding')).new,/CGraphicThingInstance\s*\*/);
});

test('visual is deformed after exact phase sample',()=>{assert.match(stage.edits.map(e=>e.new).join('\n'),/visual\.DeformAll\(\)/);});
