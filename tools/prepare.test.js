const assert=require('node:assert/strict');
const {makeProject,terrainIncludes}=require('./prepare-core');
const condition="'$(Configuration)|$(Platform)'=='Debug|Win32'";
const xml='<ProjectConfiguration Include="Debug|Win32"><Configuration>Debug</Configuration><Platform>Win32</Platform></ProjectConfiguration>\n'+
 '<ProjectConfiguration Include="WE-Debug|Win32"><Configuration>WE-Debug</Configuration><Platform>Win32</Platform></ProjectConfiguration>\n'+
 '<ImportGroup Condition="'+condition+'">\n<Import Project="$(VCTargetsPath)Microsoft.CPP.UpgradeFromVC60.props" />\n</ImportGroup>\n'+
 '<OutDir Condition="'+condition+'">D:\\</OutDir>\n'+
 '<ItemDefinitionGroup Condition="'+condition+'"><TargetEnvironment>Win32</TargetEnvironment><TargetMachine>MachineX86</TargetMachine><LanguageStandard>stdcpplatest</LanguageStandard><PreprocessorDefinitions>WIN32;IL_STATIC_LIB;</PreprocessorDefinitions><AdditionalIncludeDirectories>old</AdditionalIncludeDirectories><AdditionalLibraryDirectories>old</AdditionalLibraryDirectories></ItemDefinitionGroup>'+
 '<ItemDefinitionGroup Condition="'+condition.replace('Debug|Win32','WE-Debug|Win32')+'"><TargetMachine>MachineX86</TargetMachine></ItemDefinitionGroup>'+
 '<ProjectReference Include="..\\TerrainLib\\TerrainLib.vcxproj"><Project>{OLD}</Project></ProjectReference>';
const sln='Project("{TYPE}") = "PRTerrainLib", "PRTerrainLib\\PRTerrainLib.vcxproj", "{NEW}"';
const result=makeProject(xml,sln).xml;
for(const token of ['Debug|x64','<Platform>x64</Platform>','MachineX64','stdcpp20','{NEW}','PRTerrainLib.vcxproj','Extern\\x64\\lib','bin\\WorldEditor','WE-Debug|Win32'])assert.ok(result.includes(token),token);
assert.ok(!result.includes('WE-Debug|x64'));
assert.ok(!result.includes('UpgradeFromVC60'));
assert.equal(terrainIncludes('#include "../TerrainLib/StdAfx.h"\n#include "../PRTerrainLib/StdAfx.h"\nconst char* a="TerrainLib/x";'),'#include "../PRTerrainLib/StdAfx.h"\n#include "../PRTerrainLib/StdAfx.h"\nconst char* a="TerrainLib/x";');
console.log('12 preparation assertions passed');
