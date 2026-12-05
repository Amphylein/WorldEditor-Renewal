// GPL-3.0. Editor-only admission and save sequencing; no client or file-format changes.
#pragma once
#include <charconv>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>
#include <string_view>
#include <vector>
#include <locale>
#include <utility>

namespace AmphyEditor::SaveSafety {
// The legacy SaveMap(folder) writes map metadata to folder but sector data
// to the active map. Never allow a different destination to split the save.
inline bool SameSaveDestination(const std::filesystem::path& active,
                                const std::filesystem::path& requested) {
    std::error_code ec;
    if(active.empty()||requested.empty()||
       !std::filesystem::is_directory(active,ec)||ec||
       !std::filesystem::is_directory(requested,ec)||ec) return false;
    return std::filesystem::equivalent(active,requested,ec)&&!ec;
}
enum class Phase { None, Terrain, Areas, Monster };
template<class Terrain, class Areas, class Monster>
Phase SaveOutgoing(Terrain terrain, Areas areas, Monster monster) {
    if (!terrain()) return Phase::Terrain;
    if (!areas()) return Phase::Areas;
    if (!monster()) return Phase::Monster;
    return Phase::None;
}
inline const char* PhaseName(Phase p) {
    switch (p) {
    case Phase::Terrain: return "SaveTerrains";
    case Phase::Areas: return "SaveAreas";
    case Phase::Monster: return "SaveMonsterAreaInfo";
    default: return "none";
    }
}
inline bool Unsigned(std::string_view s, std::uint32_t& v) {
    if (s.empty()) return false;
    const auto r=std::from_chars(s.data(),s.data()+s.size(),v);
    return r.ec==std::errc{} && r.ptr==s.data()+s.size();
}
inline bool Number(std::string_view s) {
    if (s.empty()) return false;
    if (s.front()=='+') s.remove_prefix(1);
    if (s.empty()) return false;
    float v=0;
    const auto r=std::from_chars(s.data(),s.data()+s.size(),v);
    return r.ec==std::errc{} && r.ptr==s.data()+s.size() && std::isfinite(v);
}
inline bool Rotation(std::string_view s) {
    const auto a=s.find('#');
    if(a==s.npos) return Number(s);
    const auto b=s.find('#',a+1);
    return b!=s.npos && s.find('#',b+1)==s.npos && Number(s.substr(0,a)) &&
        Number(s.substr(a+1,b-a-1)) && Number(s.substr(b+1));
}
inline std::string Trim(std::string s) {
    const auto a=s.find_first_not_of(" \t\r");
    if(a==s.npos) return {};
    return s.substr(a,s.find_last_not_of(" \t\r")-a+1);
}
inline std::string Lower(std::string s) {
    for(char& c:s) if(c>='A'&&c<='Z') c=char(c+('a'-'A'));
    return s;
}
struct AreaEnvelope {
    bool scaled=false;
    std::vector<std::uint32_t> crc;
};
// Structural admission, not a second AreaData reader. Native Load is still
// authoritative for semantics (especially versioned scale32). Reject incomplete
// record framing/counts before the legacy reader can silently skip a record.
inline bool Inspect(std::string_view bytes, bool ambience, unsigned maxPortals,
                    AreaEnvelope& result, std::string& reason) {
    constexpr std::size_t maxBytes=16u*1024u*1024u, maxRecords=100000;
    auto fail=[&](const char* why){reason=why;return false;};
    if(bytes.empty()||bytes.size()>maxBytes||bytes.find('\0')!=bytes.npos)
        return fail("empty, oversized or binary AreaData");
    if(bytes.starts_with("\xef\xbb\xbf")) bytes.remove_prefix(3);
    std::istringstream in{std::string(bytes)};in.imbue(std::locale::classic());
    std::string row;
    auto next=[&](){
        while(std::getline(in,row)) {
            row=Trim(std::move(row));
            if(!row.empty()&&!row.starts_with("//")) return true;
        }
        return false;
    };
    AreaEnvelope candidate;
    if(!next()||Lower(row)!=(ambience?"areaambiencedatafile":"areadatafile"))
        return fail("invalid AreaData header");
    if(!next()) return fail("missing ObjectCount");
    if(Lower(row).starts_with("objectscaleversion")) {
        if(ambience||row!="ObjectScaleVersion 1") return fail("unsupported ObjectScaleVersion");
        candidate.scaled=true;
        if(!next()) return fail("missing ObjectCount");
    }
    for(;;) {
        const auto lower=Lower(row);
        if(lower.starts_with("objectcount")) {
            std::istringstream line(row);line.imbue(std::locale::classic());
            std::string key,token,extra;std::uint32_t count=0;
            if(!(line>>key>>token)||Lower(key)!="objectcount"||(line>>extra)||
                !Unsigned(token,count)||count!=candidate.crc.size()||next()||in.bad())
                return fail("ObjectCount mismatch or trailing content");
            result=std::move(candidate);reason.clear();return true;
        }
        auto id=std::to_string(candidate.crc.size());
        if(id.size()<3)id.insert(0,3-id.size(),'0');
        if(candidate.crc.size()>=maxRecords||lower!="start object"+id)
            return fail("missing, duplicate or out-of-order object record");
        std::vector<std::string> tokens;bool ended=false;
        while(next()) {
            if(Lower(row)=="end object"){ended=true;break;}
            std::istringstream line(row);line.imbue(std::locale::classic());
            for(std::string token;line>>token;) {
                if(tokens.size()>=7u+maxPortals) return fail("too many object fields");
                tokens.push_back(std::move(token));
            }
        }
        if(!ended||tokens.size()<(ambience?5u:candidate.scaled?6u:4u))
            return fail("truncated object record");
        std::uint32_t crc=0;
        if(!Number(tokens[0])||!Number(tokens[1])||!Number(tokens[2])||!Unsigned(tokens[3],crc))
            return fail("invalid position or CRC");
        if(ambience) {
            std::uint32_t range=0;
            if(tokens.size()>6||!Unsigned(tokens[4],range)||(tokens.size()==6&&!Number(tokens[5])))
                return fail("invalid ambience fields");
        } else {
            if(tokens.size()>4&&!Rotation(tokens[4])) return fail("invalid rotation");
            if(tokens.size()>5&&!Number(tokens[5])) return fail("invalid height bias");
            unsigned portals=0;
            for(std::size_t i=6;i<tokens.size();++i) {
                if(tokens[i].starts_with("scale32=")) {
                    // The pinned native reader validates bits/range/type.
                    if(!candidate.scaled||i+1!=tokens.size()||tokens[i].size()!=16||
                       tokens[i].find_first_not_of("0123456789abcdef",8)!=std::string::npos)
                        return fail("invalid scale32 placement");
                } else {
                    std::uint32_t portal=0;
                    if(!Unsigned(tokens[i],portal)||!portal||portal>255||++portals>maxPortals)
                        return fail("invalid portal");
                }
            }
        }
        candidate.crc.push_back(crc);
        if(!next()) return fail("missing ObjectCount");
    }
}
inline bool Read(const std::filesystem::path& path, bool ambience, unsigned maxPortals,
                 AreaEnvelope& result, std::string& reason) {
    std::error_code ec;
    if(!std::filesystem::is_regular_file(path,ec)||ec) {
        reason="expected loose file missing or unreadable";return false;
    }
    const auto size=std::filesystem::file_size(path,ec);
    if(ec||size==0||size>16u*1024u*1024u) {
        reason="invalid file size";return false;
    }
    std::ifstream in(path,std::ios::binary);
    std::string bytes(static_cast<std::size_t>(size),'\0');
    if(!in.read(bytes.data(),static_cast<std::streamsize>(size))||
       in.peek()!=std::char_traits<char>::eof()||in.bad()) {
        reason="short read or file changed";return false;
    }
    return Inspect(bytes,ambience,maxPortals,result,reason);
}
}
