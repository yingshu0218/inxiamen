import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

// Content-addressed packets are shared by multiple reversible builds. An
// unchanged packet is reused without touching the old file or its mtime.
export function storeCourt(file,data){
  try{
    writeFileSync(file,data,{flag:'wx'});
    return 'created';
  }catch(error){
    if(error.code!=='EEXIST')throw error;
    if(!readFileSync(file).equals(data))throw Error('住宅预烘焙包内容冲突，保留原文件 '+file);
    return 'reused';
  }
}

export function prepareCourtCatalog(path){
  const read=()=>existsSync(path)?readFileSync(path,'utf8'):null;
  const previous=read();
  return catalog=>{
    const next=JSON.stringify(catalog,null,2)+'\n';
    if(previous!==read())throw Error('生成期间住宅预烘焙索引已有变动，请核对后重试');
    if(next===previous)return 'reused';
    const tmp=path+'.'+randomUUID()+'.tmp';
    writeFileSync(tmp,next,{flag:'wx'});
    renameSync(tmp,path);
    return 'updated';
  };
}
