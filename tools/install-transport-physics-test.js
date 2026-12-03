// GPL-3.0. Local additive M9 bridge adapter. No active server checkout edits.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const prefix='metin2_client/Srcs/Client/WorldEditor/';
const bridgeHeader=fs.readFileSync(path.join(__dirname,'..','ClientSource','WorldEditor','DataCtrl','EditorPhysicsBridge.h'),'utf8');
const ready='    bool Ready() const noexcept { return m_handle!=nullptr; }';
const first=bridgeHeader.indexOf('    // Optional M9 physical route test ABI.');
const last=bridgeHeader.indexOf(ready,first);
if(first<0||last<=first)throw Error('Missing public route bridge wrapper');
const wrapper=bridgeHeader.slice(first,last);
const registration=String.raw`
    const auto& routeDraft=AmphyEditor::TransportDraft::Current();
    const bool routeRequested=routeDraft.physical&&routeDraft.map==m_pMapManagerAccessor->GetMapOutdoorRef().GetName();
    if(routeRequested){
        using namespace AmphyEditor::TransportDraft;
        std::string error;
        if(!Validate(routeDraft,error)||!m_nativePlatforms.empty()||routeDraft.speed>1200.f){
            StopNativePlatforms();
            LogBox("[ERROR] Route test requires valid draft, no native elevator, speed <=1200 cm/s.");
            return;
        }
        short width=0,height=0;m_pMapAccessor->GetTerrainCount(&width,&height);
        std::vector<float> keys;keys.reserve(routeDraft.stops.size()*6);
        for(size_t i=0;i<routeDraft.stops.size();++i){
            const auto& p=routeDraft.stops[i];
            if(p.xyz[0]-routeDraft.halfExtentsCm[0]<0||p.xyz[1]-routeDraft.halfExtentsCm[1]<0||
               p.xyz[0]+routeDraft.halfExtentsCm[0]>=width*25600.f||
               p.xyz[1]+routeDraft.halfExtentsCm[1]>=height*25600.f){
                StopNativePlatforms();LogBox("[ERROR] Test deck must stay within the current map.");return;
            }
            keys.insert(keys.end(),{p.xyz[0],p.xyz[1],p.xyz[2],static_cast<float>(Travel(routeDraft,i)),p.dwell,p.boarding?1.f:0.f});
        }
        if(!m_physicsBridge.RouteAdd(routeDraft.id,routeDraft.mapIndex,routeDraft.halfExtentsCm.data(),
                 keys.data(),static_cast<unsigned>(routeDraft.stops.size()),routeDraft.loop,error)){
            StopNativePlatforms();LogBoxf("[ERROR] Route test: %s",error.c_str());return;
        }
    }
`;
const edits=[
 {path:'M2PhysicsLib/include/M2Physics/Transport.h',old:'  Snapshot(TransportId transport) const;',new:'  Snapshot(TransportId transport) const;\n  // Read-only body identity for local editor support-ray adapter.\n  [[nodiscard]] BodyHandle DeckBody(TransportId transport) const noexcept;'},
 {path:'M2PhysicsLib/src/Transport.cpp',old:'bool TransportManager::CombatAllowed(TransportId) const noexcept { return false; }',new:'BodyHandle TransportManager::DeckBody(TransportId transport) const noexcept {\n  const auto found=m_transports.find(transport);\n  return found==m_transports.end()?BodyHandle{}:found->second.body;\n}\nbool TransportManager::CombatAllowed(TransportId) const noexcept { return false; }'},
 {path:prefix+'DataCtrl/EditorPhysicsBridge.h',custom:'bridge'},
 {path:prefix+'Scene/SceneMap.cpp',custom:'scene'}
];
// These helpers insert alongside existing methods, never replace unrelated
// bodies (notably the live-physics Ready() implementation).
function unique(s,re,label){
 const matches=[...s.matchAll(re)];
 if(matches.length!==1)throw Error(label+': expected one anchor, found '+matches.length);
 return matches[0];
}
function insert(s,pos,value){
 const eol=s.includes('\r\n')?'\r\n':'\n';
 return s.slice(0,pos)+value.replace(/\r?\n/g,eol)+s.slice(pos);
}
function bridgePatch(s){
 const present=['RouteAdd','RoutePosition','RouteClear'].map(n=>new RegExp('\\bbool\\s+'+n+'\\s*\\(').test(s));
 if(present.every(Boolean)){
  if(!s.replace(/\r\n/g,'\n').includes(wrapper.replace(/\r\n/g,'\n').trimEnd()))
   throw Error('Different route bridge wrapper already installed; review before updating.');
  return s;
 }
 if(present.some(Boolean))throw Error('Partial route bridge wrapper detected');
 const m=unique(s,/\bclass\s+PhysicsBridge\s+final\s*\{\s*public\s*:[ \t]*(?:\r?\n)/g,'PhysicsBridge public section');
 return insert(s,m.index+m[0].length,wrapper);
}
function section(s,name){
 const re=new RegExp('^\\s*void\\s+CSceneMap::'+name+'\\s*\\([^\\r\\n]*\\)\\s*(?:noexcept\\s*)?\\{','gm');
 const m=unique(s,re,name+' definition');
 // A following out-of-class CSceneMap method is a conservative boundary.
 const rest=s.slice(m.index+m[0].length);
 const next=/^[ \t]*[A-Za-z_][A-Za-z0-9_:<>&* \t]*\s+CSceneMap::[A-Za-z_]\w*\s*\(/m.exec(rest);
 return {start:m.index,end:next?m.index+m[0].length+next.index:s.length};
}
function scoped(s,name,fn){
 const {start,end}=section(s,name);
 return s.slice(0,start)+fn(s.slice(start,end))+s.slice(end);
}
function scenePatch(s){
 const markers=['// W14 route registration','// W14 route spawn failure cleanup','// W14 route stop cleanup','// W14 route presentation'];
 const installed=markers.map(m=>s.includes(m));
 if(installed.every(Boolean))return s;
 if(installed.some(Boolean)||s.includes('const auto& routeDraft=AmphyEditor::TransportDraft::Current();'))
  throw Error('Partial or older route lifecycle patch detected. Restore the physics installer backup before retrying.');
 s=scoped(s,'StartPlaytestRay',part=>{
  const m=unique(part,/^[ \t]*if\s*\(\s*!\s*m_physicsBridge\.PlayStart\s*\(\s*origin\s*,\s*delta\s*,\s*m_playState\s*\)\s*\)\s*\{/gm,'PlayStart failure block');
  if(!/StartNativePlatforms\s*\(\s*platformError\s*\)/.test(part.slice(0,m.index)))
   throw Error('W10 platform registration must run before PlayStart');
  // Preserve the complete original spawn failure handler and diagnostics.
  part=insert(part,m.index+m[0].length,'\n        // W14 route spawn failure cleanup\n        if(routeRequested)m_physicsBridge.RouteClear();\n        ');
  return insert(part,m.index,'    // W14 route registration\n'+registration.replace(/^\r?\n/,''));
 });
 s=scoped(s,'StopPlaytest',part=>{
  const m=unique(part,/^[ \t]*m_playActive\s*=\s*false\s*;\s*m_playAccumulator\s*=\s*0(?:\.0f)?\s*;/gm,'StopPlaytest state reset');
  // W10 overlays may release the native platforms before the state reset,
  // after it, or via a locally modified stop path. Keep existing calls in
  // their original position. If the direct call is missing, restore the
  // W10 cleanup at the same reset boundary (the method is noexcept and
  // already required by the registration path).
  const hasNativeCleanup=/\bStopNativePlatforms\s*\(\s*\)\s*;/.test(part);
  const cleanup='\n    // W14 route stop cleanup\n    m_physicsBridge.RouteClear();'+
      (hasNativeCleanup?'':'\n    StopNativePlatforms();');
  return insert(part,m.index+m[0].length,cleanup);
 });
 s=scoped(s,'UpdatePlaytest',part=>{
  // The interpolation assignment exists even if another overlay modified
  // the W10 native-platform-specific display condition.
  const m=unique(part,/^[ \t]*m_playDisplay\.z\s*=\s*m_playPrevious\.z\s*\+\s*\(\s*m_playState\.z\s*-\s*m_playPrevious\.z\s*\)\s*\*\s*alpha\s*;/gm,'Completed-tick interpolation');
  return insert(part,m.index+m[0].length,'\n    // W14 route presentation\n    float routePosition[3]{};\n    if(m_physicsBridge.RoutePosition(routePosition))m_playDisplay=m_playState;');
 });
 return s;
}
function patchFiles(source){
 const out={...source};
 for(const e of edits){
  if(typeof out[e.path]!=='string')throw Error('Missing input '+e.path);
  out[e.path]=e.custom==='bridge'?bridgePatch(out[e.path]):
      e.custom==='scene'?scenePatch(out[e.path]):patchText(out[e.path],e);
 }
 return out;
}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-transport-physics-test.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const source={},files={};
 for(const e of edits){
  const filename=fs.realpathSync(path.join(root,e.path)),rel=path.relative(root,filename);
  if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Path escapes checkout');
  files[e.path]=filename;source[e.path]=fs.readFileSync(filename,'latin1');
 }
 const scene=source[prefix+'Scene/SceneMap.cpp'];
 if(!scene.includes('TransportRouteDraft.h'))
  throw Error('Transport authoring missing: install-transport-route-authoring.js must pass and be applied first.');
 if(!/StartNativePlatforms\s*\(\s*platformError\s*\)/.test(scene))
  throw Error('W10 native platform registration hook missing. Check the installed elevator backend; do not overwrite a working local variant.');
 const physics=fs.readFileSync(path.join(root,'M2PhysicsLib','src','PhysicsWorld.cpp'),'utf8');
 const facade=fs.readFileSync(path.join(root,'M2PhysicsLib','include','M2Physics','PhysicsFacade.h'),'utf8');
 if(!physics.includes('AddKinematicHull(')||!facade.includes('GetEditorKinematicWorld()'))
  throw Error('Install existing W10 platform backend first.');
 const out=patchFiles(source),changed=Object.keys(out).filter(p=>out[p]!==source[p]);
 if(process.argv.includes('--check')){console.log('Route physical test adapter preflight OK: '+changed.length+' files');return;}
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-transport-physics-backup-'));
 for(const p of changed){
  const file=path.join(backup,p);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,source[p],'latin1');
  if(fs.readFileSync(file,'latin1')!==source[p])throw Error('Backup verification failed');
 }
 for(const p of changed)if(fs.readFileSync(files[p],'latin1')!==source[p])throw Error('Source changed during preflight');
 const attempted=[];
 try{
  for(const p of changed){attempted.push(p);fs.writeFileSync(files[p],out[p],'latin1');if(fs.readFileSync(files[p],'latin1')!==out[p])throw Error('Write verification failed');}
 }catch(error){for(const p of attempted)fs.writeFileSync(files[p],source[p],'latin1');throw error;}
 console.log('Route physics adapter installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
