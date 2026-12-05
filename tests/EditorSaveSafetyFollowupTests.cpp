// GPL-3.0. Follow-up failure injection; no game SDK dependency.
#include "../ClientSource/WorldEditor/DataCtrl/EditorSaveSafety.h"
#include <cstdio>
#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#ifdef _WIN32
#include "../ClientSource/WorldEditor/DataCtrl/SafeFileOutput.h"
#endif
namespace fs=std::filesystem;
namespace S=AmphyEditor::SaveSafety;
static unsigned passed=0;
void Check(bool ok,const char* label) {
    if(!ok) throw std::runtime_error(label);
    ++passed;std::cout<<"PASS "<<label<<'\n';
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
    const auto a=root/"MapA", b=root/"MapB";
    fs::create_directory(a);fs::create_directory(b);
    Put(a/"Setting.txt","A settings");Put(b/"Setting.txt","B settings");
    Check(S::SameSaveDestination(a,a),"active destination accepted");
    Check(S::SameSaveDestination(a,a/"."),"same directory alias accepted");
    Check(S::SameSaveDestination(a,fs::absolute(a)),"absolute alias accepted");
    Check(!S::SameSaveDestination(a,b),"different map refused");
    Check(!S::SameSaveDestination(a,root/"absent"),"missing destination refused");
    Check(!S::SameSaveDestination(a,a/"Setting.txt"),"file destination refused");
    Check(!S::SameSaveDestination(a,fs::path{}),"empty destination refused");
    Check(Get(a/"Setting.txt")=="A settings"&&Get(b/"Setting.txt")=="B settings","destination check read only");
    // SaveOutgoing callbacks are real calls to the helper, but map coordinates,
    // dirty/selection state below model the required native behavior.
    for(const char* name:{"AreaProperty.txt","tile.raw","water.wtr","AreaData.txt","AreaAmbienceData.txt"}) {
        const auto original=a/name;
        Put(original,"original");
        const auto stage=a/(std::string(name)+".tmp");
        Put(stage,"partial");
        const auto blocked=a/(std::string(name)+".blocked");
        fs::create_directory(blocked);Put(blocked/"keep","existing");
        bool dirty=true;int sector=1;int selected=9;bool laterPhase=false;
        const auto failed=S::SaveOutgoing([&]{
            std::error_code ec;fs::rename(stage,blocked,ec);return !ec;
        },[&]{laterPhase=true;return true;},[]{return true;});
        if(failed==S::Phase::None){dirty=false;sector=2;}
        Check(failed==S::Phase::Terrain&&dirty&&sector==1&&selected==9&&!laterPhase,"rename refusal stops transition harness");
        Check(Get(original)=="original"&&Get(blocked/"keep")=="existing"&&Get(stage)=="partial","rename refusal preserves files");
#ifdef _WIN32
        {
            HANDLE lock=CreateFileW(original.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
            Check(lock!=INVALID_HANDLE_VALUE,"Win32 destination lock");
            AmphyEditor::SafeFileOutput writer(original);
            const bool rejected=writer.Get()&&std::fwrite("new",1,3,writer.Get())==3&&!writer.Commit();
            CloseHandle(lock);
            Check(rejected&&Get(original)=="original","Win32 locked commit preserves original");
        }
        Check(SetFileAttributesW(original.c_str(),FILE_ATTRIBUTE_READONLY)!=0,"Win32 readonly set");
        {
            AmphyEditor::SafeFileOutput writer(original);
            const bool rejected=writer.Get()&&std::fwrite("new",1,3,writer.Get())==3&&!writer.Commit();
            SetFileAttributesW(original.c_str(),FILE_ATTRIBUTE_NORMAL);
            Check(rejected&&Get(original)=="original","Win32 readonly commit preserves original");
        }
        {
            AmphyEditor::SafeFileOutput writer(original);
            Check(writer.Get()&&std::fwrite("partial",1,7,writer.Get())==7,"Win32 partial staged write");
            // Inject an application write failure: no commit, original must survive.
        }
        Check(Get(original)=="original","Win32 aborted partial save preserves original");
        {
            AmphyEditor::SafeFileOutput writer(original);
            Check(writer.Get()&&std::fwrite("new",1,3,writer.Get())==3&&writer.Commit(),"Win32 unlocked retry");
        }
        Check(Get(original)=="new","Win32 retry content");
#endif
    }
#ifdef __linux__
    // /dev/full gives an actual kernel ENOSPC for the test write, never writes
    // user files, and is not a test of the Windows-only SafeFileOutput.
    bool later=false;
    const auto failure=S::SaveOutgoing([&]{
        FILE* file=std::fopen("/dev/full","wb");
        if(!file)throw std::runtime_error("/dev/full unavailable");
        if(std::setvbuf(file,nullptr,_IONBF,0)!=0){std::fclose(file);throw std::runtime_error("setvbuf");}
        const bool ok=std::fwrite("failure",1,7,file)==7;
        const bool error=std::ferror(file)!=0;
        const bool closed=std::fclose(file)==0;
        return ok&&!error&&closed;
    },[&]{later=true;return true;},[]{return true;});
    Check(failure==S::Phase::Terrain&&!later,"real ENOSPC stops save chain");
    Check(Get(a/"Setting.txt")=="A settings"&&Get(b/"Setting.txt")=="B settings","ENOSPC preserves unrelated originals");
#endif
    std::cout<<"EditorSaveSafety follow-up assertions: "<<passed<<"\n";
    return 0;
} catch(const std::exception& e){std::cerr<<"FAIL "<<e.what()<<'\n';return 1;}
