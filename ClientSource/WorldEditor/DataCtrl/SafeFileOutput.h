// GPL-3.0; local Windows editor file writer. No game SDK dependency.
#pragma once
#include <atomic>
#include <cstdio>
#include <cstdint>
#include <filesystem>
#include <string>
#include <fcntl.h>
#include <io.h>
#include <windows.h>

namespace AmphyEditor
{
// One-file staged save. The destination is untouched until all writes,
// flush and close succeed. This is not a multi-file map transaction.
class SafeFileOutput final
{
public:
    explicit SafeFileOutput(const std::filesystem::path& destination)
    {
        std::error_code ec;
        m_destination = std::filesystem::absolute(destination, ec);
        if (ec || m_destination.filename().empty())
            return;
        static std::atomic<unsigned long long> serial{0};
        for (int attempt = 0; attempt < 32; ++attempt)
        {
            m_temporary = m_destination;
            m_temporary += L".amphy-tmp-" + std::to_wstring(GetCurrentProcessId())
                + L"-" + std::to_wstring(++serial);
            HANDLE handle = CreateFileW(m_temporary.c_str(), GENERIC_WRITE, 0,
                nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
            if (handle == INVALID_HANDLE_VALUE)
            {
                const DWORD error = GetLastError();
                if (error == ERROR_FILE_EXISTS || error == ERROR_ALREADY_EXISTS)
                    continue;
                return;
            }
            m_ownsTemporary = true;
            const int fd = _open_osfhandle(reinterpret_cast<std::intptr_t>(handle), _O_BINARY | _O_WRONLY);
            if (fd < 0)
            {
                CloseHandle(handle);
                return;
            }
            m_file = _fdopen(fd, "wb");
            if (!m_file)
                _close(fd);
            return;
        }
    }

    ~SafeFileOutput()
    {
        if (m_file)
            fclose(m_file);
        if (m_ownsTemporary)
            DeleteFileW(m_temporary.c_str());
    }
    SafeFileOutput(const SafeFileOutput&) = delete;
    SafeFileOutput& operator=(const SafeFileOutput&) = delete;

    FILE* Get() const { return m_file; }
    bool Commit(bool replaceExisting = true)
    {
        if (!m_file)
            return false;
        bool ok = !ferror(m_file) && fflush(m_file) == 0;
        if (ok)
            ok = _commit(_fileno(m_file)) == 0;
        if (fclose(m_file) != 0)
            ok = false;
        m_file = nullptr;
        if (!ok)
            return false;
        const DWORD flags = MOVEFILE_WRITE_THROUGH |
            (replaceExisting ? MOVEFILE_REPLACE_EXISTING : 0);
        if (!MoveFileExW(m_temporary.c_str(), m_destination.c_str(), flags))
            return false;
        m_ownsTemporary = false;
        return true;
    }

private:
    std::filesystem::path m_destination, m_temporary;
    FILE* m_file = nullptr;
    bool m_ownsTemporary = false;
};
}
