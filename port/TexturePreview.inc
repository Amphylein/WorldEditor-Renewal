void CMapTerrainTexturePreview::UpdatePreview (int nTexNum)
{
    if(!m_ilImage)return;
    ilBindImage(m_ilImage);
    CTextureSet* textures=CTerrain::GetTextureSet();
    bool ok=false;
    if(textures && nTexNum>0 && static_cast<unsigned>(nTexNum)<textures->GetTextureCount()) {
        auto& inst=textures->GetTexture(nTexNum).ImageInstance;
        auto* img=inst.GetGraphicImagePointer();
        if(img&&ilLoadImage((const ILstring)img->GetFileName()))
            ok=AmphyEditor::ScaleImage(m_DIB.GetWidth(),m_DIB.GetHeight(),IL_RGBA);
    }
    if(!ok)ilClearImage();
    Invalidate(FALSE);
}
void CMapTerrainTexturePreview::OnPaint()
{
    CPaintDC dc(this);
    auto* dst=static_cast<DWORD*>(m_DIB.GetPointer());
    const int w=m_DIB.GetWidth(),h=m_DIB.GetHeight();
    size_t bytes=0;
    if(!dst||!AmphyEditor::ImageSize(w,h,4,bytes))return;
    std::memset(dst,0,bytes);
    if(m_ilImage&&ilIsImage(m_ilImage)) {
        ilBindImage(m_ilImage);
        const auto* src=ilGetData();
        if(src&&ilGetInteger(IL_IMAGE_WIDTH)==w&&ilGetInteger(IL_IMAGE_HEIGHT)==h&&ilGetInteger(IL_IMAGE_DEPTH)==1&&
            ilGetInteger(IL_IMAGE_FORMAT)==IL_RGBA&&ilGetInteger(IL_IMAGE_BYTES_PER_PIXEL)==4) {
            for(size_t i=0;i<static_cast<size_t>(w)*h;++i)
                dst[i]=0xff000000u|(DWORD(src[4*i])<<16)|(DWORD(src[4*i+1])<<8)|DWORD(src[4*i+2]);
        }
    }
    m_DIB.Put(dc.GetSafeHdc(),0,0);
}
