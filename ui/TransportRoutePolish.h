// GPL-3.0. W14B visual heading and safe draft replacement.
#pragma once
#include "TransportRouteDraft.h"
#include "SafeFileOutput.h"
#include <fstream>
namespace AmphyEditor::TransportDraft {
// Existing route ID is replaced only after a complete new write. Preserve
// the previous contents as .bak; refuse reparse points, directories and
// unexpected file errors rather than following an arbitrary destination.
inline bool SaveDraft(const Draft& d,std::string& filename,std::string& error){
    std::string json;if(!Json(d,json,error))return false;
    const auto dir=std::filesystem::path(d.map);
    const DWORD dirAttr=GetFileAttributesW(dir.c_str());
    if(dirAttr==INVALID_FILE_ATTRIBUTES||!(dirAttr&FILE_ATTRIBUTE_DIRECTORY)||(dirAttr&FILE_ATTRIBUTE_REPARSE_POINT)){
        error="Map folder missing or linked. Save refused.";return false;
    }
    filename=d.map+"/transport-"+std::to_string(d.id)+".draft.json";
    const auto target=std::filesystem::path(filename);
    auto backup=target;backup+=L".bak";
    const DWORD attr=GetFileAttributesW(target.c_str());
    const DWORD targetError=attr==INVALID_FILE_ATTRIBUTES?GetLastError():ERROR_SUCCESS;
    const bool exists=attr!=INVALID_FILE_ATTRIBUTES;
    const auto unsafe=[](DWORD a){return a!=INVALID_FILE_ATTRIBUTES&&(a&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT));};
    if(unsafe(attr)||(!exists&&targetError!=ERROR_FILE_NOT_FOUND)){
        error="Unsafe or inaccessible transport file. Save refused.";return false;
    }
    if(exists){
        const DWORD backAttr=GetFileAttributesW(backup.c_str());
        if(unsafe(backAttr)||(backAttr==INVALID_FILE_ATTRIBUTES&&GetLastError()!=ERROR_FILE_NOT_FOUND)){
            error="Unsafe or inaccessible backup path. Save refused.";return false;
        }
        std::ifstream input(target,std::ios::binary);
        std::string previous(262145,'\0');
        input.read(previous.data(),static_cast<std::streamsize>(previous.size()));
        const auto count=input.gcount();
        if(input.bad()||count<=0||count>262144){error="Cannot back up previous draft. Save refused.";return false;}
        input.close();
        AmphyEditor::SafeFileOutput out{backup};
        FILE* file=out.Get();
        if(!file||fwrite(previous.data(),1,static_cast<size_t>(count),file)!=static_cast<size_t>(count)||!out.Commit(true)){
            error="Backup failed. Previous draft unchanged.";return false;
        }
    }
    AmphyEditor::SafeFileOutput out{target};
    FILE* file=out.Get();
    if(!file||fwrite(json.data(),1,json.size(),file)!=json.size()||!out.Commit(exists)){
        error="Save failed. Previous draft unchanged.";return false;
    }
    error.clear();return true;
}
}
