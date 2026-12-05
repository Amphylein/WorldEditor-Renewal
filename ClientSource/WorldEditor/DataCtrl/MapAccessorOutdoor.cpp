#include "StdAfx.h"
#include "MapAccessorOutdoor.h"
#include "MapAccessorTerrain.h"
#include <memory>
#include <filesystem>
#include "SafeFileOutput.h"
#include "EditorSaveSafety.h"
#include <algorithm>
#include <cmath>
#include <exception>
#include "../../GameLib/Property.h"
#include "NonPlayerCharacterInfo.h"
#include "../Dialog/MapArrangeHeightProgressDialog.h"
#include "../MainFrm.h"
#include "../WorldEditorDoc.h"
#include "../WorldEditorView.h"
#include "../../EterLib/Camera.h"
#include "../../GameLib/TerrainPatch.h"
#include "../../GameLib/TerrainQuadtree.h"

CMapOutdoorAccessor* 			CMapOutdoorAccessor::ms_pThis = NULL;
CMapArrangeHeightProgress* 		CMapOutdoorAccessor::ms_pkProgressDialog = NULL;

//////////////////////////////////////////////////////////////////////////
// CMapOutdoorAccessor
//////////////////////////////////////////////////////////////////////////

CMapOutdoorAccessor::CMapOutdoorAccessor()
{
	m_iMapID = 0;
	m_fSplatValue = 4.6f;
	ms_pkProgressDialog = NULL;
	ms_pThis = this;
	m_bNowAccessGarvage = FALSE;
}

CMapOutdoorAccessor::~CMapOutdoorAccessor()
{
	Destroy();
}

float CMapOutdoorAccessor::GetSplatValue()
{
	return m_fSplatValue;
}

void CMapOutdoorAccessor::SetSplatValue (float fValue)
{
	m_fSplatValue = fValue;

	m_matSplatAlpha._41 = m_fTerrainTexCoordBase * m_fSplatValue;
	m_matSplatAlpha._42 = m_fTerrainTexCoordBase * m_fSplatValue;
}

// The shared Update changes coordinates before calling the old void hook.
// Preflight on the editor's existing virtual Update entry, without changing
// GameLib or the client's async loading. Keep the predicate in sync with
// pinned GameLib/MapOutdoorUpdate.cpp; INT/ENG must check the actual overlay.
bool CMapOutdoorAccessor::Update(float x, float y, float z)
{
    m_updateRefused=true; // clear only after a successful shared update
    if (!std::isfinite(x) || !std::isfinite(y) || !std::isfinite(z) ||
        std::abs(x)>1e8f || std::abs(y)>1e8f || m_sTerrainCountX<=0 || m_sTerrainCountY<=0)
        return false;
    int ix, iy;
    PR_FLOAT_TO_INT(x, ix);
    float positiveY = y < 0 ? -y : y;
    PR_FLOAT_TO_INT(positiveY, iy);
    const short sx = MINMAX(0, ix / CTerrainImpl::TERRAIN_XSIZE, m_sTerrainCountX - 1);
    const short sy = MINMAX(0, iy / CTerrainImpl::TERRAIN_YSIZE, m_sTerrainCountY - 1);
    const bool initial = m_PrevCoordinate.m_sTerrainCoordX == -1 || m_PrevCoordinate.m_sTerrainCoordY == -1;
    const bool transition = initial ||
        m_CurCoordinate.m_sTerrainCoordX/LOAD_SIZE_WIDTH != sx/LOAD_SIZE_WIDTH ||
        m_CurCoordinate.m_sTerrainCoordY/LOAD_SIZE_WIDTH != sy/LOAD_SIZE_WIDTH;
    // Even the no-transition base path processes the shared client queue.
    // Never let an unexpected queued cell bypass editor-owned admission.
    if (!m_PendingMapCells.empty()) {
        TraceError("Editor update refused: unexpected shared client load queue.");return false;
    }
    if (!transition) {
        const bool ok=CMapOutdoor::Update(x,y,z);
        m_updateRefused=!ok;
        return ok;
    }

    if (m_saveFailure) return false; // explicit Save Map retries; no frame-by-frame writes
    if (GetTickCount64()<m_retryLoadAfter) return false;
    if (m_bReady) {
        try {
            const auto failure = AmphyEditor::SaveSafety::SaveOutgoing(
                [&]{return SaveTerrains();}, [&]{return SaveAreas();}, [&]{return SaveMonsterAreaInfo();});
            if (failure != AmphyEditor::SaveSafety::Phase::None) {
                MarkSaveFailure();
                LogBoxf("[ERROR] Sector change refused (%d,%d)->(%d,%d): %s failed. Edits retained; fix the error and Save Map to retry.",
                    m_CurCoordinate.m_sTerrainCoordX,m_CurCoordinate.m_sTerrainCoordY,sx,sy,
                    AmphyEditor::SaveSafety::PhaseName(failure));
                return false;
            }
        } catch (const std::exception& e) {
            MarkSaveFailure();
            LogBoxf("[ERROR] Sector save failed: %s. Edits retained.",e.what());return false;
        }
    }

    // Incoming cells are admitted before the base changes coordinates or
    // slot pointers. Only append newly owned editor objects; roll back the
    // appended suffix on failure, never delete old resident/selected objects.
    const auto terrainCount=m_TerrainVector.size(), areaCount=m_AreaVector.size();
    auto rollback=[&] {
        while(m_AreaVector.size()>areaCount) {
            delete static_cast<CAreaAccessor*>(m_AreaVector.back()); m_AreaVector.pop_back();
        }
        while(m_TerrainVector.size()>terrainCount) {
            delete static_cast<CTerrainAccessor*>(m_TerrainVector.back()); m_TerrainVector.pop_back();
        }
    };
    const WORD cellX=(ix % CTerrainImpl::TERRAIN_XSIZE)/CTerrainImpl::CELLSCALE;
    const WORD cellY=(iy % CTerrainImpl::TERRAIN_YSIZE)/CTerrainImpl::CELLSCALE;
    int attemptedX=sx,attemptedY=sy;
    try {
    for(int ty=std::max<int>(0,sy-LOAD_SIZE_WIDTH);ty<=std::min<int>(m_sTerrainCountY-1,sy+LOAD_SIZE_WIDTH);++ty)
        for(int tx=std::max<int>(0,sx-LOAD_SIZE_WIDTH);tx<=std::min<int>(m_sTerrainCountX-1,sx+LOAD_SIZE_WIDTH);++tx) {
            attemptedX=tx;attemptedY=ty;
            if (!LoadTerrain(static_cast<WORD>(tx),static_cast<WORD>(ty),cellX,cellY) ||
                !LoadArea(static_cast<WORD>(tx),static_cast<WORD>(ty),cellX,cellY)) {
                rollback();
                m_retryLoadAfter=GetTickCount64()+1000;
                LogBoxf("[ERROR] Sector change refused: cannot load (%d,%d). Previous slots retained.",tx,ty);
                return false;
            }
        }
    } catch (const std::exception& e) {
        rollback();
        m_retryLoadAfter=GetTickCount64()+1000;
        m_failedTerrainLoads.insert(std::make_pair(static_cast<WORD>(attemptedX),static_cast<WORD>(attemptedY)));
        LogBoxf("[ERROR] Sector load aborted: %s. Previous slots retained.",e.what());return false;
    }
    m_retryLoadAfter=0;
    const bool ok=CMapOutdoor::Update(x,y,z);
    m_updateRefused=!ok;
    return ok;
}

void CMapOutdoorAccessor::OnPreAssignTerrainPtr()
{
    // Save has already succeeded before the coordinate change in Update.
    // Never save from this non-cancellable hook.
    if (m_bReady) {
        CMainFrame* frame=(CMainFrame*)AfxGetMainWnd();
        if(frame) frame->UpdateMapControlBar();
    }
}

bool CMapOutdoorAccessor::SaveProperty (const std::string & c_rstrFolder)
{
	std::string strfileName = c_rstrFolder;
	strfileName += "\\MapProperty.txt";
	AmphyEditor::SafeFileOutput output{std::filesystem::path(strfileName)};
	FILE* File=output.Get();

	if (!File)
	{
		return false;
	}

	fprintf (File, "ScriptType MapProperty\n");
	fprintf (File, "\n");

	if (CMapBase::MAPTYPE_INDOOR == GetType())
	{
		fprintf (File, "MapType \"Indoor\"\n");
	}
	else if (CMapBase::MAPTYPE_OUTDOOR == GetType())
	{
		fprintf (File, "MapType \"Outdoor\"\n");
	}
	else
	{
		fprintf (File, "MapType \"Invalid\"\n");
	}
	fprintf (File, "\n");

	//	fprintf(File, "MapSetting \"Setting.txt\"\n", c_rstrFolder.c_str());
	//	fprintf(File, "\n");

	return !ferror(File) && output.Commit();
}

bool CMapOutdoorAccessor::SaveSetting (const std::string & c_rstrFolder)
{
	std::string strfileName = c_rstrFolder;
	strfileName += "\\Setting.txt";

	AmphyEditor::SafeFileOutput output{std::filesystem::path(strfileName)};
	FILE * File = output.Get();

	if (!File)
	{
		return false;
	}

	fprintf (File, "ScriptType\tMapSetting\n");
	fprintf (File, "\n");

	fprintf (File, "CellScale\t%ld\n", CTerrainImpl::CELLSCALE);

	if (0.0f != GetHeightScale())
	{
		fprintf (File, "HeightScale\t%f\n", GetHeightScale());
	}
	else
	{
		fprintf (File, "HeightScale\t%f\n", 0.5f);
	}

	fprintf (File, "\n");

	if (0L != GetViewRadius())
	{
		fprintf (File, "ViewRadius\t%ld\n", GetViewRadius());
	}
	else
	{
		fprintf (File, "ViewRadius\t%ld\n", 128);
	}

	fprintf (File, "\n");

	short sTerrainCountX, sTerrainCountY;
	GetTerrainCount (&sTerrainCountX, &sTerrainCountY);

	if (0 != sTerrainCountX && 0 != sTerrainCountY)
	{
		fprintf (File, "MapSize\t%u\t%u\n", sTerrainCountX, sTerrainCountY);
	}
	else
	{
		fprintf (File, "MapSize\t%u\t%u\n", 1, 1);
	}

	fprintf (File, "BasePosition\t%u\t%u\n", m_dwBaseX, m_dwBaseY);

	fprintf (File, "TextureSet\t%s\n", m_TextureSet.GetFileName());

	fprintf (File, "Environment\t%s\n", GetEnvironmentDataName().c_str());

	fprintf (File, "\n");

	if (ferror(File)) return false;

	if (! (m_TextureSet.Save (m_TextureSet.GetFileName())))
	{
		return false;
	}

	return output.Commit();
}

