// GPL-3.0. Reconstruct the local x64 port on a fresh disposable staged editor.
// Do not use on an existing successful SpeedTree41/ModernUI overlay.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const ac=fs.realpathSync(process.argv[2]||'.');
if(path.basename(ac).toLowerCase()!=='ac_work-editor-test')throw Error('Use only AC_work-editor-test');
const client=path.join(ac,'metin2_client','Srcs','Client'),editor='WorldEditor/';
const root=path.resolve(__dirname,'..'),backup=path.join(ac,'amphy-x64-port-backup');
if(fs.existsSync(backup)||fs.existsSync(path.join(ac,'amphy-speedtree41-overlay'))||fs.existsSync(path.join(ac,'amphy-modern-ui-backup')))throw Error('Existing port/SDK/UI overlay; do not overwrite local work');
const changes=new Map();
const read=p=>fs.readFileSync(path.join(client,p)).toString('latin1');
const one=(s,a,b,n=1)=>{if(s.split(a).length!==n+1)throw Error('Unexpected anchor: '+a.slice(0,100));return s.split(a).join(b);};
function edit(p,fn){changes.set(p,Buffer.from(fn(read(p)),'latin1'));}
function fragment(name){return fs.readFileSync(path.join(root,'port',name),'latin1');}
edit(editor+'Util.cpp',s=>one(s,'pTriGroupNode->idxPos, pTriGroupNode->triCount);','pTriGroupNode->idxPos, pTriGroupNode->triCount, vtxMeshBasePos);'));
const trees=['DataCtrl/MapAccessorArea.cpp','DataCtrl/MapAccessorOutdoor.cpp','DataCtrl/MapManagerAccessor.cpp','DataCtrl/MiniMapRenderHelper.cpp','DataCtrl/ShadowRenderHelper.cpp','Scene/SceneMap.cpp'];
for(const p of trees)edit(editor+p,s=>{
 s=s.replaceAll('CSpeedTreeForestDirectX9::Instance()','CSpeedTreeForest::Instance()').replace(/\.SetRenderingDevice\s*\(ms_lpd3dDevice\)/g,'.SetRenderingDevice()');
 if(p.endsWith('MapAccessorOutdoor.cpp'))s=one(s,'m_iPatchTerrainVertexCount, 0, m_wNumIndices - 2);','m_iPatchTerrainVertexCount, 0, m_wNumIndices - 2, 0);',2);
 if(p.endsWith('MapManagerAccessor.cpp')) {
   s=one(s,'#include <il/ilu.h>','#include "ImageCompat.h"');
   s=s.replace(/iluScale\s*\(([^,]+),\s*([^,]+),\s*1\);/g,'if (!AmphyEditor::ScaleImage($1, $2, IL_RGB)) { ilDeleteImages(1, &dstImage); return; }');
   s=s.replace(/iluFlipImage\s*\(\);/g,'AmphyEditor::FlipImage();');
   s=s.replace(/ilGenImages\s*\(2,\s*&srcImage\)/g,'ilGenImages (1, &srcImage)').replace(/ilDeleteImages\s*\(2,\s*&srcImage\)/g,'ilDeleteImages (1, &srcImage)');
   s=s.replace(/iImageHeight, iImageDepth, iImageFormat, iImageType, pData/g,'iImageHeight, 1, iImageFormat, iImageType, pData');
   // The atlas code is legacy; prevent invalid source reads/overflows, retain its orientation convention.
   s=s.replace(/ilLoadImage \(szFileName\);\r?\n\s*AmphyEditor::FlipImage\(\);/g,'if (!ilLoadImage(szFileName) || !ilConvertImage(IL_RGB, IL_UNSIGNED_BYTE) || !AmphyEditor::FlipImage()) { ilDeleteImages(1, &srcImage); ilBindImage(dstImage); continue; }');
   s=s.replace(/DeleteFile \(szFileName\);\r?\n\r?\n\tilInit\(\);/g,'ilInit();');
 }
 return s;
});
edit(editor+'DockingBar/SizeCBar.cpp',s=>one(s,'GetClassLong (m_hWnd, GCL_HBRBACKGROUND)','GetClassLongPtr (m_hWnd, GCLP_HBRBACKGROUND)'));
for(const n of ['EffectParticleTimeEventGraph','EffectTimeBarGraph','MapObjectProperty'])for(const ext of ['cpp','h'])edit(editor+'Dialog/'+n+'.'+ext,s=>one(s,'OnTimer (UINT nIDEvent)','OnTimer (UINT_PTR nIDEvent)'));
for(const n of ['GTColorSelectorWnd','GTColorSliderWnd','GTColorWellWnd'])for(const ext of ['cpp','h'])edit(editor+'UI/'+n+'.'+ext,s=>{
 const re=/\bLONG\s+((?:\w+::)?OnSelectBulletOK\s*\()\s*UINT\s+(\w+),\s*LONG\s+(\w+)\)/;
 if(!re.test(s))throw Error('Missing x64 message signature '+n+'.'+ext);
 return s.replace(re,'LRESULT $1WPARAM $2, LPARAM $3)');
});
edit(editor+'WorldEditor.cpp',s=>one(s,'#pragma comment( lib, "ILU.lib" )','// x64 DevIL image helpers replace ILU.'));
edit(editor+'DataCtrl/MapAccessorTerrain.cpp',s=>{
 s=one(s,'#include <il/ilu.h>','#include "ImageCompat.h"');
 const a=s.indexOf('bool CTerrainAccessor::SaveShadowFromD3DTexture9'),b=s.indexOf('bool CTerrainAccessor::ReloadShadowTexture',a);
 if(a<0||b<=a)throw Error('Shadow/minimap anchors');
 return s.slice(0,a)+fragment('ShadowExport.inc')+s.slice(b);
});
edit(editor+'DockingBar/mapterraintexturepreview.cpp',s=>{
 s=one(s,'#include <il/ilu.h>','#include "../DataCtrl/ImageCompat.h"');
 const a=s.indexOf('void CMapTerrainTexturePreview::UpdatePreview');if(a<0)throw Error('Preview anchor');
 return s.slice(0,a)+fragment('TexturePreview.inc');
});
changes.set(editor+'DataCtrl/ImageCompat.h',fs.readFileSync(path.join(root,'port','ImageCompat.h')));
// These are local editor-only ABI adaptations. Never push these private
// checkout changes to the normal client project or production.
edit('UserInterface/Locale_inc.h',s=>one(s,'#define ENABLE_AREA_OPTIMIZATION','// #define ENABLE_AREA_OPTIMIZATION // local editor requires full loaded areas'));
edit('GameLib/gamelib.vcxproj',s=>{
 const m=[...s.matchAll(/<ItemDefinitionGroup Condition="[^"]*'Debug\|x64'[^"]*">[\s\S]*?<\/ItemDefinitionGroup>/g)];
 if(m.length!==1)throw Error('GameLib Debug x64 settings missing');
 const b=m[0][0];return one(s,b,b.replace('<PreprocessorDefinitions>','<PreprocessorDefinitions>WORLD_EDITOR;'));
});
edit('GameLib/MapOutdoorRender.cpp',s=>one(s,'STATEMANAGER.DrawIndexedPrimitive(D3DPT_TRIANGLESTRIP, 0, m_iPatchTerrainVertexCount, 0, m_wNumIndices[0] - 2, 0);','#ifdef WORLD_EDITOR\n    STATEMANAGER.DrawIndexedPrimitive(D3DPT_TRIANGLESTRIP, 0, m_iPatchTerrainVertexCount, 0, m_wNumIndices - 2, 0);\n#else\n    STATEMANAGER.DrawIndexedPrimitive(D3DPT_TRIANGLESTRIP, 0, m_iPatchTerrainVertexCount, 0, m_wNumIndices[0] - 2, 0);\n#endif'));
fs.mkdirSync(backup);
for(const [p,b] of changes){const target=path.join(client,p);if(fs.existsSync(target)){const dst=path.join(backup,p);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(target,dst);}}
for(const [p,b] of changes){const target=path.join(client,p);fs.writeFileSync(target,b);}
console.log('Local baseline recovery staged; native compile and map/save/atlas acceptance required. Backups: '+backup);
