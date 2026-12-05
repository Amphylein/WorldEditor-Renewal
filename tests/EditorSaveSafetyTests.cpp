// GPL-3.0. Standalone editor save-safety fixture; no game SDK dependency.
#include "../ClientSource/WorldEditor/DataCtrl/EditorSaveSafety.h"
#include <iostream>
#include <stdexcept>
#include <iterator>
#ifdef _WIN32
#include "../ClientSource/WorldEditor/DataCtrl/SafeFileOutput.h"
#endif
namespace fs=std::filesystem;
namespace S=AmphyEditor::SaveSafety;
static unsigned passed=0;
void Check(bool ok,const char* name) {
    if(!ok) throw std::runtime_error(name);
    ++passed;std::cout<<"PASS "<<name<<'\n';
}
void Put(const fs::path& path,const std::string& data) {
    std::ofstream out(path,std::ios::binary);
    out.write(data.data(),static_cast<std::streamsize>(data.size()));
    out.close();if(!out)throw std::runtime_error("fixture write failed");
}
std::string Get(const fs::path& path) {
    std::ifstream in(path,std::ios::binary);
    if(!in)throw std::runtime_error("fixture read failed");
    return {std::istreambuf_iterator<char>(in),{}};
}
int main(int argc,char** argv) try {
    if(argc!=2)throw std::runtime_error("pass an unused fixture directory");
    const fs::path root=argv[1];
    if(!fs::create_directory(root))throw std::runtime_error("fixture directory already exists");
    struct Cleanup {fs::path p;~Cleanup(){std::error_code e;fs::remove_all(p,e);}} cleanup{root};
    // The production helper is exercised; the slot/dirty model below is a
    // harness, not a native CMapOutdoor/selection or Windows GUI test.
    for(int fail=0;fail<=3;++fail) {
        std::string order;int sector=2;bool dirty=true;const int selected=7;
        auto phase=S::SaveOutgoing([&]{order+='T';return fail!=1;},
            [&]{order+='A';return fail!=2;},[&]{order+='M';return fail!=3;});
        if(phase==S::Phase::None){sector=3;dirty=false;}
        Check(phase==static_cast<S::Phase>(fail),"failure phase");
        Check(order==(fail==1?"T":fail==2?"TA":"TAM"),"short circuit order");
        Check(sector==(fail?2:3)&&dirty==bool(fail)&&selected==7,"transition and dirty harness");
    }
    const std::string header="AreaDataFile\n";
    const std::string body="Start Object000\n1 -2 3\n4294967295\n0#90#0\n0\nEnd Object\n";
    const std::string valid=header+body+"ObjectCount 1\n";
    S::AreaEnvelope e;std::string reason;
    auto inspect=[&](const std::string& bytes,bool ambience=false){return S::Inspect(bytes,ambience,8,e,reason);};
    Check(inspect(valid)&&e.crc.size()==1&&e.crc[0]==4294967295u&&!e.scaled,"legacy uint32 CRC");
    Check(inspect(header+"ObjectCount 0\n")&&e.crc.empty(),"explicit empty sector");
    Check(inspect("\xef\xbb\xbf" "AreaDataFile\r\n\r\nObjectCount 0\r\n"),"BOM CRLF");
    Check(inspect(header+"Start Object000\n1 2 3 4\nEnd Object\nObjectCount 1\n"),"legacy optional rotation/bias");
    Check(inspect("AreaAmbienceDataFile\nStart Object000\n1 2 3 4 25\nEnd Object\nObjectCount 1\n",true),"legacy optional ambience percentage");
    Check(inspect(header+"ObjectScaleVersion 1\n"+body.substr(0,body.find("End Object"))+"3 8\nscale32=3f800000\nEnd Object\nObjectCount 1\n")&&e.scaled,"scaled record framing");
    const std::vector<std::string> invalid={
        "",header,header+"ObjectCount -1\n",header+"ObjectCount 4294967296\n",
        header+"ObjectCount 1\n",header+body+"ObjectCount 0\n",header+body+body+"ObjectCount 2\n",
        header+body.substr(0,body.find("End Object"))+"ObjectCount 1\n",
        header+"ObjectScaleVersion 2\nObjectCount 0\n",
        header+"Start Object000\n1 2 3 4294967296\nEnd Object\nObjectCount 1\n",
        header+"Start Object000\nNaN 2 3 4\nEnd Object\nObjectCount 1\n",
        header+"Start Object000\n1 2 3 4\n0#1\nEnd Object\nObjectCount 1\n",
        header+"Start Object000\n1 2 3 4\n0\n0\n256\nEnd Object\nObjectCount 1\n",
        header+"Start Object000\n1 2 3 4\n0\n0\nscale32=3f800000\nEnd Object\nObjectCount 1\n",
        header+"ObjectScaleVersion 1\nStart Object000\n1 2 3 4\n0\n0\nscale32=notvalid\nEnd Object\nObjectCount 1\n",
        header+"ObjectCount 0\ntrailing\n"};
    for(const auto& bytes:invalid) {
        const auto path=root/"AreaData.txt";Put(path,bytes);
        const auto previous=e.crc;
        Check(!S::Read(path,false,8,e,reason)&&!reason.empty(),"malformed loose file rejected");
        Check(Get(path)==bytes&&e.crc==previous,"rejected bytes and prior result unchanged");
    }
    Check(!S::Read(root/"missing.txt",false,8,e,reason),"missing expected file rejected");
    Put(root/"AreaData.txt",valid);
    Check(S::Read(root/"AreaData.txt",false,8,e,reason)&&Get(root/"AreaData.txt")==valid,"valid loose file read only");
    // Actual filesystem failure, not a Win32 MoveFileEx test on POSIX.
    const auto stage=root/"stage.tmp", destination=root/"directory-target";
    Put(stage,"staged");fs::create_directory(destination);
    Put(destination/"original.txt","original");std::error_code renameError;
    fs::rename(stage,destination,renameError);
    Check(bool(renameError)&&Get(stage)=="staged"&&Get(destination/"original.txt")=="original","real rename refusal preserves fixture");
#ifdef _WIN32
    const auto output=root/"safe.txt";Put(output,"original");
    {
        AmphyEditor::SafeFileOutput writer(output);
        Check(writer.Get()!=nullptr,"Win32 staged writer open");
        Check(std::fwrite("partial",1,7,writer.Get())==7,"Win32 staged partial write");
        // Inject writer abort by declining commit; destructor removes stage.
    }
    Check(Get(output)=="original","Win32 aborted writer preserves original");
    {
        HANDLE lock=CreateFileW(output.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
        Check(lock!=INVALID_HANDLE_VALUE,"Win32 destination locked");
        AmphyEditor::SafeFileOutput writer(output);
        const bool rejected=writer.Get()&&std::fwrite("new",1,3,writer.Get())==3&&!writer.Commit();
        CloseHandle(lock);
        Check(rejected&&Get(output)=="original","Win32 locked rename preserves original");
    }
    Check(SetFileAttributesW(output.c_str(),FILE_ATTRIBUTE_READONLY)!=0,"Win32 destination readonly");
    {
        AmphyEditor::SafeFileOutput writer(output);
        const bool rejected=writer.Get()&&std::fwrite("new",1,3,writer.Get())==3&&!writer.Commit();
        SetFileAttributesW(output.c_str(),FILE_ATTRIBUTE_NORMAL);
        Check(rejected&&Get(output)=="original","Win32 readonly rename preserves original");
    }
    {
        AmphyEditor::SafeFileOutput writer(output);
        Check(writer.Get()&&std::fwrite("new",1,3,writer.Get())==3&&writer.Commit(),"Win32 retry commit");
    }
    Check(Get(output)=="new","Win32 successful retry content");
#endif
    std::cout<<"EditorSaveSafety standalone assertions: "<<passed<<"\n";
    return 0;
} catch(const std::exception& e){std::cerr<<"FAIL "<<e.what()<<'\n';return 1;}
