'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {upgrade}=require('./wow-terrain-material-patch.cjs');
const keys=["AreaTerrain.h","AreaTerrain.cpp","TerrainPatch.h","MapOutdoorRenderHTP.cpp","MapOutdoorRenderSTP.cpp"];
test('requires complete WSB1 sources',()=>assert.throws(()=>upgrade({}),/Missing shared/));
test('refuses partial material installation',()=>assert.throws(()=>upgrade(Object.fromEntries(keys.map((k,i)=>[k,i?'':'AMPHY_WOW_MATERIAL_V1']))),/Partial/));
test('complete installation is idempotent',()=>{const s=Object.fromEntries(keys.map(k=>[k,'AMPHY_WOW_MATERIAL_V1']));assert.deepEqual(upgrade(s),s);});
test('refuses missing WSB1',()=>assert.throws(()=>upgrade(Object.fromEntries(keys.map(k=>[k,'']))),/Install WSB1/));
