// GPL-3.0. Windows-only editor client of the local versioned C ABI.
#pragma once
#include "EditorPhysicsAbi.h"
#include <windows.h>
#include <filesystem>
#include <string>
namespace AmphyEditor
{
class PhysicsBridge final
{
public:
    PhysicsBridge() = default;
    ~PhysicsBridge() { Reset(); }
    PhysicsBridge(const PhysicsBridge&) = delete;
    PhysicsBridge& operator=(const PhysicsBridge&) = delete;

    bool Open(const std::filesystem::path& dll, const std::filesystem::path& scene,
              const std::string& map, std::string& error,
              const std::filesystem::path& sourceMap = {})
    {
        Reset();
        if (!dll.is_absolute() || !scene.is_absolute())
        {
            error = "Use absolute local paths.";
            return false;
        }
        m_module = LoadLibraryExW(dll.c_str(), nullptr,
            LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
        if (!m_module)
        {
            error = "Cannot load local x64 physics bridge DLL.";
            return false;
        }
        const auto version = reinterpret_cast<BridgeVersionFn>(GetProcAddress(m_module,"AmphyEditorBridgeVersion"));
        const auto open = reinterpret_cast<BridgeOpenFn>(GetProcAddress(m_module,"AmphyEditorBridgeOpen"));
        const auto verified = reinterpret_cast<BridgeOpenVerifiedFn>(GetProcAddress(m_module,"AmphyEditorBridgeOpenVerified"));
        m_close = reinterpret_cast<BridgeCloseFn>(GetProcAddress(m_module,"AmphyEditorBridgeClose"));
        m_ray = reinterpret_cast<BridgeRayFn>(GetProcAddress(m_module,"AmphyEditorBridgeRay"));
        m_add = reinterpret_cast<BridgeAddFn>(GetProcAddress(m_module,"AmphyEditorBridgeAdd"));
        m_playStart = reinterpret_cast<BridgePlayStartFn>(GetProcAddress(m_module,"AmphyEditorBridgePlayStart"));
        m_playStep = reinterpret_cast<BridgePlayStepFn>(GetProcAddress(m_module,"AmphyEditorBridgePlayStep"));
        if (!version || !open || !verified || !m_close || !m_ray || !m_add || version()!=PhysicsBridgeVersion)
        {
            error = "Incompatible physics bridge.";
            Reset();
            return false;
        }
        char diagnostic[1024]{};
        if (!sourceMap.empty() && !sourceMap.is_absolute())
        {
            error = "Use an absolute saved map directory.";
            Reset();
            return false;
        }
        m_handle = sourceMap.empty()
            ? open(scene.c_str(),map.c_str(),diagnostic,sizeof(diagnostic))
            : verified(scene.c_str(),sourceMap.c_str(),diagnostic,sizeof(diagnostic));
        if (!m_handle)
        {
            error = diagnostic;
            Reset();
            return false;
        }
        return true;
    }
    void Reset() noexcept
    {
        if (m_handle && m_close) m_close(m_handle);
        m_handle=nullptr;m_close=nullptr;m_ray=nullptr;m_add=nullptr;m_playStart=nullptr;m_playStep=nullptr;
        if (m_module) FreeLibrary(m_module);
        m_module=nullptr;
    }
    bool SetLab(const float* boxes,std::uint32_t count,std::string& error) const
    {
        using SetLabFn=int(*)(void*,const float*,std::uint32_t,char*,std::uint32_t);
        const auto fn=m_module?reinterpret_cast<SetLabFn>(GetProcAddress(m_module,"AmphyEditorBridgeSetLab")):nullptr;
        if(!m_handle||!fn){error="Install the updated collision lab bridge DLL";return false;}
        char diagnostic[1024]{};
        if(fn(m_handle,boxes,count,diagnostic,sizeof(diagnostic))!=1){error=diagnostic;return false;}
        return true;
    }
    bool PlatformAvailable() const noexcept {
        return Ready()&&m_module&&GetProcAddress(m_module,"AmphyEditorBridgePlatformAdd")&&
            GetProcAddress(m_module,"AmphyEditorBridgePlatformPhase")&&GetProcAddress(m_module,"AmphyEditorBridgePlatformClear");
    }
    bool PlatformAdd(const PhysicsPlatformDesc& desc,const char* clip,const float* keys,
        const void* bytes,std::uint32_t size,std::uint32_t& id,std::string& error) const {
        if(!PlatformAvailable()){error="Install platform-enabled DLL";return false;}
        auto fn=reinterpret_cast<BridgePlatformAddFn>(GetProcAddress(m_module,"AmphyEditorBridgePlatformAdd"));
        char diagnostic[1024]{};
        if(fn(m_handle,&desc,clip,keys,bytes,size,&id,diagnostic,sizeof(diagnostic))!=1){error=diagnostic;return false;}
        return true;
    }
    bool PlatformPhase(std::uint32_t id,float& phase) const noexcept {
        auto fn=m_module?reinterpret_cast<BridgePlatformPhaseFn>(GetProcAddress(m_module,"AmphyEditorBridgePlatformPhase")):nullptr;
        return Ready()&&fn&&fn(m_handle,id,&phase)==1;
    }
    bool PlatformClear() const noexcept {
        auto fn=m_module?reinterpret_cast<BridgePlatformClearFn>(GetProcAddress(m_module,"AmphyEditorBridgePlatformClear")):nullptr;
        return Ready()&&fn&&fn(m_handle)==1;
    }
    // Optional M9 physical route test ABI. No C++ types cross the DLL.
    bool RouteAdd(std::uint64_t id,std::int32_t mapIndex,const float* half,const float* keys,
                  std::uint32_t count,bool loop,std::string& error) const {
        using Fn=int(*)(void*,std::uint64_t,std::int32_t,const float*,const float*,std::uint32_t,int,char*,std::uint32_t);
        const auto fn=m_module?reinterpret_cast<Fn>(GetProcAddress(m_module,"AmphyEditorBridgeRouteAdd")):nullptr;
        if(!Ready()||!fn){error="Install the M9 route test DLL.";return false;}
        char diagnostic[1024]{};
        if(fn(m_handle,id,mapIndex,half,keys,count,loop?1:0,diagnostic,sizeof(diagnostic))!=1){error=diagnostic;return false;}
        return true;
    }
    bool RoutePosition(float* xyz) const noexcept {
        using Fn=int(*)(void*,float*);
        const auto fn=m_module?reinterpret_cast<Fn>(GetProcAddress(m_module,"AmphyEditorBridgeRoutePosition")):nullptr;
        return Ready()&&fn&&fn(m_handle,xyz)==1;
    }
    bool RouteClear() const noexcept {
        using Fn=int(*)(void*);
        const auto fn=m_module?reinterpret_cast<Fn>(GetProcAddress(m_module,"AmphyEditorBridgeRouteClear")):nullptr;
        return Ready()&&fn&&fn(m_handle)==1;
    }
    bool Ready() const noexcept { return m_handle!=nullptr; }
    // W14B route timing ABI
    bool RouteTiming(std::uint32_t& phase,std::uint32_t& arrived,std::uint32_t& blocked,std::uint32_t& segment,
                     float& elapsed,float& duration) const noexcept {
        using Fn=int(*)(void*,std::uint32_t*,std::uint32_t*,std::uint32_t*,std::uint32_t*,float*,float*);
        const auto fn=m_module?reinterpret_cast<Fn>(GetProcAddress(m_module,"AmphyEditorBridgeRouteTiming")):nullptr;
        return Ready()&&fn&&fn(m_handle,&phase,&arrived,&blocked,&segment,&elapsed,&duration)==1;
    }
    // End W14B route timing ABI
    bool PlayAvailable() const noexcept { return Ready() && m_playStart && m_playStep; }
    bool GroundProbe(PhysicsGroundProbe& result) const noexcept {
        const auto fn=m_module?reinterpret_cast<BridgeGroundProbeFn>(GetProcAddress(m_module,"AmphyEditorBridgeGroundProbe")):nullptr;
        return Ready()&&fn&&fn(m_handle,&result)==1;
    }
    bool PlayStart(const float* origin,const float* delta,PhysicsPlayState& state) const noexcept
    { return PlayAvailable() && m_playStart(m_handle,origin,delta,&state)==1; }
    bool PlayStep(float vx,float vy,float dt,PhysicsPlayState& state) const noexcept
    { return PlayAvailable() && m_playStep(m_handle,vx,vy,dt,&state)==1; }
    int Ray(const float* origin,const float* direction,PhysicsRayHit& result) const noexcept
    {
        return Ready() && m_ray ? m_ray(m_handle,origin,direction,&result) : -1;
    }
    bool Add(const std::filesystem::path& asset,std::uint32_t cell,
             const float* p,const float* q,std::string& error) const
    {
        if (!Ready() || !m_add || !asset.is_absolute()) { error="Invalid asset or bridge"; return false; }
        char diagnostic[1024]{};
        if (m_add(m_handle,asset.c_str(),cell,p,q,diagnostic,sizeof(diagnostic))!=1)
        {
            error=diagnostic;
            return false;
        }
        return true;
    }
private:
    HMODULE m_module=nullptr;
    void* m_handle=nullptr;
    BridgeCloseFn m_close=nullptr;
    BridgeRayFn m_ray=nullptr;
    BridgeAddFn m_add=nullptr;
    BridgePlayStartFn m_playStart=nullptr;
    BridgePlayStepFn m_playStep=nullptr;
};
}
