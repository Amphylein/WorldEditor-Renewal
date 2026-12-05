#include "StdAfx.h"
#include "SceneMap.h"
#include <afxdlgs.h>
#include <filesystem>
#include <fstream>
#include <cmath>
#include <memory>
#include <algorithm>
#include "../../EterGrnLib/ThingInstance.h"
#include "../../EterGrnLib/Thing.h"
#include "../../EterLib/ResourceManager.h"
#include "../DataCtrl/MapCompilerLauncher.h"
#include "../../GameLib/Property.h"

// Test Code
#include "../WorldEditor.h"
#include "../WorldEditorDoc.h"
#include "../WorldEditorView.h"
#include "../MainFrm.h"
#include "../DataCtrl/ShadowRenderHelper.h"
#include "../DataCtrl/MapAccessorOutdoor.h"
#include "../../EterLib/Camera.h"
#include "../DataCtrl/MapAccessorTerrain.h"
#include "../DataCtrl/NonPlayerCharacterInfo.h"
#include "../../MilesLib/SoundManager.h"
#include "../DataCtrl/MiniMapRenderHelper.h"

struct FGetPortalID
{
	float m_fRequestX, m_fRequestY;
	std::set<int> m_kSet_iPortalID;
	FGetPortalID (float fRequestX, float fRequestY)
	{
		m_fRequestX = fRequestX;
		m_fRequestY = fRequestY;
	}
	void operator() (CGraphicObjectInstance * pObject)
	{
		for (int i = 0; i < PORTAL_ID_MAX_NUM; ++i)
		{
			int iID = pObject->GetPortal (i);
			if (0 == iID)
			{
				break;
			}

			m_kSet_iPortalID.insert (iID);
		}
	}
};

void CSceneMap::OnUpdate()
{
	//	CCullingManager::Instance().Process();
	//	CCullingManager::Instance().Update();

	CEffectManager::Instance().Update();
    if (m_physicsBridge.Ready() && m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration()) {
        StopPlaytest(false);m_physicsBridge.Reset();
    }
    PollPlaytestBuild();
    UpdatePlaytest();
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	m_CursorRenderer.SetCenterPosition (pv3Position);
	m_CursorRenderer.SetCursorPosition (m_vecMouseMapIntersectPosition);

    if (!m_pMapManagerAccessor->UpdateMap(pv3Position.x,pv3Position.y,pv3Position.z)) {
        if (m_physicsBridge.Ready() || m_playActive || m_playBuildProcess) {
            m_pMapManagerAccessor->InvalidatePhysicsSnapshot();
            StopPlaytest(false);m_physicsBridge.Reset();
        }
        return; // no brush mutation or selection refresh against wrong slots
    }
	if(!m_playActive)m_pMapManagerAccessor->UpdateEditing();
	m_pMapManagerAccessor->UpdateAroundAmbience (pv3Position.x, -pv3Position.y, pv3Position.z);

	const TOutdoorMapCoordinate & c_rCurCoordinate = m_pMapAccessor->GetCurCoordinate();
	if (c_rCurCoordinate.m_sTerrainCoordX != m_kPrevCoordinate.m_sTerrainCoordX ||
											 c_rCurCoordinate.m_sTerrainCoordY != m_kPrevCoordinate.m_sTerrainCoordY)
	{
		m_pMapAccessor->VisibleMarkedArea();
		m_kPrevCoordinate = c_rCurCoordinate;
	}

	CCamera * pMainCamera = CCameraManager::Instance().GetCurrentCamera();
	const D3DXVECTOR3 & c_rv3CameraDirection = pMainCamera->GetView();
	const D3DXVECTOR3 & c_rv3CameraUp = pMainCamera->GetUp();
	CSoundManager::Instance().SetPosition (pv3Position.x, pv3Position.y, pv3Position.z);
	CSoundManager::Instance().SetDirection (c_rv3CameraDirection.x, c_rv3CameraDirection.y, c_rv3CameraDirection.z, c_rv3CameraUp.x, c_rv3CameraUp.y, c_rv3CameraUp.z);
	CSoundManager::Instance().Update();

	// TerrainDecal
	{
		static float s_fWidth = 500.0f;
		static float s_fHeight = 500.0f;

		D3DXVECTOR3 v3Tangent (0.0f, 1.0f, 0.0f);

		m_aConpasTerrainDecal.SetMapOutdoor (&m_pMapManagerAccessor->GetMapOutdoorRef());
		m_aConpasTerrainDecal.Make (D3DXVECTOR3 (pv3Position.x, pv3Position.y, m_pMapManagerAccessor->GetHeight (pv3Position.x, fabs (pv3Position.y)) + 0.25f), D3DXVECTOR3 (0.0f,
									0.0f, 1.0f), v3Tangent, s_fWidth, s_fHeight, 1000.0f);
	}
	/*
		{
			CCullingManager & rkCullingMgr = CCullingManager::Instance();
			FGetPortalID kGetPortalID(pv3Position.x, pv3Position.y);

			Vector3d aVector3d;
			aVector3d.Set(pv3Position.x, pv3Position.y, 0.0f);

			Vector3d toTop;
			toTop.Set(0, 0, 25000.0f);

			rkCullingMgr.ForInRay(aVector3d, toTop, &kGetPortalID);

			std::set<int>::iterator itor = kGetPortalID.m_kSet_iPortalID.begin();
			for (; itor != kGetPortalID.m_kSet_iPortalID.end(); ++itor)
			{
				int iID = *itor;
			}
		}

	*/
}

void CSceneMap::OnRender (BOOL bClear)
{
	if (!m_playActive && m_bTerrainShadowMapUpdateNeeded)
	{
        if (!m_pMapManagerAccessor->IsMapReady() || !m_pMapAccessor->CanEditResidentSlots() ||
            m_pMapAccessor->HasUnresolvedLoadFailure()) {
            m_bTerrainShadowMapUpdateNeeded=false;
            LogBox("[ERROR] Shadow/minimap generation refused: map save/load state is unresolved.");
            return;
        }

		//CCameraManager::Instance().GetCurrentCamera()->SetEye(D3DXVECTOR3(2 * CTerrainImpl::TERRAIN_XSIZE, -CTerrainImpl::TERRAIN_YSIZE * 2, 100000));
		//CCameraManager::Instance().GetCurrentCamera()->SetTarget(D3DXVECTOR3(2 * CTerrainImpl::TERRAIN_XSIZE, -CTerrainImpl::TERRAIN_YSIZE * 2, 20000));

		CTerrainAccessor * pTerrainAccessor;
		if (!m_pMapAccessor->GetTerrainPointer (4, (CTerrain**) &pTerrainAccessor))
		{
			return;
		}


		short wX, wY;
		m_pMapAccessor->GetTerrainCount (&wX, &wY);

		WORD wOx, wOy;
		pTerrainAccessor->GetCoordinate (&wOx, &wOy);

		for (short x = 0; x < wX; x++)
		{
			for (short y = 0; y < wY; y++)
			{

				//CCameraManager::Instance().GetCurrentCamera()->SetEye(D3DXVECTOR3(x * CTerrainImpl::TERRAIN_XSIZE + 1, -CTerrainImpl::TERRAIN_YSIZE * y - 1, 100000));
				//CCameraManager::Instance().GetCurrentCamera()->SetTarget(D3DXVECTOR3(x * CTerrainImpl::TERRAIN_XSIZE + 1, -CTerrainImpl::TERRAIN_YSIZE * y - 1, 20000));
				CMainFrame * pFrame = (CMainFrame*)AfxGetMainWnd();
				CWorldEditorView * pView = (CWorldEditorView*)pFrame->GetActiveView();
				D3DXVECTOR3 v3Target = CCameraManager::Instance().GetCurrentCamera()->GetTarget();
                if (!m_pMapManagerAccessor->UpdateMap((float)(x * CTerrainImpl::TERRAIN_XSIZE),
                    -(float)(y * CTerrainImpl::TERRAIN_YSIZE),0.0f)) {
                    m_bTerrainShadowMapUpdateNeeded=false;
                    LogBoxf("[ERROR] Shadow/minimap generation stopped: sector (%d,%d) unavailable.",x,y);
                    return;
                }
                const auto& actual=m_pMapAccessor->GetCurCoordinate();
                if (actual.m_sTerrainCoordX!=x || actual.m_sTerrainCoordY!=y) {
                    m_bTerrainShadowMapUpdateNeeded=false;
                    LogBox("[ERROR] Shadow/minimap generation stopped: wrong active sector.");
                    return;
                }
				m_pMapManagerAccessor->SetTerrainModified();
				pView->UpdateTargetPosition ((float) (x * CTerrainImpl::TERRAIN_XSIZE) - v3Target.x, - (float) (y * CTerrainImpl::TERRAIN_YSIZE) - v3Target.y);

				m_pMapManagerAccessor->UpdateTerrainShadowMap();
				m_pMapManagerAccessor->ReloadTerrainShadowTexture();
				m_pMapManagerAccessor->SaveMiniMap();
				SaveMiniMapWithMonsterAreaInfo();
			}
		}


		//pTerrainAccessor->SetCoordinate(wOx, wOy);

		m_bTerrainShadowMapUpdateNeeded = false;
	}

	if (bClear)
	{
		CScreen::SetClearColor (m_ClearColor.r, m_ClearColor.g, m_ClearColor.b);
		CScreen::Clear();
	}

	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	if (m_bShadowRenderingOn)
	{
		m_pMapAccessor->BeginRenderCharacterShadowToTexture();

		if (m_bCharacterRenderingOn)
		{
			OnRenderCharacter();
		}

		m_pMapAccessor->EndRenderCharacterShadowToTexture();
	}

	//CCullingManager::Instance().Process();	// FIXME : 그림자 맵에 그림자가 안 그려져서 컬링을 하지 않았다. [cronan]

	///////////////////////////////////////////////////////////////
	// Render Map
	m_pMapAccessor->RenderSky();
	m_pMapAccessor->RenderBeforeLensFlare();
	m_pMapAccessor->RenderCloud();

	// Environment 적용 부분
	m_pMapManagerAccessor->RefreshEnvironmentData();
	m_pMapManagerAccessor->BeginEnvironment();
	{
		m_pMapAccessor->SetInverseViewAndDynamicShaodwMatrices();

		SetDiffuseOperation();
		if (m_bObjectRenderingOn)
		{
			m_pMapAccessor->RenderArea();
			CSpeedTreeForestDirectX9::Instance().Render();
		}

		if (m_bTerrainRenderingOn)
		{
			m_pMapAccessor->RenderTerrain();
		}

		if (m_bGuildAreaRenderingOn)
		{
			m_pMapAccessor->RenderMarkedArea();
		}

		if (m_bCharacterRenderingOn)
		{
			OnRenderCharacter();
		}

		if (m_bWaterRenderingOn)
		{
			m_pMapAccessor->RenderWater();
		}

		if (m_bObjectRenderingOn)
		{
			// Start Dungeon Rendering - Without Environment
			SetDiffuseOperation();
			STATEMANAGER.SetTextureStageState (1, D3DTSS_COLORARG1,	D3DTA_TEXTURE);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_COLORARG2,	D3DTA_CURRENT);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_COLOROP,	D3DTOP_MODULATE);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAARG1,	D3DTA_TEXTURE);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAARG2,	D3DTA_CURRENT);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAOP,	D3DTOP_MODULATE);
			m_pMapAccessor->RenderDungeon();
			STATEMANAGER.SetTextureStageState (1, D3DTSS_COLOROP,	D3DTOP_DISABLE);
			STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAOP,	D3DTOP_DISABLE);
			STATEMANAGER.SetTexture (0, NULL);
			STATEMANAGER.SetTexture (1, NULL);
			// End Dungeon Rendering - Without Environment
		}

		// AMPHY_EMBEDDED_GR2_FX_PASS: opaque depth is ready; draw alpha/additive world meshes.
		if (m_bObjectRenderingOn)
		{
			SetDiffuseOperation();
			m_pMapAccessor->RenderBlendArea();
		}
		m_pMapAccessor->RenderEffect();
	}

	m_pMapManagerAccessor->EndEnvironment();
	// Environment 적용부분 끝

	if (!m_playActive && EDITING_MODE_ATTRIBUTE == m_iEditingMode)
	{
		OnRenderSceneAttribute();
	}

	if (m_bObjectCollisionRenderingOn)
	{
		OnRenderObjectCollision();
	}

	m_pMapAccessor->RenderAfterLensFlare();
	m_pMapAccessor->RenderScreenFiltering();

	CEffectManager::Instance().Render();

	//////////////////////////////////////
	if(!m_playActive) switch (m_iEditingMode)
	{
		case EDITING_MODE_TERRAIN:
		case EDITING_MODE_ATTRIBUTE:
			OnRenderTerrainEditingArea();
			break;

		case EDITING_MODE_OBJECT:
			OnRenderSelectedObject();
			OnRenderObjectSettingArea();
			break;
	}

	SetColorOperation();
	if(m_playActive)RenderPlaytest();
	else { OnRenderCenterCursor(); RenderSelectedObject(); }

	static bool s_bSnow = FALSE;
	if (!s_bSnow)
	{
		m_kSnowEnvironment.Create();
		s_bSnow = TRUE;
	}

	m_kSnowEnvironment.Update (ms_Camera->GetTarget());

	if (m_bCompassOn)
	{
		OnRenderCompass();
	}

	if (m_bMeterGridOn)
	{
		OnRenderMeterGrid();
	}

	if (m_bMapBoundGridOn)
	{
		OnRenderMapBoundGrid();
	}

	if (m_bPatchGridOn)
	{
		OnRenderPatchGrid();
	}
	//////////////////////////////////////

	CEffectInstance::ResetRenderingEffectCount();
}

