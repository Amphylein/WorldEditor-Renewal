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
const renderTail='CEffectInstance::ResetRenderingEffectCount();';
function verify(s){
 const out=patchFiles(inputs(s));
 assert.ok(out[key].includes('W14 transport route overlay'));
 assert.ok(out[key].includes('STATEMANAGER.RestoreTransform(D3DTS_WORLD);'));
 assert.deepEqual(patchFiles(out),out);
 return out[key];
}
test('base source',()=>verify(scene));
// Git may check out SceneMap.cpp with LF, CRLF or mixed line endings.
// Exercise the modified render hook against all three, preserving bytes
// outside the replacement rather than normalizing the entire source.
for(const [style,source] of [
 ['checkout',scene],
 ['LF',scene.replace(/\r?\n/g,'\n')],
 ['CRLF',scene.replace(/\r?\n/g,'\r\n')],
 ['mixed',scene.replace(/\r?\n/g,(_,i)=>i%2?'\n':'\r\n')]
])test('modified playtest rendering survives '+style,()=>{
 const anchor=/\tSetColorOperation\(\);\r?\n\tif\(m_playActive\)RenderPlaytest\(\);/g;
 const hits=[...source.matchAll(anchor)];
 assert.equal(hits.length,1,'expected exactly one original playtest render hook');
 const hit=hits[0], eol=hit[0].includes('\r\n')?'\r\n':'\n';
 const altered='    if (m_playActive) { RenderPlaytest(); }'+eol+'    // other editor overlay';
 const changed=source.slice(0,hit.index)+altered+source.slice(hit.index+hit[0].length);
 const out=verify(changed);
 assert.ok(out.includes(altered));
 assert.equal(out.split(altered).length-1,1);
 assert.ok(!anchor.test(out),'old render hook must not be reintroduced');
});
test('CRLF source',()=>verify(scene.replace(/\r?\n/g,'\r\n')));
test('mixed LF/CRLF source',()=>verify(scene.replace(/\r?\n/g,(_,i)=>i%2?'\n':'\r\n')));
test('missing anchor refuses patch',()=>assert.throws(()=>verify(scene.replace(renderTail,'')),/anchor/));
test('duplicate anchor refuses patch',()=>assert.throws(()=>verify(scene+'\n'+renderTail),/anchor/));
test('anchor outside map renderer refuses patch',()=>assert.throws(()=>verify(scene.replace(renderTail,'')+'\n'+renderTail),/render function/));
