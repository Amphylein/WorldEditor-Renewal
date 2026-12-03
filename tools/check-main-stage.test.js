'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {checks,audit}=require('./check-main-stage');
function fixture(){
 const files=new Map();
 for(const [,file,markers] of checks)files.set(file,(files.get(file)||'')+'\n'+markers.join('\n'));
 return files;
}
test('complete staged marker inventory',()=>{
 const f=fixture(),r=audit(p=>f.get(p));
 assert.equal(r.length,checks.length);assert.ok(r.every(v=>v.ok));
});
test('missing core and independent UI features are all reported',()=>{
 const f=fixture(),ui=checks[0][1];f.set(ui,f.get(ui).replace(/Save transport/g,'').replace(/regenCataloguePanel/g,''));
 f.delete('M2PhysicsLib/src/Transport.cpp');
 const r=audit(p=>f.get(p));
 assert.ok(r.some(v=>!v.ok&&v.required&&v.feature==='Transport GR2 UI and save'));
 assert.ok(r.some(v=>!v.ok&&v.required&&v.feature==='Shared M9 guarded route'));
 assert.ok(r.some(v=>!v.ok&&!v.required&&v.feature==='Spawn catalogue'));
 assert.ok(r.some(v=>v.ok&&v.feature==='W9 ImGui workspace'));
});
test('missing file is not confused with an empty file',()=>{
 const f=fixture();f.delete('M2PhysicsLib/tests/ObjectScaleLiveTests.cpp');
 assert.ok(audit(p=>f.get(p)).some(v=>!v.ok&&v.feature==='Scale regression sources'));
});
