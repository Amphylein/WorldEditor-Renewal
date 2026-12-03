// GPL-3.0. W14 staged installer regression: preserve W9/W10 overlays.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {patchFiles}=require('./install-transport-physics-test');
const p='metin2_client/Srcs/Client/WorldEditor/';
const h=p+'DataCtrl/EditorPhysicsBridge.h',sc=p+'Scene/SceneMap.cpp';
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8').replace(/\r\n/g,'\n');
const bridge=read('ClientSource/WorldEditor/DataCtrl/EditorPhysicsBridge.h');
const ready='    bool Ready() const noexcept { return m_handle!=nullptr; }';
const wrapper=bridge.slice(bridge.indexOf('    // Optional M9 physical route test ABI.'),bridge.indexOf(ready));
const bare=bridge.replace(wrapper,'');
// The public W9 installer documents the exact expanded Ready implementation.
const live=read('tools/install-live-physics-ui.js');
const old=live.indexOf('"old": '+JSON.stringify(ready));
assert.ok(old>=0);
const encoded=live.slice(live.indexOf('"neu": ',old)+7).match(/^"(?:[^"\\]|\\.)*"/)[0];
const liveReady=JSON.parse(encoded);
const liveBridge=bare.replace(ready,liveReady);
const scene=String.raw`
void CSceneMap::StartPlaytestRay(const float* origin,const float* delta)
{
    std::string platformError;
    if(!StartNativePlatforms(platformError)){LogBox("Registration failed");return;}
    if(!m_physicsBridge.PlayStart(origin,delta,m_playState))
    { StopNativePlatforms();LogBox("Original spawn message"); return; }
}
void CSceneMap::StopPlaytest(bool restoreCamera)
{
    if(!m_playActive)return;
    m_playActive=false;m_playAccumulator=0;
    StopNativePlatforms();
    EndPlaytestOrbit();
}
void CSceneMap::UpdatePlaytest()
{
    m_playDisplay.z=m_playPrevious.z+(m_playState.z-m_playPrevious.z)*alpha;
    if(!m_nativePlatforms.empty())m_playDisplay=m_playState;
    UpdatePlaytestVisual();
}
`;
const source=(b=liveBridge,s=scene)=>({
 'M2PhysicsLib/include/M2Physics/Transport.h':'  Snapshot(TransportId transport) const;\n',
 'M2PhysicsLib/src/Transport.cpp':'bool TransportManager::CombatAllowed(TransportId) const noexcept { return false; }\n',
 [h]:b,[sc]:s
});
function verify(b,s){
 const out=patchFiles(source(b,s));
 assert.ok(out[h].includes('bool RouteAdd('));
 assert.ok(out[sc].includes('Original spawn message'));
 assert.ok(out[sc].includes('if(!m_nativePlatforms.empty())m_playDisplay=m_playState;'));
 assert.ok(out[sc].includes('if(routeRequested)m_physicsBridge.RouteClear();'));
 assert.deepEqual(patchFiles(out),out);
 return out;
}
test('legacy bridge Ready preserved',()=>assert.ok(verify(bare,scene)[h].includes(ready)));
test('expanded live Ready preserved',()=>assert.ok(verify(liveBridge,scene)[h].includes(liveReady)));
test('changed spawn formatting and stop formatting',()=>verify(liveBridge,scene
 .replace('if(!m_physicsBridge.PlayStart(origin,delta,m_playState))','if ( !m_physicsBridge.PlayStart( origin, delta, m_playState ) )')
 .replace('m_playActive=false;m_playAccumulator=0;','m_playActive = false;\n    m_playAccumulator = 0.0f;')));
test('CRLF',()=>verify(liveBridge.replace(/\n/g,'\r\n'),scene.replace(/\n/g,'\r\n')));
test('mixed line endings',()=>verify(liveBridge,scene.replace(/\n/g,(_,i)=>i%2?'\n':'\r\n')));
test('missing spawn anchor refused',()=>assert.throws(()=>patchFiles(source(liveBridge,scene.replace('if(!m_physicsBridge.PlayStart(origin,delta,m_playState))','if(false)'))),/PlayStart failure block/));
test('missing presentation anchor refused',()=>assert.throws(()=>patchFiles(source(liveBridge,scene.replace('m_playDisplay.z=m_playPrevious.z+(m_playState.z-m_playPrevious.z)*alpha;',''))),/interpolation/));

test('native cleanup before reset remains exactly once',()=>{
 const altered=scene.replace('    m_playActive=false;m_playAccumulator=0;\n    StopNativePlatforms();','    StopNativePlatforms();\n    m_playActive=false;m_playAccumulator=0;');
 const out=verify(liveBridge,altered)[sc];
 const stop=out.slice(out.indexOf('void CSceneMap::StopPlaytest('),out.indexOf('void CSceneMap::UpdatePlaytest('));
 assert.equal([...stop.matchAll(/\bStopNativePlatforms\s*\(\s*\)\s*;/g)].length,1);
 assert.ok(stop.indexOf('StopNativePlatforms();')<stop.indexOf('m_playActive=false;'));
 assert.ok(stop.includes('m_physicsBridge.RouteClear();'));
});
test('missing direct native cleanup restored at reset',()=>{
 const altered=scene.replace('    m_playActive=false;m_playAccumulator=0;\n    StopNativePlatforms();','    m_playActive=false;m_playAccumulator=0;');
 const out=verify(liveBridge,altered)[sc];
 const stop=out.slice(out.indexOf('void CSceneMap::StopPlaytest('),out.indexOf('void CSceneMap::UpdatePlaytest('));
 assert.equal([...stop.matchAll(/\bStopNativePlatforms\s*\(\s*\)\s*;/g)].length,1);
 assert.ok(stop.includes('m_physicsBridge.RouteClear();\n    StopNativePlatforms();'));
});
test('native cleanup after other stop actions remains in place',()=>{
 const altered=scene.replace('    StopNativePlatforms();\n    EndPlaytestOrbit();','    EndPlaytestOrbit();\n    StopNativePlatforms();');
 const out=verify(liveBridge,altered)[sc];
 const stop=out.slice(out.indexOf('void CSceneMap::StopPlaytest('),out.indexOf('void CSceneMap::UpdatePlaytest('));
 assert.ok(stop.includes('EndPlaytestOrbit();\n    StopNativePlatforms();'));
 assert.equal([...stop.matchAll(/\bStopNativePlatforms\s*\(\s*\)\s*;/g)].length,1);
});
