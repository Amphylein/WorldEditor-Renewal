[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$AC)
$ErrorActionPreference = 'Stop'
$AC = (Resolve-Path -LiteralPath $AC).Path
if ((Split-Path -Leaf $AC) -ne 'AC_work-editor-test') { throw 'Use the isolated AC_work-editor-test checkout.' }
if (Get-Process -Name 'WorldEditor_Modern_x64','WorldEditor_Debug_x64' -ErrorAction SilentlyContinue) { throw 'Close WorldEditor before patching.' }
$client = Join-Path $AC 'metin2_client\Srcs\Client'
$base = Join-Path $client 'GameLib\MapOutdoor.h'
$header = Join-Path $client 'WorldEditor\DataCtrl\MapAccessorOutdoor.h'
$cpp = Join-Path $client 'WorldEditor\DataCtrl\MapAccessorOutdoor.cpp'
$enc = [Text.Encoding]::GetEncoding(28591)
function Replace-Unique([string]$source,[string]$pattern,[string]$replacement) {
    $m = [regex]::Matches($source,$pattern)
    if ($m.Count -ne 1) { throw "Expected one source anchor; found $($m.Count): $pattern" }
    return $source.Substring(0,$m[0].Index)+$replacement+$source.Substring($m[0].Index+$m[0].Length)
}
$original = @{}
foreach($p in @($base,$header,$cpp)) { $original[$p] = [IO.File]::ReadAllText($p,$enc) }
$b = $original[$base]
$h = $original[$header]
$c = $original[$cpp]
$nl = if ($c.Contains([string][char]13+[char]10)) { [string][char]13+[char]10 } else { [string][char]10 }
$hnl = if ($h.Contains([string][char]13+[char]10)) { [string][char]13+[char]10 } else { [string][char]10 }
$basePattern = '(?m)^([ \t]*)void[ \t]+QueueMapCell\(WORD wCoordX, WORD wCoordY, WORD wCellCoordX, WORD wCellCoordY\);'
if ($b -notmatch '(?m)^[ \t]*virtual void[ \t]+QueueMapCell\(') {
    $b = Replace-Unique $b $basePattern ('        virtual void QueueMapCell(WORD wCoordX, WORD wCoordY, WORD wCellCoordX, WORD wCellCoordY);')
}
if ($h -notmatch 'void QueueMapCell\(WORD wCoordX, WORD wCoordY, WORD wCellCoordX, WORD wCellCoordY\) override;') {
    $pat = '(?m)^[ \t]*virtual bool[ \t]+LoadTerrain\s*\(WORD wTerrainCoordX, WORD wTerrainCoordY, WORD wCellCoordX, WORD wCellCoordY\);'
    $m = [regex]::Match($h,$pat)
    $h = Replace-Unique $h $pat ('        void QueueMapCell(WORD wCoordX, WORD wCoordY, WORD wCellCoordX, WORD wCellCoordY) override;'+$hnl+$m.Value)
}
if ($c -notmatch 'void CMapOutdoorAccessor::QueueMapCell\(') {
    $pat = '(?m)^bool CMapOutdoorAccessor::LoadTerrain\s*\(WORD wX, WORD wY, WORD wCellCoordX, WORD wCellCoordY\)'
    $m = [regex]::Match($c,$pat)
    $method = @'
// The editor owns CTerrainAccessor/CAreaAccessor instances directly.
// Never put a pooled client CTerrain into its editable terrain vectors.
void CMapOutdoorAccessor::QueueMapCell(WORD wCoordX, WORD wCoordY, WORD wCellCoordX, WORD wCellCoordY)
{
	if (!isTerrainLoaded(wCoordX, wCoordY))
	{
		if (!LoadTerrain(wCoordX, wCoordY, wCellCoordX, wCellCoordY))
		{
			TraceError("Editor terrain load failed: %u,%u", wCoordX, wCoordY);
			return;
		}
	}
	if (!isAreaLoaded(wCoordX, wCoordY) &&
		!LoadArea(wCoordX, wCoordY, wCellCoordX, wCellCoordY))
		TraceError("Editor area load failed: %u,%u", wCoordX, wCoordY);
}
'@
    $c = Replace-Unique $c $pat (($method -replace '\r?\n',$nl)+$nl+$nl+$m.Value)
}
if ($c -notmatch 'assert\(m_PendingMapCells\.empty\(\)\);') {
    $pat = '(?m)^bool CMapOutdoorAccessor::Destroy\(\)\r?\n\{\r?\n[ \t]*__DestroyProgressDialog\(\);'
    $m = [regex]::Match($c,$pat)
    $c = Replace-Unique $c $pat ($m.Value+$nl+'    m_MapTerrainLoader.CancelAndWait();'+$nl+'    assert(m_PendingMapCells.empty());'+$nl+'    m_bNowAccessGarvage = FALSE;')
}
if ($c -notmatch 'struct ResetGarbageFlag') {
    $pat = 'm_bNowAccessGarvage = TRUE;\r?\n\r?\n[ \t]*const DWORD dwTerrainEraseInterval'
    $guard = @'
m_bNowAccessGarvage = TRUE;
	struct ResetGarbageFlag
	{
		BOOL& flag;
		~ResetGarbageFlag() { flag = FALSE; }
	} resetGarbageFlag{m_bNowAccessGarvage};

	const DWORD dwTerrainEraseInterval
'@
    $c = Replace-Unique $c $pat ($guard -replace '\r?\n',$nl)
}
$changes = @{}
$changes[$base]=$b; $changes[$header]=$h; $changes[$cpp]=$c
$backup = Join-Path $AC ('amphy-map-switch-backup-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $backup | Out-Null
$i=0
$manifest = @(
    foreach($p in @($base,$header,$cpp)) {
        $dst = Join-Path $backup "$i.bak"
        Copy-Item -LiteralPath $p -Destination $dst
        [PSCustomObject]@{path=$p;backup=$dst}
        $i++
    }
)
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backup 'restore.json') -Encoding UTF8
try {
    foreach($p in $changes.Keys) {
        if ($original[$p] -cne $changes[$p]) {
            [IO.File]::WriteAllText($p,$changes[$p],$enc)
        }
    }
} catch {
    foreach($m in $manifest) { Copy-Item -LiteralPath $m.backup -Destination $m.path -Force }
    throw
}
Write-Host "[OK] Map-switch ownership fix installed. Backup: $backup" -ForegroundColor Green
Write-Host 'Full x64 Debug Rebuild required because the GameLib virtual method table changed.'