void CSceneMap::OnRenderUI (float fx, float fy)
{
	int iRenderedPatchNum, iRenderedSplatNum;
	float fSplatRatio;
	std::vector<int>& aVector = m_pMapManagerAccessor->GetRenderedSplatNum (&iRenderedPatchNum, &iRenderedSplatNum, &fSplatRatio);

	std::ostringstream ostr;
	std::ranges::copy (aVector, std::ostream_iterator<int> (ostr, " "));

	char szMsg[128 + 1];

	_snprintf (szMsg, 128, "Number of terrain-applied textures: %d", iRenderedSplatNum);
	m_textInstanceSplatTextureCount.SetValue (szMsg, strlen (szMsg));
	_snprintf (szMsg, 128, "Number of terrain meshes being painted: %d", iRenderedPatchNum);
	m_textInstanceSplatMeshCount.SetValue (szMsg, strlen (szMsg));
	_snprintf (szMsg, 128, "Texture mesh ratio: %f", fSplatRatio);
	m_textInstanceSplatMeshPercentage.SetValue (szMsg, strlen (szMsg));

	D3DXVECTOR3 v3Target = CCameraManager::Instance().GetCurrentCamera()->GetTarget();
	DWORD dwCoordX, dwCoordY, wTerrainCoordX, wTerrainCoordY;;
	PR_FLOAT_TO_INT (v3Target.x, dwCoordX);
	PR_FLOAT_TO_INT (-v3Target.y, dwCoordY);

	wTerrainCoordX = dwCoordX / CTerrainImpl::TERRAIN_XSIZE;
	wTerrainCoordY = dwCoordY / CTerrainImpl::TERRAIN_YSIZE;

	BYTE byTerrainNum;
	m_pMapAccessor->GetTerrainNumFromCoord (wTerrainCoordX, wTerrainCoordY, &byTerrainNum);
	CTerrain * pTerrain;
	m_pMapAccessor->GetTerrainPointer (byTerrainNum, &pTerrain);

	if (!pTerrain)
	{
		return;
	}

	TTerrainSplatPatch & rTerrainSplatPatch = pTerrain->GetTerrainSplatPatch();

	dwCoordX -= wTerrainCoordX * CTerrainImpl::TERRAIN_XSIZE;
	dwCoordY -= wTerrainCoordY * CTerrainImpl::TERRAIN_YSIZE;

	dwCoordX = dwCoordX / (CTerrainImpl::PATCH_XSIZE * CTerrainImpl::CELLSCALE);
	dwCoordY = dwCoordY / (CTerrainImpl::PATCH_YSIZE * CTerrainImpl::CELLSCALE);

	WORD wPatchNum = dwCoordY * CTerrainImpl::PATCH_XCOUNT + dwCoordX;

	std::ostringstream aStream;
	std::vector<std::pair<DWORD, int>> aTilecountVector;

	for (BYTE byTextureIndex = 0; byTextureIndex <= pTerrain->GetTextureSet()->GetTextureCount(); ++byTextureIndex)
	{
		DWORD dwTileCount = rTerrainSplatPatch.PatchTileCount[wPatchNum][byTextureIndex];
		if (dwTileCount > 0)
		{
			aTilecountVector.push_back (std::vector<std::pair<DWORD, BYTE>>::value_type (dwTileCount, (int)byTextureIndex));
		}
	}
	std::ranges::sort (aTilecountVector);

	aStream << "( Total " << aTilecountVector.size() << " sheets ) : ";
	std::vector<std::pair<DWORD, int>>::reverse_iterator aIterator = aTilecountVector.rbegin();
	while (aTilecountVector.rend() != aIterator)
	{
		std::pair<DWORD, int> aPair = *aIterator;

		aStream << aPair.second << "(" << aPair.first << "), ";
		++aIterator;
	}

	_snprintf (szMsg, 128, "Current patch texture usage %s", aStream.str().c_str());
	m_textInstancePatchSplatTileCount.SetValue (szMsg, strlen (szMsg));

	std::ostringstream aStream2, aStream3;

	for (DWORD dwPatchCoordY = 0; dwPatchCoordY < CTerrainImpl::PATCH_YCOUNT; ++dwPatchCoordY)
	{
		for (DWORD dwPatchCoordX = 0; dwPatchCoordX < CTerrainImpl::PATCH_XCOUNT; ++dwPatchCoordX)
		{
			WORD wPatchIndex = dwPatchCoordY * CTerrainImpl::PATCH_XCOUNT + dwPatchCoordX;
			if (rTerrainSplatPatch.PatchTileCount[wPatchIndex][0] > 0)
				aStream2 << " : ( " <<
						 dwPatchCoordX * CTerrainImpl::PATCH_XSIZE * 2 + wTerrainCoordX * CTerrainImpl::XSIZE * 2 << ", " <<
						 dwPatchCoordY * CTerrainImpl::PATCH_YSIZE * 2 + wTerrainCoordY * CTerrainImpl::YSIZE * 2 << " )";
			for (DWORD dwi = 1; dwi < pTerrain->GetTextureSet()->GetTextureCount(); ++dwi)
			{
				DWORD dwCount = rTerrainSplatPatch.PatchTileCount[wPatchIndex][dwi];
				if (dwCount > 0 && dwCount < 51)
					aStream3 << " : ( " <<
							 dwPatchCoordX * CTerrainImpl::PATCH_XSIZE * 2 + wTerrainCoordX * CTerrainImpl::XSIZE * 2 << ", " <<
							 dwPatchCoordY * CTerrainImpl::PATCH_YSIZE * 2 + wTerrainCoordY * CTerrainImpl::YSIZE * 2 << " )";
			}
		}
	}


	CScreen::SetDiffuseColor (0.0f, 0.0f, 0.0f, 0.3f);
	CScreen::RenderBar2d (fx, fy, fx + 500.0f, fy + 140.0f);

	m_textInstanceSplatTextureCount.SetPosition (fx + 10.0f, fy + 10.0f);
	m_textInstanceSplatTextureCount.Update();
	m_textInstanceSplatTextureCount.Render();
	m_textInstanceSplatMeshCount.SetPosition (fx + 10.0f, fy + 30.0f);
	m_textInstanceSplatMeshCount.Update();
	m_textInstanceSplatMeshCount.Render();
	m_textInstanceSplatMeshPercentage.SetPosition (fx + 10.0f, fy + 50.0f);
	m_textInstanceSplatMeshPercentage.Update();
	m_textInstanceSplatMeshPercentage.Render();
	m_textInstancePatchSplatTileCount.SetPosition (fx + 10.0f, fy + 70.0f);
	m_textInstancePatchSplatTileCount.Update();
	m_textInstancePatchSplatTileCount.Render();

	_snprintf (szMsg, 128, "0 patch location %s", aStream2.str().c_str());
	m_textInstanceTexture0Count.SetValue (szMsg, strlen (szMsg));
	m_textInstanceTexture0Count.SetPosition (fx + 10.0f, fy + 90.0f);
	m_textInstanceTexture0Count.Update();
	m_textInstanceTexture0Count.Render();

	_snprintf (szMsg, 128, "Patch location with fewer than 51 textures %s", aStream3.str().c_str());
	m_textInstanceTexture0Count.SetValue (szMsg, strlen (szMsg));
	m_textInstanceTexture0Count.SetPosition (fx + 10.0f, fy + 110.0f);
	m_textInstanceTexture0Count.Update();
	m_textInstanceTexture0Count.Render();
}

void CSceneMap::OnRenderLightDirection()
{
	const TEnvironmentData * c_pEnvironmentData;
	m_pMapManagerAccessor->GetEnvironmentData (&c_pEnvironmentData);

	SetDiffuseColor (1.0f, 0.0f, 0.0f);
	D3DXVECTOR3 v3Target = CCameraManager::Instance().GetCurrentCamera()->GetTarget();
	RenderLine3d (v3Target.x, v3Target.y, v3Target.z,
				  v3Target.x - c_pEnvironmentData->DirLights[ENV_DIRLIGHT_BACKGROUND].Direction.x * 100000.0f,
				  v3Target.y - c_pEnvironmentData->DirLights[ENV_DIRLIGHT_BACKGROUND].Direction.y * 100000.0f,
				  v3Target.z - c_pEnvironmentData->DirLights[ENV_DIRLIGHT_BACKGROUND].Direction.z * 100000.0f);
}

void CSceneMap::OnRenderMonsterAreaInfo (CMonsterAreaInfo * pMonsterAreaInfo)
{
	long lOriginX, lOriginY;
	pMonsterAreaInfo->GetOrigin (&lOriginX, &lOriginY);
	float fOriginX, fOriginY;
	fOriginX = (float)lOriginX * 100.0f;
	fOriginY = (float)lOriginY * 100.0f;

	float fLeft = (float)pMonsterAreaInfo->GetLeft() * 100.0f;
	float fRight = (float)pMonsterAreaInfo->GetRight() * 100.0f;
	float fTop = - (float)pMonsterAreaInfo->GetTop() * 100.0f;
	float fBottom = - (float)pMonsterAreaInfo->GetBottom() * 100.0f;

	float fHeightScale;
	fHeightScale = m_pMapAccessor->GetHeightScale();

	D3DXVECTOR3 v3Origin (fOriginX, -fOriginY, m_pMapManagerAccessor->GetHeight (fOriginX, fOriginY) + 10.0f);

	RenderLine3d (v3Origin.x, v3Origin.y, v3Origin.z - 100.0f, v3Origin.x, v3Origin.y, v3Origin.z + 100.0f);
	RenderLine3d (v3Origin.x - 100.0f, v3Origin.y, v3Origin.z, v3Origin.x + 100.0f, v3Origin.y, v3Origin.z);
	RenderLine3d (v3Origin.x, v3Origin.y - 100.0f, v3Origin.z, v3Origin.x, v3Origin.y + 100.0f, v3Origin.z);

	float fx, fy, fcurz, fnextz;

	float fGridWidth = (float)CTerrainImpl::CELLSCALE;

	for (fy = fBottom; fy < fTop; fy += fGridWidth)
	{
		fcurz = m_pMapAccessor->GetHeight (fLeft, fy) + 10.0f;
		fnextz = m_pMapAccessor->GetHeight (fLeft, fy + fGridWidth) + 10.0f;
		RenderLine3d (fLeft, fy, fcurz, fLeft, fy + fGridWidth, fnextz);
		fcurz = m_pMapAccessor->GetHeight (fRight, fy) + 10.0f;
		fnextz = m_pMapAccessor->GetHeight (fRight, fy + fGridWidth) + 10.0f;
		RenderLine3d (fRight, fy, fcurz, fRight, fy + fGridWidth, fnextz);
	}
	for (fx = fLeft; fx < fRight; fx += fGridWidth)
	{
		fcurz = m_pMapAccessor->GetHeight (fx, fTop) + 10.0f;
		fnextz = m_pMapAccessor->GetHeight (fx + fGridWidth, fTop) + 10.0f;
		RenderLine3d (fx, fTop, fcurz, fx + fGridWidth, fTop, fnextz);
		fcurz = m_pMapAccessor->GetHeight (fx, fBottom) + 10.0f;
		fnextz = m_pMapAccessor->GetHeight (fx + fGridWidth, fBottom) + 10.0f;
		RenderLine3d (fx, fBottom, fcurz, fx + fGridWidth, fBottom, fnextz);
	}

	// 몬스터 그리기
	CNonPlayerCharacterInfo & rNPCInfo = CNonPlayerCharacterInfo::Instance();
	std::string strMonsterName = "No name";
	if (CMonsterAreaInfo::MONSTERAREAINFOTYPE_MONSTER == pMonsterAreaInfo->GetMonsterAreaInfoType())
	{
		strMonsterName = pMonsterAreaInfo->GetMonsterName();
		if (0 == strMonsterName.compare ("No name"))
		{
			DWORD dwMonsterVID = pMonsterAreaInfo->GetMonsterVID();
			if (dwMonsterVID != 0)
			{
				strMonsterName = rNPCInfo.GetNameByVID (dwMonsterVID);
				if (0 != strMonsterName.compare ("No name"))
				{
					pMonsterAreaInfo->SetMonsterName (strMonsterName);
				}
			}
		}
	}
	else if (CMonsterAreaInfo::MONSTERAREAINFOTYPE_GROUP == pMonsterAreaInfo->GetMonsterAreaInfoType())
	{
		char szFollowerCount[32 + 1];
		_snprintf (szFollowerCount, 32, "%d", pMonsterAreaInfo->GetMonsterGroupFollowerCount());
		strMonsterName = pMonsterAreaInfo->GetMonsterGroupName() +
						 "(Leader:" +
						 pMonsterAreaInfo->GetMonsterGroupLeaderName() +
						 ", Number of minions:" +
						 szFollowerCount +
						 ")";
	}
	DWORD dwMonsterCount = pMonsterAreaInfo->GetMonsterCount();
	D3DXVECTOR2 v2Direction = pMonsterAreaInfo->GetMonsterDirVector();

	D3DXMATRIX matIdentity;
	D3DXMatrixIdentity (&matIdentity);

	std::vector<D3DXVECTOR2> aMonsterNameRenderPositionVector;
	for (DWORD dwCount = 0; dwCount < dwMonsterCount; ++dwCount)
	{
		D3DXVECTOR2 v2Position = pMonsterAreaInfo->GetTempMonsterPos (dwCount) * 100.0f;

		RenderLine3d (v2Position.x, -v2Position.y, m_pMapAccessor->GetHeight (v2Position.x, v2Position.y),
					  v2Position.x, -v2Position.y, m_pMapAccessor->GetHeight (v2Position.x, v2Position.y) + 100.0f);
		RenderLine3d (v2Position.x,
					  -v2Position.y,
					  m_pMapAccessor->GetHeight (v2Position.x, v2Position.y) + 10.0f,
					  v2Position.x + v2Direction.x * 50.0f,
					  -v2Position.y + v2Direction.y * 50.0f,
					  m_pMapAccessor->GetHeight (v2Position.x + v2Direction.x * 50.0f, v2Position.y - v2Direction.y * 50.0f) + 10.0f);
		D3DXVECTOR2 v2NameRenderPos;
		ProjectPosition (v2Position.x, -v2Position.y, m_pMapAccessor->GetHeight (v2Position.x, v2Position.y) + 100.0f, &v2NameRenderPos.x, &v2NameRenderPos.y);
		aMonsterNameRenderPositionVector.push_back (v2NameRenderPos);
	}

	CMainFrame * pFrame = (CMainFrame*)AfxGetMainWnd();
	CWorldEditorView * pView = (CWorldEditorView*)pFrame->GetActiveView();

	CRect Rect;
	pView->GetClientRect (&Rect);

	STATEMANAGER.SaveTransform (D3DTS_VIEW, &matIdentity);
	STATEMANAGER.SaveTransform (D3DTS_WORLD, &matIdentity);
	SetOrtho2D (Rect.Width(), Rect.Height(), 400.0f);
	char szMsg[128 + 1];

	_snprintf (szMsg, 128, "%s", strMonsterName.c_str());
	m_textInstanceMonsterInfo.SetValue (szMsg, strlen (szMsg));
	for (DWORD dwMonCount = 0; dwMonCount < dwMonsterCount; ++dwMonCount)
	{
		D3DXVECTOR2 v2NameRenderPos = aMonsterNameRenderPositionVector[dwMonCount];
		m_textInstanceMonsterInfo.SetPosition (v2NameRenderPos.x, v2NameRenderPos.y);
		m_textInstanceMonsterInfo.Update();
		m_textInstanceMonsterInfo.Render();

	}
	SetPerspective (ms_fFieldOfView, ms_fAspect, ms_fNearY, ms_fFarY);
	STATEMANAGER.RestoreTransform (D3DTS_VIEW);
	STATEMANAGER.RestoreTransform (D3DTS_WORLD);
}

void CSceneMap::OnRenderSceneAttribute()
{
	STATEMANAGER.SaveRenderState (D3DRS_ALPHABLENDENABLE, TRUE);
	STATEMANAGER.SaveRenderState (D3DRS_SRCBLEND, D3DBLEND_SRCALPHA);
	STATEMANAGER.SaveRenderState (D3DRS_DESTBLEND, D3DBLEND_INVSRCALPHA);
	m_pMapManagerAccessor->RenderAttr();
	STATEMANAGER.RestoreRenderState (D3DRS_ALPHABLENDENABLE);
	STATEMANAGER.RestoreRenderState (D3DRS_SRCBLEND);
	STATEMANAGER.RestoreRenderState (D3DRS_DESTBLEND);

	SetColorOperation();
	SetDiffuseColor (1.0f, 1.0f, 1.0f);
	CMonsterAreaInfo * pMonsterAreaInfo;
	if (m_pMapManagerAccessor->ShowAllMonsterAreaInfo())
	{
		DWORD dwMonsterAreaCount = m_pMapManagerAccessor->GetMonsterAreaInfoCount();
		for (DWORD dwIndex = 0; dwIndex < dwMonsterAreaCount; ++dwIndex)
		{
			if (!m_pMapManagerAccessor->GetMonsterAreaInfoFromVectorIndex (dwIndex, &pMonsterAreaInfo))
			{
				continue;
			}
			if (pMonsterAreaInfo == m_pMapManagerAccessor->GetSelectedMonsterAreaInfo())
			{
				continue;
			}
			OnRenderMonsterAreaInfo (pMonsterAreaInfo);
		}
	}
	if (m_pMapManagerAccessor->GetSelectedMonsterAreaInfo())
	{
		SetDiffuseColor (1.0f, 0.0f, 1.0f);
		m_textInstanceMonsterInfo.SetColor (1.0f, 0.0f, 1.0f);
		OnRenderMonsterAreaInfo (m_pMapManagerAccessor->GetSelectedMonsterAreaInfo());
		SetDiffuseColor (1.0f, 1.0f, 1.0f);
		m_textInstanceMonsterInfo.SetColor (1.0f, 1.0f, 1.0f);
	}
}

