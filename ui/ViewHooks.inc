
// Modern UI commands run after the scene has been presented.
LRESULT CWorldEditorView::WindowProc(UINT message, WPARAM wParam, LPARAM lParam)
{
    if(m_bInitialized) {
        auto* doc=GetDocument();
        auto* scene=doc?doc->GetSceneMap():nullptr;
        if(scene&&message==AmphyUI::CommandMessage&&wParam==AmphyUI::PlayChooseModel){scene->ChoosePlaytestModel();return 0;}
        if(scene&&scene->PlaytestActive()) {
            if(message==AmphyUI::CommandMessage){
                if(wParam==AmphyUI::PlayStop)scene->StopPlaytest();
                return 0;
            }
            if(message==WM_KEYDOWN&&wParam==VK_ESCAPE){scene->StopPlaytest();return 0;}
            if(message==WM_KILLFOCUS||message==WM_CANCELMODE||message==WM_CAPTURECHANGED)
                scene->PlaytestMouse(GetSafeHwnd(),message,wParam,lParam,true);
            if((message>=WM_KEYFIRST&&message<=WM_KEYLAST)||(message>=WM_MOUSEFIRST&&message<=WM_MOUSELAST)){
                const bool captured=AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam);
                scene->PlaytestMouse(GetSafeHwnd(),message,wParam,lParam,captured);return 0;
            }
        }
    }
    if (message==AmphyUI::CommandMessage && m_bInitialized) {
        if (wParam==AmphyUI::Toggle) { if (::GetCapture()!=GetSafeHwnd() && AmphyUI::CanToggle()) { AmphyUI::ToggleEnabled(); if(auto* f=static_cast<CMainFrame*>(AfxGetMainWnd()))f->ModernExecute(AmphyUI::Chrome,AmphyUI::Enabled()?1:0); } }
        else if (auto* frame=static_cast<CMainFrame*>(AfxGetMainWnd())) frame->ModernExecute(wParam,lParam);
        return 0;
    }
    if (message==WM_KEYDOWN && wParam==VK_F12 && !(lParam&(1LL<<30))) {
        if (::GetCapture()!=GetSafeHwnd() && AmphyUI::CanToggle()) { AmphyUI::ToggleEnabled();if(auto* f=static_cast<CMainFrame*>(AfxGetMainWnd()))f->ModernExecute(AmphyUI::Chrome,AmphyUI::Enabled()?1:0); }return 0;
    }
    if (message==WM_KEYUP && wParam==VK_F12) return 0;
    if (AmphyUI::HandleMessage(GetSafeHwnd(),message,wParam,lParam))return 0;
    return CView::WindowProc(message,wParam,lParam);
}
BOOL CWorldEditorView::PreTranslateMessage(MSG* pMsg)
{
    if(m_bInitialized&&pMsg->message>=WM_KEYFIRST&&pMsg->message<=WM_KEYLAST) {
        auto* doc=GetDocument();
        if(doc&&doc->GetSceneMap()&&doc->GetSceneMap()->PlaytestActive()) {
            if(pMsg->message==WM_KEYDOWN&&pMsg->wParam==VK_ESCAPE){doc->GetSceneMap()->StopPlaytest();return TRUE;}
            if(AmphyUI::CaptureKeyboard()){::TranslateMessage(pMsg);::DispatchMessage(pMsg);}
            return TRUE;
        }
    }
    if (pMsg->hwnd==GetSafeHwnd() && pMsg->message>=WM_KEYFIRST && pMsg->message<=WM_KEYLAST &&
        AmphyUI::CaptureKeyboard() && pMsg->wParam!=VK_F12) {
        ::TranslateMessage(pMsg);::DispatchMessage(pMsg);return TRUE;
    }
    return CView::PreTranslateMessage(pMsg);
}