bool CMapOutdoorAccessor::SaveTerrains()
{
	for (BYTE i = 0; i < AROUND_AREA_NUM; ++i)
	{
		CTerrainAccessor * pTerrainAccessor;

		if (!GetTerrainPointer (i, (CTerrain**) &pTerrainAccessor))
		{
			continue;
		}

		if (NULL != pTerrainAccessor)	// Assign 되어 있고 다운캐스팅이 제대로 되었다면(ㅡㅡ;) NULL이 아님...
		{
			WORD usCoordX, usCoordY;
			pTerrainAccessor->GetCoordinate (&usCoordX, &usCoordY);

			// Save Property
			if (!pTerrainAccessor->SaveProperty (m_strName))
			{
				LogBoxf ("[ERROR] SaveTerrains: Property failed to save. Map: [%s] Coordinates: [%d, %d].", m_strName.c_str(), usCoordX, usCoordY);
				return false;
			}

			// Save HeightFieldMap
			if (!pTerrainAccessor->SaveHeightMap (m_strName))
			{
				LogBoxf ("[ERROR] SaveTerrains: HeightFieldMap failed to save. Coordinates: [%d, %d].", usCoordX, usCoordY);
				return false;
			}

			// Save TileMap
			if (!pTerrainAccessor->RAW_SaveTileMap (m_strName))
			{
				LogBoxf ("[ERROR] SaveTerrains: TileMap failed to save. Coordinates: [%d, %d].", usCoordX, usCoordY);
				return false;
			}

			if (!pTerrainAccessor->SaveWaterMap (m_strName))
			{
				LogBoxf ("[ERROR] SaveTerrains: WaveMap failed to sace. Coordinates: [%d, %d].", usCoordX, usCoordY);
				return false;
			}

			if (!pTerrainAccessor->SaveAttrMap (m_strName))
			{
				LogBoxf ("[ERROR] SaveTerrains: AttrMap failed to save. Coordinates: [%d, %d].", usCoordX, usCoordY);
				return false;
			}
		}
	}
	return true;
}

bool CMapOutdoorAccessor::SaveAreas()
{
	for (BYTE i = 0; i < AROUND_AREA_NUM; ++i)
	{
		CAreaAccessor * pAreaAccessor;

		if (GetAreaPointer (i, (CArea**) &pAreaAccessor))	// Assign 되어 있고 다운캐스팅이 제대로 되었다면(ㅡㅡ;) NULL이 아님...
		{
			WORD usCoordX, usCoordY;
			pAreaAccessor->GetCoordinate (&usCoordX, &usCoordY);

			// Save HeightFieldMap
			if (!pAreaAccessor->Save (m_strName))
			{
				LogBoxf ("[ERROR] SaveAreas: AreaData failed to save. Coordinates: [%d, %d].", usCoordX, usCoordY);
				return false;
			}
		}
	}
	return true;
}

