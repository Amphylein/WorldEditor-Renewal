
// Modern UI commands run after the scene has been presented.
LRESULT CWorldEditorView::WindowProc(UINT message, WPARAM wParam, LPARAM lParam)
{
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
    if (pMsg->hwnd==GetSafeHwnd() && pMsg->message>=WM_KEYFIRST && pMsg->message<=WM_KEYLAST &&
        AmphyUI::CaptureKeyboard() && pMsg->wParam!=VK_F12) {
        ::TranslateMessage(pMsg);::DispatchMessage(pMsg);return TRUE;
    }
    return CView::PreTranslateMessage(pMsg);
}
