// First-pass local MSBuild overlay, not a compiled editor.
'use strict';
const {projectReferences,solutionProjects,configurations}=require('./preflight-core');
function one(s,a,b){
 if(s.split(a).length!==2)throw Error('Missing or ambiguous project anchor: '+a.slice(0,100));
 return s.replace(a,b);
}
function block(xml,tag,fn){
 const pattern=new RegExp('<'+tag+' Condition="[^"]*\'Debug\\|x64\'[^"]*"[^>]*>[\\s\\S]*?<\\/'+tag+'>','g');
 const matches=Array.from(xml.matchAll(pattern));
 if(matches.length!==1)throw Error('Expected exactly one Debug x64 '+tag);
 return one(xml,matches[0][0],fn(matches[0][0]));
}
function makeProject(xml,sln){
 if(configurations(xml).includes('Debug|x64'))throw Error('Editor already has Debug x64; audit manually');
 const projects=solutionProjects(sln),refs=[];
 for(const ref of projectReferences(xml)){
  const rel=ref.path.replace(/\\/g,'/').replace(/^\.\.\//,'').toLowerCase();
  const target=projects.find(p=>p.path.replace(/\\/g,'/').toLowerCase()===rel)
   ||(rel==='terrainlib/terrainlib.vcxproj'?projects.find(p=>p.name.toLowerCase()==='prterrainlib'):null);
  if(!target)throw Error('Missing target project: '+ref.path);
  const matches=Array.from(xml.matchAll(/<ProjectReference\s+Include="([^"]+)"[^>]*>[\s\S]*?<\/ProjectReference>/g)).filter(m=>m[1]===ref.path);
  if(matches.length!==1||!ref.guid)throw Error('Malformed project reference');
  const body=matches[0][0].replace('Include="'+ref.path+'"','Include="..\\'+target.path+'"').replace(ref.guid,target.guid);
  xml=one(xml,matches[0][0],body);refs.push(target.path);
 }
 // Do NOT replace WE-Debug|Win32 by substring. Only exact Debug config.
 xml=xml.replace(/<ProjectConfiguration Include="Debug\|Win32">[\s\S]*?<\/ProjectConfiguration>/,m=>m.replace('Debug|Win32','Debug|x64').replace('<Platform>Win32</Platform>','<Platform>x64</Platform>'));
 xml=xml.replaceAll("'Debug|Win32'","'Debug|x64'");
 xml=block(xml,'ItemDefinitionGroup',m=>{
  m=one(m,'<TargetEnvironment>Win32</TargetEnvironment>','<TargetEnvironment>X64</TargetEnvironment>');
  m=one(m,'<TargetMachine>MachineX86</TargetMachine>','<TargetMachine>MachineX64</TargetMachine>');
  m=one(m,'<LanguageStandard>stdcpplatest</LanguageStandard>','<LanguageStandard>stdcpp20</LanguageStandard>');
  m=one(m,'WIN32;IL_STATIC_LIB;','_WIN64;WIN64;WIN32;IL_STATIC_LIB;');
  m=m.replace(/<AdditionalIncludeDirectories>[^<]*<\/AdditionalIncludeDirectories>/,'<AdditionalIncludeDirectories>$(SolutionDir)..\\Extern\\x64\\include;$(SolutionDir)..\\Extern\\include;$(ProjectDir);%(AdditionalIncludeDirectories)</AdditionalIncludeDirectories>');
  m=m.replace(/<AdditionalLibraryDirectories>[^<]*<\/AdditionalLibraryDirectories>/,'<AdditionalLibraryDirectories>$(SolutionDir)..\\Extern\\x64\\lib;%(AdditionalLibraryDirectories)</AdditionalLibraryDirectories>');
  return m;
 });
 xml=block(xml,'ImportGroup',m=>m.replace(/^\s*<Import Project="\$\(VCTargetsPath\)Microsoft\.CPP\.UpgradeFromVC60\.props"\s*\/>\s*$/m,''));
 xml=xml.replace(/(<OutDir[^>]*>)D:\\(<\/OutDir>)/g,(_,a,b)=>a+'$(SolutionDir)bin\\WorldEditor\\$(Platform)\\$(Configuration)\\'+b);
 if(!configurations(xml).includes('Debug|x64'))throw Error('Generated x64 config missing');
 return {xml,references:refs};
}
function terrainIncludes(text){
 return text.replace(/^([ \t]*#[ \t]*include[ \t]*["<])([^"\r\n>]+)/gmi,(_,prefix,include)=>prefix+include.replace(/(^|[\\/])TerrainLib(?=[\\/])/gi,'$1PRTerrainLib'));
}
module.exports={makeProject,terrainIncludes};
