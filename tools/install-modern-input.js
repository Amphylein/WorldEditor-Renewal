// GPL-3.0. Install after W9 diagnostics and object transforms.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-modern-input.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/WorldEditorView.h",
    "old": "\t\tvoid Process();",
    "neu": "\t\tvoid Process();\n        bool ModernCanTick(){return m_bInitialized&&!IsLocked()&&GetSafeHwnd()&&IsWindowVisible()&&\n            !::IsIconic(::GetAncestor(GetSafeHwnd(),GA_ROOT));}"
  },
  {
    "p": "WorldEditor/WorldEditor.cpp",
    "old": "BOOL CWorldEditorApp::OnIdle (LONG lCount)\n{\n\tCMainFrame * pFrame = (CMainFrame*)AfxGetMainWnd();\n\tCWorldEditorView * pView = (CWorldEditorView*)pFrame->GetActiveView();\n\n\tpView->Process();\n\n\treturn CWinApp::OnIdle (lCount);\n}",
    "neu": "BOOL CWorldEditorApp::OnIdle (LONG lCount)\n{\n    const BOOL more=CWinApp::OnIdle(lCount);\n    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());\n    auto* view=frame?static_cast<CWorldEditorView*>(frame->GetActiveView()):nullptr;\n    if(!view||!view->ModernCanTick())return more;\n    const auto frameStart=GetTickCount64();\n    view->Process();\n    // ImGui's queued events and asynchronous playtest build polling need\n    // frames even when no further Win32 message arrives. Process already\n    // throttles successful frames to ~60 Hz. Cover early device-loss returns.\n    if(AmphyUI::Enabled()){\n        const auto elapsed=GetTickCount64()-frameStart;\n        if(elapsed<16)Sleep(static_cast<DWORD>(16-elapsed));\n        return TRUE;\n    }\n    return more;\n}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.h",
    "old": "bool CaptureKeyboard();",
    "neu": "bool CaptureKeyboard();\nbool DispatchingInput();"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "bool mouseScene[3]{};",
    "neu": "bool mouseScene[3]{},mouseUI[3]{},dispatchingInput=false,uiFocusPending=false;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    // External tools windows enabled by default; set 0 for single viewport.\n    if(multi[0]!=L'0')",
    "neu": "    // Keep input on the MFC view HWND by default. Detached platform\n    // windows remain an explicit experimental opt-in.\n    if(multi[0]==L'1')"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "mouseScene[0]=mouseScene[1]=mouseScene[2]=false;keyScene.fill(false);",
    "neu": "mouseScene[0]=mouseScene[1]=mouseScene[2]=false;mouseUI[0]=mouseUI[1]=mouseUI[2]=false;uiFocusPending=false;keyScene.fill(false);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "bool CaptureKeyboard(){return Enabled()&&ctx&&ImGui::GetIO().WantCaptureKeyboard;}",
    "neu": "bool CaptureKeyboard(){\n    if(!Enabled()||!ctx)return false;\n    ImGui::SetCurrentContext(ctx);\n    const auto& io=ImGui::GetIO();\n    return io.WantCaptureKeyboard||io.WantTextInput||uiFocusPending||mouseUI[0]||mouseUI[1]||mouseUI[2];\n}\nbool DispatchingInput(){return dispatchingInput;}"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "bool HandleMessage(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp) {\n    if(!Enabled()||!ctx||hwnd!=host)return false;\n    ImGui::SetCurrentContext(ctx);\n    ImGui_ImplWin32_WndProcHandler(hwnd,msg,wp,lp);\n    const auto& io=ImGui::GetIO();\n    const bool sceneDrag=mouseScene[0]||mouseScene[1]||mouseScene[2];\n    int buttonIndex=-1;bool down=false;\n    switch(msg) {\n        case WM_LBUTTONDOWN:case WM_LBUTTONDBLCLK:buttonIndex=0;down=true;break;\n        case WM_RBUTTONDOWN:case WM_RBUTTONDBLCLK:buttonIndex=1;down=true;break;\n        case WM_MBUTTONDOWN:case WM_MBUTTONDBLCLK:buttonIndex=2;down=true;break;\n        case WM_LBUTTONUP:buttonIndex=0;break;case WM_RBUTTONUP:buttonIndex=1;break;case WM_MBUTTONUP:buttonIndex=2;break;\n    }\n    const bool mouseCaptured=io.WantCaptureMouse || ((buttonIndex>=0||msg==WM_MOUSEMOVE||msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)&&overPanel(hwnd,msg,lp));\n    if(buttonIndex>=0) {\n        if(down){mouseScene[buttonIndex]=sceneDrag||!mouseCaptured;if(!mouseScene[buttonIndex])::SetFocus(hwnd);return !mouseScene[buttonIndex];}\n        const bool pass=mouseScene[buttonIndex];mouseScene[buttonIndex]=false;return !pass;\n    }\n    if(msg==WM_MOUSEMOVE||msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)return mouseCaptured&&!sceneDrag;\n    if((msg==WM_KEYDOWN||msg==WM_SYSKEYDOWN)&&wp<keyScene.size()) {\n        if(wp==VK_F12)return false;\n        if(!(lp&(1LL<<30)))keyScene[wp]=!io.WantCaptureKeyboard;\n        return !keyScene[wp];\n    }\n    if((msg==WM_KEYUP||msg==WM_SYSKEYUP)&&wp<keyScene.size()) {\n        const bool pass=keyScene[wp];keyScene[wp]=false;return !pass;\n    }\n    return msg==WM_CHAR&&io.WantTextInput;\n}\n",
    "neu": "bool HandleMessage(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp) {\n    if(!Enabled()||!ctx||hwnd!=host)return false;\n    ImGui::SetCurrentContext(ctx);\n    auto& io=ImGui::GetIO();\n    auto backend=[&](){\n        const bool previous=dispatchingInput;dispatchingInput=true;\n        ImGui_ImplWin32_WndProcHandler(hwnd,msg,wp,lp);\n        dispatchingInput=previous;\n    };\n    if(msg==WM_CAPTURECHANGED&&dispatchingInput)return false;\n    if(msg==WM_CANCELMODE||msg==WM_KILLFOCUS||msg==WM_CAPTURECHANGED){\n        for(int i=0;i<3;++i){\n            if(mouseUI[i])io.AddMouseButtonEvent(i,false);\n            mouseScene[i]=mouseUI[i]=false;\n        }\n        if(msg!=WM_CAPTURECHANGED){keyScene.fill(false);uiFocusPending=false;}\n        backend();return false;\n    }\n    const bool sceneDrag=mouseScene[0]||mouseScene[1]||mouseScene[2];\n    const bool uiDrag=mouseUI[0]||mouseUI[1]||mouseUI[2];\n    int index=-1;bool down=false;\n    switch(msg){\n        case WM_LBUTTONDOWN:case WM_LBUTTONDBLCLK:index=0;down=true;break;\n        case WM_RBUTTONDOWN:case WM_RBUTTONDBLCLK:index=1;down=true;break;\n        case WM_MBUTTONDOWN:case WM_MBUTTONDBLCLK:index=2;down=true;break;\n        case WM_LBUTTONUP:index=0;break;case WM_RBUTTONUP:index=1;break;case WM_MBUTTONUP:index=2;break;\n    }\n    const bool over=io.WantCaptureMouse||((index>=0||msg==WM_MOUSEMOVE||msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL)&&overPanel(hwnd,msg,lp));\n    if(index>=0){\n        if(down){\n            if(::GetFocus()!=hwnd)::SetFocus(hwnd);\n            // A gesture belongs to exactly one consumer until button-up.\n            // Never send scene presses to the ImGui backend (which would\n            // otherwise own/release the same Win32 capture as MFC).\n            mouseScene[index]=sceneDrag||(!uiDrag&&!over);\n            mouseUI[index]=!mouseScene[index];\n            uiFocusPending=mouseUI[index];\n            if(mouseUI[index])backend();\n            AmphyEditorDiag::Log(\"INPUT\",\"button=%d down owner=%s\",index,mouseUI[index]?\"imgui\":\"scene\");\n            return mouseUI[index];\n        }\n        const bool scene=mouseScene[index],ui=mouseUI[index];\n        mouseScene[index]=mouseUI[index]=false;\n        if(ui){backend();return true;}\n        return !scene; // ignore unmatched releases, never start an action\n    }\n    if(msg==WM_MOUSEMOVE){backend();return uiDrag||(!sceneDrag&&over);}\n    if(msg==WM_MOUSEWHEEL||msg==WM_MOUSEHWHEEL){\n        if(uiDrag||(!sceneDrag&&over)){backend();return true;}\n        return false;\n    }\n    backend();\n    if((msg==WM_KEYDOWN||msg==WM_SYSKEYDOWN)&&wp<keyScene.size()){\n        if(wp==VK_F12)return false;\n        if(!(lp&(1LL<<30)))keyScene[wp]=!CaptureKeyboard();\n        return !keyScene[wp];\n    }\n    if((msg==WM_KEYUP||msg==WM_SYSKEYUP)&&wp<keyScene.size()){\n        const bool pass=keyScene[wp];keyScene[wp]=false;return !pass;\n    }\n    return msg==WM_CHAR&&(io.WantTextInput||uiFocusPending);\n}\n"
  },
  {
    "p": "WorldEditor/DockingBar/MapObjectPage.cpp",
    "old": "#include \"MapObjectPage.h\"",
    "neu": "#include \"MapObjectPage.h\"\n#include \"../ModernUI/ModernUI.h\""
  },
  {
    "p": "WorldEditor/DockingBar/MapObjectPage.cpp",
    "old": "\t// Cursor\n\tconst HTREEITEM c_hTreeItem = m_ctrlPropertyTree.GetSelectedItem();",
    "neu": "    // The hidden MFC tree must not overwrite the ImGui-owned cursor on\n    // selection refresh, wheel input, or command UI updates.\n    if(AmphyUI::Enabled())return;\n\t// Cursor\n\tconst HTREEITEM c_hTreeItem = m_ctrlPropertyTree.GetSelectedItem();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "\t\tvoid SetEditingMode (int iMode);",
    "neu": "\t\tvoid SetEditingMode (int iMode);\n        bool ModernObjectMode() const {return m_iEditingMode==EDITING_MODE_OBJECT;}\n        void ModernCancelObjectGesture();\n        bool ModernMarquee(RECT& out) const;\n        void ModernObjectDown(UINT flags,CPoint point);\n        void ModernObjectUp(bool select);\n        bool m_modernObjectMove=false,m_modernObjectMoved=false,m_modernMarquee=false,m_modernPendingPlay=false;\n        CPoint m_modernMarqueeStart{},m_modernMarqueeEnd{};"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "#include \"SceneMap.h\"",
    "neu": "#include \"SceneMap.h\"\n#include \"../ModernUI/ModernUI.h\"\n#include \"../DataCtrl/MapAccessorArea.h\""
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\t\tcase VK_ESCAPE:\n\t\t\t__ClearCursor();\n\t\t\tbreak;",
    "neu": "\t\tcase VK_ESCAPE:\n            if(AmphyUI::Enabled()&&ModernObjectMode()){\n                ModernCancelObjectGesture();\n                if(m_CursorRenderer.GetCurrentCRC())ChangeCursor(0);\n                else m_pMapManagerAccessor->CancelSelect();\n                break;\n            }\n\t\t\t__ClearCursor();\n\t\t\tbreak;"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\t\tcase EDITING_MODE_OBJECT:\n\t\t\t__ClearCursor();\n\t\t\tbreak;",
    "neu": "\t\tcase EDITING_MODE_OBJECT:\n            if(AmphyUI::Enabled()){ModernObjectDown(nFlags,point);break;}\n\t\t\t__ClearCursor();\n\t\t\tbreak;"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::OnLButtonUp()\n{",
    "neu": "void CSceneMap::OnLButtonUp()\n{\n    if(AmphyUI::Enabled()&&ModernObjectMode()){ModernObjectUp(true);return;}"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\t\tcase EDITING_MODE_OBJECT:\n\n\t\t\tm_bObjectIsMoved = TRUE;",
    "neu": "\t\tcase EDITING_MODE_OBJECT:\n            if(AmphyUI::Enabled()){\n                m_CursorRenderer.SetCursorPosition(m_vecMouseMapIntersectPosition);\n                if(m_modernMarquee)m_modernMarqueeEnd=CPoint(x,y);\n                else if(m_modernObjectMove&&m_CursorRenderer.IsPicking()){\n                    const auto delta=m_CursorRenderer.GetCursorPosition()-m_CursorRenderer.GetPickedPosition();\n                    m_CursorRenderer.UpdatePickedPosition();\n                    if(std::isfinite(delta.x)&&std::isfinite(delta.y)&&\n                        (std::abs(delta.x)>.01f||std::abs(delta.y)>.01f)){\n                        m_pMapManagerAccessor->MoveSelectedObject(delta.x,delta.y);\n                        m_modernObjectMoved=true;\n                    }\n                }\n                break;\n            }\n\n\t\t\tm_bObjectIsMoved = TRUE;"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\tpView->GetWindowRect (&Rect);\n\tSetPerspective (40.0f, float (Rect.Width()) / float (Rect.Height()), 100.0f, 50000.0f);",
    "neu": "    if(AmphyUI::Enabled())pView->GetClientRect(&Rect);\n    else pView->GetWindowRect(&Rect);\n    if(Rect.Width()<=0||Rect.Height()<=0)return;\n\tif(!AmphyUI::Enabled())SetPerspective (40.0f, float (Rect.Width()) / float (Rect.Height()), 100.0f, 50000.0f);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::ClearCursor()\n{\n\tm_CursorRenderer.ClearCursor();",
    "neu": "void CSceneMap::ClearCursor()\n{\n    if(AmphyUI::Enabled())m_dwCursorObjectCRC=0;\n\tm_CursorRenderer.ClearCursor();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::SetEditingMode (int iMode)\n{\n\tif (m_iEditingMode != iMode)\n\t{",
    "neu": "void CSceneMap::SetEditingMode (int iMode)\n{\n\tif (m_iEditingMode != iMode)\n\t{\n        if(AmphyUI::Enabled())ModernCancelObjectGesture();"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::OnLButtonDown (UINT nFlags, CPoint point)\n{",
    "neu": "namespace {\nbool ModernProjectObject(const CArea::TObjectData& d,const D3DXMATRIX& vp,const CRect& client,CPoint& point){\n    const D3DXVECTOR4 origin(d.Position.x,d.Position.y,d.Position.z+d.m_fHeightBias,1.f);\n    D3DXVECTOR4 clip;D3DXVec4Transform(&clip,&origin,&vp);\n    if(!std::isfinite(clip.w)||clip.w<=0||!std::isfinite(clip.z)||clip.z<0||clip.z>clip.w)return false;\n    const float x=clip.x/clip.w,y=clip.y/clip.w;\n    if(!std::isfinite(x)||!std::isfinite(y)||std::abs(x)>1||std::abs(y)>1)return false;\n    point=CPoint(static_cast<LONG>((x+1)*.5f*client.Width()),\n                 static_cast<LONG>((1-y)*.5f*client.Height()));\n    return true;\n}\nbool ModernProjection(D3DXMATRIX& vp,CRect& client){\n    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());\n    auto* view=frame?frame->GetActiveView():nullptr;\n    if(!view)return false;\n    view->GetClientRect(&client);\n    if(client.Width()<=0||client.Height()<=0)return false;\n    D3DXMATRIX v,p;\n    STATEMANAGER.GetTransform(D3DTS_VIEW,&v);\n    STATEMANAGER.GetTransform(D3DTS_PROJECTION,&p);\n    D3DXMatrixMultiply(&vp,&v,&p);return true;\n}\n}\nbool CSceneMap::ModernMarquee(RECT& out) const{\n    if(!m_modernMarquee)return false;\n    out.left=(std::min)(m_modernMarqueeStart.x,m_modernMarqueeEnd.x);\n    out.right=(std::max)(m_modernMarqueeStart.x,m_modernMarqueeEnd.x);\n    out.top=(std::min)(m_modernMarqueeStart.y,m_modernMarqueeEnd.y);\n    out.bottom=(std::max)(m_modernMarqueeStart.y,m_modernMarqueeEnd.y);\n    return true;\n}\nvoid CSceneMap::ModernObjectDown(UINT flags,CPoint point){\n    if(PlaytestActive()||PlaytestPreparing())return;\n    ModernCancelObjectGesture();\n    if(m_CursorRenderer.GetCurrentCRC()){\n        // Reuse the reviewed placement implementation (including Jolt ray\n        // placement); the actual RMB is reserved for camera navigation.\n        AmphyEditorDiag::Log(\"INPUT\",\"LMB place crc=%lu\",static_cast<unsigned long>(m_CursorRenderer.GetCurrentCRC()));\n        OnRButtonDown();return;\n    }\n    CAreaAccessor* picked=nullptr;int index=-1;\n    const bool forceRect=(flags&MK_SHIFT)!=0;\n    if(!forceRect){\n        // Prefer the central loaded sector, then the surrounding eight.\n        const BYTE areaOrder[9]={4,0,1,2,3,5,6,7,8};\n        for(int areaIndex=0;areaIndex<9;++areaIndex){\n            const BYTE areaSlot=areaOrder[areaIndex];\n            CAreaAccessor* area=nullptr;\n            if(m_pMapManagerAccessor->GetArea(areaSlot,&area)&&area){\n                const int hit=area->GetPickedObjectIndex();\n                if(hit>=0){picked=area;index=hit;break;}\n            }\n        }\n        // Trees/effects or geometry without legacy ray picking: allow a\n        // small projected-origin hit, never an arbitrary distant object.\n        if(!picked){\n            D3DXMATRIX vp;CRect client;\n            if(ModernProjection(vp,client)){\n                long best=13*13;\n                for(BYTE slot=0;slot<9;++slot){\n                    CAreaAccessor* area=nullptr;if(!m_pMapManagerAccessor->GetArea(slot,&area)||!area)continue;\n                    for(DWORD i=0;i<area->GetObjectDataCount();++i){\n                        const CArea::TObjectData* data=nullptr;CPoint projected;\n                        if(!area->GetObjectDataPointer(i,&data)||!data||!ModernProjectObject(*data,vp,client,projected))continue;\n                        const long dx=point.x-projected.x,dy=point.y-projected.y;\n                        if(std::abs(dx)>12||std::abs(dy)>12)continue;\n                        const long dist=dx*dx+dy*dy;\n                        if(dist<best){best=dist;picked=area;index=static_cast<int>(i);}\n                    }\n                }\n            }\n        }\n    }\n    if(picked&&index>=0){\n        if(!(flags&MK_CONTROL)&&!picked->IsSelectedObject(index))m_pMapManagerAccessor->CancelSelect();\n        picked->SelectObject(index);\n        m_pMapManagerAccessor->BackupObject();\n        m_CursorRenderer.PickStart();\n        m_modernObjectMove=true;m_modernObjectMoved=false;\n        AmphyEditorDiag::Log(\"INPUT\",\"LMB selected index=%d\",index);\n    }else{\n        m_pMapManagerAccessor->CancelSelect();\n        m_modernMarquee=true;m_modernMarqueeStart=m_modernMarqueeEnd=point;\n    }\n}\nvoid CSceneMap::ModernObjectUp(bool select){\n    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()){\n        m_modernObjectMove=m_modernObjectMoved=m_modernMarquee=false;\n        m_CursorRenderer.PickEnd();return;\n    }\n    if(m_modernObjectMove&&m_modernObjectMoved)m_pMapManagerAccessor->BackupObjectCurrent();\n    RECT box{};\n    if(select&&ModernMarquee(box)&&box.right-box.left>=4&&box.bottom-box.top>=4){\n        D3DXMATRIX vp;CRect client;\n        if(ModernProjection(vp,client)){\n            unsigned count=0;\n            for(BYTE slot=0;slot<9;++slot){\n                CAreaAccessor* area=nullptr;if(!m_pMapManagerAccessor->GetArea(slot,&area)||!area)continue;\n                for(DWORD i=0;i<area->GetObjectDataCount();++i){\n                    const CArea::TObjectData* data=nullptr;CPoint projected;\n                    if(!area->GetObjectDataPointer(i,&data)||!data||!ModernProjectObject(*data,vp,client,projected))continue;\n                    if(projected.x>=box.left&&projected.x<=box.right&&projected.y>=box.top&&projected.y<=box.bottom){\n                        area->SelectObject(i);++count;\n                    }\n                }\n            }\n            AmphyEditorDiag::Log(\"INPUT\",\"Marquee selected=%u\",count);\n        }\n    }\n    m_modernObjectMove=m_modernObjectMoved=m_modernMarquee=false;\n    m_CursorRenderer.PickEnd();\n}\nvoid CSceneMap::ModernCancelObjectGesture(){ModernObjectUp(false);}\n\nvoid CSceneMap::OnLButtonDown (UINT nFlags, CPoint point)\n{",
    "upgradeFrom": "namespace {\nbool ModernProjectObject(const CArea::TObjectData& d,const D3DXMATRIX& vp,const CRect& client,CPoint& point){\n    const D3DXVECTOR4 origin(d.Position.x,d.Position.y,d.Position.z+d.m_fHeightBias,1.f);\n    D3DXVECTOR4 clip;D3DXVec4Transform(&clip,&origin,&vp);\n    if(!std::isfinite(clip.w)||clip.w<=0||!std::isfinite(clip.z)||clip.z<0||clip.z>clip.w)return false;\n    const float x=clip.x/clip.w,y=clip.y/clip.w;\n    if(!std::isfinite(x)||!std::isfinite(y)||std::abs(x)>1||std::abs(y)>1)return false;\n    point=CPoint(static_cast<LONG>((x+1)*.5f*client.Width()),\n                 static_cast<LONG>((1-y)*.5f*client.Height()));\n    return true;\n}\nbool ModernProjection(D3DXMATRIX& vp,CRect& client){\n    auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd());\n    auto* view=frame?frame->GetActiveView():nullptr;\n    if(!view)return false;\n    view->GetClientRect(&client);\n    if(client.Width()<=0||client.Height()<=0)return false;\n    D3DXMATRIX v,p;\n    STATEMANAGER.GetTransform(D3DTS_VIEW,&v);\n    STATEMANAGER.GetTransform(D3DTS_PROJECTION,&p);\n    D3DXMatrixMultiply(&vp,&v,&p);return true;\n}\n}\nbool CSceneMap::ModernMarquee(RECT& out) const{\n    if(!m_modernMarquee)return false;\n    out.left=(std::min)(m_modernMarqueeStart.x,m_modernMarqueeEnd.x);\n    out.right=(std::max)(m_modernMarqueeStart.x,m_modernMarqueeEnd.x);\n    out.top=(std::min)(m_modernMarqueeStart.y,m_modernMarqueeEnd.y);\n    out.bottom=(std::max)(m_modernMarqueeStart.y,m_modernMarqueeEnd.y);\n    return true;\n}\nvoid CSceneMap::ModernObjectDown(UINT flags,CPoint point){\n    if(PlaytestActive()||PlaytestPreparing())return;\n    ModernCancelObjectGesture();\n    if(m_CursorRenderer.GetCurrentCRC()){\n        // Reuse the reviewed placement implementation (including Jolt ray\n        // placement); the actual RMB is reserved for camera navigation.\n        AmphyEditorDiag::Log(\"INPUT\",\"LMB place crc=%lu\",static_cast<unsigned long>(m_CursorRenderer.GetCurrentCRC()));\n        OnRButtonDown();return;\n    }\n    CAreaAccessor* picked=nullptr;int index=-1;\n    const bool forceRect=(flags&MK_SHIFT)!=0;\n    if(!forceRect){\n        // Prefer the central loaded sector, then the surrounding eight.\n        for(BYTE slot:{BYTE(4),BYTE(0),BYTE(1),BYTE(2),BYTE(3),BYTE(5),BYTE(6),BYTE(7),BYTE(8)}){\n            CAreaAccessor* area=nullptr;\n            if(m_pMapManagerAccessor->GetArea(slot,&area)&&area){\n                const int hit=area->GetPickedObjectIndex();\n                if(hit>=0){picked=area;index=hit;break;}\n            }\n        }\n        // Trees/effects or geometry without legacy ray picking: allow a\n        // small projected-origin hit, never an arbitrary distant object.\n        if(!picked){\n            D3DXMATRIX vp;CRect client;\n            if(ModernProjection(vp,client)){\n                long best=13*13;\n                for(BYTE slot=0;slot<9;++slot){\n                    CAreaAccessor* area=nullptr;if(!m_pMapManagerAccessor->GetArea(slot,&area)||!area)continue;\n                    for(DWORD i=0;i<area->GetObjectDataCount();++i){\n                        const CArea::TObjectData* data=nullptr;CPoint projected;\n                        if(!area->GetObjectDataPointer(i,&data)||!data||!ModernProjectObject(*data,vp,client,projected))continue;\n                        const long dx=point.x-projected.x,dy=point.y-projected.y;\n                        if(std::abs(dx)>12||std::abs(dy)>12)continue;\n                        const long dist=dx*dx+dy*dy;\n                        if(dist<best){best=dist;picked=area;index=static_cast<int>(i);}\n                    }\n                }\n            }\n        }\n    }\n    if(picked&&index>=0){\n        if(!(flags&MK_CONTROL)&&!picked->IsSelectedObject(index))m_pMapManagerAccessor->CancelSelect();\n        picked->SelectObject(index);\n        m_pMapManagerAccessor->BackupObject();\n        m_CursorRenderer.PickStart();\n        m_modernObjectMove=true;m_modernObjectMoved=false;\n        AmphyEditorDiag::Log(\"INPUT\",\"LMB selected index=%d\",index);\n    }else{\n        m_pMapManagerAccessor->CancelSelect();\n        m_modernMarquee=true;m_modernMarqueeStart=m_modernMarqueeEnd=point;\n    }\n}\nvoid CSceneMap::ModernObjectUp(bool select){\n    if(!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()){\n        m_modernObjectMove=m_modernObjectMoved=m_modernMarquee=false;\n        m_CursorRenderer.PickEnd();return;\n    }\n    if(m_modernObjectMove&&m_modernObjectMoved)m_pMapManagerAccessor->BackupObjectCurrent();\n    RECT box{};\n    if(select&&ModernMarquee(box)&&box.right-box.left>=4&&box.bottom-box.top>=4){\n        D3DXMATRIX vp;CRect client;\n        if(ModernProjection(vp,client)){\n            unsigned count=0;\n            for(BYTE slot=0;slot<9;++slot){\n                CAreaAccessor* area=nullptr;if(!m_pMapManagerAccessor->GetArea(slot,&area)||!area)continue;\n                for(DWORD i=0;i<area->GetObjectDataCount();++i){\n                    const CArea::TObjectData* data=nullptr;CPoint projected;\n                    if(!area->GetObjectDataPointer(i,&data)||!data||!ModernProjectObject(*data,vp,client,projected))continue;\n                    if(projected.x>=box.left&&projected.x<=box.right&&projected.y>=box.top&&projected.y<=box.bottom){\n                        area->SelectObject(i);++count;\n                    }\n                }\n            }\n            AmphyEditorDiag::Log(\"INPUT\",\"Marquee selected=%u\",count);\n        }\n    }\n    m_modernObjectMove=m_modernObjectMoved=m_modernMarquee=false;\n    m_CursorRenderer.PickEnd();\n}\nvoid CSceneMap::ModernCancelObjectGesture(){ModernObjectUp(false);}\n\nvoid CSceneMap::OnLButtonDown (UINT nFlags, CPoint point)\n{"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tRunLButtonDown (nFlags, point);\n\tm_ViewportManager.LeftButtonDown (point);",
    "neu": "    if(AmphyUI::Enabled()&&GetDocument()->GetActiveMode()==ID_VIEW_MAP&&GetDocument()->GetSceneMap()->ModernObjectMode())\n        RunMouseMove(point.x,point.y); // refresh picking ray before click\n\tRunLButtonDown (nFlags, point);\n\tm_ViewportManager.LeftButtonDown (point);"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tRunLButtonUp();\n\tm_ViewportManager.LeftButtonUp (point);",
    "neu": "    if(AmphyUI::Enabled()&&GetDocument()->GetActiveMode()==ID_VIEW_MAP&&GetDocument()->GetSceneMap()->ModernObjectMode())\n        RunMouseMove(point.x,point.y);\n\tRunLButtonUp();\n\tm_ViewportManager.LeftButtonUp (point);"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tRunRButtonDown();\n\tm_ViewportManager.RightButtonDown (point);",
    "neu": "    const bool orbit=AmphyUI::Enabled()&&GetDocument()->GetActiveMode()==ID_VIEW_MAP&&GetDocument()->GetSceneMap()->ModernObjectMode();\n    if(!orbit)RunRButtonDown();\n\tm_ViewportManager.RightButtonDown (point);"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tRunRButtonUp();\n\tm_ViewportManager.RightButtonUp (point);",
    "neu": "    const bool orbit=AmphyUI::Enabled()&&GetDocument()->GetActiveMode()==ID_VIEW_MAP&&GetDocument()->GetSceneMap()->ModernObjectMode();\n    if(!orbit)RunRButtonUp();\n\tm_ViewportManager.RightButtonUp (point);"
  },
  {
    "p": "WorldEditor/ViewportManager.cpp",
    "old": "#include \"WorldEditorDoc.h\"",
    "neu": "#include \"WorldEditorDoc.h\"\n#include \"ModernUI/ModernUI.h\""
  },
  {
    "p": "WorldEditor/ViewportManager.cpp",
    "old": "\tif (m_ClickedLeftButton)\n\t{",
    "neu": "    const bool modernObjects=AmphyUI::Enabled()&&doc&&doc->GetActiveMode()==ID_VIEW_MAP&&doc->GetSceneMap()->ModernObjectMode();\n    if(modernObjects){\n        if(m_ClickedRightButton){\n            const float roll=(Mouse.x-m_ClickedRightButtonPoint.x)*0.3f;\n            const float pitch=max(-pCurrentCamera->GetPitch()-89.9f,min(89.9f-pCurrentCamera->GetPitch(),(Mouse.y-m_ClickedRightButtonPoint.y)*0.3f));\n            pCurrentCamera->RotateEyeAroundTarget(pitch,roll);\n            m_ClickedRightButtonPoint=Mouse;\n        }\n        return;\n    }\n\tif (m_ClickedLeftButton)\n\t{"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "        auto* scene=doc?doc->GetSceneMap():nullptr;\n        if(scene&&message==AmphyUI::CommandMessage",
    "neu": "        auto* scene=doc?doc->GetSceneMap():nullptr;\n        if(scene&&AmphyUI::Enabled()&&!AmphyUI::DispatchingInput()&&\n           (message==WM_CANCELMODE||message==WM_KILLFOCUS||message==WM_CAPTURECHANGED)){\n            scene->ModernCancelObjectGesture();\n            m_ViewportManager.LeftButtonUp(CPoint(-1,-1));\n            m_ViewportManager.RightButtonUp(CPoint(-1,-1));\n            m_ViewportManager.MiddleButtonUp(CPoint(-1,-1));\n            if(message!=WM_CAPTURECHANGED)m_ViewportManager.ControlKeyUp();\n        }\n        if(scene&&message==AmphyUI::CommandMessage"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);doc->SetEditingMapAttribute(false);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;",
    "neu": "        case Properties:\n        case ChooseAsset:{\n            if(!scene||scene->PlaytestPreparing())break;\n            scene->ModernCancelObjectGesture();\n            doc->SetActiveMode(ID_VIEW_MAP);\n            doc->SetEditingMapAttribute(false);\n            map->EditingEnd();map->SetHeightEditing(false);map->SetTextureEditing(false);\n            map->SetWaterEditing(false);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_OBJECT);\n            map->CancelSelect();\n            // Synchronize legacy tab state for wheel/key commands which still\n            // call UpdateMapControlBar; never show the hidden panel.\n            const UINT objectTabIds[5]={IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_OBJECT,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE};\n            for(int tabIndex=0;tabIndex<5;++tabIndex){\n                const UINT tabId=objectTabIds[tabIndex];\n                m_wndMapCtrlBar.m_pageTab.CheckDlgButton(tabId,tabId==IDC_MAP_TAB_OBJECT?BST_CHECKED:BST_UNCHECKED);\n            }\n            const DWORD crc=command==Properties?0:static_cast<DWORD>(value);\n            scene->ChangeCursor(crc);\n            hideMapPage();\n            AmphyEditorDiag::Log(\"INPUT\",\"Object mode armed crc=%lu\",static_cast<unsigned long>(crc));\n            break;\n        }",
    "upgradeFrom": "        case Properties:\n        case ChooseAsset:{\n            if(!scene||scene->PlaytestPreparing())break;\n            scene->ModernCancelObjectGesture();\n            doc->SetActiveMode(ID_VIEW_MAP);\n            doc->SetEditingMapAttribute(false);\n            map->EditingEnd();map->SetHeightEditing(false);map->SetTextureEditing(false);\n            map->SetWaterEditing(false);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_OBJECT);\n            map->CancelSelect();\n            // Synchronize legacy tab state for wheel/key commands which still\n            // call UpdateMapControlBar; never show the hidden panel.\n            for(UINT id:{IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_OBJECT,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE})\n                m_wndMapCtrlBar.m_pageTab.CheckDlgButton(id,id==IDC_MAP_TAB_OBJECT?BST_CHECKED:BST_UNCHECKED);\n            const DWORD crc=command==Properties?0:static_cast<DWORD>(value);\n            scene->ChangeCursor(crc);\n            hideMapPage();\n            AmphyEditorDiag::Log(\"INPUT\",\"Object mode armed crc=%lu\",static_cast<unsigned long>(crc));\n            break;\n        }"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "    if(command==PlayStart||command==PreparePhysics) {\n        if(ready&&doc->GetActiveMode()==ID_VIEW_MAP)scene->StartPlaytest(command==PlayStart);",
    "neu": "    if(command==PlayStart||command==PreparePhysics) {\n        if(ready&&scene&&doc->GetActiveMode()==ID_VIEW_MAP){\n            scene->ModernCancelObjectGesture();\n            map->EditingEnd();\n            AmphyEditorDiag::Log(\"PLAYTEST\",\"Request start=%d\",int(command==PlayStart));\n            scene->StartPlaytest(command==PlayStart);\n        }else AmphyEditorDiag::Log(\"PLAYTEST\",\"Rejected: no ready map workspace\");"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "        if(m_startPlayAfterBuild)StartPreparedPlaytest();\n        else TraceError(\"[INFO] Jolt scene prepared for editing.\");",
    "neu": "        if(m_startPlayAfterBuild){\n            // A finished compiler can coincide with an ImGui/viewport drag.\n            // Retry after capture is released rather than silently dropping start.\n            m_modernPendingPlay=true;\n            AmphyEditorDiag::Log(\"PLAYTEST\",\"Build ready; waiting for free input\");\n        }else TraceError(\"[INFO] Jolt scene prepared for editing.\");"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    PollPlaytestBuild();",
    "neu": "    PollPlaytestBuild();\n    if(m_modernPendingPlay){\n        if(!m_pMapManagerAccessor->IsMapReady()||!ModernPhysicsReady()||m_playActive){\n            m_modernPendingPlay=false;\n            AmphyEditorDiag::Log(\"PLAYTEST\",\"Pending start cancelled: scene changed\");\n        }else if(!::GetCapture()){\n            m_modernPendingPlay=false;\n            AmphyEditorDiag::Log(\"PLAYTEST\",\"Starting prepared playtest\");\n            StartPreparedPlaytest();\n        }\n    }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    if(!view||::GetCapture()!=nullptr) return;",
    "neu": "    if(!view||::GetCapture()!=nullptr){\n        AmphyEditorDiag::Log(\"PLAYTEST\",\"Spawn rejected: view missing or mouse captured\");\n        return;\n    }"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    ImGui::SeparatorText(\"Object transforms\");",
    "neu": "    ImGui::SeparatorText(\"Object transforms\");\n    ImGui::BeginDisabled(!allowed);\n    if(AmphyEditorDiagUI::Button(\"Select / move objects\"))post(ChooseAsset,0);\n    ImGui::EndDisabled();\n    ImGui::TextWrapped(\"RMB orbit | LMB place or select | drag object to move | empty-space or Shift+drag box-select | Ctrl+click add | Del delete | Esc clear\");"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());\n}\n}",
    "neu": "    if(ready&&inMap&&scene&&scene->ModernObjectMode()){\n        RECT rect{};\n        if(scene->ModernMarquee(rect)){\n            const auto base=ImGui::GetMainViewport()->Pos;\n            auto* draw=ImGui::GetForegroundDrawList(ImGui::GetMainViewport());\n            const ImVec2 a(base.x+rect.left,base.y+rect.top),b(base.x+rect.right,base.y+rect.bottom);\n            draw->AddRectFilled(a,b,IM_COL32(70,150,240,45));\n            draw->AddRect(a,b,IM_COL32(110,185,255,255),0,0,1.5f);\n        }\n    }\n    ImGui::Render();ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());\n}\n}"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "        case Properties:showMapPage(IDC_MAP_TAB_OBJECT);break;\n",
    "neu": "        // Modern object workspace is dispatched with ChooseAsset below.\n"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Select a property to arm the existing placement cursor\");",
    "neu": "        const DWORD armed=ready&&inMap?scene->GetCursorRenererPointer()->GetCurrentCRC():0;\n        if(armed)ImGui::Text(\"Armed placement CRC: %lu\",static_cast<unsigned long>(armed));\n        else ImGui::TextDisabled(\"No asset armed: object selection mode\");\n        ImGui::BeginDisabled(!ready||scene->PlaytestPreparing());\n        if(AmphyEditorDiagUI::Button(\"Select / move objects##assets\"))post(ChooseAsset,0);\n        ImGui::EndDisabled();\n        ImGui::TextDisabled(\"Catalogue highlight is preview only; armed CRC is the active cursor.\");"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::Text(\"Selected objects: %d\",map->GetSelectedObjectCount());",
    "neu": "            int selectedCount=0;\n            for(BYTE slot=0;slot<9;++slot){\n                CAreaAccessor* area=nullptr;\n                if(map->GetArea(slot,&area)&&area)selectedCount+=area->GetSelectedObjectCount();\n            }\n            ImGui::Text(\"Selected objects: %d\",selectedCount);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            if(AmphyEditorDiagUI::Checkbox(\"Show physics capsule\",&capsule))scene->SetPlaytestShowCapsule(capsule);",
    "neu": "            if(AmphyEditorDiagUI::Checkbox(\"Show physics capsule\",&capsule)){\n                scene->SetPlaytestShowCapsule(capsule);\n                AmphyEditorDiag::Log(\"PLAYTEST\",\"Capsule visible=%d\",int(scene->PlaytestShowCapsule()));\n            }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool PlaytestPreparing() const { return m_playBuildProcess!=nullptr; }",
    "neu": "        bool PlaytestPreparing() const { return m_playBuildProcess!=nullptr||m_modernPendingPlay; }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    if(m_playActive||m_playBuildProcess||!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady())return;",
    "neu": "    if(m_playActive||m_playBuildProcess||m_modernPendingPlay||!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady()){\n        AmphyEditorDiag::Log(\"PLAYTEST\",\"Start ignored: already active/preparing or no ready map\");return;\n    }"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "void CWorldEditorView::UpdateCursorPosition (int ix, int iy)\n{\n\tCRect Rect;\n\tGetWindowRect (&Rect);",
    "neu": "void CWorldEditorView::UpdateCursorPosition (int ix, int iy)\n{\n\tCRect Rect;\n    if(AmphyUI::Enabled())GetClientRect(&Rect);else GetWindowRect(&Rect);\n    if(Rect.Width()<=0||Rect.Height()<=0)return;"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tCRect Rect;\n\tGetWindowRect (&Rect);\n\n\tfloat fFOV = m_pDlgPerspective->GetFOV();",
    "neu": "\tCRect Rect;\n    if(AmphyUI::Enabled())GetClientRect(&Rect);else GetWindowRect(&Rect);\n    if(Rect.Width()<=0||Rect.Height()<=0)return;\n\n\tfloat fFOV = m_pDlgPerspective->GetFOV();"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorArea.cpp",
    "old": "int CAreaAccessor::GetPickedObjectIndex()\n{\n\tfor (DWORD i = 0; i < m_ObjectInstanceVector.size(); ++i)\n\t{\n\t\tconst TObjectInstance * c_pObjectInstance = m_ObjectInstanceVector[i];\n\n\t\tif (prt::PROPERTY_TYPE_BUILDING == c_pObjectInstance->dwType)\n\t\t{\n\t\t\tif (c_pObjectInstance->pThingInstance)\n\t\t\t{\n\t\t\t\tfloat fu, fv, ft;\n\t\t\t\tif (c_pObjectInstance->pThingInstance->Intersect (&fu, &fv, &ft))\n\t\t\t\t{\n\t\t\t\t\treturn i;\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\telse if (prt::PROPERTY_TYPE_DUNGEON_BLOCK == c_pObjectInstance->dwType)\n\t\t{\n\t\t\tif (c_pObjectInstance->pDungeonBlock)\n\t\t\t{\n\t\t\t\tfloat fu, fv, ft;\n\t\t\t\tD3DXMATRIX & rmatTransform = c_pObjectInstance->pDungeonBlock->GetTransform();\n\t\t\t\tif (c_pObjectInstance->pDungeonBlock->Intersect (&fu, &fv, &ft))\n\t\t\t\t{\n\t\t\t\t\treturn i;\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\telse if (prt::PROPERTY_TYPE_AMBIENCE == c_pObjectInstance->dwType)\n\t\t{\n\t\t\tTAmbienceInstance * pAmbienceInstance = c_pObjectInstance->pAmbienceInstance;\n\t\t\tif (pAmbienceInstance->Picking())\n\t\t\t{\n\t\t\t\treturn i;\n\t\t\t}\n\t\t}\n\t}\n\n\treturn -1;\n}\n\n",
    "neu": "int CAreaAccessor::GetPickedObjectIndex()\n{\n\tfor (DWORD i = 0; i < m_ObjectInstanceVector.size() && i < m_ObjectDataVector.size(); ++i)\n\t{\n\t\tconst TObjectInstance * c_pObjectInstance = m_ObjectInstanceVector[i];\n        if(!c_pObjectInstance)continue;\n\n\t\tif (prt::PROPERTY_TYPE_BUILDING == c_pObjectInstance->dwType)\n\t\t{\n\t\t\tif (c_pObjectInstance->pThingInstance)\n\t\t\t{\n\t\t\t\tfloat fu, fv, ft;\n\t\t\t\tif (c_pObjectInstance->pThingInstance->Intersect (&fu, &fv, &ft))\n\t\t\t\t{\n\t\t\t\t\treturn i;\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\telse if (prt::PROPERTY_TYPE_DUNGEON_BLOCK == c_pObjectInstance->dwType)\n\t\t{\n\t\t\tif (c_pObjectInstance->pDungeonBlock)\n\t\t\t{\n\t\t\t\tfloat fu, fv, ft;\n\t\t\t\tD3DXMATRIX & rmatTransform = c_pObjectInstance->pDungeonBlock->GetTransform();\n\t\t\t\tif (c_pObjectInstance->pDungeonBlock->Intersect (&fu, &fv, &ft))\n\t\t\t\t{\n\t\t\t\t\treturn i;\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\telse if (prt::PROPERTY_TYPE_AMBIENCE == c_pObjectInstance->dwType)\n\t\t{\n\t\t\tTAmbienceInstance * pAmbienceInstance = c_pObjectInstance->pAmbienceInstance;\n\t\t\tif (pAmbienceInstance&&pAmbienceInstance->Picking())\n\t\t\t{\n\t\t\t\treturn i;\n\t\t\t}\n\t\t}\n\t}\n\n\treturn -1;\n}\n\n"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorArea.cpp",
    "old": "const CArea::TObjectData* CAreaAccessor::GetLastSelectedObjectData() const\n{\n\tif (m_SelectObjectList.empty())\n\t{\n\t\treturn nullptr;\n\t}\n\n\tconst SSelectObject& rSelectObject = m_SelectObjectList.back();\n\n\treturn &m_ObjectDataVector[rSelectObject.dwIndex];\n}\n\n",
    "neu": "const CArea::TObjectData* CAreaAccessor::GetLastSelectedObjectData() const\n{\n\tif (m_SelectObjectList.empty())\n\t{\n\t\treturn nullptr;\n\t}\n\n\tconst SSelectObject& rSelectObject = m_SelectObjectList.back();\n\n\tif(rSelectObject.dwIndex>=m_ObjectDataVector.size())return nullptr;\n\treturn &m_ObjectDataVector[rSelectObject.dwIndex];\n}\n\n"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "ImGui_ImplDX9_NewFrame();ImGui_ImplWin32_NewFrame();ImGui::NewFrame();",
    "neu": "ImGui_ImplDX9_NewFrame();ImGui_ImplWin32_NewFrame();ImGui::NewFrame();\n    uiFocusPending=false;"
  },
  {
    "p": "WorldEditor/ModernUI/ObjectTransforms.h",
    "old": "if(result.size()>=4096||!area->GetObjectPointer(item.dwIndex,&data)||!data||data->dwCRC!=item.dwCRC32)return false;",
    "neu": "if(result.size()>=4096||item.dwIndex>=area->GetObjectDataCount()||!area->GetObjectPointer(item.dwIndex,&data)||!data||data->dwCRC!=item.dwCRC32)return false;"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous diagnostic anchor: '+e.p+' '+e.old.slice(0,100));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};

const changes=new Map();
for(const e of edits){
 const file=path.join(base,e.p);
 if(!changes.has(file)){const original=fs.readFileSync(file);changes.set(file,{original,source:original.toString('latin1')});}
 const entry=changes.get(file);
 // Upgrade the exact previous generated block as well as clean installs.
 if(e.upgradeFrom){
  const escaped=e.upgradeFrom.replace(/[.*+?^${}()|[\]\\]/g,'\\ const entry=changes.get(file);entry.source=apply(entry.source,e);').replace(/\r?\n/g,'\\r?\\n');
  if(new RegExp(escaped).test(entry.source))
   entry.source=apply(entry.source,{p:e.p,old:e.upgradeFrom,neu:e.neu});
 }
 entry.source=apply(entry.source,e);
}
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Modern input already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-modern-input-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Modern input installed; backup '+backup);
console.log('Rebuild WorldEditor only; no native physics DLL or assets changed.');
