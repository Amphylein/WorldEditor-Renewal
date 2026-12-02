'use strict';
// Anchor-checked shared AC_work patch, also used by the staged editor installer.
function once(s,re,replacement){
 const matches=[...s.matchAll(new RegExp(re.source,re.flags.replace('g','')+'g'))];
 if(matches.length!==1)throw Error('Missing/ambiguous terrain patch anchor: '+re);
 return s.replace(re,replacement);
}
function shared(h,c){
 if(h.includes('AMPHY_WOW_SPLAT_V1')||c.includes('AMPHY_WOW_SPLAT_V1')){
  if(h.includes('AMPHY_WOW_SPLAT_V1')&&c.includes('AMPHY_WOW_SPLAT_V1'))return {h,c};
  throw Error('Partial terrain splat patch; inspect local source');
 }
 const nh=h.includes('\r\n')?'\r\n':'\n',nc=c.includes('\r\n')?'\r\n':'\n';
 h=h.replace(/\r\n/g,'\n');c=c.replace(/\r\n/g,'\n');
 h=once(h,/#include "TerrainPatch\.h"/,'$&\n#include "WowTerrainSplat.h" // AMPHY_WOW_SPLAT_V1');
 h=once(h,/void\s+CommitPreparedSplats\(\);/,'$&\n\t\tbool HasImportedSplats() const { return !m_ImportedSplats.empty(); }');
 h=once(h,/void BuildSplatAlphaMap\(DWORD textureIndex, BYTE\* alphaMap\) const;/,'$&\n\t\tvoid LoadImportedSplats(const char* tilePath);\n\t\tbool ImportedSplatsUploaded() const;');
 h=once(h,/std::vector<TPreparedSplat> m_PreparedSplats;/,'$&\n\t\tstd::vector<wow_splat::Plane> m_ImportedSplats;');
 c=once(c,/m_PreparedSplats\.clear\(\);\n\n\tfor \(BYTE byY/,'m_PreparedSplats.clear();\n\tm_ImportedSplats.clear();\n\n\tfor (BYTE byY');
 c=once(c,/bool CTerrain::RAW_LoadTileMap\([^)]*\)\s*\{\s*CTerrainImpl::RAW_LoadTileMap\(c_pszFileName\);/,(m)=>m.replace('CTerrainImpl::RAW_LoadTileMap(c_pszFileName);','m_ImportedSplats.clear();\n\tif (!CTerrainImpl::RAW_LoadTileMap(c_pszFileName)) return false;\n\tLoadImportedSplats(c_pszFileName);'));
 c=once(c,/bool CTerrain::LoadTileMapForStreaming\(const char\* c_pszFileName\)\s*\{\s*return CTerrainImpl::RAW_LoadTileMap\(c_pszFileName\);\s*\}/,String.raw`bool CTerrain::LoadTileMapForStreaming(const char* c_pszFileName)
{
 m_ImportedSplats.clear();
 if (!CTerrainImpl::RAW_LoadTileMap(c_pszFileName)) return false;
 LoadImportedSplats(c_pszFileName);
 return true;
}

// AMPHY_WOW_SPLAT_V1: no D3D work on the streaming worker.
void CTerrain::LoadImportedSplats(const char* tilePath)
{
 m_ImportedSplats.clear();
 const std::string path(tilePath);
 const auto slash=path.find_last_of("/\\");
 if(slash==std::string::npos) return;
 const std::string sidecar=path.substr(0,slash+1)+"wow-splat-bound.bin";
 auto& pack=CEterPackManager::Instance();
 if(!pack.isExist(sidecar.c_str())) return;
 CMappedFile mapped;
 LPCVOID data=nullptr;
 std::vector<std::string> paths;
 auto* set=GetTextureSet();
 if(!set||set->GetTextureCount()<2||set->GetTextureCount()>256) return;
 for(DWORD i=1;i<set->GetTextureCount();++i) paths.push_back(set->GetTexture(i).stFilename);
 if(!pack.Get(mapped,sidecar.c_str(),&data)||
    !wow_splat::decode(static_cast<const std::uint8_t*>(data),mapped.Size(),m_wX,m_wY,m_abyTileMap,paths,m_ImportedSplats))
 {
  TraceError("WoW splat: invalid or stale %s; legacy tile.raw",sidecar.c_str());
  return;
 }
 Tracef("WoW splat: loaded %s (%u layers)\n",sidecar.c_str(),static_cast<unsigned>(m_ImportedSplats.size()));
}

bool CTerrain::ImportedSplatsUploaded() const
{
 for(const auto& plane:m_ImportedSplats)
  if(!m_TerrainSplatPatch.Splats[plane.index].pd3dTexture) return false;
 return true;
}`);
 c=once(c,/m_PreparedSplats\.shrink_to_fit\(\);\n\}/,'m_PreparedSplats.shrink_to_fit();\n\tif (!ImportedSplatsUploaded()) {\n\t\tTraceError("WoW splat: GPU upload failed; legacy fallback");\n\t\tm_ImportedSplats.clear();\n\t\tRAW_AllocateSplats(false);\n\t}\n}');
 c=once(c,/m_TerrainSplatPatch\.m_bNeedsUpdate = false;\n\}\n\nvoid CTerrain::RAW_CountTiles\(\)/,'m_TerrainSplatPatch.m_bNeedsUpdate = false;\n\tif (!ImportedSplatsUploaded()) {\n\t\tTraceError("WoW splat: GPU upload failed; legacy fallback");\n\t\tm_ImportedSplats.clear();\n\t\tRAW_AllocateSplats(bBGLoading);\n\t}\n}\n\nvoid CTerrain::RAW_CountTiles()');
 c=once(c,/void CTerrain::RAW_CountTiles\(\)\n\{/,'$&\n\tif (HasImportedSplats()) {\n\t\tmemset(m_TerrainSplatPatch.TileCount,0,sizeof(m_TerrainSplatPatch.TileCount));\n\t\tmemset(m_TerrainSplatPatch.PatchTileCount,0,sizeof(m_TerrainSplatPatch.PatchTileCount));\n\t\tfor (const auto& plane:m_ImportedSplats) {\n\t\t\tm_TerrainSplatPatch.TileCount[plane.index]=1;\n\t\t\tfor(unsigned y=0;y<PATCH_YCOUNT;++y)for(unsigned x=0;x<PATCH_XCOUNT;++x)\n\t\t\t\tif(wow_splat::touchesPatch(plane,x,y))m_TerrainSplatPatch.PatchTileCount[y*PATCH_XCOUNT+x][plane.index]=1;\n\t\t}\n\t\treturn;\n\t}');
 c=once(c,/void CTerrain::BuildSplatAlphaMap\(DWORD textureIndex, BYTE\* alphaMap\) const\n\{/,'$&\n\tif (HasImportedSplats()) {\n\t\tfor (const auto& plane:m_ImportedSplats)if(plane.index==textureIndex){memcpy(alphaMap,plane.alpha.data(),wow_splat::Pixels);return;}\n\t\tmemset(alphaMap,0,wow_splat::Pixels);return;\n\t}');
 return {h:h.replace(/\n/g,nh),c:c.replace(/\n/g,nc)};
}
function editor(s){
 if(s.includes('AMPHY_WOW_SPLAT_READONLY'))return s;
 const nl=s.includes('\r\n')?'\r\n':'\n';s=s.replace(/\r\n/g,'\n');
 // All standard brush writes pass RecalculateTile. Protect undo/reset and
 // the bulk randomization utility as well; do not touch height/attr/water.
 s=once(s,/void CTerrainAccessor::RecalculateTile\s*\([^)]*\)\s*\{/,'$&\n\tif (HasImportedSplats()) return; // AMPHY_WOW_SPLAT_READONLY');
 s=once(s,/void CTerrainAccessor::RAW_ResetTextures\s*\([^)]*\)\s*\{/,'$&\n\tif (HasImportedSplats()) return;');
 s=once(s,/void CTerrainAccessor::DrawTextureBrush\s*\([^)]*\)\s*\{/,'$&\n\tif (HasImportedSplats()) return;');
 s=once(s,/BYTE byNumTexture = c_rVectorBaseTexture\.size\(\);/,'if (HasImportedSplats()) return false;\n\t$&');
 return s.replace(/\n/g,nl);
}
module.exports={shared,editor};
