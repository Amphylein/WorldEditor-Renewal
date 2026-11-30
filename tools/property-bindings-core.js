// GPL-3.0. Property catalogue parsing for saved editor maps.
'use strict';
function property(text){
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
 if(lines.shift()!=='YPRT')throw Error('Expected YPRT property');
 const crc=lines.shift()?.trim();
 if(!/^(0|[1-9]\d*)$/.test(crc)||Number(crc)>4294967295)throw Error('Invalid property CRC');
 const values=new Map();
 for(const line of lines){
  if(!line.trim())continue;
  const match=line.match(/^\s*(\S+)\s+(.*)$/);
  if(!match)throw Error('Malformed property field');
  const key=match[1].toLowerCase();
  if(!['propertytype','buildingfile','propertyname'].includes(key))continue;
  if(values.has(key))throw Error('Duplicate property field '+key);
  const value=match[2].match(/^"([^"\r\n]*)"\s*$/);
  if(!value)throw Error('Expected quoted property field '+key);
  values.set(key,value[1]);
 }
 const type=values.get('propertytype')?.toLowerCase();
 if(!type)throw Error('Missing PropertyType');
 return {crc,type,model:values.get('buildingfile'),name:values.get('propertyname')||''};
}
function modelRelative(value){
 if(typeof value!=='string')throw Error('Missing BuildingFile');
 const normalized=value.replace(/\\/g,'/');
 const prefix=/^(?:d:\/)?ymir work\//i;
 if(!prefix.test(normalized))throw Error('BuildingFile is outside the configured Ymir Work root');
 const rel=normalized.replace(prefix,'');
 if(!rel||rel.split('/').some(v=>!v||v==='.'||v==='..'||/[:*?"<>|\0]/.test(v))||!/\.gr2$/i.test(rel))throw Error('Invalid GR2 path');
 return rel;
}
module.exports={property,modelRelative};
