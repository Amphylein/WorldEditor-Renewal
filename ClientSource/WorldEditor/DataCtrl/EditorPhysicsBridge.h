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
        m_handle=nullptr;m_close=nullptr;m_ray=nullptr;m_add=nullptr;
        if (m_module) FreeLibrary(m_module);
        m_module=nullptr;
    }
    bool Ready() const noexcept { return m_handle!=nullptr; }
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
};
}