void CSceneMap::OnRenderEnvironmentMap()
{
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	// Save transformation matrices of the device.
	D3DXMATRIX matProj, matView;
	STATEMANAGER.SaveTransform (D3DTS_VIEW, &matView);
	STATEMANAGER.SaveTransform (D3DTS_PROJECTION, &matProj);

	// Store the current back buffer and z-buffer.
	LPDIRECT3DSURFACE9 pBackBuffer, pZBuffer;
	ms_lpd3dDevice->GetRenderTarget (0, &pBackBuffer);
	ms_lpd3dDevice->GetDepthStencilSurface (&pZBuffer);

	// Use 90-degree field of view in the projection.
	D3DXMatrixPerspectiveFovRH (&matProj, D3DX_PI / 2, 1.0f, 0.0f, 10000.0f);
	STATEMANAGER.SetTransform (D3DTS_PROJECTION, &matProj);

	// Loop through the six faces of the cube map.
	for (DWORD i = 0; i < 6; i++)
	{
		// Standard view that will be overridden below.
		D3DXVECTOR3 vEnvEyePt = CCameraManager::Instance().GetCurrentCamera()->GetTarget();
		D3DXVECTOR3 vLookatPt, vUpVec;

		// 우리는 오른손 좌표계이므로 y, z를 바꾼다..
		switch (i)
		{
			case D3DCUBEMAP_FACE_POSITIVE_X:
				vLookatPt = D3DXVECTOR3 (1.0f, 0.0f, 0.0f) + vEnvEyePt;
				vUpVec    = D3DXVECTOR3 (0.0f, 0.0f, 1.0f);
				break;
			case D3DCUBEMAP_FACE_NEGATIVE_X:
				vLookatPt = D3DXVECTOR3 (-1.0f, 0.0f, 0.0f) + vEnvEyePt;
				vUpVec    = D3DXVECTOR3 (0.0f, 0.0f, 1.0f);
				break;
			case D3DCUBEMAP_FACE_POSITIVE_Y:
				vLookatPt = D3DXVECTOR3 (0.0f, 0.0f, 1.0f) + vEnvEyePt;
				vUpVec    = D3DXVECTOR3 (0.0f, -1.0f, 0.0f);
				break;
			case D3DCUBEMAP_FACE_NEGATIVE_Y:
				vLookatPt = D3DXVECTOR3 (0.0f, 0.0f, -1.0f) + vEnvEyePt;
				vUpVec    = D3DXVECTOR3 (0.0f, 1.0f, 0.0f);
				break;
			case D3DCUBEMAP_FACE_POSITIVE_Z:
				vLookatPt = D3DXVECTOR3 (0.0f, 1.0f, 0.0f) + vEnvEyePt;
				vUpVec    = D3DXVECTOR3 (0.0f, 0.0f, 1.0f);
				break;
			case D3DCUBEMAP_FACE_NEGATIVE_Z:
				vLookatPt = D3DXVECTOR3 (0.0f, -1.0f, 0.0f) + vEnvEyePt;
				vUpVec    = D3DXVECTOR3 (0.0f, 0.0f, 1.0f);
				break;
		}

		D3DXMatrixLookAtRH (&matView, &vEnvEyePt, &vLookatPt, &vUpVec);
		STATEMANAGER.SetTransform (D3DTS_VIEW, &matView);

		//Get pointer to surface in order to render to it.
		LPDIRECT3DSURFACE9 pFace = NULL;
		ms_lpd3dDevice->SetRenderTarget (0, pFace);
		ms_lpd3dDevice->SetDepthStencilSurface(pZBuffer);

		if (FAILED (ms_lpd3dDevice->Clear (0L,
										   NULL,
										   D3DCLEAR_TARGET | D3DCLEAR_ZBUFFER, D3DCOLOR_XRGB (0, 0, 0), 1.0f, 0)))
		{
		}

		pFace->Release();

		ms_lpd3dDevice->BeginScene();

		//////////////////////////////////////////////////////////////////////////

		m_pMapAccessor->RenderSky();
		m_pMapAccessor->RenderBeforeLensFlare();
		m_pMapAccessor->RenderArea();
		m_pMapAccessor->RenderTerrain();

		if (m_bCharacterRenderingOn)
		{
			OnRenderCharacter();
		}

		m_pMapAccessor->RenderAfterLensFlare();
		//////////////////////////////////////////////////////////////////////////

		ms_lpd3dDevice->EndScene();
	}

	ms_lpd3dDevice->SetRenderTarget (0, pBackBuffer);
	ms_lpd3dDevice->SetDepthStencilSurface(pZBuffer);
	pBackBuffer->Release();
	pZBuffer->Release();

	// Restore the original transformation matrices.
	STATEMANAGER.RestoreTransform (D3DTS_VIEW);
	STATEMANAGER.RestoreTransform (D3DTS_PROJECTION);
}

void CSceneMap::OnRenderMeterGrid()
{
	STATEMANAGER.SetTransform (D3DTS_WORLD, &GetIdentityMatrix());
	SetDiffuseOperation();
	SetDiffuseColor (1.0f, 1.0f, 1.0f);

	STATEMANAGER.SetRenderState (D3DRS_FOGENABLE, FALSE);
	STATEMANAGER.SetRenderState (D3DRS_ALPHABLENDENABLE, TRUE);
	STATEMANAGER.SetRenderState (D3DRS_LIGHTING, FALSE);
	STATEMANAGER.SetTexture (0, NULL);
	STATEMANAGER.SetTexture (1, NULL);
	STATEMANAGER.SetTextureStageState (0, D3DTSS_COLORARG1,	D3DTA_DIFFUSE);
	STATEMANAGER.SetTextureStageState (0, D3DTSS_COLOROP,	D3DTOP_SELECTARG1);
	STATEMANAGER.SetTextureStageState (0, D3DTSS_ALPHAOP,	D3DTOP_DISABLE);
	STATEMANAGER.SetTextureStageState (1, D3DTSS_COLOROP,	D3DTOP_DISABLE);
	STATEMANAGER.SetTextureStageState (1, D3DTSS_ALPHAOP,	D3DTOP_DISABLE);

	long viewradius;
	float fHeightScale;

	viewradius			= m_pMapAccessor->GetViewRadius();
	fHeightScale		= m_pMapAccessor->GetHeightScale();

	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	float GridInterval = 1000;

	long GridMinX = (((long) (pv3Position.x) / CTerrainImpl::CELLSCALE) - viewradius / 2) * CTerrainImpl::CELLSCALE / GridInterval;
	long GridMinY = (((long) (-pv3Position.y) / CTerrainImpl::CELLSCALE) - viewradius / 2) * CTerrainImpl::CELLSCALE / GridInterval;
	long GridMaxX = (((long) (pv3Position.x) / CTerrainImpl::CELLSCALE) + viewradius / 2) * CTerrainImpl::CELLSCALE / GridInterval;
	long GridMaxY = (((long) (-pv3Position.y) / CTerrainImpl::CELLSCALE) + viewradius / 2) * CTerrainImpl::CELLSCALE / GridInterval;

	float fx, fy, fcurz, fnextz;
	long i, j;
	for (i = GridMinX; i <= GridMaxX; ++i)
	{
		fx = (float)i * GridInterval;
		for (j = GridMinY; j < GridMaxY; ++j)
		{
			fy = (float)j * GridInterval;
			fcurz = m_pMapAccessor->GetHeight (fx, fy) + 10.0f;
			fnextz = m_pMapAccessor->GetHeight (fx, fy + GridInterval) + 10.0f;
			if (0 == i % 10)
			{
				SetDiffuseColor (1.0f, 1.0f, 0.0f);
				RenderLine3d (fx, -fy, fcurz, fx, -fy - GridInterval, fnextz);
				SetDiffuseColor (1.0f, 1.0f, 1.0f);
			}
			else if (0 == i % 5)
			{
				SetDiffuseColor (1.0f, 0.0f, 1.0f);
				RenderLine3d (fx, -fy, fcurz, fx, -fy - GridInterval, fnextz);
				SetDiffuseColor (1.0f, 1.0f, 1.0f);
			}
			else
			{
				RenderLine3d (fx, -fy, fcurz, fx, -fy - GridInterval, fnextz);
			}
		}
	}

	for (j = GridMinY; j <= GridMaxY; ++j)
	{
		fy = (float) j * GridInterval;

		for (i = GridMinX; i < GridMaxX; ++i)
		{
			fx = (float)i * GridInterval;
			fcurz = m_pMapAccessor->GetHeight (fx, fy) + 10.0f;
			fnextz = m_pMapAccessor->GetHeight (fx + GridInterval, fy) + 10.0f;
			if (0 == j % 10)
			{
				SetDiffuseColor (1.0f, 1.0f, 0.0f);
				RenderLine3d (fx, -fy, fcurz, fx + GridInterval, -fy, fnextz);
				SetDiffuseColor (1.0f, 1.0f, 1.0f);
			}
			else if (0 == j % 5)
			{
				SetDiffuseColor (1.0f, 0.0f, 1.0f);
				RenderLine3d (fx, -fy, fcurz, fx + GridInterval, -fy, fnextz);
				SetDiffuseColor (1.0f, 1.0f, 1.0f);
			}
			else
			{
				RenderLine3d (fx, -fy, fcurz, fx + GridInterval, -fy, fnextz);
			}
		}
	}
}

void CSceneMap::OnRenderPatchGrid()
{
	STATEMANAGER.SetTransform (D3DTS_WORLD, &GetIdentityMatrix());
	SetDiffuseOperation();
	SetDiffuseColor (1.0f, 0.0f, 1.0f);

	long viewradius;
	float fHeightScale;
	viewradius			= m_pMapAccessor->GetViewRadius();
	fHeightScale		= m_pMapAccessor->GetHeightScale();

	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	float fx, fy, fcurz, fnextz;
	long i, j;

	WORD wGridWidth = CTerrainImpl::PATCH_XSIZE;
	float fGridWidth = (float) (wGridWidth * CTerrainImpl::CELLSCALE);

	long lMapGridMinX = (((long)pv3Position.x) / CTerrainImpl::CELLSCALE - viewradius) / wGridWidth * wGridWidth;
	long lMapGridMaxX = (((long)pv3Position.x) / CTerrainImpl::CELLSCALE + viewradius) / wGridWidth * wGridWidth;
	long lMapGridMinY = (- ((long)pv3Position.y) / CTerrainImpl::CELLSCALE - viewradius) / wGridWidth * wGridWidth;
	long lMapGridMaxY = (- ((long)pv3Position.y) / CTerrainImpl::CELLSCALE + viewradius) / wGridWidth * wGridWidth;

	for (i = lMapGridMinX; i <= lMapGridMaxX; i += wGridWidth)
	{
		fx = (float)i * CTerrainImpl::CELLSCALE;
		for (j = lMapGridMinY; j <= lMapGridMaxY; j += wGridWidth)
		{
			fy = (float)j * CTerrainImpl::CELLSCALE;
			fcurz = m_pMapAccessor->GetHeight (fx, fy) + 10.0f;
			fnextz = m_pMapAccessor->GetHeight (fx, fy + fGridWidth) + 10.0f;
			RenderLine3d (fx, -fy, fcurz, fx, -fy - fGridWidth, fnextz);
		}
	}
	for (j = lMapGridMinY; j <= lMapGridMaxY; j += wGridWidth)
	{
		fy = (float)j * CTerrainImpl::CELLSCALE;
		for (i = lMapGridMinX; i <= lMapGridMaxX; i += wGridWidth)
		{
			fx = (float)i * CTerrainImpl::CELLSCALE;
			fcurz = m_pMapAccessor->GetHeight (fx, fy) + 10.0f;
			fnextz = m_pMapAccessor->GetHeight (fx + fGridWidth, fy) + 10.0f;
			RenderLine3d (fx, -fy, fcurz, fx + fGridWidth, -fy, fnextz);
		}
	}
}

void CSceneMap::OnRenderMapBoundGrid()
{
	SetDiffuseOperation();
	STATEMANAGER.SetTransform (D3DTS_WORLD, &GetIdentityMatrix());
	SetDiffuseColor (0.0f, 0.0f, 0.0f);

	STATEMANAGER.SetRenderState (D3DRS_LIGHTING, FALSE);

	long viewradius;
	float fHeightScale;
	viewradius			= m_pMapAccessor->GetViewRadius();
	fHeightScale		= m_pMapAccessor->GetHeightScale();

	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	float fx, fy, fcurz, fnextz;
	long i, j;

	WORD wGridWidth = CTerrainImpl::XSIZE / 4;
	float fGridWidth = (float) (wGridWidth * CTerrainImpl::CELLSCALE);

	long lMapGridMinX = (((long)pv3Position.x) / CTerrainImpl::CELLSCALE - viewradius) / wGridWidth * wGridWidth;
	long lMapGridMaxX = (((long)pv3Position.x) / CTerrainImpl::CELLSCALE + viewradius) / wGridWidth * wGridWidth;
	long lMapGridMinY = (- ((long)pv3Position.y) / CTerrainImpl::CELLSCALE - viewradius) / wGridWidth * wGridWidth;
	long lMapGridMaxY = (- ((long)pv3Position.y) / CTerrainImpl::CELLSCALE + viewradius) / wGridWidth * wGridWidth;

	for (i = lMapGridMinX; i <= lMapGridMaxX; i += wGridWidth)
	{
		fx = (float)i * CTerrainImpl::CELLSCALE;
		for (j = lMapGridMinY; j <= lMapGridMaxY; j += wGridWidth)
		{
			fy = (float)j * CTerrainImpl::CELLSCALE;
			fcurz = m_pMapAccessor->GetHeight (fx, fy) + 10.0f;
			fnextz = m_pMapAccessor->GetHeight (fx, fy + fGridWidth) + 10.0f;
			if (0 == i % CTerrainImpl::XSIZE)
			{
				RenderLine3d (fx, -fy, fcurz, fx, -fy - fGridWidth, fnextz);
			}
			else if (0 == i % (CTerrainImpl::XSIZE / 2))
			{
				SetDiffuseColor (1.0f, 1.0f, 0.0f);
				RenderLine3d (fx, -fy, fcurz, fx, -fy - fGridWidth, fnextz);
				SetDiffuseColor (0.0f, 0.0f, 0.0f);
			}
			else if (0 == i % (CTerrainImpl::XSIZE / 4))
			{
				SetDiffuseColor (1.0f, 0.0f, 0.0f);
				RenderLine3d (fx, -fy, fcurz, fx, -fy - fGridWidth, fnextz);
				SetDiffuseColor (0.0f, 0.0f, 0.0f);
			}
		}
	}
	for (j = lMapGridMinY; j <= lMapGridMaxY; j += wGridWidth)
	{
		fy = (float)j * CTerrainImpl::CELLSCALE;
		for (i = lMapGridMinX; i <= lMapGridMaxX; i += wGridWidth)
		{
			fx = (float)i * CTerrainImpl::CELLSCALE;
			fcurz = m_pMapAccessor->GetHeight (fx, fy) + 10.0f;
			fnextz = m_pMapAccessor->GetHeight (fx + fGridWidth, fy) + 10.0f;
			if (0 == j % CTerrainImpl::YSIZE)
			{
				RenderLine3d (fx, -fy, fcurz, fx + fGridWidth, -fy, fnextz);
			}
			else if (0 == j % (CTerrainImpl::YSIZE / 2))
			{
				SetDiffuseColor (1.0f, 1.0f, 0.0f);
				RenderLine3d (fx, -fy, fcurz, fx + fGridWidth, -fy, fnextz);
				SetDiffuseColor (0.0f, 0.0f, 0.0f);
			}
			else if (0 == j % (CTerrainImpl::YSIZE / 4))
			{
				SetDiffuseColor (1.0f, 0.0f, 0.0f);
				RenderLine3d (fx, -fy, fcurz, fx + fGridWidth, -fy, fnextz);
				SetDiffuseColor (0.0f, 0.0f, 0.0f);
			}
		}
	}
}

