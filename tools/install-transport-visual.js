// GPL-3.0. Incremental W14B upgrade, on top of the already installed W14A.
// Never modifies the active AC_work repository or restages unrelated overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const rootRepo=path.join(__dirname,'..');
const prefix='metin2_client/Srcs/Client/WorldEditor/';
const files={
 transportH:'M2PhysicsLib/include/M2Physics/Transport.h',
 transportCpp:'M2PhysicsLib/src/Transport.cpp',
 bridge:prefix+'DataCtrl/EditorPhysicsBridge.h',
 sceneH:prefix+'Scene/SceneMap.h',
 sceneCpp:prefix+'Scene/SceneMap.cpp',
 ui:prefix+'ModernUI/ModernUI.cpp',
 draft:prefix+'DataCtrl/TransportRouteDraft.h',
 visual:prefix+'DataCtrl/TransportRouteVisual.h'
};
const header=fs.readFileSync(path.join(rootRepo,'ClientSource','WorldEditor','DataCtrl','EditorPhysicsBridge.h'),'utf8').replace(/\r\n/g,'\n');
const first=header.indexOf('    // W14B route timing ABI'),last=header.indexOf('    // End W14B route timing ABI',first);
if(first<0||last<=first)throw Error('Missing timing ABI wrapper');
const timing=header.slice(first,last)+'    // End W14B route timing ABI\n';
const normalize=s=>s.replace(/\r\n/g,'\n');
function replace(s,old,next,label){
 if(typeof s!=='string')throw Error('Missing '+label);
 return patchText(s,{path:label,old,new:next});
}
function insert(s,pos,value){
 const eol=s.includes('\r\n')?'\r\n':'\n';
 return s.slice(0,pos)+value.replace(/\r?\n/g,eol)+s.slice(pos);
}
function unique(s,re,label){
 const matches=[...s.matchAll(re)];
 if(matches.length!==1)throw Error(label+': expected one anchor, found '+matches.length);
 return matches[0];
}
function before(s,re,value,marker,label){
 if(s.includes(marker))return s;
 const m=unique(s,re,label);
 return insert(s,m.index,value);
}
function after(s,re,value,marker,label){
 if(s.includes(marker))return s;
 const m=unique(s,re,label);
 return insert(s,m.index+m[0].length,value);
}
const tickOld=String.raw`
bool TransportManager::Tick(float deltaSeconds, std::uint32_t serverTick,
                            std::string *error) {
`.trim();
const tickNew=String.raw`
bool TransportManager::Tick(float deltaSeconds, std::uint32_t serverTick,
                            std::string *error) {
  return TickGuarded(deltaSeconds,serverTick,{},error);
}
bool TransportManager::TickGuarded(float deltaSeconds,std::uint32_t serverTick,
                                   const MovementGuard& guard,std::string *error) {
`.trim();
const save=String.raw`
    // Preserve the clock and segment transition if the editor vetoes motion.
    const auto savedSnapshot=runtime.snapshot;
    const auto savedSeconds=runtime.phaseSeconds;
    const auto savedStart=runtime.segmentStart;
    const auto savedRotation=runtime.segmentStartRotation;
    const auto hold=[&](){
      if(m_world.MoveKinematic(runtime.body,runtime.snapshot.positionCm,
                               runtime.snapshot.rotation,deltaSeconds))return true;
      if(error)*error="failed to hold kinematic transport";
      return false;
    };
    runtime.snapshot.serverTick = serverTick;
`.trimEnd().replace(/^\n/,'');
const guard=String.raw`
    if(guard&&!guard(id,candidatePosition,candidateRotation)){
      runtime.snapshot=savedSnapshot;runtime.snapshot.serverTick=serverTick;
      runtime.phaseSeconds=savedSeconds;runtime.segmentStart=savedStart;
      runtime.segmentStartRotation=savedRotation;
      if(!hold())return false;
      continue;
    }
`.replace(/^\n/,'');
function patchManager(h,c){
 h=replace(h,'#include <cstdint>','#include <cstdint>\n#include <functional>','Transport.h includes');
 h=replace(h,'  bool Board(PassengerId passenger, TransportId transport,',String.raw`  // W14B optional editor guard; ordinary server Tick keeps its API.
  using MovementGuard=std::function<bool(TransportId,const Vec3&,const Quaternion&)>;
  bool TickGuarded(float deltaSeconds,std::uint32_t serverTick,
                   const MovementGuard& guard,std::string *error=nullptr);
  [[nodiscard]] bool PhaseTiming(TransportId id,float& elapsed,float& duration) const noexcept;
  bool Board(PassengerId passenger, TransportId transport,`,'Transport.h guard API');
 if(!h.includes('DeckBody('))throw Error('Install W14A physics adapter first (DeckBody missing).');
 c=replace(c,tickOld,tickNew,'Transport.cpp Tick');
 c=replace(c,'    runtime.snapshot.serverTick = serverTick;',save,'Transport.cpp state snapshot');
 c=replace(c,'    if (route.size() == 1)\n      continue;','    if (route.size() == 1) {\n      if(!hold())return false;\n      continue;\n    }','Transport.cpp single stop');
 c=replace(c,'        runtime.phaseSeconds = 0;\n        continue;','        runtime.phaseSeconds = 0;\n        if(!hold())return false;\n        continue;','Transport.cpp terminal hold');
 c=replace(c,'      if (runtime.phaseSeconds < current.dwellSeconds)\n        continue;','      if (runtime.phaseSeconds < current.dwellSeconds) {\n        if(!hold())return false;\n        continue;\n      }','Transport.cpp dwell hold');
 c=replace(c,'    if (!m_world.MoveKinematic(runtime.body, candidatePosition,',guard+'    if (!m_world.MoveKinematic(runtime.body, candidatePosition,','Transport.cpp movement veto');
 c=replace(c,'bool TransportManager::CombatAllowed(TransportId) const noexcept { return false; }',String.raw`bool TransportManager::PhaseTiming(TransportId id,float& elapsed,float& duration) const noexcept {
  const auto found=m_transports.find(id);
  if(found==m_transports.end())return false;
  const auto& r=found->second;const auto& route=r.definition.route;
  if(route.empty()||r.snapshot.routeSegment>=route.size())return false;
  elapsed=r.phaseSeconds;
  duration=r.snapshot.phase==TransportPhase::Moving?
      route[(r.snapshot.routeSegment+1)%route.size()].travelSeconds:
      route[r.snapshot.routeSegment].dwellSeconds;
  return true;
}
bool TransportManager::CombatAllowed(TransportId) const noexcept { return false; }`,'Transport.cpp phase timing');
 return [h,c];
}
const renderCode=String.raw`
// W14B route model rendering: the model is never a static map instance.
void CSceneMap::RenderRouteVisual()
{
    using namespace AmphyEditor::TransportDraft;
    const auto& d=Current();
    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()||
       d.map!=m_pMapManagerAccessor->GetMapOutdoorRef().GetName()||
       !d.showModel||(d.modelResource.empty()&&!d.propertyCrc)){
        ClearRouteVisual();return;
    }
    std::string error;
    if(!Validate(d,error)){ClearRouteVisual();m_routeVisualStatus=error;return;}
    Point center=Sample(d,d.preview);
    auto phase=PreviewPhase(d,d.preview);
    if(m_playActive){
        if(!d.physical||!m_physicsBridge.RoutePosition(center.data())){
            ClearRouteVisual();return;
        }
        std::uint32_t moving=0,arrived=0,blocked=0,segment=0;float elapsed=0,duration=0;
        if(!m_physicsBridge.RouteTiming(moving,arrived,blocked,segment,elapsed,duration)){
            ClearRouteVisual();m_routeVisualStatus="Update the W14B physics DLL for animation timing.";return;
        }
        if(segment>=d.stops.size()){ClearRouteVisual();return;}
        const auto next=(static_cast<size_t>(segment)+1)%d.stops.size();
        phase={moving!=0,arrived!=0,elapsed,duration,
               segment==0||d.stops[segment].dwell>0,d.stops[next].dwell>0||(!d.loop&&next+1==d.stops.size())};
    }
    try{
        if(!m_routeVisual)m_routeVisual=new RouteVisual;
        SetDiffuseOperation();
        m_routeVisual->Render(d,center,phase,d.animationPreview,!m_playActive,m_routeVisualStatus);
    }catch(const std::exception& e){ClearRouteVisual();m_routeVisualStatus=e.what();}
    catch(...){ClearRouteVisual();m_routeVisualStatus="GR2 visual creation failed.";}
}
void CSceneMap::ClearRouteVisual() noexcept
{
    delete m_routeVisual;m_routeVisual=nullptr;
}
`;
const visualUi=String.raw`
                // W14B embedded animation selection
                ImGui::Checkbox("Show GR2 model",&draft.showModel);
                char resourcePath[512]{};
                if(draft.modelResource.size()<sizeof(resourcePath))
                    std::memcpy(resourcePath,draft.modelResource.data(),draft.modelResource.size());
                if(ImGui::InputText("GR2 resource path (optional)",resourcePath,sizeof(resourcePath))){
                    draft.modelResource=resourcePath;
                    std::replace(draft.modelResource.begin(),draft.modelResource.end(),'\\','/');
                }
                ImGui::TextWrapped("Use the GR2 resource path or building property CRC. Do not place a static copy on the flight route. Deck remains a configurable collision box.");
                ImGui::DragFloat3("Visual pivot offset (cm)",draft.visualOffsetCm.data(),5.f);
                ImGui::DragFloat("Visual yaw",&draft.visualYaw,1.f,-360.f,360.f,"%.1f",ImGuiSliderFlags_AlwaysClamp);
                ImGui::DragFloat("Visual scale",&draft.visualScale,.01f,.01f,100.f,"%.2f",ImGuiSliderFlags_AlwaysClamp);
                static std::vector<ClipInfo> routeClips;
                static std::string clipError,clipResource,clipMap;
                static unsigned clipCrc=0;
                if(clipMap!=draft.map||clipResource!=draft.modelResource||clipCrc!=draft.propertyCrc){
                    routeClips.clear();clipError.clear();clipMap=draft.map;clipResource=draft.modelResource;clipCrc=draft.propertyCrc;
                }
                if(ImGui::Button("Scan embedded GR2 animations")){
                    try{routeClips=ReadClips(draft,clipError);}
                    catch(...){routeClips.clear();clipError="Cannot read embedded GR2 clips.";}
                }
                if(!clipError.empty())ImGui::TextWrapped("%s",clipError.c_str());
                ImGui::Text("Embedded animations: %u",static_cast<unsigned>(routeClips.size()));
                auto chooseClip=[&](const char* title,int& slot,const char* none){
                    const bool found=slot>=0&&static_cast<size_t>(slot)<routeClips.size();
                    const auto selected=found?(std::to_string(slot)+" - "+routeClips[slot].name):
                        (slot<0?std::string(none):("Clip "+std::to_string(slot)+" (scan model)"));
                    if(ImGui::BeginCombo(title,selected.c_str())){
                        if(ImGui::Selectable(none,slot<0))slot=-1;
                        for(size_t i=0;i<routeClips.size();++i){
                            ImGui::PushID(static_cast<int>(i));
                            const auto& clip=routeClips[i];
                            const std::string label=std::to_string(i)+" - "+clip.name+" ("+std::to_string(clip.duration)+" s)";
                            if(ImGui::Selectable(label.c_str(),slot==static_cast<int>(i)))slot=static_cast<int>(i);
                            ImGui::PopID();
                        }
                        ImGui::EndCombo();
                    }
                };
                const int oldPreview=draft.previewClip;
                chooseClip("Preview clip",draft.previewClip,"Automatic route phases");
                if(oldPreview!=draft.previewClip)draft.animationPreview=0;
                if(ImGui::Button("Restart animation preview"))draft.animationPreview=0;
                chooseClip("Idle / docked",draft.clips[IdleClip],"None");
                chooseClip("Takeoff / departure",draft.clips[TakeoffClip],"None");
                chooseClip("Flight / cruise",draft.clips[FlightClip],"None");
                chooseClip("Landing / approach",draft.clips[LandingClip],"None");
                chooseClip("Stop / arrival",draft.clips[StopClip],"None");
                if(!scene->RouteVisualStatus().empty())ImGui::TextWrapped("%s",scene->RouteVisualStatus().c_str());
                // End W14B embedded animation selection
`;
function patchFiles(source){
 const out={...source};
 [out[files.transportH],out[files.transportCpp]]=patchManager(out[files.transportH],out[files.transportCpp]);
 out[files.bridge]=after(out[files.bridge],/\bclass\s+PhysicsBridge\s+final\s*\{\s*public\s*:[ \t]*\r?\n/g,timing,'// W14B route timing ABI','PhysicsBridge public section');
 let h=out[files.sceneH];
 h=before(h,/^[ \t]*class\s+CSceneMap\b[^\r\n]*\r?\n/gm,'namespace AmphyEditor { namespace TransportDraft { class RouteVisual; } }\n','namespace AmphyEditor { namespace TransportDraft { class RouteVisual; } }','CSceneMap declaration');
 h=before(h,/^[ \t]*const std::string& PlaytestVisualStatus\(\) const[^\r\n]*\r?\n/gm,'        const std::string& RouteVisualStatus() const { return m_routeVisualStatus; }\n','RouteVisualStatus()','SceneMap status accessor');
 h=before(h,/^[ \t]*CGraphicThingInstance\*\s*m_playVisual\s*=\s*nullptr\s*;/gm, '        AmphyEditor::TransportDraft::RouteVisual* m_routeVisual=nullptr;\n        std::string m_routeVisualStatus;\n        void RenderRouteVisual();\n        void ClearRouteVisual() noexcept;\n','m_routeVisual=nullptr','SceneMap visual members');
 out[files.sceneH]=h;
 let c=out[files.sceneCpp];
 if(!c.includes('// W14 route registration')||!c.includes('W14 transport route overlay'))
    throw Error('W14A source markers missing; install W14A first.');
 c=replace(c,'#include "../DataCtrl/TransportRouteDraft.h"','#include "../DataCtrl/TransportRouteDraft.h"\n#include "../DataCtrl/TransportRouteVisual.h"','SceneMap visual include');
 c=before(c,/^void\s+CSceneMap::RenderPlaytest\s*\(\s*\)\s*\{/gm,renderCode,'// W14B route model rendering','RenderPlaytest definition');
 c=after(c,/^void\s+CSceneMap::ClearPlaytestVisual\s*\(\s*\)\s*\{/gm,'\n    ClearRouteVisual(); // W14B lifecycle','ClearRouteVisual(); // W14B lifecycle','ClearPlaytestVisual definition');
 c=before(c,/^[ \t]*CEffectInstance::ResetRenderingEffectCount\(\)\s*;/gm,'    RenderRouteVisual(); // W14B route draw\n','RenderRouteVisual(); // W14B route draw','Map render tail');
 // Clear when the map is unloaded even if it is never rendered again.
 c=after(c,/^void\s+CSceneMap::OnUpdate\s*\(\s*\)\s*\{/gm,
  '\n    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady())ClearRouteVisual(); // W14B map unload',
  '// W14B map unload','SceneMap OnUpdate');
 // Report validation and elevator conflicts separately without changing existing registration behavior.
 c=replace(c, '        if(!Validate(routeDraft,error)||!m_nativePlatforms.empty()||routeDraft.speed>1200.f){\n            StopNativePlatforms();\n            LogBox("[ERROR] Route test requires valid draft, no native elevator, speed <=1200 cm/s.");\n            return;\n        }',
 String.raw`        if(!Validate(routeDraft,error)){
            StopNativePlatforms();LogBoxf("[ERROR] Route draft: %s",error.c_str());return;
        }
        if(!m_nativePlatforms.empty()){
            StopNativePlatforms();LogBox("[ERROR] Remove native elevators from loaded sectors for this test.");return;
        }
        if(routeDraft.speed>1200.f){
            StopNativePlatforms();LogBox("[ERROR] Physical test deck speed limit is 1200 cm/s.");return;
        }`,'SceneMap route validation');
 out[files.sceneCpp]=c;
 let ui=out[files.ui];
 ui=replace(ui,'#include "../DataCtrl/TransportRouteDraft.h"','#include "../DataCtrl/TransportRouteDraft.h"\n#include "../DataCtrl/TransportRouteVisual.h"','ModernUI route include');
 ui=replace(ui,'ImGui::TextWrapped("Draft route and optional M9 test deck. No GR2 model binding yet.");','ImGui::TextWrapped("GR2 model + embedded animations. Physical prototype uses a test deck.");','ModernUI transport label');
 ui=after(ui,/^[ \t]*ImGui::InputScalar\("Model property CRC"[^\r\n]*\r?\n/gm,visualUi,'// W14B embedded animation selection','Transport model field');
 ui=before(ui,/^[ \t]*if\(draft\.playing&&!\(playing&&draft\.physical\)&&Validate\(draft,error\)\)\{/gm,
 '        if(!playing&&draft.previewClip>=0){const double dt=ImGui::GetIO().DeltaTime;if(std::isfinite(dt)&&dt>0&&dt<=.25)draft.animationPreview=std::fmod(draft.animationPreview+dt,86400.0);}\n',
 'draft.animationPreview+dt','Transport preview update');
 out[files.ui]=ui;
 return out;
}
const oldDraftSha='3c416113392ab2ca7af847161c5efa85f2a7a1a3';
function gitBlobSha(bytes){return crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-transport-visual.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const inputs={},absolute={},original={};
 for(const [name,p] of Object.entries(files)){
    const target=path.join(root,p);
    const dir=fs.realpathSync(path.dirname(target)),rel=path.relative(root,dir);
    if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Path escapes checkout: '+p);
    absolute[p]=path.join(dir,path.basename(target));
    if(fs.existsSync(absolute[p])){
       if(fs.lstatSync(absolute[p]).isSymbolicLink())throw Error('Linked file refused: '+p);
       original[p]=fs.readFileSync(absolute[p]);inputs[p]=original[p].toString('latin1');
    }else if(name!=='visual')throw Error('Missing W14A source: '+p);
 }
 const draft=fs.readFileSync(path.join(rootRepo,'ui','TransportRouteDraft.h'));
 const visual=fs.readFileSync(path.join(rootRepo,'ui','TransportRouteVisual.h'));
 if(!original[files.draft].equals(draft)&&gitBlobSha(Buffer.from(normalize(original[files.draft].toString('utf8')),'utf8'))!==oldDraftSha)
    throw Error('Unexpected installed TransportRouteDraft.h; do not overwrite local edits.');
 if(original[files.visual]&&!original[files.visual].equals(visual))
    throw Error('Unexpected existing visual header; review local edits.');
 const output=patchFiles(inputs);output[files.draft]=draft.toString('latin1');output[files.visual]=visual.toString('latin1');
 const changed=Object.keys(output).filter(p=>!original[p]||output[p]!==inputs[p]);
 if(process.argv.includes('--check')){console.log('W14B transport visual preflight OK: '+changed.length+' files');return;}
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-transport-visual-backup-'));
 for(const p of changed)if(original[p]){
    const dest=path.join(backup,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,original[p]);
    if(!fs.readFileSync(dest).equals(original[p]))throw Error('Backup verification failed: '+p);
 }
 for(const p of changed){
    if(original[p]?!fs.readFileSync(absolute[p]).equals(original[p]):fs.existsSync(absolute[p]))
       throw Error('Source changed during preflight: '+p);
 }
 const attempted=[];
 try{
    for(const p of changed){
       attempted.push(p);fs.writeFileSync(absolute[p],output[p],{encoding:'latin1',flag:original[p]?'w':'wx'});
       if(fs.readFileSync(absolute[p],'latin1')!==output[p])throw Error('Write verification failed: '+p);
    }
 }catch(e){
    for(const p of attempted)if(original[p])fs.writeFileSync(absolute[p],original[p]);else if(fs.existsSync(absolute[p]))fs.unlinkSync(absolute[p]);
    throw e;
 }
 console.log('W14B transport visual installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={files,patchFiles,patchManager};
