# Local test checkout only. Run after closing WorldEditor/debugger.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$AC)
$ErrorActionPreference = 'Stop'
$AC = (Resolve-Path -LiteralPath $AC).Path
if ((Split-Path -Leaf $AC) -ne 'AC_work-editor-test') {
    throw 'Only the disposable AC_work-editor-test checkout is supported.'
}
$client = Join-Path $AC 'metin2_client\Srcs\Client'
$forestPath = Join-Path $client 'SpeedTreeLib\SpeedTreeForest.cpp'
$areaPath = Join-Path $client 'GameLib\Area.cpp'
$enc = [System.Text.Encoding]::GetEncoding(28591)
$forest = [IO.File]::ReadAllText($forestPath,$enc)
$area = [IO.File]::ReadAllText($areaPath,$enc)
$marker = 'AMPHY_EDITOR_SPT_GUARD_V1'
$areaNew = 'dwType = pTree ? prt::PROPERTY_TYPE_TREE : prt::PROPERTY_TYPE_NONE;'
if ($forest.Contains($marker) -and $area.Contains($areaNew)) {
    Write-Host 'Already applied.'
    return
}
if ($forest.Contains($marker) -or $area.Contains($areaNew) -or $forest.Contains('Skipping incompatible SpeedTree')) {
    throw 'Partial or previous manual patch detected. Review the files before continuing.'
}
$signature = 'BOOL CSpeedTreeForest::GetMainTree(DWORD dwCRC, CSpeedTreeWrapper ** ppMainTree, const char * c_pszFileName)'
$pattern = [regex]::Escape($signature) + '\r?\n\{'
$m = [regex]::Matches($forest,$pattern)
if ($m.Count -ne 1) { throw 'Forest function not uniquely found.' }
$oldArea = 'dwType = prt::PROPERTY_TYPE_TREE;'
if ([regex]::Matches($area,[regex]::Escape($oldArea)).Count -ne 1 -or
    -not $area.Contains('pTree=rkForest.CreateInstance(x, y, z, dwTreeCRC, c_szTreeName);')) {
    throw 'Area::SetTree differs from the reviewed source.'
}
$nl = if ($forest.Contains("`r`n")) { "`r`n" } else { "`n" }
$guard = @'
    // AMPHY_EDITOR_SPT_GUARD_V1: temporary local editor compatibility.
    if (!ppMainTree || !c_pszFileName)
        return FALSE;
    *ppMainTree = nullptr;
    const std::string treePath(c_pszFileName);
    const auto sep = treePath.find_last_of("/\\");
    const auto name = treePath.substr(sep == std::string::npos ? 0 : sep + 1);
    if (_stricmp(name.c_str(), "n2_cinnamonfern_rt_01.spt") == 0 ||
        _stricmp(name.c_str(), "n2_cinnamonfern_rt_02.spt") == 0 ||
        _stricmp(name.c_str(), "n2_cinnamonfern_rt_03.spt") == 0)
    {
        TraceError("[WorldEditor] Skipping incompatible SpeedTree: %s", c_pszFileName);
        return FALSE;
    }
'@
$forestNew = $forest.Insert($m[0].Index + $m[0].Length, $nl + ($guard -replace '\r?\n',$nl) + $nl)
$include = '#include "StdAfx.h"'
if ([regex]::Matches($forestNew,[regex]::Escape($include)).Count -ne 1) { throw 'Include anchor differs.' }
$forestNew = $forestNew.Replace($include, $include + $nl + '#include <string>' + $nl + '#include <cstring>' + $nl + '#include "../eterBase/Debug.h"')
$areaPatched = $area.Replace($oldArea,$areaNew)
$backupSuffix = '.amphy-spt-v1.bak'
foreach ($p in @($forestPath,$areaPath)) {
    if (Test-Path -LiteralPath ($p + $backupSuffix)) { throw "Backup exists: $p$backupSuffix" }
}
Copy-Item -LiteralPath $forestPath -Destination ($forestPath + $backupSuffix)
Copy-Item -LiteralPath $areaPath -Destination ($areaPath + $backupSuffix)
try {
    [IO.File]::WriteAllText($forestPath,$forestNew,$enc)
    [IO.File]::WriteAllText($areaPath,$areaPatched,$enc)
} catch {
    Copy-Item -LiteralPath ($forestPath + $backupSuffix) -Destination $forestPath -Force
    Copy-Item -LiteralPath ($areaPath + $backupSuffix) -Destination $areaPath -Force
    throw
}
Write-Host '[OK] Local SpeedTree guard applied; native build and map tests required.'
