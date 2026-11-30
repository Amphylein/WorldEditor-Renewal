// Read-only compatibility audit for the legacy MSBuild editor.
// No external dependencies. Never rewrites a project or copies an SDK.
'use strict';
function configurations(xml) {
 return Array.from(xml.matchAll(/<ProjectConfiguration\s+Include="([^"]+)"/g),m=>m[1]);
}
function projectReferences(xml) {
 return Array.from(xml.matchAll(/<ProjectReference\s+Include="([^"]+)"[^>]*>([\s\S]*?)<\/ProjectReference>/g),m=>({
  path:m[1],guid:(m[2].match(/<Project>\s*([^<]+)\s*<\/Project>/)||[])[1]?.trim()||null
 }));
}
function solutionProjects(sln) {
 return Array.from(sln.matchAll(/^Project\("\{[^}]+\}"\)\s*=\s*"([^"]+)",\s*"([^"]+\.vcxproj)",\s*"([^"]+)"/gmi),
 m=>({name:m[1],path:m[2],guid:m[3]}));
}
const canonical=p=>p.replace(/\\/g,'/').replace(/^\.\.\//,'').toLowerCase();
function plan(editorXml,sln,projectXmlByPath,configuration='Debug|x64'){
 const projects=solutionProjects(sln),sourceConfigs=configurations(editorXml);
 if(!projects.length||!sourceConfigs.length)throw Error('Missing Visual Studio solution or project configurations');
 const rows=projectReferences(editorXml).map(ref=>{
  const relative=canonical(ref.path);
  const target=projects.find(p=>canonical(p.path)===relative)
    ||(relative==='terrainlib/terrainlib.vcxproj'?projects.find(p=>canonical(p.path)==='prterrainlib/prterrainlib.vcxproj'):null);
  if(!target)return {source:ref.path,status:'missing-project'};
  const xml=projectXmlByPath[target.path];
  const configs=xml?configurations(xml):[];
  const mapping=sln.match(new RegExp(target.guid.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')+'\\.'+configuration.replace('|','\\|')+'\\.ActiveCfg\\s*=\\s*([^\\r\\n]+)','i'))?.[1]?.trim()||null;
  const guidMatches=ref.guid?.toLowerCase()===target.guid.toLowerCase();
  return {source:ref.path,target:target.path,guidMatches,configurationPresent:configs.includes(configuration),solutionMapping:mapping,
   status:!xml?'missing-project-file':!configs.includes(configuration)?'missing-configuration':mapping!==configuration?'wrong-solution-mapping':!guidMatches||relative!==canonical(target.path)?'reference-remap-needed':'reference-compatible'};
 });
 return {requestedConfiguration:configuration,editorConfigurations:sourceConfigs,
  editorConfigurationPresent:sourceConfigs.includes(configuration),
  hardcodedDriveOutput:/<OutDir[^>]*>[A-Za-z]:\\<\/OutDir>/.test(editorXml),
  legacyTerrainInclude:rows.some(r=>canonical(r.source)==='terrainlib/terrainlib.vcxproj'),
  references:rows,
  readyForNativeBuild:false,
  note:'Structural inspection only. ABI, headers, MFC, renderer, link libraries and native build require separate verification.'};
}
module.exports={configurations,projectReferences,solutionProjects,plan};
