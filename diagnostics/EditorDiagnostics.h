// GPL-3.0. Opt-in from WorldEditor startup only; normal client logging unchanged.
// Header shared by the statically linked editor and engine libraries.
#pragma once
#include <windows.h>
#include <atomic>
#include <cstdarg>
#include <cstdio>
#include <cwchar>
#include <cstring>
#ifdef _DEBUG
#include <crtdbg.h>
#endif

namespace AmphyEditorDiag {
inline constexpr DWORD SegmentLimit=8u*1024u*1024u;
inline SRWLOCK lock=SRWLOCK_INIT;
inline HANDLE sessionLock=INVALID_HANDLE_VALUE,logFile=INVALID_HANDLE_VALUE,crashFile=INVALID_HANDLE_VALUE;
inline DWORD written=0;
inline std::atomic<bool> enabled{false},requested{false};
inline std::atomic<const char*> phase{"startup"};
inline volatile LONG firstChanceCount=0;
inline wchar_t dir[32768]{},current[32768]{},previous[32768]{},crashPath[32768]{};
inline LPTOP_LEVEL_EXCEPTION_FILTER previousFilter=nullptr;
inline ULONG_PTR editorBase=0;
inline volatile LONG fatalCount=0;

inline bool Requested() noexcept {return requested.load(std::memory_order_relaxed);}
inline bool Enabled() noexcept {return enabled.load(std::memory_order_relaxed);}
inline void Phase(const char* label) noexcept {phase.store(label,std::memory_order_relaxed);}
inline bool Path(wchar_t* out,size_t count,const wchar_t* name) noexcept {
 return _snwprintf_s(out,count,_TRUNCATE,L"%ls\\%ls",dir,name)>=0;
}
inline void Rotate() noexcept {
 if(logFile==INVALID_HANDLE_VALUE)return;
 // Rename while open; if another program denies delete, truncate the current
 // segment instead of allowing an unbounded file. The lock prevents a second
 // editor from clearing files belonging to a running session.
 if(MoveFileExW(current,previous,MOVEFILE_REPLACE_EXISTING)){
  CloseHandle(logFile);
  logFile=CreateFileW(current,GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_DELETE,
                      nullptr,CREATE_ALWAYS,FILE_ATTRIBUTE_NORMAL,nullptr);
 }else{
  LARGE_INTEGER zero{};
  if(!SetFilePointerEx(logFile,zero,nullptr,FILE_BEGIN)||!SetEndOfFile(logFile)){
   CloseHandle(logFile);logFile=INVALID_HANDLE_VALUE;
  }
 }
 written=0;
}
inline void Log(const char* category,const char* format,...) noexcept {
 static thread_local bool inside=false;
 if(!Enabled()||inside)return;
 inside=true;
 char message[2048]{},line[2304]{};
 va_list args;va_start(args,format);
 _vsnprintf_s(message,sizeof(message),_TRUNCATE,format,args);va_end(args);
 // One line per event, including messages from the legacy engine.
 for(char* p=message;*p;++p)if(*p=='\r'||*p=='\n')*p=' ';
 SYSTEMTIME t{};GetLocalTime(&t);
 _snprintf_s(line,sizeof(line),_TRUNCATE,"%04u-%02u-%02u %02u:%02u:%02u.%03u tick=%llu tid=%lu [%s] %s\r\n",
  unsigned(t.wYear),unsigned(t.wMonth),unsigned(t.wDay),unsigned(t.wHour),unsigned(t.wMinute),
  unsigned(t.wSecond),unsigned(t.wMilliseconds),static_cast<unsigned long long>(GetTickCount64()),
  static_cast<unsigned long>(GetCurrentThreadId()),category,message);
 const DWORD n=static_cast<DWORD>(std::strlen(line));
 AcquireSRWLockExclusive(&lock);
 if(logFile!=INVALID_HANDLE_VALUE){
  if(written+n>SegmentLimit)Rotate();
  if(logFile!=INVALID_HANDLE_VALUE){
   DWORD bytes=0;
   if(WriteFile(logFile,line,n,&bytes,nullptr))written+=bytes;
   else {CloseHandle(logFile);logFile=INVALID_HANDLE_VALUE;}
  }
 }
 ReleaseSRWLockExclusive(&lock);
 inside=false;
}
inline bool Interesting(DWORD c) noexcept {
 return c==EXCEPTION_ACCESS_VIOLATION||c==EXCEPTION_BREAKPOINT||
 c==EXCEPTION_ILLEGAL_INSTRUCTION||c==EXCEPTION_STACK_OVERFLOW||
 c==EXCEPTION_INT_DIVIDE_BY_ZERO||c==EXCEPTION_IN_PAGE_ERROR||
 c==0xC0000374u||c==0xC0000409u;
}
inline void CrashRecord(EXCEPTION_POINTERS* e,bool fatal) noexcept {
 // Never acquire the normal log lock, allocate heap, or attempt to resume.
 // A first-chance exception may be recovered by MFC/Granny; it is not proof
 // that the process died. The terminal marker is written separately.
 if(crashFile==INVALID_HANDLE_VALUE||!e||!e->ExceptionRecord)return;
 const auto* r=e->ExceptionRecord;
 MEMORY_BASIC_INFORMATION mem{};
 VirtualQuery(r->ExceptionAddress,&mem,sizeof(mem));
 const auto address=reinterpret_cast<ULONG_PTR>(r->ExceptionAddress);
 const auto base=reinterpret_cast<ULONG_PTR>(mem.AllocationBase);
 const auto exe=editorBase;
 const auto op=r->NumberParameters>=2?r->ExceptionInformation[0]:0;
 const auto target=r->NumberParameters>=2?r->ExceptionInformation[1]:0;
 char line[1024]{};
 _snprintf_s(line,sizeof(line),_TRUNCATE,
  "%s tick=%llu tid=%lu code=0x%08lX address=0x%llX moduleBase=0x%llX rva=0x%llX inEditorExe=%d op=%llu target=0x%llX phase=%s\r\n",
  fatal?"UNHANDLED":"FIRST_CHANCE",static_cast<unsigned long long>(GetTickCount64()),
  static_cast<unsigned long>(GetCurrentThreadId()),static_cast<unsigned long>(r->ExceptionCode),
  static_cast<unsigned long long>(address),static_cast<unsigned long long>(base),
  static_cast<unsigned long long>(base&&address>=base?address-base:0),int(base==exe),
  static_cast<unsigned long long>(op),static_cast<unsigned long long>(target),phase.load(std::memory_order_relaxed));
 DWORD bytes=0;WriteFile(crashFile,line,static_cast<DWORD>(std::strlen(line)),&bytes,nullptr);
 if(fatal)FlushFileBuffers(crashFile);
}
inline LONG CALLBACK FirstChance(EXCEPTION_POINTERS* e) noexcept {
 if(e&&e->ExceptionRecord&&Interesting(e->ExceptionRecord->ExceptionCode)&&
    InterlockedIncrement(&firstChanceCount)<=64)CrashRecord(e,false);
 return EXCEPTION_CONTINUE_SEARCH;
}
inline LONG WINAPI Fatal(EXCEPTION_POINTERS* e) noexcept {
 if(InterlockedIncrement(&fatalCount)==1)CrashRecord(e,true);
 return previousFilter&&previousFilter!=Fatal?previousFilter(e):EXCEPTION_CONTINUE_SEARCH;
}
#ifdef _DEBUG
inline int __cdecl DebugReport(int type,char* message,int*) {
 Log("CRT","reportType=%d %s",type,message?message:"(null)");
 return FALSE; // retain the normal assertion dialog / debugger behavior
}
#endif
inline bool Init(const char* build) noexcept {
 requested.store(true,std::memory_order_relaxed);
 if(Enabled())return true;
 const DWORD n=GetModuleFileNameW(nullptr,dir,static_cast<DWORD>(_countof(dir)));
 if(!n||n>=_countof(dir))return false;
 auto* slash=std::wcsrchr(dir,L'\\');if(!slash)return false;
 slash[1]=0;
 if(wcscat_s(dir,L"logs")!=0)return false;
 if(!CreateDirectoryW(dir,nullptr)&&GetLastError()!=ERROR_ALREADY_EXISTS)return false;
 wchar_t lockPath[32768]{};
 if(!Path(lockPath,_countof(lockPath),L"session.lock")||
    !Path(current,_countof(current),L"WorldEditor.log")||
    !Path(previous,_countof(previous),L"WorldEditor.previous.log")||
    !Path(crashPath,_countof(crashPath),L"WorldEditor.crash.log"))return false;
 sessionLock=CreateFileW(lockPath,GENERIC_WRITE,0,nullptr,OPEN_ALWAYS,FILE_ATTRIBUTE_NORMAL,nullptr);
 if(sessionLock==INVALID_HANDLE_VALUE)return false;
 if(!DeleteFileW(previous)&&GetLastError()!=ERROR_FILE_NOT_FOUND){
  CloseHandle(sessionLock);sessionLock=INVALID_HANDLE_VALUE;return false;
 }
 logFile=CreateFileW(current,GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_DELETE,nullptr,
                     CREATE_ALWAYS,FILE_ATTRIBUTE_NORMAL,nullptr);
 crashFile=CreateFileW(crashPath,FILE_APPEND_DATA,FILE_SHARE_READ,nullptr,
                       CREATE_ALWAYS,FILE_ATTRIBUTE_NORMAL,nullptr);
 if(logFile==INVALID_HANDLE_VALUE||crashFile==INVALID_HANDLE_VALUE){
  if(logFile!=INVALID_HANDLE_VALUE)CloseHandle(logFile);
  if(crashFile!=INVALID_HANDLE_VALUE)CloseHandle(crashFile);
  CloseHandle(sessionLock);logFile=crashFile=sessionLock=INVALID_HANDLE_VALUE;return false;
 }
 editorBase=reinterpret_cast<ULONG_PTR>(GetModuleHandleW(nullptr));
 enabled.store(true,std::memory_order_relaxed);
 const auto veh=AddVectoredExceptionHandler(1,FirstChance);
 previousFilter=SetUnhandledExceptionFilter(Fatal);
 ULONG stackGuarantee=64u*1024u;SetThreadStackGuarantee(&stackGuarantee);
#ifdef _DEBUG
 _CrtSetReportHook2(_CRT_RPTHOOK_INSTALL,DebugReport);
#endif
 wchar_t exePath[32768]{};GetModuleFileNameW(nullptr,exePath,static_cast<DWORD>(_countof(exePath)));
 Log("SESSION","BEGIN pid=%lu exe=%ls build=%s segmentLimit=%lu firstChance=%s",
     static_cast<unsigned long>(GetCurrentProcessId()),exePath,build,
     static_cast<unsigned long>(SegmentLimit),veh?"enabled":"unavailable");
 // Handles and handler remain valid through static destruction, then Windows
 // closes them at process termination. No logging during high-frequency frames.
 return true;
}
inline void End() noexcept {Phase("shutdown complete");Log("SESSION","END normal exit");}
}
