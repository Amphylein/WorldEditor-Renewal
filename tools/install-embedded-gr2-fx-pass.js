// GPL-3.0 - enable embedded Granny material FX in the editor's map render pass.
'use strict';
const fs=require('node:fs'),path=require('node:path');
function patchSceneMap(source){
 const start=source.search(/\bvoid\s+CSceneMap::OnRender\s*\(\s*BOOL\s+bClear\s*\)/);
 const end=source.search(/\bvoid\s+CSceneMap::OnRenderUI\s*\(/);
 if(start<0||end<=start)throw Error('Missing/ambiguous CSceneMap::OnRender boundaries');
 const block=source.slice(start,end);
 const calls=[...block.matchAll(/^[ \t]*m_pMapAccessor->RenderBlendArea\s*\(\s*\)\s*;/gm)];
 if(calls.length===1)return source;
 if(calls.length>1)throw Error('Multiple existing transparent world passes; inspect before patching');
 if(!/m_pMapAccessor->RenderArea\s*\(/.test(block))throw Error('No expected opaque world pass');
 const anchors=[...block.matchAll(/^([ \t]*)m_pMapAccessor->RenderEffect\s*\(\s*\)\s*;[ \t]*(?=\r?$)/gm)];
 if(anchors.length!==1)throw Error('Missing/ambiguous RenderEffect anchor; no file changed');
 const match=anchors[0],indent=match[1],nl=source.includes('\r\n')?'\r\n':'\n';
 const addition=[
  indent+'// AMPHY_EMBEDDED_GR2_FX_PASS: opaque depth is ready; draw alpha/additive world meshes.',
  indent+'if (m_bObjectRenderingOn)',
  indent+'{',
  indent+'\tSetDiffuseOperation();',
  indent+'\tm_pMapAccessor->RenderBlendArea();',
  indent+'}',
  ''
 ].join(nl);
 const pos=start+match.index;
 return source.slice(0,pos)+addition+source.slice(pos);
}
function install(root){
 root=fs.realpathSync(root);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const client=path.join(root,'metin2_client','Srcs','Client');
 const file=path.join(client,'WorldEditor','Scene','SceneMap.cpp');
 const header=fs.readFileSync(path.join(client,'GameLib','MapOutdoor.h'),'latin1');
 const world=fs.readFileSync(path.join(client,'GameLib','MapOutdoorRender.cpp'),'latin1');
 const material=fs.readFileSync(path.join(client,'EterGrnLib','Material.cpp'),'latin1');
 if(!/RenderBlendArea\s*\(\s*\)\s*const/.test(header)||!/CMapOutdoor::RenderBlendArea\s*\(/.test(world)||!material.includes('ApplyEmbeddedFx'))throw Error('Missing shared Granny FX update. Build source is not ready.');
 // Some local render overlays may already call the transparent pass inside RenderArea.
 const worldArea=world.indexOf('void CMapOutdoor::RenderArea('),worldBlend=world.indexOf('void CMapOutdoor::RenderBlendArea(');
 if(worldArea>=0&&worldBlend>worldArea&&/^[ \t]*RenderBlendArea\s*\(\s*\)\s*;/m.test(world.slice(worldArea,worldBlend)))throw Error('Local RenderArea already invokes RenderBlendArea; inspect to avoid drawing twice.');
 const bytes=fs.readFileSync(file),old=bytes.toString('latin1'),next=patchSceneMap(old);
 if(next===old){console.log('[OK] World transparent pass already present');return;}
 const backup=fs.mkdtempSync(path.join(path.dirname(root),'WE-EmbeddedFxBackup-'));
 fs.writeFileSync(path.join(backup,'SceneMap.cpp'),bytes,{flag:'wx'});
 fs.writeFileSync(file,Buffer.from(next,'latin1'));
 console.log('[OK] Added RenderBlendArea after opaque world rendering; backup: '+backup);
}
if(require.main===module){
 if(!process.argv[2])throw Error('Usage: node tools/install-embedded-gr2-fx-pass.js <AC_work-editor-test>');
 install(process.argv[2]);
}
module.exports={patchSceneMap};
