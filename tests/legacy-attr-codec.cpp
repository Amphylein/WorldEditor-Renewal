// Portable synthetic tests; does not compile or exercise MFC/Win32.
#include "../ClientSource/WorldEditor/DataCtrl/LegacyAttrCodec.h"
#include <cassert>
#include <cstdio>
#include <vector>
int main()
{
    using namespace AmphyEditor;
    const std::vector<unsigned char> src{0x00,0xF1,0x83,0xFF,0x09,0x40};
    FILE* file = tmpfile();
    assert(file);
    assert(WriteAttr(file, 3, 2, src.data(), src.size()));
    assert(fflush(file) == 0);
    assert(ftell(file) == 12);
    rewind(file);
    unsigned char head[6]{};
    assert(fread(head,1,6,file)==6);
    assert(head[0]==0x4A && head[1]==0x0A && head[2]==3 && head[3]==0 && head[4]==2 && head[5]==0);
    rewind(file);
    std::vector<unsigned char> actual;
    assert(ReadAttr(file,3,2,actual) && actual==src);
    ClearLegacyEventBits(actual);
    assert((actual==std::vector<unsigned char>{0,1,3,15,9,0}));
    rewind(file);
    assert(!ReadAttr(file,2,3,actual));
    assert(actual[1]==1);
    fseek(file,0,SEEK_END);
    fputc(0,file);
    rewind(file);
    assert(!ReadAttr(file,3,2,actual));
    fclose(file);
    file=tmpfile();
    assert(file);
    auto h=AttrHeader(3,2);
    assert(fwrite(h.data(),1,h.size(),file)==h.size());
    assert(fwrite(src.data(),1,src.size()-1,file)==src.size()-1);
    rewind(file);
    assert(!ReadAttr(file,3,2,actual));
    fclose(file);
    assert(!WriteAttr(nullptr,3,2,src.data(),src.size()));
    puts("Legacy attr.atr codec fixture checks passed");
}
