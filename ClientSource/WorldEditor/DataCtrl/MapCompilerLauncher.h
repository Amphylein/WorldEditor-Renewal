// GPL-3.0. Explicit local process invocation, no command shell.
#pragma once
#include <windows.h>
#include <filesystem>
#include <string>
#include <vector>
namespace AmphyEditor
{
inline std::filesystem::path EnvPath(const wchar_t* name)
{
    const DWORD needed=GetEnvironmentVariableW(name,nullptr,0);
    if (!needed || needed>32768) return {};
    std::wstring value(needed,L'\0');
    const DWORD length=GetEnvironmentVariableW(name,value.data(),needed);
    if (!length || length>=needed) return {};
    value.resize(length);
    return std::filesystem::path(value);
}
inline std::wstring QuoteWindowsArgument(const std::wstring& value)
{
    // Windows CRT argv quoting: double runs of backslashes before quotes/end.
    std::wstring result=L"\"";
    std::size_t slashes=0;
    for (wchar_t c:value)
    {
        if (c==L'\\') { ++slashes;continue; }
        if (c==L'"') result.append(slashes*2+1,L'\\');
        else result.append(slashes,L'\\');
        slashes=0;result+=c;
    }
    result.append(slashes*2,L'\\');result+=L'"';
    return result;
}
inline bool StartMapCompiler(const std::filesystem::path& map,const std::filesystem::path& bindings,
                             const std::filesystem::path& output,std::string& error,
                             HANDLE* trackedProcess=nullptr, bool automaticPlaytest=false)
{
    const auto node=EnvPath(L"AMPHY_EDITOR_NODE");
    auto script=EnvPath(L"AMPHY_EDITOR_MAP_SCRIPT");
    if (automaticPlaytest && script.is_absolute()) script=script.parent_path()/L"prepare-playtest.js";
    const auto compiler=EnvPath(L"AMPHY_EDITOR_MAP_COMPILER");
    for (const auto& file:{node,script,compiler})
        if (!file.is_absolute() || !std::filesystem::is_regular_file(file))
        { error="Configure absolute AMPHY_EDITOR_NODE, AMPHY_EDITOR_MAP_SCRIPT and AMPHY_EDITOR_MAP_COMPILER paths.";return false; }
    if (std::filesystem::exists(output))
    { error="Select a new output directory.";return false; }
    std::wstring command;
    for (const auto& file:{node,script,compiler,map,bindings,output})
    { if (!command.empty())command+=L' ';command+=QuoteWindowsArgument(file.wstring()); }
    if (command.size()>30000){error="Command too long.";return false;}
    STARTUPINFOW startup{};startup.cb=sizeof(startup);
    PROCESS_INFORMATION process{};
    if (!CreateProcessW(node.c_str(),command.data(),nullptr,nullptr,FALSE,CREATE_NEW_CONSOLE,
        nullptr,nullptr,&startup,&process))
    { error="Unable to start map compiler.";return false; }
    CloseHandle(process.hThread);
    if (trackedProcess) *trackedProcess=process.hProcess;
    else CloseHandle(process.hProcess);
    return true; // process started only; not a successful map build
}
}
