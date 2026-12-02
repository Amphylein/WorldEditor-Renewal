'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const stage=require('./install-imgui-workflow2');
const bundle=require('./install-imgui-workflow2-bundle');
test('preserve signed height-range fix and add independent XY bound',()=>{
 const guard=stage.edits.find(e=>e.path.endsWith('ObjectTransforms.h')&&e.new.includes('XY change must'));
 assert.match(guard.old,/CCursorRenderer::HeightOffsetLimitCm/);
 assert.match(guard.new,/bounded\(r.dx,5000\)/);
 assert.match(guard.new,/CCursorRenderer::HeightOffsetLimitCm/);
 assert.doesNotMatch(guard.new,/bounded\(r.height,5000\)/);
 const ui=stage.edits.find(e=>e.new.includes('Move X (cm)')&&e.old.includes('Current model pivot Z:'));
 assert.match(ui.new,/Current model pivot Z:/);
});
test('bundle covers each edited file and refuses partial application',()=>{
 assert.equal(bundle.stages.length,3);
 assert.ok(bundle.files.includes('ModernUI/AssetPreview.h'));
 assert.ok(bundle.files.includes('ModernUI/ObjectTransforms.h'));
 assert.throws(()=>bundle.patchFiles({'ModernUI/ModernUI.cpp':'void workspaceSettings(){'}),/already present/);
 assert.throws(()=>bundle.patchFiles({'ModernUI/ModernUI.cpp':'void drawWorkspaceAssetGrid('}),/already present/);
});