//////////////////////////////////////////////////////////////////////////
void CMapOutdoorAccessor::DrawHeightBrush (DWORD dwBrushShape,
										   DWORD dwBrushType,
										   WORD wTerrainNumX,
										   WORD wTerrainNumY,
										   long lCellX,
										   long lCellY,
										   BYTE byBrushSize,
										   BYTE byBrushStrength)
{
	BYTE ucTerrainNum;
	if (!GetTerrainNumFromCoord (wTerrainNumX, wTerrainNumY, &ucTerrainNum))
	{
		return;
	}

	CTerrainAccessor * pTerrainAccessor = NULL;

	// Phase1 : 하이트 필드 조정

	// 최대 4개로 나뉜다... 그리고 그리는 순서는 항상 왼쪽 위, 오른쪽 위, 왼쪽 아래, 오른쪽 아래
	if (lCellY < byBrushSize)
	{
		if (lCellX < byBrushSize)
		{
			if (GetTerrainPointer (ucTerrainNum - 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX + CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum - 3, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY + CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum - 1, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX + CTerrainImpl::XSIZE, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
		}
		else if (lCellX > CTerrainImpl::XSIZE - 1 - byBrushSize)
		{
			if (GetTerrainPointer (ucTerrainNum - 3, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY + CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum - 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX - CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 1, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX - CTerrainImpl::XSIZE, lCellY, byBrushSize, byBrushStrength);
			}
		}
		else
		{
			if (GetTerrainPointer (ucTerrainNum - 3, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY + CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
		}
	}
	else if (lCellY > (CTerrainImpl::XSIZE - 1) - byBrushSize)
	{
		if (lCellX < byBrushSize)
		{
			if (GetTerrainPointer (ucTerrainNum - 1, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX + CTerrainImpl::XSIZE, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX + CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 3, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY - CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
		{
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 1, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX - CTerrainImpl::XSIZE, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 3, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY - CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX - CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
		}
		else
		{
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 3, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY - CTerrainImpl::YSIZE, byBrushSize, byBrushStrength);
			}
		}
	}
	else
	{
		if (lCellX < byBrushSize)
		{
			if (GetTerrainPointer (ucTerrainNum - 1, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX + CTerrainImpl::XSIZE, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
		{
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
			if (GetTerrainPointer (ucTerrainNum + 1, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX - CTerrainImpl::XSIZE, lCellY, byBrushSize, byBrushStrength);
			}
		}
		else
		{
			if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawHeightBrush (dwBrushShape, dwBrushType, lCellX, lCellY, byBrushSize, byBrushStrength);
			}
		}
	}

	SetTerrainModified();
}

void CMapOutdoorAccessor::DrawTextureBrush (DWORD dwBrushShape,
											std::vector<BYTE>& rVectorTextureNum,
											WORD wTerrainNumX,
											WORD wTerrainNumY,
											long lCellX,
											long lCellY,
											BYTE bySubCellX,
											BYTE bySubCellY,
											BYTE byBrushSize,
											bool bErase,
											bool bDrawOnlyOnBlankTile)
{
	CTerrainAccessor * pTerrainAccessor = NULL;
	BYTE byTerrainNum;
	if (!GetTerrainNumFromCoord (wTerrainNumX, wTerrainNumY, &byTerrainNum))
	{
		return;
	}

	// 여러개로 나눈다...
	if (GetTerrainPointer (byTerrainNum, (CTerrain**) &pTerrainAccessor))
	{
		pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX, lCellY, bySubCellX, bySubCellY, byBrushSize, bErase, bDrawOnlyOnBlankTile);
	}

	if (lCellX < byBrushSize + 1)
	{
		if (GetTerrainPointer (byTerrainNum - 1, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX + CTerrainImpl::XSIZE, lCellY, bySubCellX, bySubCellY, byBrushSize, bErase, bDrawOnlyOnBlankTile);
		}
	}
	else if (lCellX > (CTerrainImpl::XSIZE - 2) - byBrushSize)
	{
		if (GetTerrainPointer (byTerrainNum + 1, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX - CTerrainImpl::XSIZE, lCellY, bySubCellX, bySubCellY, byBrushSize, bErase, bDrawOnlyOnBlankTile);
		}
	}

	if (lCellY < byBrushSize + 1)
	{
		if (GetTerrainPointer (byTerrainNum - 3, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX, lCellY + CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase, bDrawOnlyOnBlankTile);
		}

		if (lCellX < byBrushSize + 1)
		{
			if (GetTerrainPointer (byTerrainNum - 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX + CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase,
													bDrawOnlyOnBlankTile);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 2) - byBrushSize)
		{
			if (GetTerrainPointer (byTerrainNum - 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX - CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase,
													bDrawOnlyOnBlankTile);
			}
		}
	}
	else if (lCellY > (CTerrainImpl::YSIZE - 2) - byBrushSize)
	{
		if (GetTerrainPointer (byTerrainNum + 3, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX, lCellY - CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase, bDrawOnlyOnBlankTile);
		}

		if (lCellX < byBrushSize + 1)
		{
			if (GetTerrainPointer (byTerrainNum + 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX + CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase,
													bDrawOnlyOnBlankTile);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 2) - byBrushSize)
		{
			if (GetTerrainPointer (byTerrainNum + 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawTextureBrush (dwBrushShape, rVectorTextureNum, lCellX - CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase,
													bDrawOnlyOnBlankTile);
			}
		}
	}

	for (int i = 0; i < AROUND_AREA_NUM; ++i)
	{
		if (!GetTerrainPointer (i, (CTerrain**) &pTerrainAccessor))
		{
			continue;
		}

		pTerrainAccessor->RAW_GenerateSplat();
	}
}

void CMapOutdoorAccessor::ResetAttrSplats()
{
	CTerrainAccessor * pTerrainAccessor = NULL;

	for (int i = 0; i < AROUND_AREA_NUM; ++i)
	{
		if (!GetTerrainPointer (i, (CTerrain**) &pTerrainAccessor))
		{
			continue;
		}

		pTerrainAccessor->RAW_ResetAttrSplat();
	}
}

void CMapOutdoorAccessor::DrawAttrBrush (DWORD dwBrushShape,
										 BYTE byAttrFlag,
										 WORD wTerrainNumX,
										 WORD wTerrainNumY,
										 long lCellX,
										 long lCellY,
										 BYTE bySubCellX,
										 BYTE bySubCellY,
										 BYTE byBrushSize,
										 bool bErase)
{
	CTerrainAccessor * pTerrainAccessor = NULL;
	BYTE ucTerrainNum = (wTerrainNumY - m_CurCoordinate.m_sTerrainCoordY + 1) * 3 + (wTerrainNumX - m_CurCoordinate.m_sTerrainCoordX + 1);

	// 여러개로 나눈다...
	if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
	{
		pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX, lCellY, bySubCellX, bySubCellY, byBrushSize, bErase);
	}

	if (lCellY < byBrushSize)
	{
		if (wTerrainNumY >= m_CurCoordinate.m_sTerrainCoordY && GetTerrainPointer (ucTerrainNum - 3, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX, lCellY + CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase);
		}
		if (lCellX < byBrushSize)
		{
			if (wTerrainNumX >= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY >= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum - 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX + CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
		{
			if (wTerrainNumX <= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY >= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum - 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX - CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase);
			}
		}
	}
	else if (lCellY > (CTerrainImpl::YSIZE - 1) - byBrushSize)
	{
		if (wTerrainNumY <= m_CurCoordinate.m_sTerrainCoordY && GetTerrainPointer (ucTerrainNum + 3, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX, lCellY - CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase);
		}
		if (lCellX < byBrushSize)
		{
			if (wTerrainNumX >= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY <= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum + 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX + CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
		{
			if (wTerrainNumX <= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY <= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum + 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX - CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, bySubCellX, bySubCellY, byBrushSize, bErase);
			}
		}
	}

	if (lCellX < byBrushSize)
	{
		if (wTerrainNumX >= m_CurCoordinate.m_sTerrainCoordX && GetTerrainPointer (ucTerrainNum - 1, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX + CTerrainImpl::XSIZE, lCellY, bySubCellX, bySubCellY, byBrushSize, bErase);
		}
	}
	else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
	{
		if (wTerrainNumX <= m_CurCoordinate.m_sTerrainCoordX && GetTerrainPointer (ucTerrainNum + 1, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawAttrBrush (dwBrushShape, byAttrFlag, lCellX - CTerrainImpl::XSIZE, lCellY, bySubCellX, bySubCellY, byBrushSize, bErase);
		}
	}

	for (int i = 0; i < AROUND_AREA_NUM; ++i)
	{
		if (!GetTerrainPointer (i, (CTerrain**) &pTerrainAccessor))
		{
			continue;
		}
		pTerrainAccessor->RAW_UpdateAttrSplat();
	}
}

void CMapOutdoorAccessor::PreviewWaterBrush (DWORD dwBrushShape,
											 WORD wTerrainNumX,
											 WORD wTerrainNumY,
											 long lCellX,
											 long lCellY,
											 BYTE byBrushSize,
											 WORD wWaterHeight,
											 bool bErase)
{
	float fx, fy, fz, fLeft, fTop, fRight, fBottom;

	fx = (float) (lCellX * CTerrainImpl::CELLSCALE + wTerrainNumX * CTerrainImpl::TERRAIN_XSIZE);
	fy = (float) (lCellY * CTerrainImpl::CELLSCALE + wTerrainNumY * CTerrainImpl::TERRAIN_YSIZE);
	fz = wWaterHeight * m_fHeightScale;

	fLeft	= (float) ((lCellX - byBrushSize) * CTerrainImpl::CELLSCALE + wTerrainNumX * CTerrainImpl::TERRAIN_XSIZE);
	fTop	= - (float) ((lCellY - byBrushSize) * CTerrainImpl::CELLSCALE + wTerrainNumY * CTerrainImpl::TERRAIN_YSIZE);
	fRight	= (float) ((lCellX + byBrushSize) * CTerrainImpl::CELLSCALE + wTerrainNumX * CTerrainImpl::TERRAIN_XSIZE);
	fBottom	= - (float) ((lCellY + byBrushSize) * CTerrainImpl::CELLSCALE + wTerrainNumY * CTerrainImpl::TERRAIN_YSIZE);

	SetDiffuseColor (1.0f, 1.0f, 1.0f);
	RenderLine3d (fx, -fy, fz - 30.0f, fx, -fy, fz + 30.0f);
	RenderLine3d (fx - 30.0f, -fy, fz, fx + 30.0f, -fy, fz);
	RenderLine3d (fx, -fy - 30.0f, fz, fx, -fy + 30.0f, fz);

	RenderLine3d (fLeft, fTop, fz, fLeft, fBottom, fz);
	RenderLine3d (fRight, fTop, fz, fRight, fBottom, fz);
	RenderLine3d (fLeft, fTop, fz, fRight, fTop, fz);
	RenderLine3d (fLeft, fBottom, fz, fRight, fBottom, fz);

	int count, iStep;
	float theta, delta;
	float x, y, z, fRadius;
	std::vector<D3DXVECTOR3> pts;

	fRadius = float (byBrushSize * CTerrainImpl::CELLSCALE);
	iStep = 50;

	pts.clear();
	pts.resize (iStep);

	theta = 0.0;
	delta = 2 * D3DX_PI / float (iStep);

	for (count = 0; count < iStep; ++count)
	{
		x = fx + fRadius * cosf (theta);
		y = fy + fRadius * sinf (theta);
		z = fz;

		pts[count] = D3DXVECTOR3 (x, -y, z);

		theta += delta;
	}

	for (count = 0; count < iStep - 1; ++count)
	{
		RenderLine3d (pts[count].x, pts[count].y, pts[count].z, pts[count + 1].x, pts[count + 1].y, pts[count + 1].z);
	}

	RenderLine3d (pts[iStep - 1].x, pts[iStep - 1].y, pts[iStep - 1].z, pts[0].x, pts[0].y, pts[0].z);
}

void CMapOutdoorAccessor::DrawWaterBrush (DWORD dwBrushShape,
										  WORD wTerrainNumX,
										  WORD wTerrainNumY,
										  long lCellX,
										  long lCellY,
										  BYTE byBrushSize,
										  WORD wWaterHeight,
										  bool bErase)
{
	CTerrainAccessor * pTerrainAccessor = NULL;
	BYTE ucTerrainNum = (wTerrainNumY - m_CurCoordinate.m_sTerrainCoordY + 1) * 3 + (wTerrainNumX - m_CurCoordinate.m_sTerrainCoordX + 1);

	// 여러개로 나눈다...

	if (GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
	{
		pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX, lCellY, byBrushSize, wWaterHeight, bErase);
	}

	if (lCellY < byBrushSize)
	{
		if (wTerrainNumY >= m_CurCoordinate.m_sTerrainCoordY && GetTerrainPointer (ucTerrainNum - 3, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX, lCellY + CTerrainImpl::YSIZE, byBrushSize, wWaterHeight, bErase);
		}
		if (lCellX < byBrushSize)
		{
			if (wTerrainNumX >= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY >= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum - 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX + CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, byBrushSize, wWaterHeight, bErase);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
		{
			if (wTerrainNumX <= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY >= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum - 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX - CTerrainImpl::XSIZE, lCellY + CTerrainImpl::YSIZE, byBrushSize, wWaterHeight, bErase);
			}
		}
	}
	else if (lCellY > (CTerrainImpl::YSIZE - 1) - byBrushSize)
	{
		if (wTerrainNumY <= m_CurCoordinate.m_sTerrainCoordY && GetTerrainPointer (ucTerrainNum + 3, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX, lCellY - CTerrainImpl::YSIZE, byBrushSize, wWaterHeight, bErase);
		}
		if (lCellX < byBrushSize)
		{
			if (wTerrainNumX >= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY <= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum + 2, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX + CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, byBrushSize, wWaterHeight, bErase);
			}
		}
		else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
		{
			if (wTerrainNumX <= m_CurCoordinate.m_sTerrainCoordX && wTerrainNumY <= m_CurCoordinate.m_sTerrainCoordY &&
																					GetTerrainPointer (ucTerrainNum + 4, (CTerrain**) &pTerrainAccessor))
			{
				pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX - CTerrainImpl::XSIZE, lCellY - CTerrainImpl::YSIZE, byBrushSize, wWaterHeight, bErase);
			}
		}
	}

	if (lCellX < byBrushSize)
	{
		if (wTerrainNumX >= m_CurCoordinate.m_sTerrainCoordX && GetTerrainPointer (ucTerrainNum - 1, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX + CTerrainImpl::XSIZE, lCellY, byBrushSize, wWaterHeight, bErase);
		}
	}
	else if (lCellX > (CTerrainImpl::XSIZE - 1) - byBrushSize)
	{
		if (wTerrainNumX <= m_CurCoordinate.m_sTerrainCoordX && GetTerrainPointer (ucTerrainNum + 1, (CTerrain**) &pTerrainAccessor))
		{
			pTerrainAccessor->DrawWaterBrush (dwBrushShape, lCellX - CTerrainImpl::XSIZE, lCellY, byBrushSize, wWaterHeight, bErase);
		}
	}

	SetTerrainModified();
}

//////////////////////////////////////////////////////////////////////////

int CMapOutdoorAccessor::GetMapID()
{
	return m_iMapID;
}

void CMapOutdoorAccessor::SetMapID (int iID)
{
	m_iMapID = iID;
}

void CMapOutdoorAccessor::SetTerrainModified()
{
	ResetTerrainPatchVertexBuffer();
	m_lOldReadX = m_lOldReadY = -1;
}

bool CMapOutdoorAccessor::CreateNewTerrainFiles (WORD wCoordX, WORD wCoordY)
{
	CTerrainAccessor * pTerrainAccessor = new CTerrainAccessor();

	pTerrainAccessor->SetMapOutDoor (this);
	pTerrainAccessor->SetCoordinate (wCoordX, wCoordY);

	char szTerrainFolder[256];
	DWORD ulID = (DWORD) (wCoordX) * 1000L + (DWORD) (wCoordY);
	sprintf (szTerrainFolder, "%s\\%06u", m_strName.c_str(), ulID);

	struct _stat sb;

	if (0 != _stat (szTerrainFolder, &sb))
	{
		// Make The Directory
		if (!CreateDirectory (szTerrainFolder, NULL))
		{
			LogBoxf ("[ERROR] CreateNewTerrainFiles: Failed to create directory: [%s].", szTerrainFolder);
			return false;
		}
	}

	if (0 != _stat (szTerrainFolder, &sb))
	{
		LogBoxf ("[ERROR] CreateNewTerrainFiles: Save failed: [%s] Disk error", szTerrainFolder);
		return false;
	}

	if (! (sb.st_mode & _S_IFDIR))
	{
		LogBoxf ("[ERROR] CreateNewTerrainFiles: Save failed: A file with this name already exists. Name: [%s] in the directory", szTerrainFolder);
		return false;
	}

	// Save Property
	if (!pTerrainAccessor->SaveProperty (m_strName))
	{
		LogBoxf ("[ERROR] CreateNewTerrainFiles: Failed to save property. Coordinates: [%d, %d].", wCoordX, wCoordY);
		return false;
	}

	// Save HeightFieldMap
	if (!pTerrainAccessor->NewHeightMap (m_strName))
	{
		LogBoxf ("[ERROR] CreateNewTerrainFiles: Failed to save HeightFieldMap. Coordinates: [%d, %d].", wCoordY, wCoordY);
		return false;
	}

	// Save TileMap
	if (!pTerrainAccessor->NewTileMap (m_strName))
	{
		LogBoxf ("[ERROR] CreateNewTerrainFiles: Failed to save TileMap. Coordinates: [%d, %d].", wCoordY, wCoordY);
		return false;
	}

	// Save AttrMap
	if (!pTerrainAccessor->NewAttrMap (m_strName))
	{
		LogBoxf ("[ERROR] CreateNewTerrainFiles: Failed to save AttrMap. Coordinates: [%d, %d].", wCoordY, wCoordY);
		return false;
	}

	delete pTerrainAccessor;
	pTerrainAccessor = NULL;
	return true;
}

BOOL CMapOutdoorAccessor::GetAreaAccessor (DWORD dwIndex, CAreaAccessor** ppAreaAccessor)
{
	if (dwIndex >= AROUND_AREA_NUM)
	{
		*ppAreaAccessor = NULL;
		return FALSE;
	}

	CArea * pArea;

	if (!GetAreaPointer (dwIndex, &pArea))
	{
		*ppAreaAccessor = NULL;
		return FALSE;
	}

	*ppAreaAccessor = (CAreaAccessor*) pArea;
	return TRUE;
}

//////////////////////////////////////////////////////////////////////////
// Utility
bool CMapOutdoorAccessor::RAW_InitBaseTexture (const std::vector<BYTE>& c_rVectorBaseTexture)
{
	CTerrainAccessor * pTerrainAccessor = new CTerrainAccessor();
	pTerrainAccessor->SetMapOutDoor (this);

	for (WORD usY = 0; usY < m_sTerrainCountY; ++usY)
	{
		for (WORD usX = 0; usX < m_sTerrainCountX; ++usX)
		{
			pTerrainAccessor->SetCoordinate (usX, usY);

			char szTerrainFolder[256], szRAWTileMapName[256];
			DWORD ulID = (DWORD) (usX) * 1000L + (DWORD) (usY);
			sprintf (szTerrainFolder, "%s\\%06u", m_strName.c_str(), ulID);

			struct _stat sb;

			if (0 != _stat (szTerrainFolder, &sb))
			{
				LogBoxf ("[ERROR] RAW_InitBaseTexture: Initialization failed: Directory does not exist. Dir: [%s].", szTerrainFolder);
				return false;
			}

			if (! (sb.st_mode & _S_IFDIR))
			{
				LogBoxf ("[ERROR] RAW_InitBaseTexture: Initialization failed: A file with this name already exists. Name: [%s].", szTerrainFolder);
				return false;
			}

			sprintf (szRAWTileMapName, "%s\\tile.raw", szTerrainFolder);

			if (!pTerrainAccessor->RAW_LoadAndSaveTileMap (szRAWTileMapName, m_strName, c_rVectorBaseTexture))
			{
				LogBoxf ("[ERROR] RAW_InitBaseTexture: Failed to load and save TileMap. Coordinates: [%d, %d].", usX, usY);
				return false;
			}
		}
	}
	delete pTerrainAccessor;
	pTerrainAccessor = NULL;
	return true;
}
//////////////////////////////////////////////////////////////////////////

void CMapOutdoorAccessor::RenderAccessorTerrain (BYTE byRenderMode, BYTE byAttrFlag)
{
	if (!m_pTerrainPatchProxyList)
	{
		return;
	}

	m_matWorldForCommonUse._41 = 0.0f;
	m_matWorldForCommonUse._42 = 0.0f;
	STATEMANAGER.SetTransform (D3DTS_WORLD, &m_matWorldForCommonUse);

	WORD wPrimitiveCount;
	D3DPRIMITIVETYPE eType;
	SelectIndexBuffer (0, &wPrimitiveCount, &eType);

	switch (byRenderMode)
	{
		case RENDER_SHADOW:
		{
			STATEMANAGER.SetTextureStageState (0, D3DTSS_COLOROP, D3DTOP_SELECTARG1);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_COLORARG1, D3DTA_TEXTURE);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_ALPHAOP, D3DTOP_DISABLE);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_ALPHAARG1, D3DTA_TEXTURE);

			RecurseRenderAccessorTerrain (m_pRootNode, byRenderMode, byAttrFlag, false);
		}
		break;

		case RENDER_ATTR:
		{
			D3DXMATRIX matTexTransform, matTexTransformTemp;

			D3DXMatrixScaling (&matTexTransform, m_fTerrainTexCoordBase * 32.0f, -m_fTerrainTexCoordBase * 32.0f, 0.0f);
			D3DXMatrixMultiply (&matTexTransform, &m_matViewInverse, &matTexTransform);
			STATEMANAGER.SaveTransform (D3DTS_TEXTURE0, &matTexTransform);
			STATEMANAGER.SaveTransform (D3DTS_TEXTURE1, &matTexTransform);

			STATEMANAGER.SetTexture (0, m_attrImageInstance.GetTexturePointer()->GetD3DTexture());

			STATEMANAGER.SetTextureStageState (0, D3DTSS_COLORARG1, D3DTA_TEXTURE);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_COLOROP, D3DTOP_SELECTARG1);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_ALPHAARG1, D3DTA_TEXTURE);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_ALPHAARG2, D3DTA_CURRENT);
			STATEMANAGER.SetTextureStageState (0, D3DTSS_ALPHAOP, D3DTOP_MODULATE);
			STATEMANAGER.SaveTextureStageState (0, D3DTSS_TEXCOORDINDEX, D3DTSS_TCI_CAMERASPACEPOSITION);
			STATEMANAGER.SaveTextureStageState (0, D3DTSS_TEXTURETRANSFORMFLAGS, D3DTTFF_COUNT2);

			STATEMANAGER.SetTextureStageState (1, D3DTSS_COLORARG1, D3DTA_CURRENT);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_COLOROP, D3DTOP_SELECTARG1);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAARG1, D3DTA_TEXTURE);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAARG2, D3DTA_CURRENT);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAOP, D3DTOP_MODULATE);
			STATEMANAGER.SaveTextureStageState (1, D3DTSS_TEXCOORDINDEX, D3DTSS_TCI_CAMERASPACEPOSITION);
			STATEMANAGER.SaveTextureStageState (1, D3DTSS_TEXTURETRANSFORMFLAGS, D3DTTFF_COUNT2);
			STATEMANAGER.SaveSamplerState (1, D3DSAMP_MINFILTER,	D3DTEXF_POINT);
			STATEMANAGER.SaveSamplerState (1, D3DSAMP_MAGFILTER,	D3DTEXF_POINT);
			STATEMANAGER.SaveSamplerState (1, D3DSAMP_MIPFILTER,	D3DTEXF_POINT);
			STATEMANAGER.SaveSamplerState (1, D3DSAMP_ADDRESSU,	D3DTADDRESS_CLAMP);
			STATEMANAGER.SaveSamplerState (1, D3DSAMP_ADDRESSV,	D3DTADDRESS_CLAMP);

			RecurseRenderAccessorTerrain (m_pRootNode, byRenderMode, byAttrFlag);

			STATEMANAGER.RestoreTextureStageState (0, D3DTSS_TEXCOORDINDEX);
			STATEMANAGER.RestoreTextureStageState (0, D3DTSS_TEXTURETRANSFORMFLAGS);
			STATEMANAGER.RestoreTextureStageState (1, D3DTSS_TEXCOORDINDEX);
			STATEMANAGER.RestoreTextureStageState (1, D3DTSS_TEXTURETRANSFORMFLAGS);
			STATEMANAGER.RestoreSamplerState (1, D3DSAMP_MINFILTER);
			STATEMANAGER.RestoreSamplerState (1, D3DSAMP_MAGFILTER);
			STATEMANAGER.RestoreSamplerState (1, D3DSAMP_MIPFILTER);
			STATEMANAGER.RestoreSamplerState (1, D3DSAMP_ADDRESSU);
			STATEMANAGER.RestoreSamplerState (1, D3DSAMP_ADDRESSV);

			STATEMANAGER.RestoreTransform (D3DTS_TEXTURE0);
			STATEMANAGER.RestoreTransform (D3DTS_TEXTURE1);
		}
		break;
	}
}