void CSceneMap::OnRenderCharacter()
{
    if(m_playActive)return;
	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	SetDiffuseOperation();
	RenderBackGroundCharacter (pv3Position.x, pv3Position.y, pv3Position.z - 100.0f);
}

// W8: editor-local ground controller; no map mutations or legacy height snap.
void CSceneMap::StartPlaytest()
{
    namespace fs=std::filesystem;
    if(m_playActive||m_playBuildProcess||!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady())return;
    if(m_pMapAccessor->HasUnresolvedLoadFailure()) {
        LogBox("[ERROR] Resolve failed sector loads before playtest.");return;
    }
    if(!m_pMapManagerAccessor->IsAbsoluteObjectZ()){
        LogBox("[ERROR] Create or open an explicit Jolt (absolute-z-v1) map. Legacy maps are not converted implicitly.");
        return;
    }
    try {
        const auto dll=AmphyEditor::EnvPath(L"AMPHY_EDITOR_PHYSICS_DLL");
        if(!dll.is_absolute()||!fs::is_regular_file(dll)){
            LogBox("[ERROR] Configure AMPHY_EDITOR_PHYSICS_DLL to the current W8 bridge.");return;
        }
        // Verify the additive play exports before saving or compiling.
        const auto module=LoadLibraryExW(dll.c_str(),nullptr,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_SYSTEM32);
        if(!module){LogBox("[ERROR] Cannot load configured physics DLL.");return;}
        const bool exports=GetProcAddress(module,"AmphyEditorBridgePlayStart")&&GetProcAddress(module,"AmphyEditorBridgePlayStep");
        FreeLibrary(module);
        if(!exports){LogBox("[ERROR] Physics DLL has no W8 playtest exports. Rebuild native tools.");return;}
        if(!m_pMapManagerAccessor->SaveMap()){
            LogBox("[ERROR] Save failed; playtest not started.");return;
        }
        const auto source=fs::canonical(fs::absolute(m_pMapAccessor->GetName()));
        const auto cache=fs::temp_directory_path()/L"AmphyWorldEditor-playtest";
        fs::create_directories(cache);
        // Each run has an exclusively reserved parent, never a previous package.
        fs::path run;
        bool reserved=false;
        for(unsigned int i=0;i<32;++i){
            run=cache/(std::to_wstring(GetCurrentProcessId())+L"-"+std::to_wstring(GetTickCount64())+L"-"+std::to_wstring(i));
            if(fs::create_directory(run)){reserved=true;break;}
        }
        if(!reserved)throw std::runtime_error("Cannot reserve playtest output");
        m_playBuildMap=source;m_playBuildOutput=run/L"package";m_playBuildDll=dll;
        m_playBuildGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();
        m_physicsBridge.Reset();
        std::string error;
        if(!AmphyEditor::StartMapCompiler(source,source/L"collision-bindings.json",m_playBuildOutput,error,&m_playBuildProcess,true)){
            LogBoxf("[ERROR] Playtest compiler: %s",error.c_str());return;
        }
        TraceError("[INFO] Playtest compiling: %s",run.string().c_str());
    } catch(const std::exception& e){LogBoxf("[ERROR] Prepare playtest: %s",e.what());}
}

void CSceneMap::PollPlaytestBuild()
{
    if(!m_playBuildProcess)return;
    const DWORD wait=WaitForSingleObject(m_playBuildProcess,0);
    if(wait==WAIT_TIMEOUT)return;
    DWORD code=1;
    const bool success=wait==WAIT_OBJECT_0 && GetExitCodeProcess(m_playBuildProcess,&code) && code==0;
    CloseHandle(m_playBuildProcess);m_playBuildProcess=nullptr;
    try {
        namespace fs=std::filesystem;
        if(!success){
            LogBoxf("[ERROR] Playtest build failed. Inspect %s", (m_playBuildOutput.parent_path()/L"playtest.log").string().c_str());return;
        }
        if(!m_pMapManagerAccessor->IsMapReady()||!m_pMapManagerAccessor->IsAbsoluteObjectZ()||
           m_playBuildGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration()||
           fs::canonical(fs::absolute(m_pMapAccessor->GetName()))!=m_playBuildMap){
            LogBox("[INFO] Map changed during build; click Playtest again.");return;
        }
        const auto scene=m_playBuildOutput/L"client"/m_playBuildMap.filename()/L"map.amphycol";
        std::string error;
        if(!m_physicsBridge.Open(m_playBuildDll,scene,m_pMapAccessor->GetName(),error,m_playBuildMap)){
            LogBoxf("[ERROR] Playtest scene verification: %s",error.c_str());return;
        }
        if(!m_physicsBridge.PlayAvailable()){
            m_physicsBridge.Reset();LogBox("[ERROR] W8 bridge unavailable.");return;
        }
        m_physicsGeneration=m_playBuildGeneration;
        StartPreparedPlaytest();
    } catch(const std::exception& e){m_physicsBridge.Reset();LogBoxf("[ERROR] Playtest activation: %s",e.what());}
}

void CSceneMap::StartPreparedPlaytest()
{
    if(!m_pMapAccessor||m_pMapAccessor->HasSaveFailure()||m_pMapAccessor->HasUnresolvedLoadFailure()) return;
    if(!ms_Camera)return;
    const auto target=ms_Camera->GetTarget();
    // The usual camera target may be far below a freshly created flat terrain.
    // Prefer the target's floor; when far below terrain use the terrain height.
    short width=0,height=0;
    m_pMapAccessor->GetTerrainCount(&width,&height);
    if(width<=0||height<=0)return;
    const float x=(std::max)(100.0f,(std::min)(float(width)*25600.0f-100.0f,target.x));
    const float y=(std::max)(100.0f,(std::min)(float(height)*25600.0f-100.0f,-target.y));
    const float terrain=m_pMapManagerAccessor->GetHeight(x,y);
    const float floor=std::isfinite(terrain)?(std::max)(target.z,terrain):target.z;
    const float origin[]={x,y,floor+250.0f};
    const float delta[]={0,0,-2000.0f};
    StartPlaytestRay(origin,delta);
}
void CSceneMap::StartPlaytestAt(float x,float y,float floorZ)
{
    // Map-local positive Y, Z is expected floor height, not capsule center.
    // Narrow probe deliberately cannot jump to another floor.
    if(!std::isfinite(x)||!std::isfinite(y)||!std::isfinite(floorZ))return;
    const float origin[]={x,y,floorZ+30.0f};
    const float delta[]={0,0,-60.0f};
    StartPlaytestRay(origin,delta);
}
void CSceneMap::StartPlaytestRay(const float* origin,const float* delta)
{
    if (m_playActive || !m_pMapManagerAccessor || !m_pMapManagerAccessor->IsMapReady() ||
        !m_pMapAccessor || m_pMapAccessor->HasSaveFailure() || m_pMapAccessor->HasUnresolvedLoadFailure() ||
        !m_pMapManagerAccessor->IsAbsoluteObjectZ() || !m_physicsBridge.PlayAvailable() ||
        m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration())
    { LogBox("[ERROR] Playtest requires a current Jolt scene and W8 bridge DLL."); return; }
    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());
    auto* view=frame?frame->GetActiveView():nullptr;
    if(!view||::GetCapture()!=nullptr) return;
    const auto target=ms_Camera->GetTarget();
    if(!m_physicsBridge.PlayStart(origin,delta,m_playState))
    { LogBox("[ERROR] No clear walkable spawn within probe. Check floor Z, slope and capsule clearance."); return; }
    m_playOldEye=ms_Camera->GetEye();m_playOldTarget=target;m_playOldUp=ms_Camera->GetUp();
    m_playActive=true;m_playTick=GetTickCount64();m_playAccumulator=0;
    m_playYaw=0.0f;m_playDistance=715.0f;m_playPitch=0.4324078f;
    m_playFacing=0.0f;m_playMoving=false;m_playInputBlocked=false;
    m_playFasterHeld=m_playSlowerHeld=false;
    LoadPlaytestVisual();
    UpdatePlaytestVisual();
    view->SetFocus();
    FollowPlaytestCamera();
}
void CSceneMap::StopPlaytest(bool restoreCamera)
{
    if(!m_playActive)return;
    m_playActive=false;m_playAccumulator=0;
    EndPlaytestOrbit();
    ClearPlaytestVisual();
    m_playInputBlocked=false;
    if(restoreCamera&&ms_Camera){
        ms_Camera->SetViewParams(m_playOldEye,m_playOldTarget,m_playOldUp);
        UpdateViewMatrix();
    }
}
void CSceneMap::FollowPlaytestCamera()
{
    const D3DXVECTOR3 target(m_playState.x,-m_playState.y,m_playState.z+20.0f);
    const float horizontal=m_playDistance*std::cos(m_playPitch);
    const D3DXVECTOR3 eye(target.x+horizontal*std::sin(m_playYaw),
        target.y+horizontal*std::cos(m_playYaw),target.z+m_playDistance*std::sin(m_playPitch));
    ms_Camera->SetViewParams(eye,target,D3DXVECTOR3(0,0,1));
    UpdateViewMatrix();
}
void CSceneMap::UpdatePlaytest()
{
    if(!m_playActive)return;
    if(!m_pMapManagerAccessor->IsMapReady()||!m_physicsBridge.PlayAvailable()||
       m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration())
    { StopPlaytest(false); return; }
    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());
    auto* view=frame?frame->GetActiveView():nullptr;
    const auto now=GetTickCount64();
    const float dt=(std::min)(0.1f,static_cast<float>(now-m_playTick)*0.001f);
    m_playTick=now;
    if(!view||::GetFocus()!=view->GetSafeHwnd()||
       ::GetForegroundWindow()!=::GetAncestor(view->GetSafeHwnd(),GA_ROOT))
    {EndPlaytestOrbit();m_playAccumulator=0;m_playMoving=false;return;}
    auto key=[](int k){return (::GetAsyncKeyState(k)&0x8000)!=0;};
    if(key(VK_ESCAPE)){StopPlaytest();return;}
    if(m_playInputBlocked){m_playAccumulator=0;m_playMoving=false;UpdatePlaytestVisual();return;}
    const bool faster=key(VK_ADD)||key(VK_OEM_PLUS),slower=key(VK_SUBTRACT)||key(VK_OEM_MINUS);
    if(faster&&!m_playFasterHeld)SetPlaytestSpeed(m_playSpeed+25.0f);
    if(slower&&!m_playSlowerHeld)SetPlaytestSpeed(m_playSpeed-25.0f);
    m_playFasterHeld=faster;m_playSlowerHeld=slower;
    float x=float(key('D')||key(VK_RIGHT))-float(key('A')||key(VK_LEFT));
    float y=float(key('W')||key(VK_UP))-float(key('S')||key(VK_DOWN));
    const float len=std::hypot(x,y);
    const float speed=m_playSpeed*(key(VK_SHIFT)?2.0f:1.0f);
    if(len>0){x*=speed/len;y*=speed/len;}
    m_playYaw=std::remainder(m_playYaw+dt*1.6f*(float(key('E'))-float(key('Q'))),6.28318530718f);
    m_playDistance=(std::max)(120.0f,(std::min)(12000.0f,m_playDistance+dt*(std::max)(700.0f,m_playDistance)* (float(key('F'))-float(key('R')))));
    // Right-handed render view: right = forward cross up, then invert render Y.
    const float c=std::cos(m_playYaw),s=std::sin(m_playYaw);
    const float vx=-x*c-y*s,vy=-x*s+y*c;
    const float oldX=m_playState.x,oldY=m_playState.y;
    bool stepped=false;
    m_playAccumulator=(std::min)(m_playAccumulator+dt,0.1f);
    constexpr float step=1.0f/60.0f;
    while(m_playAccumulator>=step){
        if(!m_physicsBridge.PlayStep(vx,vy,step,m_playState)){
            StopPlaytest();LogBox("[ERROR] Jolt playtest step failed.");return;
        }
        m_playAccumulator-=step;stepped=true;
    }
    if(stepped){
        const float dx=m_playState.x-oldX,dy=m_playState.y-oldY;
        m_playMoving=std::hypot(dx,dy)>0.01f;
        if(m_playMoving)m_playFacing=D3DXToDegree(std::atan2(dx,dy));
    }
    UpdatePlaytestVisual();
    FollowPlaytestCamera();
}
void CSceneMap::SetPlaytestSpeed(float value)
{
    if(std::isfinite(value))m_playSpeed=(std::max)(50.0f,(std::min)(450.0f,value));
}
void CSceneMap::EndPlaytestOrbit()
{
    const HWND owner=m_playCaptureWindow;
    const bool release=m_playOwnCapture;
    m_playOrbit=false;m_playOwnCapture=false;m_playCaptureWindow=nullptr;
    if(release&&owner&&::GetCapture()==owner)::ReleaseCapture();
}
void CSceneMap::PlaytestMouse(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp,bool uiCaptured)
{
    if(!m_playActive)return;
    if(msg==WM_KILLFOCUS||msg==WM_CANCELMODE||msg==WM_CAPTURECHANGED||msg==WM_RBUTTONUP){
        EndPlaytestOrbit();return;
    }
    const POINT p{static_cast<short>(LOWORD(lp)),static_cast<short>(HIWORD(lp))};
    if(msg==WM_RBUTTONDOWN&&!uiCaptured){
        m_playOrbit=true;m_playLastMouse=p;m_playCaptureWindow=hwnd;
        if(!::GetCapture()){::SetCapture(hwnd);m_playOwnCapture=::GetCapture()==hwnd;}
        return;
    }
    if(msg==WM_MOUSEMOVE&&m_playOrbit){
        if(!(wp&MK_RBUTTON)){EndPlaytestOrbit();return;}
        m_playYaw=std::remainder(m_playYaw+float(p.x-m_playLastMouse.x)*0.005f,6.28318530718f);
        m_playPitch=(std::max)(-0.20f,(std::min)(1.35f,m_playPitch+float(p.y-m_playLastMouse.y)*0.005f));
        m_playLastMouse=p;
    }
    if(msg==WM_MOUSEWHEEL&&!uiCaptured){
        const float ticks=float(GET_WHEEL_DELTA_WPARAM(wp))/float(WHEEL_DELTA);
        m_playDistance=(std::max)(120.0f,(std::min)(12000.0f,m_playDistance*std::pow(0.85f,ticks)));
    }
}
void CSceneMap::SetPlaytestModel(const std::string& path)
{
    if(m_playActive||m_playModel==path)return;
    m_playModel=path;
    const auto parent=std::filesystem::path(path).parent_path();
    m_playIdle=path.empty()?"":(parent/"general"/"wait.gr2").string();
    m_playWalk=path.empty()?"":(parent/"general"/"walk.gr2").string();
}
void CSceneMap::ChoosePlaytestModel()
{
    if(m_playActive)return;
    CFileDialog dialog(TRUE,"gr2",nullptr,OFN_FILEMUSTEXIST|OFN_PATHMUSTEXIST|OFN_NOCHANGEDIR,
        "Granny model (*.gr2)|*.gr2||",AfxGetMainWnd());
    if(dialog.DoModal()==IDOK)SetPlaytestModel(static_cast<LPCSTR>(dialog.GetPathName()));
}
void CSceneMap::ClearPlaytestVisual()
{
    if(m_playVisual){m_playVisual->Clear();delete m_playVisual;m_playVisual=nullptr;}
    m_playHasIdle=m_playHasWalk=false;m_playMotion=-1;
}
void CSceneMap::LoadPlaytestVisual()
{
    ClearPlaytestVisual();
    m_playVisualStatus="Capsule fallback";
    if(m_playModel.empty())return;
    // The preview has no collision registration, actor movement or root motion.
    auto load=[](const std::string& path,CGraphicThing::TRef& ref)->CGraphicThing*{
        if(path.empty())return nullptr;
        auto& rm=CResourceManager::Instance();
        if(!rm.IsFileExist(path.c_str()))return nullptr;
        auto* res=rm.GetResourcePointer(path.c_str());
        if(!res||!res->IsType(CGraphicThing::Type()))return nullptr;
        auto* thing=static_cast<CGraphicThing*>(res);
        ref.SetPointer(thing);return thing;
    };
    auto destroy=[](CGraphicThingInstance* p){if(p){p->Clear();delete p;}};
    try {
        CGraphicThing::TRef modelRef;
        auto* model=load(m_playModel,modelRef);
        if(!model||!model->CheckModelIndex(0)||!model->GetModelPointer(0)){
            m_playVisualStatus="Model missing/invalid; using capsule";return;
        }
        std::unique_ptr<CGraphicThingInstance,decltype(destroy)> visual(new CGraphicThingInstance,destroy);
        visual->ReserveModelThing(1);visual->ReserveModelInstance(1);
        visual->RegisterModelThing(0,model);
        if(!visual->SetModelInstance(0,0,0)){m_playVisualStatus="Model instance failed; using capsule";return;}
        CGraphicThing::TRef idleRef,walkRef;
        auto* idle=load(m_playIdle,idleRef);auto* walk=load(m_playWalk,walkRef);
        m_playHasIdle=idle&&idle->CheckMotionIndex(0)&&idle->GetMotionPointer(0);
        m_playHasWalk=walk&&walk->CheckMotionIndex(0)&&walk->GetMotionPointer(0);
        if(m_playHasIdle)visual->RegisterMotionThing(0,idle);
        if(m_playHasWalk)visual->RegisterMotionThing(1,walk);
        visual->Show();
        m_playVisual=visual.release();
        m_playVisualStatus=(m_playHasIdle&&m_playHasWalk)?"GR2 body + idle/walk":"GR2 body; missing animation(s)";
    }catch(const std::exception& e){ClearPlaytestVisual();m_playVisualStatus=std::string("Capsule fallback: ")+e.what();}
}
void CSceneMap::UpdatePlaytestVisual()
{
    if(!m_playVisual)return;
    const float feet=m_playState.z-m_playState.radius-m_playState.halfHeight-m_playState.skin;
    m_playVisual->SetPosition(m_playState.x,-m_playState.y,feet);
    m_playVisual->SetRotation(m_playFacing);
    const int motion=m_playMoving&&m_playHasWalk?1:(m_playHasIdle?0:(m_playHasWalk?1:-1));
    if(motion>=0&&motion!=m_playMotion){
        if(m_playVisual->SetMotion(static_cast<DWORD>(motion),0.15f,0,1.0f))m_playMotion=motion;
    }
    m_playVisual->Transform();
    m_playVisual->Update();
    m_playVisual->Deform();
}
void CSceneMap::RenderPlaytest()
{
    if(!m_playActive)return;
    if(m_playVisual){
        SetDiffuseOperation();
        m_playVisual->Render();
        m_playVisual->BlendRender();
        return;
    }
    const float x=m_playState.x,y=-m_playState.y,z=m_playState.z;
    const float r=m_playState.radius,h=m_playState.halfHeight;
    STATEMANAGER.SetTransform(D3DTS_WORLD,&GetIdentityMatrix());
    SetColorOperation();
    STATEMANAGER.SaveRenderState(D3DRS_ZENABLE,TRUE);
    STATEMANAGER.SaveRenderState(D3DRS_LIGHTING,FALSE);
    STATEMANAGER.SaveRenderState(D3DRS_FOGENABLE,FALSE);
    SetDiffuseColor(0.25f,1.0f,0.45f);
    RenderCircle3d(x,y,z-h,r,24);RenderCircle3d(x,y,z+h,r,24);
    for(int i=0;i<8;++i){
        const float a=6.28318530718f*float(i)/8.0f;
        const float dx=r*std::cos(a),dy=r*std::sin(a);
        RenderLine3d(x+dx,y+dy,z-h,x+dx,y+dy,z+h);
        for(int j=0;j<8;++j){
            const float p=1.57079632679f*float(j)/8.0f,q=1.57079632679f*float(j+1)/8.0f;
            for(float sign:{-1.0f,1.0f})
                RenderLine3d(x+dx*std::cos(p),y+dy*std::cos(p),z+sign*(h+r*std::sin(p)),
                             x+dx*std::cos(q),y+dy*std::cos(q),z+sign*(h+r*std::sin(q)));
        }
    }
    STATEMANAGER.RestoreRenderState(D3DRS_FOGENABLE);
    STATEMANAGER.RestoreRenderState(D3DRS_LIGHTING);
    STATEMANAGER.RestoreRenderState(D3DRS_ZENABLE);
}

