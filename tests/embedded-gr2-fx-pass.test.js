'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {patchSceneMap}=require('../tools/install-embedded-gr2-fx-pass');
const source='void CSceneMap::OnRender(BOOL bClear)\n{\n m_pMapAccessor->RenderArea();\n m_pMapAccessor->RenderEffect();\n}\nvoid CSceneMap::OnRenderUI(){}';
test('adds only one transparent map pass before effects',()=>{
 const next=patchSceneMap(source);
 assert.match(next,/if \(m_bObjectRenderingOn\)/);
 assert.ok(next.indexOf('RenderArea();')<next.indexOf('RenderBlendArea();'));
 assert.ok(next.indexOf('RenderBlendArea();')<next.indexOf('RenderEffect();'));
 assert.equal(patchSceneMap(next),next);
});
test('preserves CRLF and fails closed on unknown source',()=>{
 const next=patchSceneMap(source.replace(/\n/g,'\r\n'));
 assert.doesNotMatch(next,/(?<!\r)\n/);
 assert.throws(()=>patchSceneMap(source.replace('RenderEffect();','Other();')),/anchor/);
});
test('checked-in editor scene already includes the pass',()=>{
 const scene=fs.readFileSync(path.join(__dirname,'../ClientSource/WorldEditor/Scene/SceneMap.cpp'),'latin1');
 assert.equal(patchSceneMap(scene),scene);
});
