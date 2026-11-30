// GPL-3.0. Editor test-checkout only. Stop ViewRadius amplification.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-viewradius-fix.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const client=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "GameLib/MapOutdoorLoad.cpp",
    "old": "if (!stTokenVectorMap.contains(\"viewradius\"))",
    "neu": "if (!stTokenVectorMap.contains(\"viewradius\") || stTokenVectorMap[\"viewradius\"].size() != 1)"
  },
  {
    "p": "GameLib/MapOutdoorLoad.cpp",
    "old": "\tm_lViewRadius = atol(c_rstrViewRadius.c_str());\n\n#ifdef WORLD_EDITOR\n\tm_lViewRadius <<= 1;\n#endif\n\n\tif (0L >= m_lViewRadius)\n\t{\n\t\tTraceError(\"MapOutdoor::LoadSetting(c_szFileName=%s) - VIEWRADIUS IS NOT GREATER THAN 0\", c_szFileName);\n\t\treturn false;\n\t}",
    "neu": "    // Editor test checkout: disk and effective radius use the same units.\n    // Reject invalid or amplified settings BEFORE allocating terrain proxies.\n    // 512 is a conservative editor safety limit, not a game protocol limit.\n    constexpr long maxEditorViewRadius = 512;\n    long parsedRadius = 0;\n    for (const char digit : c_rstrViewRadius)\n    {\n        if (digit < '0' || digit > '9' ||\n            parsedRadius > (maxEditorViewRadius - (digit - '0')) / 10)\n        {\n            TraceError(\"MapOutdoor::LoadSetting(%s): invalid ViewRadius; expected 1..512. Repair Setting.txt (default 128).\", c_szFileName);\n            return false;\n        }\n        parsedRadius = parsedRadius * 10 + (digit - '0');\n    }\n    if (parsedRadius <= 0)\n    {\n        TraceError(\"MapOutdoor::LoadSetting(%s): ViewRadius must be positive.\", c_szFileName);\n        return false;\n    }\n    m_lViewRadius = parsedRadius;"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorOutdoor.cpp",
    "old": "\tif (0L != GetViewRadius())\n\t{\n\t\tfprintf (File, \"ViewRadius\\t%ld\\n\", GetViewRadius());\n\t}\n\telse\n\t{\n\t\tfprintf (File, \"ViewRadius\\t%ld\\n\", 128);\n\t}",
    "neu": "    // Same units as the loader; never publish an amplified setting.\n    const long savedViewRadius = GetViewRadius() == 0 ? 128L : GetViewRadius();\n    if (savedViewRadius < 1 || savedViewRadius > 512)\n    {\n        TraceError(\"SaveSetting: invalid ViewRadius %ld; expected 1..512\", savedViewRadius);\n        return false;\n    }\n    fprintf(File, \"ViewRadius\\t%ld\\n\", savedViewRadius);"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorOutdoor.cpp",
    "old": "\tLoadMonsterAreaInfo();\n\tCreateTerrainPatchProxyList();\n\tBuildQuadTree();",
    "neu": "    // Independent guard for the editor allocation path.\n    if (GetViewRadius() < 1 || GetViewRadius() > 512)\n    {\n        LogBoxf(\"Invalid ViewRadius %ld. Repair Setting.txt (default 128, allowed 1..512).\", GetViewRadius());\n        return false;\n    }\n\tLoadMonsterAreaInfo();\n\tCreateTerrainPatchProxyList();\n\tBuildQuadTree();"
  },
  {
    "p": "WorldEditor/DataCtrl/MapAccessorOutdoor.cpp",
    "old": "LogBoxf (\"[ERROR] Load: Failed to read the setting file of the outdoor map. File name: [%s].\", strFileName.c_str());",
    "neu": "LogBoxf (\"[ERROR] Load: Invalid or unreadable map setting [%s]. Check syserr/log. ViewRadius must be 1..512 (default 128).\", strFileName.c_str());"
  }
];
const apply=function apply(s,e){
 const escape=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(escape(e.old),'g'),already=new RegExp(escape(e.neu),'g');
 const matches=[...s.matchAll(old)],fixed=[...s.matchAll(already)];
 if(fixed.length===1&&matches.length===0)return s;
 // A replacement may deliberately retain the old statement as a suffix.
 if(fixed.length===1&&matches.length===1&&matches[0].index>=fixed[0].index&&matches[0].index+matches[0][0].length<=fixed[0].index+fixed[0][0].length)return s;
 if(matches.length!==1||fixed.length)throw Error('Missing/ambiguous radius patch anchor: '+e.p+' '+e.old.slice(0,100));
 const m=matches[0];
 return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};
const changes=new Map();
for(const e of edits){
 const file=path.join(client,e.p);
 if(!changes.has(file)){const original=fs.readFileSync(file);changes.set(file,{original,source:original.toString('latin1')});}
 const entry=changes.get(file);
 entry.source=apply(entry.source,e);
}
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] ViewRadius fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-viewradius-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);
 manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] ViewRadius fix installed; backup '+backup);
console.log('Rebuild GameLib and WorldEditor Debug x64. Existing map files are unchanged.');
