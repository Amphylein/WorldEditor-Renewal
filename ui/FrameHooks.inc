
void CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)
{
    result.clear();
    auto* tree=static_cast<CTreeCtrl*>(m_wndMapCtrlBar.m_pageObject.GetDlgItem(IDC_MAP_OBJECT_TREE));
    if(!tree||!tree->GetSafeHwnd())return;
    std::vector<HTREEITEM> work;
    if(auto root=tree->GetRootItem())work.push_back(root);
    while(!work.empty()&&result.size()<100000) {
        auto item=work.back();work.pop_back();
        if(auto next=tree->GetNextSiblingItem(item))work.push_back(next);
        if(auto child=tree->GetChildItem(item))work.push_back(child);
        else if(const auto crc=tree->GetItemData(item)) {
            CString name=tree->GetItemText(item);
            result.push_back({static_cast<DWORD>(crc),std::string(static_cast<LPCSTR>(name))});
        }
    }
}
void CMainFrame::ModernExecute(WPARAM command, LPARAM value)
{
    using namespace AmphyUI;
    auto* doc=static_cast<CWorldEditorDoc*>(GetActiveDocument());
    if(!doc)return;
    auto* map=doc->GetMapManagerAccessor();auto* scene=doc->GetSceneMap();
    const bool ready=map&&map->IsMapReady();
    if(scene && scene->PlaytestActive()) {
        if(command==PlayStop)scene->StopPlaytest();
        return;
    }
    if(command==PlayStartAt) {
        PlaySpawnRequest request;
        if(TakePlaySpawnRequest(request)&&ready&&doc->GetActiveMode()==ID_VIEW_MAP&&
            request.generation==map->GetCollisionOverlayGeneration())
            scene->StartPlaytestAt(request.x,request.y,request.z);
        return;
    }
    if(command==PlayStart) {
        if(ready&&doc->GetActiveMode()==ID_VIEW_MAP)scene->StartPlaytest();
        return;
    }
    auto showMapPage=[&](UINT id) {
        doc->SetActiveMode(ID_VIEW_MAP);
        ShowControlBar(&m_wndMapCtrlBar,TRUE,FALSE);
        ShowControlBar(&m_wndObjectCtrlBar,FALSE,FALSE);
        ShowControlBar(&m_wndEffectCtrlBar,FALSE,FALSE);
        ShowControlBar(&m_wndFlyCtrlBar,FALSE,FALSE);
        for(UINT n:{IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_OBJECT,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE})
            m_wndMapCtrlBar.m_pageTab.CheckDlgButton(n,n==id?BST_CHECKED:BST_UNCHECKED);
        UpdateMapControlBar();
    };
    // File and placement actions may use hidden legacy handlers without leaving their bar visible.
    auto hideMapPage=[&](){ if(AmphyUI::Enabled())ShowControlBar(&m_wndMapCtrlBar,FALSE,FALSE); };
    auto fileAction=[&](UINT id) {
        auto& page=m_wndMapCtrlBar.m_pageFile;
        auto* button=page.GetDlgItem(id);
        if(button)page.SendMessage(WM_COMMAND,MAKEWPARAM(id,BN_CLICKED),reinterpret_cast<LPARAM>(button->GetSafeHwnd()));
    };
    switch(command) {
        case Chrome: {
            ShowControlBar(&m_wndFileToolBar,value?FALSE:TRUE,FALSE);
            ShowControlBar(&m_wndStatusBar,value?FALSE:TRUE,FALSE);
            if(value) {
                ShowControlBar(&m_wndMapCtrlBar,FALSE,FALSE);
                ShowControlBar(&m_wndObjectCtrlBar,FALSE,FALSE);
                ShowControlBar(&m_wndEffectCtrlBar,FALSE,FALSE);
                ShowControlBar(&m_wndFlyCtrlBar,FALSE,FALSE);
            } else {
                const int mode=doc->GetActiveMode();
                ShowControlBar(&m_wndMapCtrlBar,mode==ID_VIEW_MAP,FALSE);
                ShowControlBar(&m_wndObjectCtrlBar,mode==ID_VIEW_OBJECT,FALSE);
                ShowControlBar(&m_wndEffectCtrlBar,mode==ID_VIEW_EFFECT,FALSE);
                ShowControlBar(&m_wndFlyCtrlBar,mode==ID_VIEW_FLY,FALSE);
            }
            return;
        }
        case CreateMap:{
            NewMapRequest request;
            if(!map||!TakeNewMapRequest(request))return;
            if(request.x<1||request.x>256||request.y<1||request.y>256)return;
            map->SetNewMapName(request.name);
            map->SetNewMapSizeX(static_cast<WORD>(request.x));
            map->SetNewMapSizeY(static_cast<WORD>(request.y));
            map->CreateNewOutdoorMap(request.jolt);
            hideMapPage();return;
        }
        case NewMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_NEW);hideMapPage();return;
        case OpenMap:showMapPage(IDC_MAP_TAB_FILE);fileAction(IDC_MAP_FILE_LOAD);hideMapPage();return;
        case SaveMap:if(ready)fileAction(IDC_MAP_FILE_SAVE);return;
        case MapMode:showMapPage(IDC_MAP_TAB_FILE);hideMapPage();return;
        case ObjectMode:case EffectMode:case FlyMode:
            SendMessage(WM_COMMAND,command==ObjectMode?ID_VIEW_OBJECT:command==EffectMode?ID_VIEW_EFFECT:ID_VIEW_FLY);return;
        case LegacyPanel:{
            CControlBar* bar=&m_wndMapCtrlBar;
            if(doc->GetActiveMode()==ID_VIEW_OBJECT)bar=&m_wndObjectCtrlBar;
            else if(doc->GetActiveMode()==ID_VIEW_EFFECT)bar=&m_wndEffectCtrlBar;
            else if(doc->GetActiveMode()==ID_VIEW_FLY)bar=&m_wndFlyCtrlBar;
            ShowControlBar(bar,!bar->IsWindowVisible(),FALSE);return;
        }
    }
    if(!ready)return;
    switch(command) {
        case Undo:OnUndo();break;case Redo:OnRedo();break;
        case MapFile:showMapPage(IDC_MAP_TAB_FILE);break;
        case Terrain:showMapPage(IDC_MAP_TAB_TERRAIN);break;
        case Properties:showMapPage(IDC_MAP_TAB_OBJECT);break;
        case Environment:showMapPage(IDC_MAP_TAB_ENVIRONMENT);break;
        case Attributes:showMapPage(IDC_MAP_TAB_ATTRIBUTE);break;
        case Compile:scene->ModernCompile();break;
        case LoadPhysics:scene->ModernLoadPhysics();break;
        case LoadOverlay:scene->ModernLoadOverlay();break;
        case ClearOverlay:scene->ModernClearOverlay();break;
        case Collision:scene->ModernToggleCollision();break;
        case PatchGrid:scene->SetPatchGrid(!scene->GetPatchGrid());break;
        case Wireframe:map->ToggleWireframe();break;
        case BrushSize:if(value>=0&&value<=255)map->SetBrushSize(static_cast<BYTE>(value));break;
        case BrushSizeY:if(value>=0&&value<=255)map->SetBrushSizeY(static_cast<BYTE>(value));break;
        case BrushStrength:if(value>=0&&value<=255)map->SetBrushStrength(static_cast<BYTE>(value));break;
        case BrushShape:showMapPage(IDC_MAP_TAB_TERRAIN);map->SetBrushShape(value==0?CTerrainAccessor::BRUSH_SHAPE_CIRCLE:CTerrainAccessor::BRUSH_SHAPE_SQUARE);hideMapPage();break;
        case BrushType:{
            const DWORD modes[]={CTerrainAccessor::BRUSH_TYPE_UP,CTerrainAccessor::BRUSH_TYPE_DOWN,CTerrainAccessor::BRUSH_TYPE_PLATEAU,CTerrainAccessor::BRUSH_TYPE_NOISE,CTerrainAccessor::BRUSH_TYPE_SMOOTH};
            if(value>=0&&value<5){
                showMapPage(IDC_MAP_TAB_TERRAIN);
                auto& page=m_wndMapCtrlBar.m_pageTerrain;
                page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_CHECKED);
                page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_UNCHECKED);
                page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_UNCHECKED);
                map->SetHeightEditing(true);map->SetTextureEditing(false);map->SetWaterEditing(false);map->SetAttrEditing(false);
                map->SetBrushType(modes[value]);hideMapPage();
            }break;
        }
        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;
    }
}
