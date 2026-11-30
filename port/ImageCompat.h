// GPL-3.0. DevIL-only image helpers; no ILU dependency on x64.
#pragma once
#include <il/il.h>
#include <algorithm>
#include <vector>
#include <cstdint>
#include <cstring>
namespace AmphyEditor {
inline bool ImageSize(int w,int h,int channels,size_t& size) {
    if(w<=0||h<=0||w>16384||h>16384||(channels!=3&&channels!=4))return false;
    size=static_cast<size_t>(w)*h*channels;
    return size<=512ull*1024*1024;
}
class ScopedImage {
public:
    ScopedImage(){ilGenImages(1,&id);if(id)ilBindImage(id);}
    ~ScopedImage(){if(id)ilDeleteImages(1,&id);}
    ScopedImage(const ScopedImage&)=delete;ScopedImage& operator=(const ScopedImage&)=delete;
    ILuint id=0;
};
inline bool ScaleImage(int w,int h,ILenum format) {
    const int c=format==IL_RGB?3:4;
    if(format!=IL_RGB&&format!=IL_RGBA)return false;
    size_t dstSize=0,srcSize=0;
    if(!ImageSize(w,h,c,dstSize)||!ilConvertImage(format,IL_UNSIGNED_BYTE))return false;
    const int sw=ilGetInteger(IL_IMAGE_WIDTH),sh=ilGetInteger(IL_IMAGE_HEIGHT);
    if(!ImageSize(sw,sh,c,srcSize)||ilGetInteger(IL_IMAGE_DEPTH)!=1||ilGetInteger(IL_IMAGE_BYTES_PER_PIXEL)!=c)return false;
    auto* src=ilGetData();if(!src)return false;
    if(sw==w&&sh==h)return true;
    std::vector<ILubyte> dst(dstSize);
    for(int y=0;y<h;++y)for(int x=0;x<w;++x) {
        const size_t sx=(static_cast<size_t>(2*x+1)*sw)/(2ull*w);
        const size_t sy=(static_cast<size_t>(2*y+1)*sh)/(2ull*h);
        std::memcpy(dst.data()+(static_cast<size_t>(y)*w+x)*c,src+(sy*sw+sx)*c,c);
    }
    return ilTexImage(w,h,1,static_cast<ILubyte>(c),format,IL_UNSIGNED_BYTE,dst.data())==IL_TRUE;
}
inline bool FlipImage() {
    const int w=ilGetInteger(IL_IMAGE_WIDTH),h=ilGetInteger(IL_IMAGE_HEIGHT),c=ilGetInteger(IL_IMAGE_BYTES_PER_PIXEL);
    size_t bytes=0;if(!ImageSize(w,h,c,bytes)||ilGetInteger(IL_IMAGE_DEPTH)!=1)return false;
    auto* data=ilGetData();if(!data)return false;
    const size_t stride=static_cast<size_t>(w)*c;
    for(int y=0;y<h/2;++y)std::swap_ranges(data+y*stride,data+(y+1)*stride,data+(h-1-y)*stride);
    return true;
}
}
