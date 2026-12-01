// GPL-3.0. Windows-only logger smoke test, in the test EXE's own directory.
#include "../diagnostics/EditorDiagnostics.h"
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>

namespace fs=std::filesystem;
void recoveredBreakpoint() {
    __try { RaiseException(EXCEPTION_BREAKPOINT,0,0,nullptr); }
    __except(EXCEPTION_EXECUTE_HANDLER) {}
}
int main() {
    if(!AmphyEditorDiag::Init("diagnostics smoke"))return 1;
    const fs::path current=AmphyEditorDiag::current,previous=AmphyEditorDiag::previous,
                   crash=AmphyEditorDiag::crashPath;
    // The test executable has its own build output folder. Do not copy it
    // beside the real editor, where it would reset the real session.
    if(fs::exists(previous)||fs::file_size(crash)!=0)return 2;
    const std::string message(1800,'x');
    for(int i=0;i<12000;++i)AmphyEditorDiag::Log("TEST","%d %s",i,message.c_str());
    if(!fs::exists(previous)||fs::file_size(current)>AmphyEditorDiag::SegmentLimit||
       fs::file_size(previous)>AmphyEditorDiag::SegmentLimit)return 3;
    AmphyEditorDiag::Phase("diagnostic smoke recovered breakpoint");
    recoveredBreakpoint();
    std::ifstream input(crash);
    std::string text((std::istreambuf_iterator<char>(input)),{});
    if(text.find("FIRST_CHANCE")==std::string::npos||
       text.find("code=0x80000003")==std::string::npos||
       text.find("phase=diagnostic smoke recovered breakpoint")==std::string::npos||
       text.find("UNHANDLED")!=std::string::npos)return 4;
    AmphyEditorDiag::End();
    std::cout<<"Editor diagnostic rotation, startup reset and recovered exception test passed\n";
    return 0;
}