void CSceneMap::CompileCurrentMap()
{
    if(m_pMapAccessor->HasUnresolvedLoadFailure()) { LogBox("[ERROR] Resolve failed sector loads before compile.");return; }
    if (!m_pMapManagerAccessor->IsAbsoluteObjectZ())
    { AfxMessageBox(_T("Enable the explicit 3D map mode first."));return; }
    CFileDialog bindings(TRUE,_T("json"),_T("collision-bindings.json"),OFN_FILEMUSTEXIST|OFN_NOCHANGEDIR,
        _T("Collision bindings (*.json)|*.json||"));
    if (bindings.DoModal()!=IDOK) return;
    CFileDialog output(FALSE,_T("amphybuild"),_T("map-build.amphybuild"),OFN_PATHMUSTEXIST|OFN_NOCHANGEDIR,
        _T("New build folder name (*.amphybuild)|*.amphybuild||"));
    if (output.DoModal()!=IDOK) return;
    if (AfxMessageBox(_T("Save current map and compile a new local test package? Choose a new output folder."),MB_OKCANCEL)!=IDOK) return;
    try
    {
        if (!m_pMapManagerAccessor->SaveMap())
        { LogBox("[ERROR] Map save failed; compiler not started.");return; }
        std::string error;
        if (!AmphyEditor::StartMapCompiler(std::filesystem::absolute(m_pMapAccessor->GetName()),
            std::filesystem::path(static_cast<LPCTSTR>(bindings.GetPathName())),
            std::filesystem::path(static_cast<LPCTSTR>(output.GetPathName())),error))
        { LogBoxf("[ERROR] Map compiler: %s",error.c_str());return; }
        LogBox("[INFO] Map compiler started in a separate console. Use only a completed manifest without INCOMPLETE.");
    }
    catch (const std::exception&)
    { LogBox("[ERROR] Map compiler launch failed."); }
}

void CSceneMap::LoadPhysicsSnapshot()
{
    if(m_pMapAccessor->HasUnresolvedLoadFailure()) { LogBox("[ERROR] Resolve failed sector loads before physics activation.");return; }
    if (!m_pMapManagerAccessor->IsAbsoluteObjectZ())
    {
        AfxMessageBox(_T("Enable the explicit absolute-z-v1 map mode and reload first."));
        return;
    }
    CFileDialog dll(TRUE,_T("dll"),_T("amphy-editor-physics.dll"),OFN_FILEMUSTEXIST|OFN_NOCHANGEDIR,
        _T("Local physics bridge DLL (*.dll)|*.dll||"));
    if (dll.DoModal()!=IDOK) return;
    CFileDialog scene(TRUE,_T("amphycol"),_T("map.amphycol"),OFN_FILEMUSTEXIST|OFN_NOCHANGEDIR,
        _T("Compiled map collision (*.amphycol)|*.amphycol||"));
    if (scene.DoModal()!=IDOK) return;
    if (AfxMessageBox(_T("Save the current map and verify its files against the compiled collision package? Any mismatch requires recompilation."),MB_OKCANCEL)!=IDOK)
        return;
    try
    {
        m_physicsBridge.Reset();
        if (!m_pMapManagerAccessor->SaveMap())
        {
            LogBox("[ERROR] Map save failed; physics snapshot not loaded.");
            return;
        }
        std::string error;
        if (!m_physicsBridge.Open(std::filesystem::path(static_cast<LPCTSTR>(dll.GetPathName())),
            std::filesystem::path(static_cast<LPCTSTR>(scene.GetPathName())),m_pMapAccessor->GetName(),error,
            std::filesystem::absolute(m_pMapAccessor->GetName())))
        {
            LogBoxf("[ERROR] Physics snapshot: %s",error.c_str());
            return;
        }
        m_physicsGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();
        AfxMessageBox(_T("Jolt ready. Select a building with matching GR2/AMPHYCOL sidecars and right-click a ground surface. Other geometry edits require save/recompile/reload."));
    }
    catch (const std::exception&)
    {
        m_physicsBridge.Reset();
        AfxMessageBox(_T("Physics snapshot loading failed."));
    }
}

void CSceneMap::PlacePhysicsObject()
{
    if (!m_physicsBridge.Ready() || m_physicsGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration())
    {
        m_physicsBridge.Reset();
        AfxMessageBox(_T("No current Jolt scene. Save, compile and load the latest scene (Ctrl+Shift+F7)."));
        return;
    }
    float ox=0,oy=0,oz=0,tx=0,ty=0,tz=0;
    GetPickingPosition(0,&ox,&oy,&oz);
    GetPickingPosition(1,&tx,&ty,&tz);
    const float origin[]={ox,-oy,oz};
    float direction[]={tx-ox,oy-ty,tz-oz};
    const float length=std::hypot(direction[0],direction[1],direction[2]);
    if (!std::isfinite(length) || length<0.001f) return;
    for (auto& value:direction) value*=51200.0f/length;
    AmphyEditor::PhysicsRayHit hit{};
    if (m_physicsBridge.Ray(origin,direction,hit)!=1 || hit.nz<=0.0f)
    {
        LogBox("[ERROR] No upward-facing Jolt ground surface; no terrain fallback.");
        return;
    }
    const auto crc=m_CursorRenderer.GetCurrentCRC();
    const float z=hit.z+m_CursorRenderer.GetObjectHeight();
    // The existing game AreaData loader parses integer rotations. Match it.
    const float yaw=std::round(m_CursorRenderer.GetCursorYaw());
    const float pitch=std::round(m_CursorRenderer.GetCursorPitch());
    const float roll=std::round(m_isRandomRotation ? float(random()%360) : m_CursorRenderer.GetCursorRoll());
    CProperty* property=nullptr;
    const char* type=nullptr;
    const char* model=nullptr;
    if (!CPropertyManager::Instance().Get(crc,&property) || !property
        || !property->GetString("PropertyType",&type) || prt::GetPropertyType(type)!=prt::PROPERTY_TYPE_BUILDING
        || !property->GetString("BuildingFile",&model))
    {
        LogBox("[ERROR] Select a GR2 building property.");
        return;
    }
    try
    {
        auto collision=std::filesystem::absolute(std::filesystem::path(model));
        if (!std::filesystem::is_regular_file(collision))
        {
            LogBox("[ERROR] GR2 must exist in the local editor asset workspace.");
            return;
        }
        collision.replace_extension(".amphycol");
        if (!std::filesystem::is_regular_file(collision))
        {
            LogBox("[ERROR] Same-stem AMPHYCOL required for live placement.");
            return;
        }
        short width=0,height=0;
        m_pMapAccessor->GetTerrainCount(&width,&height);
        if (width<=0||height<=0||hit.x<0||hit.y<0||hit.x>=width*25600.0f||hit.y>=height*25600.0f)
            return;
        const std::uint32_t cell=static_cast<std::uint32_t>(hit.y/25600.0f)*width+static_cast<std::uint32_t>(hit.x/25600.0f)+1;
        D3DXQUATERNION rotation;
        D3DXQuaternionRotationYawPitchRoll(&rotation,D3DXToRadian(yaw),D3DXToRadian(pitch),D3DXToRadian(roll));
        const float q[]={-rotation.x,rotation.y,-rotation.z,rotation.w};
        const float p[]={hit.x,hit.y,z};
        std::string error;
        if (!m_physicsBridge.Add(collision,cell,p,q,error))
        {
            LogBoxf("[ERROR] Collision placement rejected: %s",error.c_str());
            return;
        }
        // Physics accepted; if the legacy visual insertion fails, discard
        // the in-memory world rather than leave an invisible collider.
        m_pMapManagerAccessor->BackupObject();
        if (!m_pMapManagerAccessor->InsertObjectAt(hit.x,-hit.y,z,yaw,pitch,roll,m_CursorRenderer.GetCursorScale(),crc,true))
        {
            m_physicsBridge.Reset();
            LogBox("[ERROR] Visual placement rejected. Recompile the current map.");
            return;
        }
        m_pMapManagerAccessor->BackupObjectCurrent();
        m_physicsGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();
        LogBox("[SUCCESS] Building placed and Jolt collision refreshed. Save/compile to persist map collision.");
    }
    catch (const std::exception&)
    {
        m_physicsBridge.Reset();
        LogBox("[ERROR] Placement failed. Recompile the current map before continuing.");
    }
}

void CSceneMap::LoadCollisionOverlay()
{
    CFileDialog dialog(TRUE, _T("aclines"), nullptr,
        OFN_FILEMUSTEXIST | OFN_HIDEREADONLY | OFN_NOCHANGEDIR,
        _T("Collision debug lines (*.aclines)|*.aclines||"));
    if (dialog.DoModal() != IDOK)
        return;
    try
    {
        const std::filesystem::path path(static_cast<LPCTSTR>(dialog.GetPathName()));
        std::error_code ec;
        const auto size = std::filesystem::file_size(path, ec);
        if (ec || size > 4 * 1024 * 1024)
        {
            AfxMessageBox(_T("Overlay missing or too large."));
            return;
        }
        std::ifstream input(path);
        AmphyEditor::CollisionOverlay candidate;
        if (!AmphyEditor::ReadCollisionOverlay(input, candidate)
            || candidate.map != m_pMapAccessor->GetName())
        {
            AfxMessageBox(_T("Invalid overlay or wrong map name."));
            return;
        }
        m_collisionOverlay = std::move(candidate);
        m_collisionOverlayGeneration = m_pMapManagerAccessor->GetCollisionOverlayGeneration();
        AfxMessageBox(_T("Collision snapshot loaded. Enable Object Collision. Ctrl+Shift+F10 clears it. Reload after editing the map."));
    }
    catch (const std::exception&)
    {
        AfxMessageBox(_T("Unable to load collision overlay."));
    }
}