void CMapOutdoorAccessor::RecurseRenderAccessorTerrain (CTerrainQuadtreeNode *Node, BYTE byRenderMode, BYTE byAttrFlag, bool bCullEnable)
{
	if (bCullEnable)
	{
		if (__RenderTerrain_RecurseRenderQuadTree_CheckBoundingCircle (Node->center, Node->radius) == VIEW_NONE)
		{
			return;
		}
	}
	{
		if (Node->Size == 1)
		{
			switch (byRenderMode)
			{
				case RENDER_SHADOW:
					if (4 == m_pTerrainPatchProxyList[Node->PatchNum].GetTerrainNum())
					{
						DrawMeshOnly (Node->PatchNum);
					}
					break;

				case RENDER_ATTR:
					DrawPatchAttr (Node->PatchNum, byAttrFlag);
					if (m_bDrawWireFrame)
					{
						DrawWireFrame (Node->PatchNum, m_wNumIndices - 2, D3DPT_TRIANGLESTRIP);
					}
					break;
			}
		}
		else
		{
			if (Node->NW_Node != NULL)
			{
				RecurseRenderAccessorTerrain (Node->NW_Node, byRenderMode, byAttrFlag, bCullEnable);
			}
			if (Node->NE_Node != NULL)
			{
				RecurseRenderAccessorTerrain (Node->NE_Node, byRenderMode, byAttrFlag, bCullEnable);
			}
			if (Node->SW_Node != NULL)
			{
				RecurseRenderAccessorTerrain (Node->SW_Node, byRenderMode, byAttrFlag, bCullEnable);
			}
			if (Node->SE_Node != NULL)
			{
				RecurseRenderAccessorTerrain (Node->SE_Node, byRenderMode, byAttrFlag, bCullEnable);
			}
		}
	}
}

void CMapOutdoorAccessor::DrawMeshOnly (long patchnum)
{
	CTerrainPatchProxy * pTerrainPatchProxy = &m_pTerrainPatchProxyList[patchnum];
	if (!pTerrainPatchProxy->isUsed())
	{
		return;
	}

	long sPatchNum = pTerrainPatchProxy->GetPatchNum();
	if (sPatchNum < 0)
	{
		return;
	}
	BYTE ucTerrainNum = pTerrainPatchProxy->GetTerrainNum();
	if (0xFF == ucTerrainNum)
	{
		return;
	}

	STATEMANAGER.SetFVF (D3DFVF_XYZ | D3DFVF_NORMAL);
	STATEMANAGER.SetStreamSource (0, pTerrainPatchProxy->HardwareTransformPatch_GetVertexBufferPtr()->GetD3DVertexBuffer(), m_iPatchTerrainVertexSize);
	STATEMANAGER.DrawIndexedPrimitive (D3DPT_TRIANGLESTRIP, 0, m_iPatchTerrainVertexCount, 0, m_wNumIndices - 2);
}

