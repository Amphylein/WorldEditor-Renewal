// GPL-3.0. Read-only integration audit of the existing local staged editor.
// Marker checks detect missing overlays, not correctness of the native build.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const client='metin2_client/Srcs/Client/',we=client+'WorldEditor/',ui=we+'ModernUI/ModernUI.cpp';
const checks=[
 ['W9 ImGui workspace',ui,['layout();','drawWorkspaceAssetGrid','workspaceSettings','saveWorkspacePreferences','refreshSceneObjectSnapshot'],true],
 ['W9 numeric transforms',we+'ModernUI/ObjectTransforms.h',['ApplyScale','PhysicsInstanceEditV2'],true],
 ['W9 transform gizmo',we+'ModernUI/TransformGizmo.h',['scaleMode'],true],
 ['W9 asset preview',we+'ModernUI/AssetPreview.h',['CopyPreviewGeometry'],true],
 ['Static object scale UI',ui,['Apply uniform scale','Scale factor'],true],
 ['Static object scale records',client+'GameLib/Area.h',['GetMapObjectScale','SetMapObjectScale'],true],
 ['Static object scale renderer',client+'EterLib/GrpObjectInstance.cpp',['m_fMapObjectScale','SetMapObjectScale'],true],
 ['Shared scaled collision','M2PhysicsLib/include/M2Physics/AmphyCol.h',['ScaledVersionMinor','uniformScale'],true],
 ['Shared scale helper','M2PhysicsLib/include/M2Physics/InstanceScaling.h',['InstanceScaling'],true],
 ['Scale regression sources','M2PhysicsLib/tests/ObjectScaleLiveTests.cpp',[],true],
 ['Scale record regression','tools/tests/object-scale-record-test.cpp',[],true],
 ['Scale ABI',we+'DataCtrl/EditorPhysicsAbi.h',['PhysicsInstanceEditV2','BridgeLiveEditV2Fn'],true],
 ['Combined editor bridge',we+'DataCtrl/EditorPhysicsBridge.h',['AmphyEditorBridgeLiveEditV2','AmphyEditorBridgeRouteAdd','AmphyEditorBridgeRouteTiming','AmphyEditorBridgeRouteClear','AmphyEditorBridgePlatformAdd'],true],
 ['Shared kinematic world','M2PhysicsLib/include/M2Physics/PhysicsWorld.h',['AddKinematicHull'],true],
 ['Native embedded GR2 clips',client+'EterGrnLib/ThingInstance.h',['GetNativeM2ClipCount','SetNativeM2ClipPhase'],true],
 ['Shared M9 guarded route','M2PhysicsLib/src/Transport.cpp',['TransportManager::DeckBody','TransportManager::TickGuarded','TransportManager::PhaseTiming'],true],
 ['Route rendering and playtest',we+'Scene/SceneMap.cpp',['W14 route registration','RenderRouteVisual','RouteTiming(','RouteYaw(d,segment','StartNativePlatforms','AMPHY_EDITOR_PHYSICS_DLL'],true],
 ['Explicit map compiler selection',we+'DataCtrl/MapCompilerLauncher.h',['auto script=EnvPath(L"AMPHY_EDITOR_MAP_SCRIPT");','const auto compiler=EnvPath(L"AMPHY_EDITOR_MAP_COMPILER");','prepare-playtest.js'],true],
 ['Explicit physics DLL selection',we+'Scene/SceneMap.cpp',['auto dll=AmphyEditor::EnvPath(L"AMPHY_EDITOR_PHYSICS_DLL");'],true],
 ['Transport GR2 UI and save',ui,['Transport Routes - Draft','Scan embedded GR2 animations','Save transport','Yaw correction'],true],
 ['Transport draft schema',we+'DataCtrl/TransportRouteDraft.h',['modelResource','visualOffsetCm','SelectClip'],true],
 ['Transport GR2 visual',we+'DataCtrl/TransportRouteVisual.h',['SetNativeM2ClipPhase','SetRotation(lastHeading+d.visualYaw)'],true],
 ['Transport overwrite',we+'DataCtrl/TransportRoutePolish.h',['SaveDraft','Commit(exists)'],true],
 ['Transport heading',we+'DataCtrl/TransportRouteHeading.h',['RouteYaw','PreviewYaw'],true],
 // These independent W9 panels are not prerequisites for physics; report
 // their absence explicitly so a stripped editor cannot pass as complete.
 ['Map display',ui,['mapDisplayControls'],false],
 ['Map open/save dialogs',ui,['mapFileDialog'],false],
 ['Terrain tools',ui,['Terrain tools'],false],
 ['Texture palette',ui,['texturePalette'],false],
 ['Texture set editing',ui,['terrainTextureTools'],false],
 ['Environment live preview',ui,['environmentEditor'],false],
 ['Environment loading',ui,['environmentLoadPanel'],false],
 ['Environment sky textures',ui,['environmentTextureEditor'],false],
 ['Environment gradient',ui,['Sky gradient bands'],false],
 ['Environment export',ui,['environmentExportPanel'],false],
 ['Property creation',ui,['propertyCreationPanel'],false],
 ['Property editing',ui,['propertyInspector'],false],
 ['Property folders',ui,['propertyFolderPanel'],false],
 ['Spawn editor',ui,['spawnEditor'],false],
 ['Spawn catalogue',ui,['regenCataloguePanel'],false],
 ['Editor console',ui,['drawWorkspaceConsole'],false]
];
function audit(read){
 const cache=new Map();
 return checks.map(([feature,file,markers,required])=>{
  if(!cache.has(file)){
   try{cache.set(file,read(file));}catch(e){cache.set(file,null);}
  }
  const source=cache.get(file);
  const missing=typeof source==='string'?markers.filter(m=>!source.includes(m)):['<missing or unreadable file>'];
  return {feature,file,required,missing,ok:missing.length===0};
 });
}
function main(){
 const [arg,...flags]=process.argv.slice(2);
 if(!arg||flags.some(f=>f!=='--allow-missing-ui'))throw Error('Usage: node tools/check-main-stage.js AC_work-editor-test [--allow-missing-ui]');
 const root=fs.realpathSync(arg);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const results=audit(rel=>{
   const full=path.join(root,...rel.split('/'));
   const real=fs.realpathSync(full),inside=path.relative(root,real);
   if(inside.startsWith('..')||path.isAbsolute(inside)||!fs.statSync(real).isFile())throw Error('Unsafe or missing staged file');
   return fs.readFileSync(real,'latin1');
 });
 for(const r of results)console.log((r.ok?'[OK] ':r.required?'[BLOCK] ':'[MISSING UI] ')+r.feature+
   (r.ok?'':'\n  '+r.file+'\n  '+r.missing.join(' | ')));
 const required=results.filter(r=>!r.ok&&r.required),optional=results.filter(r=>!r.ok&&!r.required);
 console.log('Stage audit: '+results.filter(r=>r.ok).length+'/'+results.length+' feature markers; '+required.length+' core gaps, '+optional.length+' UI gaps.');
 console.log('No source files were changed. Marker audit is not runtime acceptance.');
 if(required.length||optional.length&&!flags.includes('--allow-missing-ui'))process.exitCode=2;
}
if(require.main===module)try{main();}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={checks,audit};