void CSceneMap::OnRenderObjectCollision()
{
    STATEMANAGER.SetTransform(D3DTS_WORLD, &GetIdentityMatrix());
    m_pMapManagerAccessor->RenderObjectCollision();
    if (m_collisionOverlayGeneration != m_pMapManagerAccessor->GetCollisionOverlayGeneration()
        || m_collisionOverlay.map != m_pMapAccessor->GetName())
    {
        m_collisionOverlay = {};
        return;
    }
    if (m_collisionOverlay.lines.empty())
        return;
    STATEMANAGER.SetTransform(D3DTS_WORLD, &GetIdentityMatrix());
    SetDiffuseOperation();
    for (const auto& line : m_collisionOverlay.lines)
    {
        if (line.role == 1) SetDiffuseColor(0.38f, 0.71f, 1.0f);
        else if (line.role == 2) SetDiffuseColor(1.0f, 0.67f, 0.39f);
        else SetDiffuseColor(0.38f, 0.85f, 0.63f);
        const auto& v = line.xyz;
        RenderLine3d(v[0], v[1], v[2], v[3], v[4], v[5]);
    }
    SetDiffuseColor(1.0f, 1.0f, 1.0f);
}

void CSceneMap::OnRenderCenterCursor()
{
	SetDiffuseColor (m_PickingPointColor.r, m_PickingPointColor.g, m_PickingPointColor.b);
	RenderLine3d (
		m_vecMouseMapIntersectPosition.x, m_vecMouseMapIntersectPosition.y, m_vecMouseMapIntersectPosition.z - 100.0f,
		m_vecMouseMapIntersectPosition.x, m_vecMouseMapIntersectPosition.y, m_vecMouseMapIntersectPosition.z + 100.0f);
	RenderLine3d (
		m_vecMouseMapIntersectPosition.x - 100.0f, m_vecMouseMapIntersectPosition.y, m_vecMouseMapIntersectPosition.z + 1.0f,
		m_vecMouseMapIntersectPosition.x + 100.0f, m_vecMouseMapIntersectPosition.y, m_vecMouseMapIntersectPosition.z + 1.0f);
	RenderLine3d (
		m_vecMouseMapIntersectPosition.x, m_vecMouseMapIntersectPosition.y - 100.0f, m_vecMouseMapIntersectPosition.z + 1.0f,
		m_vecMouseMapIntersectPosition.x, m_vecMouseMapIntersectPosition.y + 100.0f, m_vecMouseMapIntersectPosition.z + 1.0);
}

void CSceneMap::OnRenderCompass()
{
	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	SetDiffuseOperation();
	STATEMANAGER.SetTransform (D3DTS_WORLD, &GetIdentityMatrix());
	STATEMANAGER.SaveRenderState (D3DRS_ZENABLE, FALSE);

	D3DXVECTOR3 arrowpartx1 (-10.0f, 0.0f, -10.0f);
	D3DXVECTOR3 arrowpartx2 (-10.0f, 0.0f, 10.0f);
	D3DXMATRIX matPitch, matRoll;

	D3DXVECTOR3 axisPitch (1.0f, 0.0f, 0.0f);
	D3DXMatrixRotationAxis (&matPitch, &axisPitch, -D3DXToRadian (ms_Camera->GetPitch()));

	D3DXVec3TransformCoord (&arrowpartx1, &arrowpartx1, &matPitch);
	D3DXVec3TransformCoord (&arrowpartx2, &arrowpartx2, &matPitch);
	SetDiffuseColor (1.0f, 0.0f, 0.0f);
	RenderLine3d (pv3Position.x, pv3Position.y, pv3Position.z - 100.0f,
				  pv3Position.x + 100.0f, pv3Position.y, pv3Position.z - 100.0f);
	RenderLine3d (pv3Position.x + 100.0f, pv3Position.y, pv3Position.z - 100.0f,
				  pv3Position.x + 100.0f+arrowpartx1.x, pv3Position.y + arrowpartx1.y, pv3Position.z - 100.0f+arrowpartx1.z);
	RenderLine3d (pv3Position.x + 100.0f, pv3Position.y, pv3Position.z - 100.0f,
				  pv3Position.x + 100.0f+arrowpartx2.x, pv3Position.y + arrowpartx2.y, pv3Position.z - 100.0f+arrowpartx2.z);

	D3DXVECTOR3 arrowparty1 (0.0f, -10.0f, -10.0f);
	D3DXVECTOR3 arrowparty2 (0.0f, -10.0f, 10.0f);

	D3DXVECTOR3 axisYaw (0.0f, 1.0f, 0.0f);
	D3DXMatrixRotationAxis (&matPitch, &axisYaw, -D3DXToRadian (ms_Camera->GetPitch()));

	D3DXVec3TransformCoord (&arrowparty1, &arrowparty1, &matPitch);
	D3DXVec3TransformCoord (&arrowparty2, &arrowparty2, &matPitch);
	SetDiffuseColor (0.0f, 0.5f, 0.0f);
	RenderLine3d (pv3Position.x, pv3Position.y, pv3Position.z - 100.0f,
				  pv3Position.x, pv3Position.y + 100.0f, pv3Position.z - 100.0f);
	RenderLine3d (pv3Position.x, pv3Position.y + 100.0f, pv3Position.z - 100.0f,
				  pv3Position.x + arrowparty1.x, pv3Position.y + 100.0f+arrowparty1.y, pv3Position.z - 100.0f+arrowparty1.z);
	RenderLine3d (pv3Position.x, pv3Position.y + 100.0f, pv3Position.z - 100.0f,
				  pv3Position.x + arrowparty2.x, pv3Position.y + 100.0f+arrowparty2.y, pv3Position.z - 100.0f+arrowparty2.z);

	D3DXVECTOR3 arrowpartz1 (-10.0f, 0.0f, -10.0f);
	D3DXVECTOR3 arrowpartz2 (10.0f, 0.0f, -10.0f);
	D3DXMatrixRotationZ (&matRoll, -D3DXToRadian (ms_Camera->GetRoll()));
	D3DXVec3TransformCoord (&arrowpartz1, &arrowpartz1, &matRoll);
	D3DXVec3TransformCoord (&arrowpartz2, &arrowpartz2, &matRoll);
	SetDiffuseColor (0.0f, 0.0f, 1.0f);
	RenderLine3d (pv3Position.x, pv3Position.y, pv3Position.z - 100.0f,
				  pv3Position.x, pv3Position.y, pv3Position.z);
	RenderLine3d (pv3Position.x, pv3Position.y, pv3Position.z,
				  pv3Position.x + arrowpartz1.x, pv3Position.y + arrowpartz1.y, pv3Position.z + arrowpartz1.z);
	RenderLine3d (pv3Position.x, pv3Position.y, pv3Position.z,
				  pv3Position.x + arrowpartz2.x, pv3Position.y + arrowpartz2.y, pv3Position.z + arrowpartz2.z);

	float fx, fy;
	ProjectPosition (pv3Position.x + 100.0f, pv3Position.y, pv3Position.z - 100.0f, &fx, &fy);
	m_TextInstance[0].SetPosition (fx + 10.0f, fy);
	ProjectPosition (pv3Position.x, pv3Position.y + 100.0f, pv3Position.z - 100.0f, &fx, &fy);
	m_TextInstance[1].SetPosition (fx + 10.0f, fy);
	ProjectPosition (pv3Position.x, pv3Position.y, pv3Position.z, &fx, &fy);
	m_TextInstance[2].SetPosition (fx + 10.0f, fy);

	D3DXMATRIX matIdentity;
	D3DXMatrixIdentity (&matIdentity);
	STATEMANAGER.SaveTransform (D3DTS_PROJECTION, &matIdentity);
	STATEMANAGER.SaveTransform (D3DTS_VIEW, &matIdentity);
	SetOrtho2D (1024.0f, 768.0f, 400.0f);
	SetDiffuseColor (1.0f, 1.0f, 1.0f, 1.0f);
	for (int i = 0; i < 3; ++i)
	{
		m_TextInstance[i].Update();
		m_TextInstance[i].Render();
	}
	STATEMANAGER.RestoreTransform (D3DTS_VIEW);
	STATEMANAGER.RestoreTransform (D3DTS_PROJECTION);

	STATEMANAGER.SetTexture (0, m_pCompasGraphicImageInstance.GetTexturePointer()->GetD3DTexture());
	m_aConpasTerrainDecal.Render();

	STATEMANAGER.RestoreRenderState (D3DRS_ZENABLE);
}

