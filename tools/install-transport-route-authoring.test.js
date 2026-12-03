// GPL-3.0. Regression for W14 installation after other editor overlays.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {patchFiles}=require('./install-transport-route-authoring');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'latin1');
const scene=read('ClientSource/WorldEditor/Scene/SceneMap.cpp');
const ui=read('ui/ModernUI.cpp');
const key='Scene/SceneMap.cpp';
const inputs=s=>({'ModernUI/ModernUI.cpp':ui,[key]:s});
const original='\tSetColorOperation();\n\tif(m_playActive)RenderPlaytest();';
const renderTail='CEffectInstance::ResetRenderingEffectCount();';
function verify(s){
 const out=patchFiles(inputs(s));
 assert.ok(out[key].includes('W14 transport route overlay'));
 assert.ok(out[key].includes('STATEMANAGER.RestoreTransform(D3DTS_WORLD);'));
 assert.deepEqual(patchFiles(out),out);
 return out[key];
}
test('base source',()=>verify(scene));
test('modified playtest rendering survives',()=>{
 const altered='    if (m_playActive) { RenderPlaytest(); }\n    // other editor overlay';
 assert.ok(scene.includes(original));
 assert.ok(verify(scene.replace(original,altered)).includes(altered));
});
test('CRLF source',()=>verify(scene.replace(/\r?\n/g,'\r\n')));
test('mixed LF/CRLF source',()=>verify(scene.replace(/\r?\n/g,(_,i)=>i%2?'\n':'\r\n')));
test('missing anchor refuses patch',()=>assert.throws(()=>verify(scene.replace(renderTail,'')),/anchor/));
test('duplicate anchor refuses patch',()=>assert.throws(()=>verify(scene+'\n'+renderTail),/anchor/));
test('anchor outside map renderer refuses patch',()=>assert.throws(()=>verify(scene.replace(renderTail,'')+'\n'+renderTail),/render function/));
