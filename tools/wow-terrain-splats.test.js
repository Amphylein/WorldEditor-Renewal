'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {editor}=require('./wow-terrain-splat-patch.cjs');
const {outdoorGuard,frameGuard}=require('./install-wow-terrain-splats');
const src=name=>fs.readFileSync(path.join(__dirname,'..','ClientSource','WorldEditor','DataCtrl',name),'utf8');
test('real terrain source guards brush, reset, undo tile mutation and randomization',()=>{
 const s=editor(src('MapAccessorTerrain.cpp'));
 assert.match(s,/AMPHY_WOW_SPLAT_READONLY/);assert.equal((s.match(/if \(HasImportedSplats\(\)\)/g)||[]).length,4);assert.equal(editor(s),s);
});
test('map guard is idempotent and anchor checked',()=>{
 const s=outdoorGuard(src('MapAccessorOutdoor.cpp'));assert.match(s,/wow-splat-readonly\.txt/);assert.equal(outdoorGuard(s),s);
 assert.throws(()=>outdoorGuard('unrelated'),/anchor|guard/);
});
test('ImGui texture edits are guarded after consuming request',()=>{
 const s=frameGuard('case EditTerrainTexture:{\nTerrainTextureRequest r;\nif(!TakeTerrainTextureRequest(r))return;\n}');assert.match(s,/Imported WoW splat layers are read-only/);assert.equal(frameGuard(s),s);
 assert.throws(()=>frameGuard('unrelated'),/Install current/);
});
