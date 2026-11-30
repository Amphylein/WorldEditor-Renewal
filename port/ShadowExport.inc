bool CTerrainAccessor::SaveShadowFromD3DTexture9 (const std::string & c_rstrMapName, LPDIRECT3DTEXTURE9 lpShadowTexture)
{
    if(!lpShadowTexture)return false;
    LPD3DXBUFFER bmp=nullptr;
    if(FAILED(D3DXSaveTextureToFileInMemory(&bmp,D3DXIFF_BMP,lpShadowTexture,nullptr))||!bmp)return false;
    AmphyEditor::ScopedImage image;
    const bool loaded=image.id && ilLoadL(IL_BMP,bmp->GetBufferPointer(),bmp->GetBufferSize());
    bmp->Release();
    if(!loaded||!AmphyEditor::ScaleImage(256,256,IL_RGBA)||!AmphyEditor::FlipImage())return false;
    const auto* src=ilGetData();if(!src)return false;
    char sector[16];sprintf_s(sector,"%06u",static_cast<unsigned>(m_wX)*1000u+m_wY);
    const auto folder=std::filesystem::path(c_rstrMapName)/sector;
#ifdef SHADOWMAP_TO_TGA
    AmphyEditor::SafeFileOutput out(folder/"shadowmap.tga");
#else
    AmphyEditor::SafeFileOutput out(folder/"shadowmap.raw");
#endif
    FILE* fp=out.Get();if(!fp)return false;
#ifdef SHADOWMAP_TO_TGA
    TGA_HEADER header{};header.imgType=2;header.width=256;header.height=256;header.colorBits=16;header.desc=IMAGEDESC_TOPLEFT;
    if(fwrite(&header,sizeof(header),1,fp)!=1)return false;
#endif
    for(size_t i=0;i<256u*256u;++i) {
        const unsigned r=src[4*i]>>3,g=src[4*i+1]>>3,b=src[4*i+2]>>3;
#ifdef SHADOWMAP_TO_TGA
        const WORD color=static_cast<WORD>((b<<10)|(g<<5)|r);
#else
        // Preserve the actual legacy 5-5-5 encoding, not the old 565 comment.
        const WORD color=static_cast<WORD>((r<<10)|(g<<5)|b);
#endif
        if(fwrite(&color,sizeof(color),1,fp)!=1)return false;
    }
    return out.Commit();
}
bool CTerrainAccessor::SaveMiniMapFromD3DTexture9 (const std::string & c_rstrMapName, LPDIRECT3DTEXTURE9 lpMiniMapTexture)
{
    if(!lpMiniMapTexture)return false;
    LPD3DXBUFFER dds=nullptr;
    if(FAILED(D3DXSaveTextureToFileInMemory(&dds,D3DXIFF_DDS,lpMiniMapTexture,nullptr))||!dds)return false;
    char sector[16];sprintf_s(sector,"%06u",static_cast<unsigned>(m_wX)*1000u+m_wY);
    AmphyEditor::SafeFileOutput out(std::filesystem::path(c_rstrMapName)/sector/"minimap.dds");
    FILE* fp=out.Get();
    const bool ok=fp&&fwrite(dds->GetBufferPointer(),1,dds->GetBufferSize(),fp)==dds->GetBufferSize();
    dds->Release();return ok&&out.Commit();
}