void CSceneMap::OnRenderTerrainEditingArea()
{
	int EditX, EditY;
	unsigned char ucSubEditX, ucSubEditY;
	unsigned short usEditTerrainX, usEditTerrainY;
	m_pMapManagerAccessor->GetEditArea (&EditX, &EditY, &ucSubEditX, &ucSubEditY, &usEditTerrainX, &usEditTerrainY);

	unsigned char ucBrushSize = m_pMapManagerAccessor->GetBrushSize();

	float fheightscale, fx, fy, fz, fLeft, fTop, fRight, fBottom;
	fheightscale		= m_pMapAccessor->GetHeightScale();

	DWORD dwBrushShape = m_pMapManagerAccessor->GetBrushShape();

	if (EDITING_MODE_ATTRIBUTE == m_iEditingMode)
	{
		if (m_pMapManagerAccessor->isAttrEditing())
		{
			fx = (float) (EditX * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fy = (float) (EditY * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fz = m_pMapAccessor->GetHeight ((float)fx, (float)fy) + 10.0f;

			fLeft	= (float) ((EditX - ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fTop	= (float) ((EditY - ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fRight	= (float) ((EditX + ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fBottom	= (float) ((EditY + ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE *
							   CTerrainImpl::CELLSCALE);
		}
		else if (m_pMapManagerAccessor->isMonsterAreaInfoEditing())
		{
			unsigned char ucBrushSizeY = m_pMapManagerAccessor->GetBrushSizeY();
			fx = (float) (EditX * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fy = (float) (EditY * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fz = m_pMapAccessor->GetHeight ((float)fx, (float)fy) + 10.0f;

			fLeft	= (float) ((EditX - ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fTop	= (float) ((EditY - ucBrushSizeY) * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fRight	= (float) ((EditX + ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fBottom	= (float) ((EditY + ucBrushSizeY) * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE *
							   CTerrainImpl::CELLSCALE);
		}
		else
		{
			return;
		}
	}
	else
	{
		if (m_pMapManagerAccessor->isWaterEditing())
		{
			m_pMapManagerAccessor->PreviewEditWater();
			return;
		}
		else if (m_pMapManagerAccessor->isTextureEditing())
		{
			fx = (float) (EditX * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fy = (float) (EditY * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fz = m_pMapAccessor->GetHeight ((float)fx, (float)fy) + 10.0f;

			fLeft	= (float) ((EditX - ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fTop	= (float) ((EditY - ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fRight	= (float) ((EditX + ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditX * CTerrainImpl::CELLSCALE / 2 + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fBottom	= (float) ((EditY + ucBrushSize) * CTerrainImpl::CELLSCALE + ucSubEditY * CTerrainImpl::CELLSCALE / 2 + usEditTerrainY * CTerrainImpl::YSIZE *
							   CTerrainImpl::CELLSCALE);
		}
		else
		{
			fx = (float) (EditX * CTerrainImpl::CELLSCALE + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fy = (float) (EditY * CTerrainImpl::CELLSCALE + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fz = m_pMapAccessor->GetHeight ((float)fx, (float)fy) + 10.0f;

			fLeft	= (float) ((EditX - ucBrushSize) * CTerrainImpl::CELLSCALE + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fTop	= (float) ((EditY - ucBrushSize) * CTerrainImpl::CELLSCALE + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
			fRight	= (float) ((EditX + ucBrushSize) * CTerrainImpl::CELLSCALE + usEditTerrainX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
			fBottom	= (float) ((EditY + ucBrushSize) * CTerrainImpl::CELLSCALE + usEditTerrainY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
		}
	}

	SetDiffuseColor (m_EditCenterColor.r, m_EditCenterColor.g, m_EditCenterColor.b);
	RenderLine3d (fx, -fy, fz - 30.0f, fx, -fy, fz + 30.0f);
	RenderLine3d (fx - 30.0f, -fy, fz, fx + 30.0f, -fy, fz);
	RenderLine3d (fx, -fy - 30.0f, fz, fx, -fy + 30.0f, fz);

	SetDiffuseColor (m_EditablePointColor.r, m_EditablePointColor.g, m_EditablePointColor.b);

	SetDiffuseOperation();
	STATEMANAGER.SetTransform (D3DTS_WORLD, &GetIdentityMatrix());
	STATEMANAGER.SetRenderState (D3DRS_LIGHTING, FALSE);
	SetDiffuseColor (0.0f, 1.0f, 0.0f);

	if (CTerrainAccessor::BRUSH_SHAPE_CIRCLE == dwBrushShape)
	{
		m_CursorRenderer.RenderCursorCircle (fx, fy, 0.0f, float (ucBrushSize * CTerrainImpl::CELLSCALE));
	}
	else if (CTerrainAccessor::BRUSH_SHAPE_SQUARE == dwBrushShape)
	{
		m_CursorRenderer.RenderCursorSquare (fLeft,	fTop, fRight, fBottom, 2 * ucBrushSize);
	}
}

void CSceneMap::OnRenderSelectedObject()
{
	m_pMapManagerAccessor->RenderSelectedObject();
}

void CSceneMap::OnRenderObjectSettingArea()
{
	m_CursorRenderer.Update();
	SetColorOperation();
	m_CursorRenderer.RenderCursorArea();
	SetDiffuseOperation();
	m_CursorRenderer.Render();
}

void CSceneMap::SaveMiniMapWithMonsterAreaInfo()
{
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	CTerrainAccessor * pTerrainAccessor;
	if (!m_pMapAccessor->GetTerrainPointer (4, (CTerrain**) &pTerrainAccessor))
	{
		return;
	}

	CMiniMapRenderHelper::Instance().SetMiniMapPower (10);
	CMiniMapRenderHelper::Instance().CreateTextures();

	CMiniMapRenderHelper::Instance().SetMapOutdoorAccssorPointer (m_pMapAccessor);

	WORD wCoordX, wCoordY;
	pTerrainAccessor->GetCoordinate (&wCoordX, &wCoordY);
	CMiniMapRenderHelper::Instance().SetTargetTerrainCoord (wCoordX, wCoordY);

	if (CMiniMapRenderHelper::Instance().StartRendering())
	{
		m_pMapAccessor->RenderMiniMap();
		SetColorOperation();
		SetDiffuseColor (1.0f, 1.0f, 1.0f);
		CMonsterAreaInfo * pMonsterAreaInfo;
		DWORD dwMonsterAreaCount = m_pMapManagerAccessor->GetMonsterAreaInfoCount();
		for (DWORD dwIndex = 0; dwIndex < dwMonsterAreaCount; ++dwIndex)
		{
			if (!m_pMapManagerAccessor->GetMonsterAreaInfoFromVectorIndex (dwIndex, &pMonsterAreaInfo))
			{
				continue;
			}
			OnRenderMonsterAreaInfo (pMonsterAreaInfo);
		}
	}
	else
	{
		Trace ("CSceneMap::SaveMiniMap() Rendering Failed...\n");
	}

	CMiniMapRenderHelper::Instance().EndRendering();

	std::string strFolderName = "MAI" + m_pMapAccessor->GetName();
	CreateDirectory (strFolderName.c_str(), NULL);

	char szFileName[256];
	WORD wX, wY;
	pTerrainAccessor->GetCoordinate (&wX, &wY);
	DWORD ulID = (DWORD) (wX) * 1000L + (DWORD) (wY);

	// 그림자 관련 파일들을 시작
	sprintf (szFileName, "%s\\%06u_minimap.bmp", strFolderName.c_str(), ulID);
	DeleteFile (szFileName);
	D3DXSaveTextureToFile (szFileName, D3DXIFF_BMP, CMiniMapRenderHelper::Instance().GetMiniMapTexture(), NULL);

	CMiniMapRenderHelper::Instance().ReleaseTextures();
	CMiniMapRenderHelper::Instance().SetMiniMapPower (8);
}

void CSceneMap::OnLightMove (const long& c_rlx, const long& c_rly)
{
	long xMove = m_loldX - c_rlx;
	long yMove = m_loldY - c_rly;

	const TEnvironmentData * pEnvironmentData;
	m_pMapManagerAccessor->GetEnvironmentData (&pEnvironmentData);

	D3DXVECTOR3 v3DirLight;

	v3DirLight.x = pEnvironmentData->DirLights[ENV_DIRLIGHT_BACKGROUND].Direction.x;
	v3DirLight.y = pEnvironmentData->DirLights[ENV_DIRLIGHT_BACKGROUND].Direction.y;
	v3DirLight.z = pEnvironmentData->DirLights[ENV_DIRLIGHT_BACKGROUND].Direction.z;

	float fRoll, fPitch;
	fRoll = (float)xMove * 0.01f;
	fPitch = (float)yMove * 0.01f;

	D3DXMATRIX matTranform, udRotation, lrRotation;
	D3DXMatrixRotationX (&udRotation, fPitch);
	D3DXMatrixRotationZ (&lrRotation, fRoll);

	matTranform = lrRotation * udRotation;

	D3DXVec3TransformCoord (&v3DirLight, &v3DirLight, &matTranform);
	D3DXVec3Normalize (&v3DirLight, &v3DirLight);

	m_pMapManagerAccessor->SetLightDirection (v3DirLight.x, v3DirLight.y, v3DirLight.z);

	m_loldX = c_rlx;
	m_loldY = c_rly;
}

void CSceneMap::SetObjectShadowRendering (bool bOn)
{
	m_pMapAccessor->SetDrawShadow (bOn);
	m_bShadowRenderingOn = bOn;
}

void CSceneMap::SetGuildAreaRendering (bool bOn)
{
	m_bGuildAreaRenderingOn = bOn;
	if (bOn)
	{
		m_pMapAccessor->VisibleMarkedArea();
	}
	else
	{
		m_pMapAccessor->DisableMarkedArea();
	}
}

void CSceneMap::SetEditingMode (int iMode)
{
	if (m_iEditingMode != iMode)
	{
		// NOTE : 선택하고 있는게 있더라도 초기화가 되어버린다.
		//        MapObjectPage.cpp에서 모드가 바뀔때 커서를 다시 셋팅하도록 바꿨음
		//m_CursorRenderer.ClearCursor();
		m_iEditingMode = iMode;
	}
}

void CSceneMap::RefreshArea()
{
	m_pMapManagerAccessor->RefreshArea();
}

CCursorRenderer* CSceneMap::GetCursorRenererPointer()
{
	return & m_CursorRenderer;
}

void CSceneMap::SetMapManagerAccessor (CMapManagerAccessor * pMapManagerAccessor)
{
	m_pMapManagerAccessor	= pMapManagerAccessor;
	m_pMapAccessor			= (CMapOutdoorAccessor*) &pMapManagerAccessor->GetMapOutdoorRef();
	m_pHeightObserver		= pMapManagerAccessor->GetHeightObserverPointer();
	m_CursorRenderer.SetHeightObserver (m_pHeightObserver);
}

void CSceneMap::OnKeyDown (int iChar)
{
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
	switch (iChar)
	{
		case VK_Z:
			m_pMapAccessor->SetSplatValue (m_pMapAccessor->GetSplatValue() - 0.1f);
			break;

		case VK_X:
			m_pMapAccessor->SetSplatValue (m_pMapAccessor->GetSplatValue() + 0.1f);
			break;

		case VK_S:
			if (GetAsyncKeyState (VK_LCONTROL))
			{
				if(!m_pMapManagerAccessor->SaveMap()) LogBox("[ERROR] Save failed; sector change blocked until successful retry.");
			}
			break;

        case VK_F6:
            if ((GetKeyState(VK_CONTROL)&0x8000)&&(GetKeyState(VK_SHIFT)&0x8000))
                CompileCurrentMap();
            break;
        case VK_F7:
            if ((GetKeyState(VK_CONTROL)&0x8000)&&(GetKeyState(VK_SHIFT)&0x8000))
                LoadPhysicsSnapshot();
            break;
        case VK_F9:
            if ((GetKeyState(VK_CONTROL) & 0x8000) && (GetKeyState(VK_SHIFT) & 0x8000))
                LoadCollisionOverlay();
            break;
        case VK_F10:
            if ((GetKeyState(VK_CONTROL) & 0x8000) && (GetKeyState(VK_SHIFT) & 0x8000))
                m_collisionOverlay = {};
            break;
		case VK_F3:
			SetMapBoundGrid (!GetMapBoundGrid());
			break;

		case VK_ESCAPE:
			__ClearCursor();
			break;

		case VK_DELETE:
            if (!m_pMapAccessor->CanEditResidentSlots()) break;
			if (EDITING_MODE_OBJECT == m_iEditingMode)
			{
				m_pMapManagerAccessor->BackupObject();
				m_pMapManagerAccessor->DeleteSelectedObject();
				m_pMapManagerAccessor->BackupObjectCurrent();
			}
			else if (EDITING_MODE_ATTRIBUTE == m_iEditingMode)
			{
				m_pMapManagerAccessor->RemoveMonsterAreaInfoPtr (m_pMapManagerAccessor->GetSelectedMonsterAreaInfo());
			}
			pFrame->UpdateMapControlBar();
			break;

		case VK_R:
			m_pMapManagerAccessor->ReloadTerrainShadowTexture();
			m_pMapAccessor->ResetTextures();
			m_pMapAccessor->ReloadBuildingTexture();
			break;

		case VK_PRIOR:
			CShadowRenderHelper::Instance().SetShadowMapPower (CShadowRenderHelper::Instance().GetShadowMapPower() + 1);
			break;

		case VK_NEXT:
			CShadowRenderHelper::Instance().SetShadowMapPower (CShadowRenderHelper::Instance().GetShadowMapPower() - 1);
			break;

		case VK_HOME:
			CShadowRenderHelper::Instance().SetIntermediateShadowMapPower (CShadowRenderHelper::Instance().GetIntermediateShadowMapPower() + 1);
			break;

		case VK_END:
			CShadowRenderHelper::Instance().SetIntermediateShadowMapPower (CShadowRenderHelper::Instance().GetIntermediateShadowMapPower() - 1);
			break;
	}
}

void CSceneMap::OnKeyUp (int iChar)
{
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	switch (iChar)
	{
		case VK_INSERT:
			m_bTerrainShadowMapUpdateNeeded = true;
			break;
	}
}

void CSceneMap::OnMouseMove (LONG x, LONG y)
{
	if (!m_pMapManagerAccessor->IsMapReady() || !m_pMapAccessor->CanEditResidentSlots())
	{
		return;
	}

	CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
	CWorldEditorView * pView = (CWorldEditorView*)pFrame->GetActiveView();

	CRect Rect;
	pView->GetWindowRect (&Rect);
	SetPerspective (40.0f, float (Rect.Width()) / float (Rect.Height()), 100.0f, 50000.0f);
	SetCursorPosition ((int) x, (int) y, Rect.Width(), Rect.Height());
	GetCursorPosition (&ms_vecMousePosition.x, &ms_vecMousePosition.y, &ms_vecMousePosition.z);
	m_pMapManagerAccessor->UpdateHeightFieldEditingPt (&m_vecMouseMapIntersectPosition);
	m_pMapManagerAccessor->SetEditingCursorPosition (m_CursorRenderer.GetCursorPosition());

	switch (m_iEditingMode)
	{
		case EDITING_MODE_OBJECT:

			m_bObjectIsMoved = TRUE;

			if (m_CursorRenderer.IsPicking())
			{
				const D3DXVECTOR3 & c_rv3PickedPosition = m_CursorRenderer.GetPickedPosition();
				const D3DXVECTOR3 & c_rv3CurrentPosition = m_CursorRenderer.GetCursorPosition();
				D3DXVECTOR3 v3Movement = c_rv3CurrentPosition - c_rv3PickedPosition;
				m_CursorRenderer.UpdatePickedPosition();

				m_pMapManagerAccessor->MoveSelectedObject (v3Movement.x, v3Movement.y);
			}
			else if (m_CursorRenderer.IsSelecting())
			{
				float fxStart, fyStart;
				float fxEnd, fyEnd;

				m_CursorRenderer.GetSelectArea (&fxStart, &fyStart, &fxEnd, &fyEnd);
				BOOL bNeedChange = m_pMapManagerAccessor->SelectObject (fxStart, fyStart, fxEnd, fyEnd);
				if (bNeedChange)
				{
					pFrame->UpdateMapControlBar();
				}
			}
			break;
		case EDITING_MODE_ENVIRONMENT:
			if (m_bLightPositionEditingOn && m_bLightPositionEditingInProgress)
			{
				OnLightMove (x, y);
			}
			break;
	}
}

void CSceneMap::OnLButtonDown (UINT nFlags, CPoint point)
{
	m_bCursorYawPitchChange = false;
	if (!m_pMapManagerAccessor->IsMapReady() || !m_pMapAccessor->CanEditResidentSlots())
	{
		return;
	}

	switch (m_iEditingMode)
	{
		case EDITING_MODE_TERRAIN:
			m_pMapManagerAccessor->EditingStart();
			m_pMapManagerAccessor->BackupTerrain();
			m_pMapManagerAccessor->SetEditingCursorPosition (m_CursorRenderer.GetCursorPosition());
			break;
		case EDITING_MODE_OBJECT:
			__ClearCursor();
			break;
		case EDITING_MODE_ENVIRONMENT:
			if (0 == (GetAsyncKeyState (VK_LCONTROL) & 0x8000))
			{
				m_ptClick = point;
				m_loldX = m_ptClick.x;
				m_loldY = m_ptClick.y;
				LightPositionEditingStart();
			}
			break;
		case EDITING_MODE_ATTRIBUTE:
			if (0 == (GetAsyncKeyState (VK_LCONTROL) & 0x8000))
			{
				m_pMapManagerAccessor->EditingStart();
			}
			break;
	}
}

void CSceneMap::OnLButtonUp()
{
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	m_pMapManagerAccessor->EditingEnd();
	m_pMapManagerAccessor->BackupTerrainCurrent();
	if (EDITING_MODE_ENVIRONMENT == m_iEditingMode)
	{
		LightPositionEditingEnd();
		m_ptClick = CPoint (-1, -1);
	}
	m_bCursorYawPitchChange = false;
	m_CursorRenderer.SetCursor (m_dwCursorObjectCRC);
}

void CSceneMap::OnRButtonDown()
{
	if (!m_pMapManagerAccessor->IsMapReady() || !m_pMapAccessor->CanEditResidentSlots())
	{
		return;
	}

	switch (m_iEditingMode)
	{
		case EDITING_MODE_OBJECT:
		{
			if (0 == m_CursorRenderer.GetCurrentCRC())
			{
				m_pMapManagerAccessor->BackupObject();
				m_iInsertedObjectIndex = -1;
				m_bObjectIsMoved = FALSE;

				int iPickedObjectIndex = m_pMapManagerAccessor->GetPickedPickedObjectIndex();

				if (-1 == iPickedObjectIndex)
				{
					m_pMapManagerAccessor->CancelSelect();
					m_CursorRenderer.SelectStart();
				}
				else
				{
					// Left Control 을 안눌렀고..
					if (0 == (GetAsyncKeyState (VK_LCONTROL) & 0x8000))
					{
						// 선택된 오브젝트가 아니라면..
						if (!m_pMapManagerAccessor->IsSelectedObject (iPickedObjectIndex))
							// 선택을 취소한다
						{
							m_pMapManagerAccessor->CancelSelect();
						}

						m_CursorRenderer.PickStart();
					}
					else
					{
						m_iInsertedObjectIndex = iPickedObjectIndex;
					}

					m_pMapManagerAccessor->SelectObject (iPickedObjectIndex);
				}

				CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
				pFrame->UpdateMapControlBar();
			}
			else
			{
                if (m_pMapManagerAccessor->IsAbsoluteObjectZ())
                {
                    PlacePhysicsObject();
                    break;
                }
				m_pMapManagerAccessor->BackupObject();

				DWORD dwObjectCRC = m_CursorRenderer.GetCurrentCRC();

				float fRoll = m_CursorRenderer.GetCursorRoll();

				if (m_isRandomRotation)
				{
					fRoll = random() % 360;
				}

				int ix, iy;
				for (DWORD i = 0; i < m_CursorRenderer.GetSettingCursorCount(); ++i)
				{
					const D3DXVECTOR3 & c_rv3CursorPosition = m_CursorRenderer.GetCursorPosition();
					m_CursorRenderer.GetSettingCursorPosition (i, &ix, &iy);
					m_pMapManagerAccessor->InsertObject (c_rv3CursorPosition.x + ix,
														 c_rv3CursorPosition.y + iy,
														 m_CursorRenderer.GetObjectHeight(),
														 m_CursorRenderer.GetCursorYaw(),
														 m_CursorRenderer.GetCursorPitch(),
														 fRoll,
														 m_CursorRenderer.GetCursorScale(),
														 dwObjectCRC);
				}

				m_pMapManagerAccessor->BackupObjectCurrent();
			}
			break;
		}
		case EDITING_MODE_ATTRIBUTE:
		{
			m_pMapManagerAccessor->SelectMonsterAreaInfoStart();
			break;
		}
	}
}

void CSceneMap::OnRButtonUp()
{
	m_CursorRenderer.PickEnd();
	m_CursorRenderer.SelectEnd();

	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}
	if (EDITING_MODE_ATTRIBUTE == m_iEditingMode)
	{
		m_pMapManagerAccessor->SelectMonsterAreaInfoEnd();
	}
	if (EDITING_MODE_OBJECT == m_iEditingMode)
	{
        if (!m_pMapAccessor->CanEditResidentSlots()) {
            // End the previous drag without using a pick from the refused sector.
            if(m_bObjectIsMoved) m_pMapManagerAccessor->BackupObjectCurrent();
            m_bObjectIsMoved=FALSE;
            return;
        }
		int iPickedObjectIndex = m_pMapManagerAccessor->GetPickedPickedObjectIndex();

		if (iPickedObjectIndex != m_iInsertedObjectIndex)
			if (m_pMapManagerAccessor->GetSelectedObjectCount() > 1)
				if (m_pMapManagerAccessor->IsSelectedObject (iPickedObjectIndex))
					if (!m_bObjectIsMoved)
					{
						m_pMapManagerAccessor->CancelSelect();
						m_pMapManagerAccessor->SelectObject (iPickedObjectIndex);
					}

		if (m_bObjectIsMoved)
		{
			m_pMapManagerAccessor->BackupObjectCurrent();
		}

		m_bObjectIsMoved = FALSE;
	}
}

BOOL CSceneMap::OnMouseWheel (short zDelta)
{
	if (m_iEditingMode == EDITING_MODE_OBJECT)
	{
		if (GetAsyncKeyState (VK_1) & 0x8000)
		{
			int icurRotation = int (m_CursorRenderer.GetCursorYaw()) / CArea::YAW_STEP_AMOUNT;
			int iNewRotation = (icurRotation + int (zDelta / 120)) * CArea::YAW_STEP_AMOUNT;
			iNewRotation = (iNewRotation + 360) % 360;
			m_CursorRenderer.SetCursorYaw (iNewRotation);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_2) & 0x8000)
		{
			int icurRotation = int (m_CursorRenderer.GetCursorPitch()) / CArea::PITCH_STEP_AMOUNT;
			int iNewRotation = (icurRotation - int (zDelta / 120)) * CArea::PITCH_STEP_AMOUNT;
			iNewRotation = (iNewRotation + 360) % 360;
			m_CursorRenderer.SetCursorPitch (iNewRotation);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_3) & 0x8000)
		{
			int icurRotation = int (m_CursorRenderer.GetCursorRoll()) / CArea::ROTATION_STEP_AMOUNT;
			int iNewRotation = (icurRotation + int (zDelta / 120)) * CArea::ROTATION_STEP_AMOUNT;
			iNewRotation = (iNewRotation + 360) % 360;
			m_CursorRenderer.SetCursorRoll (iNewRotation);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_4) & 0x8000)
		{
			float fNewHeight = m_CursorRenderer.GetObjectHeight() + float (zDelta / 120) * 100.0f;
			m_CursorRenderer.SetObjectHeight (fNewHeight);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_5) & 0x8000)
		{
			float fNewHeight = m_CursorRenderer.GetObjectHeight() + float (zDelta / 120) * 5.0f;
			m_CursorRenderer.SetObjectHeight (fNewHeight);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_6) & 0x8000)
		{
			float fNewHeight = m_CursorRenderer.GetObjectHeight() + float (zDelta / 120) * 5.0f;
			m_CursorRenderer.SetObjectHeight (fNewHeight);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_7) & 0x8000)
		{
			DWORD dwScale = m_CursorRenderer.GetCursorScale() + DWORD (float (zDelta / 120) * 100.0f);
			m_CursorRenderer.SetCursorScale (dwScale);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_Q) & 0x8000)
		{
			float fMovement = float (zDelta / 120) * 50.0f;
			m_pMapManagerAccessor->MoveSelectedObjectHeight (fMovement);
			return TRUE;
		}

		if (GetAsyncKeyState (VK_A) & 0x8000)
		{
			int iAddScale = -int (float (zDelta / 120) * 50.0f);
			m_pMapManagerAccessor->AddSelectedAmbienceScale (iAddScale);
			return TRUE;
		}

		if (GetAsyncKeyState (VK_S) & 0x8000)
		{
			float fPercentage = - (float (zDelta) / 120.0f) / 50.0f;
			m_pMapManagerAccessor->AddSelectedAmbienceMaxVolumeAreaPercentage (fPercentage);
			return TRUE;
		}
	}
	else if (m_iEditingMode == EDITING_MODE_TERRAIN)
	{
		CWorldEditorApp * pApplication = (CWorldEditorApp*) AfxGetApp();
		CMapManagerAccessor * pMapManagerAccessor = pApplication->GetMapManagerAccessor();
		if (GetAsyncKeyState (VK_4) & 0x8000)
		{
			float fNewHeight = pMapManagerAccessor->GetBrushWaterHeight() + float (zDelta / 120) * 100.0f;
			pMapManagerAccessor->SetBrushWaterHeight (fNewHeight);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}

		if (GetAsyncKeyState (VK_5) & 0x8000)
		{
			float fNewHeight = pMapManagerAccessor->GetBrushWaterHeight() + float (zDelta / 120) * 5.0f;
			pMapManagerAccessor->SetBrushWaterHeight (fNewHeight);

			CMainFrame * pFrame = (CMainFrame*) AfxGetMainWnd();
			pFrame->UpdateMapControlBar();

			return TRUE;
		}
	}
	else if (EDITING_MODE_ATTRIBUTE == m_iEditingMode)
	{
		if (m_pMapManagerAccessor->isSelectMonsterAreaInfoStarted())
		{
			if (zDelta > 0)
			{
				m_pMapManagerAccessor->SelectNextMonsterAreaInfo();
			}
			else
			{
				m_pMapManagerAccessor->SelectNextMonsterAreaInfo (false);
			}

			return TRUE;
		}
	}
	return FALSE;
}

void CSceneMap::OnMovePosition (float fx, float fy)
{
	if (!m_pMapManagerAccessor->IsMapReady())
	{
		return;
	}

	D3DXVECTOR3 pv3Position = ms_Camera->GetTarget();

	short sTerrainCountX, sTerrainCountY;
	m_pMapAccessor->GetTerrainCount (&sTerrainCountX, &sTerrainCountY);

	if (pv3Position.x + fx <= 0)
	{
		fx = -pv3Position.x;
	}
	else if (pv3Position.x + fx >= (float) (sTerrainCountX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE))
	{
		fx = -pv3Position.x + (float) (sTerrainCountX * CTerrainImpl::XSIZE * CTerrainImpl::CELLSCALE);
	}
	if (pv3Position.y + fy >= 0)
	{
		fy = -pv3Position.y;
	}
	else if (pv3Position.y + fy <= - (float) (sTerrainCountY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE))
	{
		fy = -pv3Position.y - (float) (sTerrainCountY * CTerrainImpl::YSIZE * CTerrainImpl::CELLSCALE);
	}

	float fz = m_pMapAccessor->GetHeight (pv3Position.x + fx, - pv3Position.y - fy) - pv3Position.z + 100.0f;
	CCameraManager::Instance().GetCurrentCamera()->Move (D3DXVECTOR3 (fx, fy, fz));
}

D3DXVECTOR3 CSceneMap::GetMouseMapIntersect()
{
	return m_vecMouseMapIntersectPosition;
}

//////////////////////////////////////////////////////////////////////////////
void CSceneMap::SetObjectBrushType (int iType)
{
	m_CursorRenderer.SetObjectBrushType (iType);
}
void CSceneMap::SetObjectBrushScale (int iScale)
{
	m_CursorRenderer.SetObjectAreaSize (iScale);
}

void CSceneMap::SetObjectBrushDensity (int iDensity)
{
	m_CursorRenderer.SetObjectAreaDensity (iDensity);
}

void CSceneMap::SetObjectBrushRandom (int iRandom)
{
	m_CursorRenderer.SetObjectAreaRandom (iRandom);
}

void CSceneMap::SetCheckingNearObject (bool bFlag)
{
	m_isCheckingNearObject = bFlag;
}

void CSceneMap::SetRandomRotation (bool bFlag)
{
	m_isRandomRotation = bFlag;
}

void CSceneMap::SetCursorYaw (float fYaw)
{
	m_pMapManagerAccessor->AddSelectedObjectRotation (fYaw - m_CursorRenderer.GetCursorYaw(), 0.0f, 0.0f);
	m_CursorRenderer.SetCursorYaw (fYaw);
}
void CSceneMap::SetCursorPitch (float fPitch)
{
	m_pMapManagerAccessor->AddSelectedObjectRotation (0.0f, fPitch - m_CursorRenderer.GetCursorPitch(), 0.0f);
	m_CursorRenderer.SetCursorPitch (fPitch);
}
void CSceneMap::SetCursorRoll (float fRoll)
{
	m_pMapManagerAccessor->AddSelectedObjectRotation (0.0f, 0.0f, fRoll - m_CursorRenderer.GetCursorRoll());
	m_CursorRenderer.SetCursorRoll (fRoll);
}
void CSceneMap::SetCursorScale (DWORD dwScale)
{
	m_CursorRenderer.SetCursorScale (dwScale);
}

void CSceneMap::RefreshCursor()
{
	m_CursorRenderer.RefreshCursor();
}

void CSceneMap::ClearCursor()
{
	m_CursorRenderer.ClearCursor();
}

void CSceneMap::ChangeCursor (DWORD dwCRC)
{
	m_dwCursorObjectCRC = dwCRC;
	m_CursorRenderer.SetCursor (dwCRC);
}

void CSceneMap::SetGridMode (BYTE byGridMode)
{
	m_CursorRenderer.SetGridMode (byGridMode);
}

void CSceneMap::SetGridDistance (float fDistance)
{
	m_CursorRenderer.SetGridDistance (fDistance);
}

void CSceneMap::SetObjectHeight (float fHeight)
{
	m_pMapManagerAccessor->MoveSelectedObjectHeight (fHeight - m_CursorRenderer.GetObjectHeight());
	m_CursorRenderer.SetObjectHeight (fHeight);
}

float CSceneMap::GetCursorYaw()
{
	return m_CursorRenderer.GetCursorYaw();
}

float CSceneMap::GetCursorRoll()
{
	return m_CursorRenderer.GetCursorRoll();
}

float CSceneMap::GetCursorPitch()
{
	return m_CursorRenderer.GetCursorPitch();
}

float CSceneMap::GetCursorObjectHeight()
{
	return m_CursorRenderer.GetObjectHeight();
}

DWORD CSceneMap::GetCursorScale()
{
	return m_CursorRenderer.GetCursorScale();
}

void CSceneMap::UpdateSelecting()
{
}

void CSceneMap::RenderSelectedObject()
{
}

void CSceneMap::__ClearCursor()
{
	m_CursorRenderer.SetCursor (0);
}

void CSceneMap::CreateEnvironment()
{
}

void CSceneMap::Initialize()
{
	CResource * pResource = CResourceManager::Instance().GetTypeResourcePointer ("굴림체:20.fnt");
	CGraphicText * pText = static_cast<CGraphicText*> (pResource);

	m_TextInstance[0].SetTextPointer (pText);
	m_TextInstance[1].SetTextPointer (pText);
	m_TextInstance[2].SetTextPointer (pText);

	m_TextInstance[0].SetValue ("X", 1);
	m_TextInstance[1].SetValue ("Y", 1);
	m_TextInstance[2].SetValue ("Z", 1);

	m_TextInstance[0].Update();
	m_TextInstance[1].Update();
	m_TextInstance[2].Update();

	m_TextInstance[0].SetColor (1.0f, 0.0f, 0.0f);
	m_TextInstance[1].SetColor (0.0f, 0.5f, 0.0f);
	m_TextInstance[2].SetColor (0.0f, 0.0f, 1.0f);

	pResource = CResourceManager::Instance().GetResourcePointer ("D:\\Ymir Work\\special\\compas.dds");
	m_pCompasGraphicImageInstance.SetImagePointer (static_cast<CGraphicImage*> (pResource));

	///////////////////////////////////////////////////////////////////////////////////////////

	CResource * pResourceOrtho = CResourceManager::Instance().GetTypeResourcePointer ("굴림체:15.fnt");
	CGraphicText * pTextOrtho = static_cast<CGraphicText*> (pResourceOrtho);
	m_textInstanceSplatTextureCount.SetTextPointer (pTextOrtho);
	m_textInstanceSplatTextureCount.SetColor (0.8f, 0.8f, 0.8f);
	m_textInstanceSplatTextureCount.SetPosition (0.0f, 0.0f);
	m_textInstanceSplatMeshCount.SetTextPointer (pTextOrtho);
	m_textInstanceSplatMeshCount.SetColor (0.8f, 0.8f, 0.8f);
	m_textInstanceSplatMeshCount.SetPosition (0.0f, 0.0f);
	m_textInstanceSplatMeshPercentage.SetTextPointer (pTextOrtho);
	m_textInstanceSplatMeshPercentage.SetColor (0.8f, 0.8f, 0.8f);
	m_textInstanceSplatMeshPercentage.SetPosition (0.0f, 0.0f);
	m_textInstancePatchSplatTileCount.SetTextPointer (pTextOrtho);
	m_textInstancePatchSplatTileCount.SetColor (0.8f, 0.8f, 0.8f);
	m_textInstancePatchSplatTileCount.SetPosition (0.0f, 0.0f);
	m_textInstanceTexture0Count.SetTextPointer (pTextOrtho);
	m_textInstanceTexture0Count.SetColor (0.8f, 0.8f, 0.8f);
	m_textInstanceTexture0Count.SetPosition (0.0f, 0.0f);
	m_textInstanceMonsterInfo.SetTextPointer (pTextOrtho);
	m_textInstanceMonsterInfo.SetColor (0.8f, 0.8f, 0.8f);
	m_textInstanceMonsterInfo.SetPosition (0.0f, 0.0f);
	m_textInstanceMonsterInfo.SetHorizonalAlign (CGraphicTextInstance::HORIZONTAL_ALIGN_CENTER);
}

CSceneMap::CSceneMap()
{
	m_pMapManagerAccessor = NULL;
	m_pMapAccessor = NULL;
	m_pHeightObserver = NULL;
	m_iEditingMode = EDITING_MODE_TERRAIN;

	m_vecMouseMapIntersectPosition = D3DXVECTOR3 (0.0f, 0.0f, 0.0f);
	m_ClearColor = D3DXCOLOR (0.4882f, 0.4882f, 0.4882f, 1.0f);
	m_EditCenterColor = D3DXCOLOR (1.0f, 0.0f, 0.0f, 1.0f);
	m_EditablePointColor = D3DXCOLOR (1.0f, 0.25f, 0.25f, 1.0f);
	m_PickingPointColor = D3DXCOLOR (0.0f, 1.0f, 1.0f, 1.0f);

	m_isCheckingNearObject = false;
	m_isRandomRotation = false;

	m_bCompassOn = false;
	m_bMeterGridOn = false;
	m_bPatchGridOn = false;
	m_bMapBoundGridOn = false;
	m_bCharacterRenderingOn = false;
	m_bWaterRenderingOn = false;
	m_bObjectRenderingOn = true;
	m_bObjectCollisionRenderingOn = false;
	m_bTerrainRenderingOn = true;
	m_bShadowRenderingOn = true;
	m_bGuildAreaRenderingOn = false;

	m_bLightPositionEditingInProgress = false;
	m_bLightPositionEditingOn = true;

	m_bCursorYawPitchChange = false;

	m_bTerrainShadowMapUpdateNeeded = false;

	m_kPrevCoordinate.m_sTerrainCoordX = -1;
	m_kPrevCoordinate.m_sTerrainCoordY = -1;

	m_iInsertedObjectIndex = -1;
	m_bObjectIsMoved = FALSE;
	m_dwCursorObjectCRC = 0;
}

CSceneMap::~CSceneMap()
{
    // A detached compiler can finish its unique local package, but cannot activate it.
    if(m_playBuildProcess)CloseHandle(m_playBuildProcess);
    EndPlaytestOrbit();
    ClearPlaytestVisual();
	m_kSnowEnvironment.Destroy();
}
