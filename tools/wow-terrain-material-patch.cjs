'use strict';
// Anchor-checked incremental upgrade after the WSB1 shared splat patch.
// No unrelated editor/client source replacement.
function once(s,re,replacement){
 const matches=[...s.matchAll(new RegExp(re.source,re.flags.replace('g','')+'g'))];
 if(matches.length!==1)throw Error('Missing/ambiguous material patch anchor: '+re);
 return s.replace(re,replacement);
}
function upgrade(sources){
 const keys=['AreaTerrain.h','AreaTerrain.cpp','TerrainPatch.h','MapOutdoorRenderHTP.cpp','MapOutdoorRenderSTP.cpp'];
 if(keys.some(k=>typeof sources[k]!=='string'))throw Error('Missing shared terrain input');
 const marker='AMPHY_WOW_MATERIAL_V1',marked=keys.filter(k=>sources[k].includes(marker));
 if(marked.length){if(marked.length===keys.length)return {...sources};throw Error('Partial material patch; inspect local sources');}
 if(!sources['AreaTerrain.h'].includes('AMPHY_WOW_SPLAT_V1')||!sources['AreaTerrain.cpp'].includes('AMPHY_WOW_SPLAT_V1'))throw Error('Install WSB1 WoW splat patch first');
 const nl=Object.fromEntries(keys.map(k=>[k,sources[k].includes('\r\n')?'\r\n':'\n']));
 let [h,c,p,htp,stp]=keys.map(k=>sources[k].replace(/\r\n/g,'\n'));
 h=once(h,/#include "WowTerrainSplat\.h"[^\n]*/,'$&\n#include "WowTerrainMaterialData.h" // AMPHY_WOW_MATERIAL_V1\n#include <memory>\nnamespace wow_material_gpu { struct Resources; }');
 h=once(h,/bool HasImportedSplats\(\) const \{ return !m_ImportedSplats\.empty\(\); \}/,'$&\n\t\tbool HasImportedTerrainMaterial() const { return HasImportedSplats() && m_WowMaterial.valid; }\n\t\tbool DrawImportedTerrainMaterial(unsigned patchIndex,IDirect3DVertexBuffer9* buffer,D3DPRIMITIVETYPE primitive,UINT vertices,UINT primitives,bool fog,DWORD fogColor,float fogNear,float fogFar,const D3DXMATRIX* softwareWvp=nullptr);\n\t\tLPDIRECT3DTEXTURE9 GetImportedMaterialWhiteTexture() const;');
 h=once(h,/void LoadImportedSplats\(const char\* tilePath\);/,'$&\n\t\tvoid LoadImportedMaterial(const std::string& path);');
 h=once(h,/std::vector<wow_splat::Plane> m_ImportedSplats;/,'$&\n\t\twow_material::Sector m_WowMaterial;\n\t\tstd::shared_ptr<wow_material_gpu::Resources> m_WowGpu;');
 c=once(c,/#include "AreaTerrain\.h"/,'$&\n#include "WowTerrainMaterialGpu.h" // AMPHY_WOW_MATERIAL_V1');
 c=once(c,/m_ImportedSplats\.clear\(\);\n\n\tfor \(BYTE byY/,'m_ImportedSplats.clear();\n\tm_WowGpu.reset();m_WowMaterial=wow_material::Sector{};\n\n\tfor (BYTE byY');
 c=once(c,/bool CTerrain::RAW_LoadTileMap\([^)]*\)\s*\{\s*m_ImportedSplats\.clear\(\);/,'$&\n\tm_WowGpu.reset();m_WowMaterial=wow_material::Sector{};');
 c=once(c,/void CTerrain::LoadImportedSplats\(const char\* tilePath\)\s*\{\s*m_ImportedSplats\.clear\(\);/,'$&\n m_WowMaterial=wow_material::Sector{};');
 c=once(c,/Tracef\("WoW splat: loaded %s \(%u layers\)\\n",sidecar\.c_str\(\),static_cast<unsigned>\(m_ImportedSplats\.size\(\)\)\);/,'$&\n LoadImportedMaterial(path.substr(0,slash+1)+"wow-terrain-material-v1.bin");');
 c=once(c,/bool CTerrain::ImportedSplatsUploaded\(\) const/,String.raw`void CTerrain::LoadImportedMaterial(const std::string& path)
{
 // Streaming worker only reads and validates bytes. GPU creation is lazy
 // on the render thread; the existing WSB1 remains an independent fallback.
 auto& pack=CEterPackManager::Instance();
 if(!pack.isExist(path.c_str()))return;
 CMappedFile mapped;LPCVOID bytes=nullptr;
 if(!pack.Get(mapped,path.c_str(),&bytes)||
    !wow_material::decodeSector(static_cast<const std::uint8_t*>(bytes),mapped.Size(),m_wX,m_wY,m_abyTileMap,m_WowMaterial))
 {
  TraceError("WoW material: invalid or stale %s; WSB1 fallback",path.c_str());return;
 }
 Tracef("WoW material: loaded %s (%s)\n",path.c_str(),m_WowMaterial.modern?"height":"legacy");
}
bool CTerrain::DrawImportedTerrainMaterial(unsigned patchIndex,IDirect3DVertexBuffer9* buffer,D3DPRIMITIVETYPE primitive,UINT vertices,UINT primitives,bool fog,DWORD fogColor,float fogNear,float fogFar,const D3DXMATRIX* softwareWvp)
{
 if(!HasImportedSplats()||!m_WowMaterial.valid||!buffer||!ms_lpd3dDevice)return false;
 if(!m_WowGpu)m_WowGpu=std::make_shared<wow_material_gpu::Resources>();
 const bool first=!m_WowGpu->attempted||m_WowGpu->device!=ms_lpd3dDevice;
 if(!wow_material_gpu::prepare(*m_WowGpu,ms_lpd3dDevice,m_WowMaterial)){
  if(first)TraceError("WoW material: shader or texture upload failed at %u,%u; WSB1 fallback",m_wX,m_wY);
  return false;
 }
 if(first)Tracef("WoW material: GPU ready at %u,%u\n",m_wX,m_wY);
 const bool drawn=wow_material_gpu::draw(*m_WowGpu,m_WowMaterial,ms_lpd3dDevice,m_wX,m_wY,patchIndex,buffer,sizeof(HardwareTransformPatch_SSourceVertex),primitive,vertices,primitives,fog,fogColor,fogNear,fogFar,softwareWvp);
 if(!drawn){m_WowGpu->ready=false;TraceError("WoW material: draw failed at %u,%u; WSB1 fallback",m_wX,m_wY);}
 return drawn;
}
LPDIRECT3DTEXTURE9 CTerrain::GetImportedMaterialWhiteTexture() const
{
 return m_WowGpu&&m_WowGpu->ready&&m_WowGpu->program&&m_WowGpu->program->white?m_WowGpu->program->white->texture:nullptr;
}

bool CTerrain::ImportedSplatsUploaded() const`);
 c=once(c,/rkTerrainPatch\.BuildTerrainVertexBuffer\(akSrcTerrainVertex\);/,'$&\n\tif (HasImportedSplats() && m_WowMaterial.valid && CTerrainPatch::SOFTWARE_TRANSFORM_PATCH_ENABLE)\n\t\trkTerrainPatch.BuildImportedMaterialVertexBuffer(akSrcTerrainVertex);');
 p=once(p,/void BuildTerrainVertexBuffer\(HardwareTransformPatch_SSourceVertex\* akSrcVertex\);/,'$&\n\t// AMPHY_WOW_MATERIAL_V1: imported sectors need a programmable VS even in STP mode.\n\tvoid BuildImportedMaterialVertexBuffer(HardwareTransformPatch_SSourceVertex* v) { __BuildHardwareTerrainVertexBuffer(v); }');
 // Both paths retain their existing legacy splat loop and shadow pass.
 htp=once(htp,/int iPrevRenderedSplatNum=m_iRenderedSplatNum;\n\n\tbool isFirst=true;/,String.raw`int iPrevRenderedSplatNum=m_iRenderedSplatNum;
 // AMPHY_WOW_MATERIAL_V1: only a successfully drawn shader skips legacy splats.
 const bool materialFog=STATEMANAGER.GetRenderState(D3DRS_FOGENABLE)!=FALSE;
 const bool materialDrawn=pTerrain->DrawImportedTerrainMaterial(static_cast<unsigned>(sPatchNum),pkVB->GetD3DVertexBuffer(),
  ePrimitiveType,m_iPatchTerrainVertexCount,wPrimitiveCount,materialFog,dwFogColor,
  mc_pEnvironmentData?mc_pEnvironmentData->GetFogNearDistance():5000.f,
  mc_pEnvironmentData?mc_pEnvironmentData->GetFogFarDistance():10000.f);
 if(materialDrawn)++m_iRenderedSplatNum;
 bool isFirst=true;`);
 htp=once(htp,/for \(DWORD j = 1; j < pTerrain->GetNumTextures\(\); \+\+j\)/,'for (DWORD j = 1; !materialDrawn && j < pTerrain->GetNumTextures(); ++j)');
 htp=once(htp,/STATEMANAGER\.SetTexture\(0, pTerrain->GetShadowTexture\(\)\);/,'STATEMANAGER.SetTexture(0, materialDrawn && !pTerrain->GetShadowTexture()?pTerrain->GetImportedMaterialWhiteTexture():pTerrain->GetShadowTexture());');
 stp=once(stp,/const int iPrevRenderedSplatNum=m_iRenderedSplatNum;\n\n\tbool isFirst=true;/,String.raw`const int iPrevRenderedSplatNum=m_iRenderedSplatNum;
 // AMPHY_WOW_MATERIAL_V1: SM3 requires a programmable vertex shader, so
 // use the extra source-geometry VB and preserve STP state via state block.
 auto* materialVB=pTerrain->HasImportedTerrainMaterial()?pTerrainPatchProxy->HardwareTransformPatch_GetVertexBufferPtr():nullptr;
 const bool materialDrawn=materialVB&&pTerrain->DrawImportedTerrainMaterial(static_cast<unsigned>(sPatchNum),materialVB->GetD3DVertexBuffer(),
  ePrimitiveType,m_iPatchTerrainVertexCount,wPrimitiveCount,isFogEnable,rkTPRS.m_dwFogColor,
  rkTPRS.m_fFogNearTransZ,rkTPRS.m_fFogFarTransZ,&rkTPRS.m_m4Frustum);
 if(materialDrawn)++m_iRenderedSplatNum;
 bool isFirst=true;`);
 stp=once(stp,/for \(DWORD j = 1; j < pTerrain->GetNumTextures\(\); \+\+j\)/,'for (DWORD j = 1; !materialDrawn && j < pTerrain->GetNumTextures(); ++j)');
 const shadow=/STATEMANAGER\.SetTexture\(0, pTerrain->GetShadowTexture\(\)\);/g;
 if([...stp.matchAll(shadow)].length!==2)throw Error('Unexpected STP shadow anchors');
 stp=stp.replace(shadow,'STATEMANAGER.SetTexture(0, materialDrawn && !pTerrain->GetShadowTexture()?pTerrain->GetImportedMaterialWhiteTexture():pTerrain->GetShadowTexture());');
 return Object.fromEntries(keys.map((k,i)=>[k,[h,c,p,htp,stp][i].replace(/\n/g,nl[k])]));
}
module.exports={upgrade};