void CMapOutdoorAccessor::RenderShadow()
{
	RenderAccessorTerrain (RENDER_SHADOW, 0);
}

void CMapOutdoorAccessor::DrawPatchAttr (long patchnum, BYTE byAttrFlag)
{
	CTerrainPatchProxy * pTerrainPatchProxy = &m_pTerrainPatchProxyList[patchnum];
	if (!pTerrainPatchProxy->isUsed())
	{
		return;
	}

	long sPatchNum = pTerrainPatchProxy->GetPatchNum();
	if (sPatchNum < 0)
	{
		return;
	}

	BYTE ucTerrainNum = pTerrainPatchProxy->GetTerrainNum();
	if (0xFF == ucTerrainNum)
	{
		return;
	}

	// Deal with this material buffer
	CTerrainAccessor * pTerrainAccessor;
	if (!GetTerrainPointer (ucTerrainNum, (CTerrain**) &pTerrainAccessor))
	{
		return;
	}

	WORD wCoordX, wCoordY;
	pTerrainAccessor->GetCoordinate (&wCoordX, &wCoordY);

	m_matWorldForCommonUse._41 = - (float) (wCoordX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
	m_matWorldForCommonUse._42 = (float) (wCoordY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);

	D3DXMATRIX matTexTransform, matTexTransformTemp;
	D3DXMatrixMultiply (&matTexTransform, &m_matViewInverse, &m_matWorldForCommonUse);
	D3DXMatrixMultiply (&matTexTransform, &matTexTransform, &m_matStaticShadow);
	STATEMANAGER.SetTransform (D3DTS_TEXTURE1, &matTexTransform);

	TTerrainSplatPatch & rAttrSplatPatch = pTerrainAccessor->RAW_GetAttrSplatPatch();
	STATEMANAGER.SetTexture (1, rAttrSplatPatch.Splats[0].pd3dTexture);

	STATEMANAGER.SetFVF (D3DFVF_XYZ | D3DFVF_NORMAL);
	STATEMANAGER.SetStreamSource (0, pTerrainPatchProxy->HardwareTransformPatch_GetVertexBufferPtr()->GetD3DVertexBuffer(), m_iPatchTerrainVertexSize);
	STATEMANAGER.DrawIndexedPrimitive (D3DPT_TRIANGLESTRIP, 0, m_iPatchTerrainVertexCount, 0, m_wNumIndices - 2);
}

bool CMapOutdoorAccessor::ResetToDefaultAttr()
{
	auto pTerrainAccessor = std::make_unique<CTerrainAccessor>();
	pTerrainAccessor->SetMapOutDoor (this);
	pTerrainAccessor->CopySettingFromGlobalSetting();

	for (WORD usY = 0; usY < m_sTerrainCountY; ++usY)
	{
		for (WORD usX = 0; usX < m_sTerrainCountX; ++usX)
		{
			pTerrainAccessor->SetCoordinate (usX, usY);

            char sector[16]{};
            snprintf(sector, sizeof(sector), "%06lu", static_cast<unsigned long>(usX) * 1000UL + usY);
            std::error_code ec;
            const auto directory = std::filesystem::path(m_strName) / sector;
            if (!std::filesystem::is_directory(directory, ec) || ec)
            {
                LogBoxf("[ERROR] ResetToDefaultAttr: Invalid sector directory (%u,%u).", unsigned(usX), unsigned(usY));
                return false;
            }

			if (!pTerrainAccessor->RAW_LoadAndSaveDefaultAttrMap (m_strName))
			{
				LogBoxf ("[ERROR] ResetToDefaultAttr: Failed to load and save attribute map. Coordinates: [%d, %d].", usX, usY);
				return false;
			}
		}
	}
	return true;
}

bool CMapOutdoorAccessor::Destroy()
{
	__DestroyProgressDialog();
	m_saveFailure=false;
    m_updateRefused=true;
	m_failedAreaLoads.clear();
	m_failedTerrainLoads.clear();
	m_retryLoadAfter=0;
	// Join any loader work before deleting map-owned objects.
	m_MapTerrainLoader.CancelAndWait();
	assert(m_PendingMapCells.empty());
	m_bNowAccessGarvage = FALSE;

	stl_wipe (m_TerrainVector);
	stl_wipe (m_TerrainDeleteVector);
	stl_wipe (m_AreaVector);
	stl_wipe (m_AreaDeleteVector);

	CMapOutdoor::Destroy();
	return true;
}

bool CMapOutdoorAccessor::Load (float x, float y, float z)
{
	Destroy();

	std::string strFileName = GetName() + "\\Setting.txt";
	if (!LoadSetting (strFileName.c_str()))
	{
		LogBoxf ("[ERROR] Load: Failed to read the setting file of the outdoor map. File name: [%s].", strFileName.c_str());
		return false;
	}

	LoadMonsterAreaInfo();
	CreateTerrainPatchProxyList();
	BuildQuadTree();
	LoadWaterTexture(); // FIXME: 임시로 물 텍스춰를 강제로 로드하게 하였다.
	CreateCharacterShadowTexture();

	LoadGuildAreaList ("GuildAreaList.txt");

	m_lOldReadX = -1;

	// TODO: SetRenderingDevice에서 Environment로 부터 라이트 속성을 넘겨줘야 스태틱 라이트가 제대로 작동한다.
	CSpeedTreeForestDirectX9::Instance().SetRenderingDevice (ms_lpd3dDevice);

	if (!Update (x, y, z))
		return false;

	m_envDataName = m_settings_envDataName;

	return true;
}

bool CMapOutdoorAccessor::LoadGuildAreaList (const char* c_szFileName)
{
	FILE * file = fopen (c_szFileName, "r");
	if (!file)
	{
		return false;
	}

	char szLine[1024 + 1];
	while (fgets (szLine, 1024, file))
	{
		int iID;
		int iMapIndex;
		DWORD dwsx;
		DWORD dwsy;
		DWORD dwWidth;
		DWORD dwHeight;
		DWORD dwGuildID;
		DWORD dwGuildLevelLimit;
		DWORD dwPrice;
		sscanf (szLine, "%d %d %d %d %d %d %d %d %d", &iID, &iMapIndex, &dwsx, &dwsy, &dwWidth, &dwHeight, &dwGuildID, &dwGuildLevelLimit, &dwPrice);

		if (iMapIndex == GetMapID())
		{
			RegisterGuildArea (dwsx, dwsy, dwsx + dwWidth, dwsy + dwHeight);
		}
	}

	fclose (file);

	VisibleMarkedArea();
	return true;
}

void CMapOutdoorAccessor::RenderObjectCollision()
{
	for (int i = 0; i < AROUND_AREA_NUM; ++i)
	{
		CAreaAccessor * pAreaAccessor;
		if (!GetAreaPointer (i, (CArea**) &pAreaAccessor))
		{
			continue;
		}
		pAreaAccessor->RenderCollision();
	}
}

//////////////////////////////////////////////////////////////////////////
// Shadow Map
void CMapOutdoorAccessor::RenderToShadowMap()
{
	for (BYTE i = 0; i < AROUND_AREA_NUM; ++i)
	{
		CAreaAccessor * pAreaAccessor;

		if (GetAreaPointer (i, (CArea**) &pAreaAccessor))
		{
			pAreaAccessor->RenderToShadowMap();
		}
	}
}

bool CMapOutdoorAccessor::LoadArea (WORD wAreaCoordX, WORD wAreaCoordY, WORD wCellCoordX, WORD wCellCoordY)
{
    if (isAreaLoaded(wAreaCoordX,wAreaCoordY)) return true;
    const auto key=std::make_pair(wAreaCoordX,wAreaCoordY);
    char sector[16]{};
    snprintf(sector,sizeof(sector),"%06u",unsigned(wAreaCoordX)*1000u+unsigned(wAreaCoordY));
    const auto directory=std::filesystem::path(m_strName)/sector;
    const auto objectPath=directory/"AreaData.txt";
    const auto ambiencePath=directory/"AreaAmbienceData.txt";
    auto fail=[&](const std::filesystem::path& path,const std::string& reason) {
        m_failedAreaLoads.insert(key);
        LogBoxf("[ERROR] Area load refused [%s] (%u,%u): %s. Original file not writable through this area.",
            path.string().c_str(),unsigned(wAreaCoordX),unsigned(wAreaCoordY),reason.c_str());
        return false;
    };
    AmphyEditor::SaveSafety::AreaEnvelope objects,ambiences;
    std::string reason;
    if (!AmphyEditor::SaveSafety::Read(objectPath,false,PORTAL_ID_MAX_NUM,objects,reason))
        return fail(objectPath,reason);
    std::error_code ec;
    const bool hasAmbience=std::filesystem::exists(ambiencePath,ec);
    if(ec) return fail(ambiencePath,ec.message());
    if(hasAmbience&&!AmphyEditor::SaveSafety::Read(ambiencePath,true,PORTAL_ID_MAX_NUM,ambiences,reason))
        return fail(ambiencePath,reason);
    // Missing property/incorrect type may otherwise be silently dropped by
    // the legacy native loader, then disappear from the next SaveAreas.
    auto check=[&](const auto& ids,bool ambience) {
        for(auto crc:ids) {
            CProperty* property=nullptr;const char* type=nullptr;
            if(!CPropertyManager::Instance().Get(crc,&property)||!property||
               !property->GetString("PropertyType",&type)||!type||
               (prt::GetPropertyType(type)==prt::PROPERTY_TYPE_AMBIENCE)!=ambience) {
                reason="unresolved or mismatched property CRC "+std::to_string(crc);return false;
            }
        }
        return true;
    };
    if(!check(objects.crc,false)) return fail(objectPath,reason);
    if(!check(ambiences.crc,true)) return fail(ambiencePath,reason);
    auto candidate=std::make_unique<CAreaAccessor>();
    candidate->SetMapOutDoor(this);
    candidate->SetCoordinate(wAreaCoordX,wAreaCoordY);
    const auto nativePath=directory.string()+"\\";
    if(!candidate->Load(nativePath.c_str()))
        return fail(objectPath,"native AreaData reader rejected the file");
    auto expected=objects.crc;
    expected.insert(expected.end(),ambiences.crc.begin(),ambiences.crc.end());
    std::vector<std::uint32_t> actual;
    for(DWORD i=0;i<candidate->GetObjectDataCount();++i) {
        const CArea::TObjectData* data=nullptr;
        if(!candidate->GetObjectDataPointer(i,&data)||!data)
            return fail(objectPath,"native object inventory unavailable");
        actual.push_back(data->dwCRC);
    }
    std::sort(expected.begin(),expected.end());
    std::sort(actual.begin(),actual.end());
    if(actual!=expected) return fail(objectPath,"native object inventory differs from loose files");
    m_AreaVector.push_back(candidate.get());
    candidate.release();
    m_failedAreaLoads.erase(key);
    return true;
}

void CMapOutdoorAccessor::__ClearGarvage()
{
    if (m_saveFailure) return;
	if (m_bNowAccessGarvage)
	{
		return;
	}

	m_bNowAccessGarvage = TRUE;
	stl_wipe (m_TerrainDeleteVector);
	stl_wipe (m_AreaDeleteVector);
	m_bNowAccessGarvage = FALSE;
}

void CMapOutdoorAccessor::__UpdateGarvage()
{
    if (m_saveFailure) return;
	if (m_bNowAccessGarvage)
	{
		return;
	}

	m_bNowAccessGarvage = TRUE;
	struct ResetGarbageFlag
	{
		BOOL& flag;
		~ResetGarbageFlag() { flag = FALSE; }
	} resetGarbageFlag{m_bNowAccessGarvage};

	const DWORD dwTerrainEraseInterval = 1000;
	static DWORD dwEraseTime = timeGetTime();
	if (!m_TerrainDeleteVector.empty())
	{
		if (timeGetTime() - dwEraseTime <= dwTerrainEraseInterval)
		{
			return;
		}

		TTerrainPtrVector::iterator itor = m_TerrainDeleteVector.begin();
		CTerrainAccessor * pTerrainAccessor = (CTerrainAccessor*) *itor;
		m_TerrainDeleteVector.erase (itor);

		delete pTerrainAccessor;
		pTerrainAccessor = NULL;

		Tracef ("Accessor Delete Terrain / Left Count : %d\n", timeGetTime() - dwEraseTime, m_TerrainDeleteVector.size());
		dwEraseTime = timeGetTime();
		return;
	}

	if (!m_AreaDeleteVector.empty())
	{
		if (timeGetTime() - dwEraseTime <= dwTerrainEraseInterval)
		{
			return;
		}

		TAreaPtrVector::iterator itor = m_AreaDeleteVector.begin();
		CAreaAccessor * pAreaAccessor = (CAreaAccessor*) *m_AreaDeleteVector.begin();
		m_AreaDeleteVector.erase (itor);

		delete pAreaAccessor;
		pAreaAccessor = NULL;

		Tracef ("Delete Area [%d]\n", timeGetTime() - dwEraseTime);
		dwEraseTime = timeGetTime();
		return;
	}

	m_bNowAccessGarvage = FALSE;
}

// The editor owns CTerrainAccessor/CAreaAccessor instances directly.
// Never put a pooled client CTerrain into its editable terrain vectors.
void CMapOutdoorAccessor::QueueMapCell(WORD wCoordX, WORD wCoordY, WORD wCellCoordX, WORD wCellCoordY)
{
	if (!isTerrainLoaded(wCoordX, wCoordY))
	{
		if (!LoadTerrain(wCoordX, wCoordY, wCellCoordX, wCellCoordY))
		{
			TraceError("Editor terrain load failed: %u,%u", wCoordX, wCoordY);
			return;
		}
	}
	if (!isAreaLoaded(wCoordX, wCoordY) &&
		!LoadArea(wCoordX, wCoordY, wCellCoordX, wCellCoordY))
		TraceError("Editor area load failed: %u,%u", wCoordX, wCoordY);
}

bool CMapOutdoorAccessor::LoadTerrain (WORD wX, WORD wY, WORD wCellCoordX, WORD wCellCoordY)
{
	if (isTerrainLoaded (wX, wY))
	{
        m_failedTerrainLoads.erase(std::make_pair(wX,wY));
		return true;
	}

	// 	InitializeFog();	// FIXME: 임시 위치, 알파 포그를 위한 파일을 로드 한다.

    const auto key=std::make_pair(wX,wY);
    char sector[16]{};
    snprintf(sector,sizeof(sector),"%06u",unsigned(wX)*1000u+unsigned(wY));
    const auto directory=std::filesystem::path(m_strName)/sector;
    const auto filename=(directory/"AreaProperty.txt").string();
    auto fail=[&](const std::string& path) {
        m_failedTerrainLoads.insert(key);
        LogBoxf("[ERROR] Terrain load refused [%s] (%u,%u).",path.c_str(),unsigned(wX),unsigned(wY));
        return false;
    };

	CTokenVectorMap stTokenVectorMap;

	if (!LoadMultipleTextData (filename.c_str(), stTokenVectorMap))
	{
		return fail(filename);
	}

	if (!stTokenVectorMap.contains("scripttype") || stTokenVectorMap["scripttype"].size()!=1)
	{
		return fail(filename);
	}

	if (!stTokenVectorMap.contains("areaname") || stTokenVectorMap["areaname"].size()!=1)
	{
		return fail(filename);
	}

	const std::string & c_rstrType = stTokenVectorMap["scripttype"][0];
	const std::string & c_rstrAreaName = stTokenVectorMap["areaname"][0];

	if (c_rstrType != "AreaProperty")
	{
		return fail(filename);
	}

    auto candidate=std::make_unique<CTerrainAccessor>();
    auto* pTerrainAccessor=candidate.get();
    pTerrainAccessor->SetMapOutDoor(this);
    pTerrainAccessor->Clear();
    pTerrainAccessor->SetCoordinate(wX,wY);
    pTerrainAccessor->CopySettingFromGlobalSetting();

    const auto water=(directory/"water.wtr").string();
    const auto height=(directory/"height.raw").string();
    const auto attr=(directory/"attr.atr").string();
    const auto tile=(directory/"tile.raw").string();
    std::error_code sizeError;
    if (std::filesystem::file_size(height,sizeError)!=std::size_t(CTerrainImpl::HEIGHTMAP_RAW_XSIZE)*CTerrainImpl::HEIGHTMAP_RAW_YSIZE*sizeof(WORD)||sizeError)
        return fail(height);
    if (std::filesystem::file_size(tile,sizeError)!=std::size_t(CTerrainImpl::TILEMAP_RAW_XSIZE)*CTerrainImpl::TILEMAP_RAW_YSIZE*sizeof(BYTE)||sizeError)
        return fail(tile);
    if (!pTerrainAccessor->LoadWaterMap(water.c_str())) return fail(water);
    if (!pTerrainAccessor->LoadHeightMap(height.c_str())) return fail(height);
    if (!pTerrainAccessor->LoadAttrMap(attr.c_str())) return fail(attr);
    if (!pTerrainAccessor->RAW_LoadTileMap(tile.c_str())) return fail(tile);
    // Shadow textures are optional visual resources, never terrain admission.
    pTerrainAccessor->LoadShadowTexture((directory/"shadowmap.dds").string().c_str());
    pTerrainAccessor->LoadShadowMap((directory/"shadowmap.raw").string().c_str());
	pTerrainAccessor->SetName (c_rstrAreaName.c_str());
	pTerrainAccessor->CalculateTerrainPatch();

	// Attribute Map
	pTerrainAccessor->RAW_AllocateAttrSplats();

	pTerrainAccessor->SetReady();

	m_TerrainVector.push_back(pTerrainAccessor);
    candidate.release();
    m_failedTerrainLoads.erase(key);

	return true;
}

void CMapOutdoorAccessor::ResetTerrainPatchVertexBuffer()
{
	for (int i = 0; i < m_wPatchCount * m_wPatchCount; ++i)
	{
		m_pTerrainPatchProxyList[i].SetTerrainPatch (NULL);
	}
	for (BYTE byTerrainNum = 0; byTerrainNum < AROUND_AREA_NUM; ++byTerrainNum)
	{
		CTerrain * pTerrain;
		if (GetTerrainPointer (byTerrainNum, &pTerrain))
		{
			pTerrain->CalculateTerrainPatch();
		}
	}
}

void CMapOutdoorAccessor::ResetTextures()
{
	m_TextureSet.Reload (m_fTerrainTexCoordBase);
}

void CMapOutdoorAccessor::UpdateAreaList (long lCenterX, long lCenterY)
{
    if (m_saveFailure) return;
	__ClearGarvage();

	if (m_TerrainVector.size() <= AROUND_AREA_NUM && m_AreaVector.size() <= AROUND_AREA_NUM)
	{
		return;
	}

	FPushToDeleteVector::EDeleteDir eDeleteLRDir, eDeleteTBDir;

	if (lCenterX > CTerrainImpl::XSIZE / 2)
	{
		eDeleteLRDir = FPushToDeleteVector::DELETE_LEFT;
	}
	else
	{
		eDeleteLRDir = FPushToDeleteVector::DELETE_RIGHT;
	}
	if (lCenterY > CTerrainImpl::YSIZE / 2)
	{
		eDeleteTBDir = FPushToDeleteVector::DELETE_TOP;
	}
	else
	{
		eDeleteTBDir = FPushToDeleteVector::DELETE_BOTTOM;
	}

	auto rPushTerrainToDeleteVector = std::for_each (m_TerrainVector.begin(), m_TerrainVector.end(),
													 FPushTerrainToDeleteVector (eDeleteLRDir, eDeleteTBDir, m_CurCoordinate));
	auto rPushAreaToDeleteVector = std::for_each (m_AreaVector.begin(), m_AreaVector.end(),
												  FPushAreaToDeleteVector (eDeleteLRDir, eDeleteTBDir, m_CurCoordinate));

	if (!rPushTerrainToDeleteVector.m_ReturnTerrainVector.empty())
	{
		m_TerrainDeleteVector.resize (rPushTerrainToDeleteVector.m_ReturnTerrainVector.size());
		std::ranges::copy (rPushTerrainToDeleteVector.m_ReturnTerrainVector, m_TerrainDeleteVector.begin());

		for (DWORD dwIndex = 0; dwIndex < rPushTerrainToDeleteVector.m_ReturnTerrainVector.size(); ++dwIndex)
		{
			auto aTerrainPtrItertor = m_TerrainVector.begin();
			while (aTerrainPtrItertor != m_TerrainVector.end())
			{
				CTerrainAccessor * pTerrainAccessor = (CTerrainAccessor*) *aTerrainPtrItertor;
				if (pTerrainAccessor == (CTerrainAccessor*) rPushTerrainToDeleteVector.m_ReturnTerrainVector[dwIndex])
				{
					aTerrainPtrItertor = m_TerrainVector.erase (aTerrainPtrItertor);
				}
				else
				{
					++aTerrainPtrItertor;
				}
			}
		}
	}
	if (!rPushAreaToDeleteVector.m_ReturnAreaVector.empty())
	{
		m_AreaDeleteVector.resize (rPushAreaToDeleteVector.m_ReturnAreaVector.size());
		std::ranges::copy (rPushAreaToDeleteVector.m_ReturnAreaVector, m_AreaDeleteVector.begin());

		for (DWORD dwIndex = 0; dwIndex < rPushAreaToDeleteVector.m_ReturnAreaVector.size(); ++dwIndex)
		{
			auto aAreaPtrItertor = m_AreaVector.begin();
			while (aAreaPtrItertor != m_AreaVector.end())
			{
				CAreaAccessor * pAreaAccessor = (CAreaAccessor*) *aAreaPtrItertor;
				if (pAreaAccessor == (CAreaAccessor*) rPushAreaToDeleteVector.m_ReturnAreaVector[dwIndex])
				{
					aAreaPtrItertor = m_AreaVector.erase (aAreaPtrItertor);
				}
				else
				{
					++aAreaPtrItertor;
				}
			}
		}
	}
}

void CMapOutdoorAccessor::RenderMiniMap()
{
	SetInverseViewAndDynamicShaodwMatrices();
	SetDiffuseOperation();
	RenderArea (false);
	RenderDungeon();
	if (IsVisiblePart (PART_TREE))
	{
		CSpeedTreeForestDirectX9::Instance().Render (Forest_RenderAll | Forest_RenderToMiniMap);
	}
	RenderTerrain();
	RenderWater();
}

bool CMapOutdoorAccessor::GetPickingCoordinate (D3DXVECTOR3 * v3IntersectPt, int* piCellX, int* piCellY, BYTE * pbySubCellX, BYTE * pbySubCellY, WORD * pwTerrainNumX,
												WORD * pwTerrainNumY)
{
	return GetPickingCoordinateWithRay (ms_Ray, v3IntersectPt, piCellX, piCellY, pbySubCellX, pbySubCellY, pwTerrainNumX, pwTerrainNumY);
}

bool CMapOutdoorAccessor::GetPickingCoordinateWithRay (const CRay & rRay, D3DXVECTOR3 * v3IntersectPt, int* piCellX, int* piCellY, BYTE * pbySubCellX, BYTE * pbySubCellY,
													   WORD * pwTerrainNumX, WORD * pwTerrainNumY)
{
	CTerrain * pTerrain;

	D3DXVECTOR3 v3Start, v3End, v3CurPos;

	rRay.GetStartPoint (&v3Start);
	rRay.GetEndPoint (&v3End);

	float fAdd = 1.0f / (float) (CTerrainImpl::TERRAIN_XSIZE);

	float ft = 0.0f;
	while (ft < 1.0f)
	{
		D3DXVec3Lerp (&v3CurPos, &v3Start, &v3End, ft);
		BYTE byTerrainNum;
		float fMultiplier = 1.0f;
		if (GetTerrainNum (v3CurPos.x, v3CurPos.y, &byTerrainNum))
		{
			if (GetTerrainPointer (byTerrainNum, &pTerrain))
			{
				int ix, iy;
				PR_FLOAT_TO_INT (v3CurPos.x, ix);
				PR_FLOAT_TO_INT (fabs (v3CurPos.y), iy);
				float fMapHeight = pTerrain->GetHeight (ix, iy);
				if (fMapHeight >= v3CurPos.z)
				{
					__ACCESS_ConvertToMapCoords (v3CurPos.x, v3CurPos.y, piCellX, piCellY, pbySubCellX, pbySubCellY, pwTerrainNumX, pwTerrainNumY);
					*v3IntersectPt = v3CurPos;
					return true;
				}
				else
				{
					fMultiplier = fMAX (1.0f, 0.01f * (v3CurPos.z - fMapHeight));
				}
			}
		}
		ft += fAdd * fMultiplier;
	}

	return false;
}

void CMapOutdoorAccessor::__ACCESS_ConvertToMapCoords (float fx, float fy, int* iCellX, int* iCellY, BYTE * pucSubCellX, BYTE * pucSubCellY, WORD * pwTerrainNumX,
													   WORD * pwTerrainNumY)
{
	if (fy < 0)
	{
		fy = -fy;
	}

	int ix, iy;
	PR_FLOAT_TO_INT (fx, ix);
	PR_FLOAT_TO_INT (fy, iy);

	*pwTerrainNumX = ix / (CTerrainImpl::TERRAIN_XSIZE);
	*pwTerrainNumY = iy / (CTerrainImpl::TERRAIN_YSIZE);

	float maxx = (float) CTerrainImpl::TERRAIN_XSIZE;
	float maxy = (float) CTerrainImpl::TERRAIN_YSIZE;

	while (fx < 0)
	{
		fx += maxx;
	}

	while (fy < 0)
	{
		fy += maxy;
	}

	while (fx >= maxx)
	{
		fx -= maxx;
	}

	while (fy >= maxy)
	{
		fy -= maxy;
	}

	float fooscale = 1.0f / (float) (CTerrainImpl::CELLSCALE);

	float fCellX, fCellY;

	fCellX = fx * fooscale;
	fCellY = fy * fooscale;

	PR_FLOAT_TO_INT (fCellX, *iCellX);
	PR_FLOAT_TO_INT (fCellY, *iCellY);

	float fRatioooscale = ((float)CTerrainImpl::HEIGHT_TILE_XRATIO) * fooscale;

	float fSubcellX, fSubcellY;
	fSubcellX = fx * fRatioooscale;
	fSubcellY = fy * fRatioooscale;

	PR_FLOAT_TO_INT (fSubcellX, *pucSubCellX);
	PR_FLOAT_TO_INT (fSubcellY, *pucSubCellY);
	*pucSubCellX = (*pucSubCellX) % CTerrainImpl::HEIGHT_TILE_XRATIO;
	*pucSubCellY = (*pucSubCellY) % CTerrainImpl::HEIGHT_TILE_YRATIO;
}

//////////////////////////////////////////////////////////////////////////
// MonsterAreaInfo

void CMapOutdoorAccessor::RemoveMonsterAreaInfoPtr (CMonsterAreaInfo * pMonsterAreaInfo)
{
	m_MonsterAreaInfoPtrVectorIterator = std::ranges::find (m_MonsterAreaInfoPtrVector, pMonsterAreaInfo);
	if (m_MonsterAreaInfoPtrVectorIterator != m_MonsterAreaInfoPtrVector.end())
	{
		pMonsterAreaInfo->Clear();
		m_kPool_kMonsterAreaInfo.Free (pMonsterAreaInfo);
		m_MonsterAreaInfoPtrVectorIterator = m_MonsterAreaInfoPtrVector.erase (m_MonsterAreaInfoPtrVectorIterator);
	}
}

void CMapOutdoorAccessor::SetMonsterNames()
{
	CNonPlayerCharacterInfo & rNonPlayerCharacterInfo = CNonPlayerCharacterInfo::Instance();

	m_MonsterAreaInfoPtrVectorIterator = m_MonsterAreaInfoPtrVector.begin();
	while (m_MonsterAreaInfoPtrVectorIterator != m_MonsterAreaInfoPtrVector.end())
	{
		CMonsterAreaInfo * pMonsterAreaInfo = *m_MonsterAreaInfoPtrVectorIterator;
		if (CMonsterAreaInfo::MONSTERAREAINFOTYPE_MONSTER == pMonsterAreaInfo->GetMonsterAreaInfoType())
		{
			std::string strMonsterName = rNonPlayerCharacterInfo.GetNameByVID (pMonsterAreaInfo->GetMonsterVID());
			pMonsterAreaInfo->SetMonsterName (strMonsterName);
		}
		else if (CMonsterAreaInfo::MONSTERAREAINFOTYPE_GROUP == pMonsterAreaInfo->GetMonsterAreaInfoType())
		{
			std::string strMonsterGroupName = rNonPlayerCharacterInfo.GetNPCGroupNameByGroupID (pMonsterAreaInfo->GetMonsterGroupID());
			std::string strMonsterLeaderGroupName = rNonPlayerCharacterInfo.GetNPCGroupLeaderNameByGroupID (pMonsterAreaInfo->GetMonsterGroupID());
			DWORD dwFollowerCount = rNonPlayerCharacterInfo.GetNPCGroupFollowerCountByGroupID (pMonsterAreaInfo->GetMonsterGroupID());
			pMonsterAreaInfo->SetMonsterGroupName (strMonsterGroupName);
			pMonsterAreaInfo->SetMonsterGroupLeaderName (strMonsterLeaderGroupName);
			pMonsterAreaInfo->SetMonsterGroupFollowerCount (dwFollowerCount);
		}
		++m_MonsterAreaInfoPtrVectorIterator;
	}
}

bool CMapOutdoorAccessor::SaveMonsterAreaInfo()
{
	//!! 저장하지 않는다.
	return true;

	char szFileName[256];
	sprintf (szFileName, "%s\\regen.txt", m_strName.c_str());
	FILE * File = fopen (szFileName, "w");

	if (!File)
	{
		return false;
	}

	std::set<DWORD> MonsterVnumSet;
	MonsterVnumSet.clear();

	fprintf (File, "//type\tcx\tcy\tsx\tsy\tz\tdir\ttime\tpercent\tcount\tvnum\n");
	fprintf (File, "//-----------------------------------------------------------------------------------\n");

	for (DWORD dwIndex = 0; dwIndex < m_MonsterAreaInfoPtrVector.size(); ++dwIndex)
	{
		CMonsterAreaInfo * pMonsterAreaInfo;
		if (GetMonsterAreaInfoFromVectorIndex (dwIndex, &pMonsterAreaInfo))
		{
			long lOriginX, lOriginY, lSizeX, lSizeY, lZ, lTime, lPercent;
			pMonsterAreaInfo->GetOrigin (&lOriginX, &lOriginY);
			pMonsterAreaInfo->GetSize (&lSizeX, &lSizeY);
			CMonsterAreaInfo::EMonsterDir eMonsterDir = pMonsterAreaInfo->GetMonsterDir();
			CMonsterAreaInfo::EMonsterAreaInfoType eMonsterAreaInfoType = pMonsterAreaInfo->GetMonsterAreaInfoType();
			std::string strMonsterType = "i"; // Invalid;

			DWORD dwMonsterCount = pMonsterAreaInfo->GetMonsterCount();

			lZ = 0;
			lTime = 1;
			lPercent = 100;

			DWORD dwMonsterVNum = 0;

			if (CMonsterAreaInfo::MONSTERAREAINFOTYPE_GROUP == eMonsterAreaInfoType)
			{
				strMonsterType = "g";
				dwMonsterVNum = pMonsterAreaInfo->GetMonsterGroupID();
			}
			else if (CMonsterAreaInfo::MONSTERAREAINFOTYPE_MONSTER == eMonsterAreaInfoType)
			{
				strMonsterType = "m";
				dwMonsterVNum = pMonsterAreaInfo->GetMonsterVID();
			}

			fprintf (File, "%s\t%d\t%d\t%d\t%d\t%d\t%d\t%dm\t%d\t%d\t%d\n",
					 strMonsterType.c_str(), lOriginX, lOriginY, lSizeX, lSizeY, lZ, eMonsterDir, lTime, lPercent, dwMonsterCount, dwMonsterVNum);

			MonsterVnumSet.insert (dwMonsterVNum);
		}
	}

	fclose (File);

	/////

	char szMonsterArrangeFileName[256];
	sprintf (szMonsterArrangeFileName, "%s\\MonsterArrange.txt", m_strName.c_str());
	FILE * MonsterArrangeFile = fopen (szMonsterArrangeFileName, "w");

	if (!MonsterArrangeFile)
	{
		return false;
	}

	auto itor = MonsterVnumSet.begin();
	for (; itor != MonsterVnumSet.end(); ++itor)
	{
		fprintf (MonsterArrangeFile, "%d\n", *itor);
	}

	fclose (MonsterArrangeFile);

	return true;
}

void CMapOutdoorAccessor::ReloadBuildingTexture()
{
	for (BYTE i = 0; i < AROUND_AREA_NUM; ++i)
	{
		CAreaAccessor * pAreaAccessor;
		if (GetAreaPointer (i, (CArea**) &pAreaAccessor))
		{
			pAreaAccessor->ReloadBuildingTexture();
		}
	}
}

void CMapOutdoorAccessor::SetSelectedObjectName (const char* szName)
{
	m_strSelectedObjectName.assign (szName);
}

void CMapOutdoorAccessor::ClearSelectedPortalNumber()
{
	m_kVec_iPortalNumber.clear();
}

void CMapOutdoorAccessor::AddSelectedObjectPortalNumber (int iNum)
{
	m_kVec_iPortalNumber.push_back (iNum);
}

const CMapOutdoorAccessor::TPortalNumberVector& CMapOutdoorAccessor::GetSelectedObjectPortalVectorRef()
{
	return m_kVec_iPortalNumber;
}

const char* CMapOutdoorAccessor::GetSelectedObjectName()
{
	return m_strSelectedObjectName.c_str();
}

struct FGetDungeonObjectHeight
{
	bool m_bHeightFound;
	float m_fReturnHeight;
	float m_fRequestX, m_fRequestY;
	FGetDungeonObjectHeight (float fRequestX, float fRequestY)
	{
		m_fRequestX = fRequestX;
		m_fRequestY = fRequestY;
		m_bHeightFound = false;
		m_fReturnHeight = 0.0f;
	}
	void operator() (CGraphicObjectInstance * pObject)
	{
		if (pObject->GetObjectHeight (m_fRequestX, m_fRequestY, &m_fReturnHeight))
		{
			m_bHeightFound = true;
		}
	}
};

void CMapOutdoorAccessor::ArrangeTerrainHeight()
{
	int iRet = ::MessageBox (nullptr, "Terrain will change and it can't be undone.\nDo you want to proceed?", "Warning", MB_YESNO);
	if (6 != iRet)
	{
		return;
	}

	CMainFrame * pFrame = (CMainFrame*)AfxGetMainWnd();
	CWorldEditorView * pView = (CWorldEditorView*)pFrame->GetActiveView();
	pView->Lock();

	__CreateProgressDialog();
	_beginthread (CMapOutdoorAccessor::main_ArrangeTerrainHeight, 0, nullptr);
}

void CMapOutdoorAccessor::__CreateProgressDialog()
{
	__DestroyProgressDialog();

	ms_pkProgressDialog = new CMapArrangeHeightProgress;
	ms_pkProgressDialog->Create (CMapArrangeHeightProgress::IDD);
	ms_pkProgressDialog->Init();
	ms_pkProgressDialog->CenterWindow();
	ms_pkProgressDialog->ShowWindow (TRUE);
}

void CMapOutdoorAccessor::__HideProgressDialog()
{
	if (!ms_pkProgressDialog)
	{
		return;
	}

	ms_pkProgressDialog->ShowWindow (SW_HIDE);
}

void CMapOutdoorAccessor::__DestroyProgressDialog()
{
	if (ms_pkProgressDialog)
	{
		delete ms_pkProgressDialog;
	}
	ms_pkProgressDialog = nullptr;
}

void CMapOutdoorAccessor::main_ArrangeTerrainHeight (void* pv)
{
	if (!ms_pkProgressDialog)
	{
		return;
	}

	for (int i = 0; i < AROUND_AREA_NUM; ++i)
	{
		CTerrainAccessor * pTerrainAccessor;
		if (!ms_pThis->GetTerrainPointer (i, (CTerrain**) &pTerrainAccessor))
		{
			ms_pkProgressDialog->AddLine ("%d/%d Skip\n", i + 1, AROUND_AREA_NUM);
			continue;
		}

		WORD wx, wy;
		pTerrainAccessor->GetCoordinate (&wx, &wy);

		int x, y;
		float afHeightMap[CTerrain::HEIGHTMAP_RAW_XSIZE * CTerrain::HEIGHTMAP_RAW_YSIZE];
		BOOL abObjectHeightFound[CTerrain::HEIGHTMAP_RAW_XSIZE * CTerrain::HEIGHTMAP_RAW_YSIZE];

		for (x = 0; x < CTerrain::HEIGHTMAP_RAW_XSIZE; ++x)
			for (y = 0; y < CTerrain::HEIGHTMAP_RAW_YSIZE; ++y)
			{
				float fxLocalPos = float ((x - 1) * CTerrain::CELLSCALE);
				float fyLocalPos = float ((y - 1) * CTerrain::CELLSCALE);
				float fxGlobalPos = (wx * CTerrain::TERRAIN_XSIZE) + fxLocalPos;
				float fyGlobalPos = (wy * CTerrain::TERRAIN_YSIZE) + fyLocalPos;

				afHeightMap[ (x - 1) + (y - 1)*CTerrain::HEIGHTMAP_RAW_XSIZE] = ms_pThis->GetHeight (fxGlobalPos, fyGlobalPos);

				CCullingManager & rkCullingMgr = CCullingManager::Instance();
				Vector3d aVector3d (fxGlobalPos, -fyGlobalPos, 0.0f);
				FGetDungeonObjectHeight kGetObjHeight (fxGlobalPos, fyGlobalPos);
				RangeTester<FGetDungeonObjectHeight> kRangeTester_kGetObjHeight (&kGetObjHeight);
				rkCullingMgr.PointTest2d (aVector3d, &kRangeTester_kGetObjHeight);
				abObjectHeightFound[ (x - 1) + (y - 1)*CTerrain::HEIGHTMAP_RAW_XSIZE] = kGetObjHeight.m_bHeightFound;
			}

		for (x = 0; x < CTerrain::HEIGHTMAP_RAW_XSIZE; ++x)
			for (y = 0; y < CTerrain::HEIGHTMAP_RAW_YSIZE; ++y)
			{
				float fChangingHeight = 0.0f;
				if (abObjectHeightFound[ (x - 1) + (y - 1)*CTerrain::HEIGHTMAP_RAW_XSIZE])
				{
					fChangingHeight = afHeightMap[ (x - 1) + (y - 1) * CTerrain::HEIGHTMAP_RAW_XSIZE];
				}
				else
				{
					for (int i = 0; i < 3; ++i)
						for (int j = 0; j < 3; ++j)
						{
							if (x + i - 2 <= 0 || y + j - 2 <= 0)
							{
								continue;
							}
							if (x + i - 2 >= CTerrain::HEIGHTMAP_RAW_XSIZE - 1 || y + j - 2 >= CTerrain::HEIGHTMAP_RAW_YSIZE - 1)
							{
								continue;
							}

							if (abObjectHeightFound[ (x + i - 2) + (y + j - 2)*CTerrain::HEIGHTMAP_RAW_XSIZE])
							{
								fChangingHeight = max (fChangingHeight, afHeightMap[ (x + i - 2) + (y + j - 2) * CTerrain::HEIGHTMAP_RAW_XSIZE]);
							}
						}
				}

				if (0.0f != fChangingHeight)
				{
					float fxLocalPos = float ((x - 1) * CTerrain::CELLSCALE);
					float fyLocalPos = float ((y - 1) * CTerrain::CELLSCALE);
					pTerrainAccessor->TerrainPutHeightmap (long (fxLocalPos / 200.0f),
														   long (fyLocalPos / 200.0f),
														   32767 + (fChangingHeight - 16382) * 2,
														   false);
				}
			}

		ms_pkProgressDialog->AddLine ("Completed [%d/%d].\n", i + 1, AROUND_AREA_NUM);
		ms_pkProgressDialog->SetProgress (float (i) / float (AROUND_AREA_NUM) * 100.0f);
	}

	ms_pkProgressDialog->AddLine ("Operation completed.\n");
	LogBox ("[SUCCESS] Terrain height adjustment operation has been completed.");

	ms_pThis->SetTerrainModified();
	ms_pThis->__HideProgressDialog();

	CMainFrame * pFrame = (CMainFrame*)AfxGetMainWnd();
	CWorldEditorView * pView = (CWorldEditorView*)pFrame->GetActiveView();
	pView->Unlock();
}
