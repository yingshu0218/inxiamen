import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync as read} from 'node:fs';
import {strict as assert} from 'node:assert';
const sha = data => createHash('sha256').update(data).digest('hex');
const root = process.argv[2];
const result = {base: 'f938556bdfde62f837d88792fcdd770ebe929410', node:process.version, changes:[]};
const recoveryFile=path=>execFileSync('git',['show',`${result.base}:${path}`],{encoding:'utf8'});
for(const name of ['rebuild-inputs','dist']){
  const rows=recoveryFile('docs/recovery/5484/'+name+'.sha256').trim().split('\n');
  result[name]=rows.length;
  for(const row of rows){
    const [expected,file]=row.split('  ');
    const actual=sha(read(root+'/'+(name==='dist'?'dist/':'')+file));
    if(name==='dist'){
      assert.equal(actual,expected,file);
      assert.equal(sha(read('build-5484/'+file)),expected,file);
    } else if(actual!==expected) result.changes.push({file,expected,actual});
  }
}
const {http,origin}=JSON.parse(recoveryFile('docs/acceptance/2026-12-04/xm-014-offices-campus-museums/5484-formal-readback.json'));
for (const [file,expected] of Object.entries(http)){
  const response=await fetch(new URL(file,origin));
  assert.equal(sha(new Uint8Array(await response.arrayBuffer())),expected,file);
}
console.log(JSON.stringify({...result,origin,httpMatches:Object.keys(http).length},null,2));
