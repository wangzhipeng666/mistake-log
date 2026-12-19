import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { serverFor } from '../selfhost/http.mjs';
import { backup, readArchive, verifyDb, exportLines } from '../selfhost/archive.mjs';
import { connect, list, change } from '../selfhost/store.mjs';
import { build } from 'esbuild';

const fields={title:'工程问题',subject:'数量关系',choice:'C',answer:'B',
  note:'复习笔记\n注意工期，📖',starred:true,mastered:true,reviews:3};
const imageA=Buffer.from([255,216,255,224,1,2,3,255,217]);
const imageB=Buffer.from([255,216,255,224,4,5,6,255,217]);

function folder(t){
  const dir=mkdtempSync(join(tmpdir(),'mistake-log-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function upload(old=null,photoRefs=['new0','new1'],values=fields){
  const body=new FormData();
  body.set('action','save');
  body.set('data',JSON.stringify({id:old?.id,revision:old?.revision,fields:values,photos:photoRefs}));
  for(const [i,bytes] of [imageA,imageB].entries()){
    body.set('new'+i,new Blob([bytes],{type:'image/jpeg'}),'photo.jpg');
    body.set('new'+i+'thumb',new Blob([bytes,Uint8Array.of(i)],{type:'image/jpeg'}),'small.jpg');
  }
  return body;
}

test('empty, complete, repeated and corrupted imports on separate SQLite databases',async t=>{
  const dir=folder(t);
  const db=connect(join(dir,'source'));
  const target=connect(join(dir,'target'));
  const clean=connect(join(dir,'clean'));
  t.after(()=>{db.close();target.close();clean.close();});
  const data=await change(db,upload());
  const extra=await change(db,upload(null,['new1'],{...fields,title:'第二题',mastered:false}));
  const file=join(dir,'notebook.mlog');
  await backup(db,file);
  const result=await readArchive(target,file);
  assert.equal(result.questions,2);
  assert.equal(result.photos,3);
  assert.equal(result.thumbnails,3);
  assert.deepEqual(list(target),list(db));
  assert.deepEqual(await readArchive(target,file,{verifyOnly:true}),result);
  assert.deepEqual(await readArchive(target,file),result);
  assert.equal(verifyDb(target).showDemo,false);
  const original=readFileSync(file,'utf8');
  const invalid=original.replace('工程问题','意外改动');
  await assert.rejects(readArchive(clean,Readable.from([invalid])),/校验和/);
  await assert.rejects(readArchive(clean,Readable.from([original.split('\n').slice(0,-2).join('\n')])),/截断/);
  assert.deepEqual(verifyDb(clean),{questions:0,photos:0,thumbnails:0,showDemo:true});
  const modified=await change(target,upload(extra,extra.photos,{...fields,note:'目标服务器新增的笔记'}));
  await assert.rejects(readArchive(target,file),/未覆盖/);
  assert.ok(list(target).items.find(q=>q.id===modified.id).note.includes('目标服务器'));
  await assert.rejects(change(db,upload(data,[extra.photos[0]])),/图片/);
  assert.equal(verifyDb(db).photos,3);
  const incomplete=upload();
  incomplete.delete('new1thumb');
  await assert.rejects(change(db,incomplete),/图片/);
  assert.equal(verifyDb(db).questions,2);
  const first=await change(db,upload(data,[data.photos[1]]));
  assert.equal(verifyDb(db).photos,2);
  await assert.rejects(change(db,upload(data)),/刷新/);
  assert.equal(first.revision,2);
  const remove=new FormData();
  remove.set('action','delete');remove.set('id',first.id);remove.set('revision','2');
  await change(db,remove);
  assert.equal(verifyDb(db).photos,1);
  assert.equal(verifyDb(db).questions,1);
});

test('a new empty notebook and hidden demo preference survive a round trip',async t=>{
  const dir=folder(t);
  for (const hidden of [false,true]){
    const from=connect(join(dir,'from'+hidden));
    const to=connect(join(dir,'to'+hidden));
    if(hidden){const body=new FormData();body.set('action','hide');await change(from,body);}
    await readArchive(to,Readable.from(exportLines(from)));
    assert.equal(list(to).showDemo,!hidden);
    from.close();to.close();
  }
});

test('original Sites browser export can be restored without the old account or server', async t=>{
  const dir=folder(t);
  const db=connect(join(dir,'source'));
  const restored=connect(join(dir,'restored'));
  t.after(()=>{db.close();restored.close();});
  const question=await change(db,upload());
  const {outputFiles}=await build({entryPoints:['app/export.ts'],bundle:true,format:'esm',write:false});
  const {exportNotebook}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
  const origDoc=globalThis.document;
  t.after(()=>{globalThis.document=origDoc;});
  let downloaded=false,file;
  globalThis.document={createElement:()=>({click(){downloaded=true;}})};
  t.mock.method(URL,'createObjectURL',blob=>{file=blob;return 'blob:test';});
  t.mock.method(globalThis,'setTimeout',()=>0);
  t.mock.method(globalThis,'fetch',async url=>{
    if(url==='/api/notebook')return Response.json(list(db));
    const params=new URL(url,'https://example.test').searchParams;
    assert.equal(params.get('id'),question.id);
    const bytes=db.prepare('SELECT original,thumb FROM photos WHERE key=?').get(params.get('key'));
    return new Response(params.has('thumb')?bytes.thumb:bytes.original,{headers:{'Content-Type':'image/jpeg'}});
  });
  const oldReader=globalThis.FileReader;
  t.after(()=>{globalThis.FileReader=oldReader;});
  globalThis.FileReader=class {
    async readAsDataURL(blob){
      this.result='data:image/jpeg;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
  await exportNotebook(()=>{});
  assert.ok(downloaded);
  const path=join(dir,'old-site.mlog');
  writeFileSync(path,Buffer.from(await file.arrayBuffer()));
  await readArchive(restored,path);
  await readArchive(db,path,{verifyOnly:true});
  assert.deepEqual(list(restored),list(db));
});

test('HTTP login, upload, restart, original/thumbnail, export and verification',async t=>{
  const dir=folder(t);
  const password=randomBytes(24).toString('hex');
  assert.throws(()=>serverFor({dir,password:''}),/PASSWORD/);
  const headers={Authorization:'Basic '+Buffer.from('admin:'+password).toString('base64')};
  let server,base;
  async function start(){
    server=serverFor({dir,password});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    base='http://127.0.0.1:'+server.address().port;
  }
  const stop=()=>new Promise(resolve=>server.close(resolve));
  await start();
  t.after(stop);
  for(const path of ['/','/api/photo','/api/notebook','/api/backup']){
    assert.equal((await fetch(base+path)).status,401);
  }
  assert.equal((await fetch(base+'/',{headers})).status,200);
  assert.equal((await fetch(base+'/notebook.js',{headers})).status,200);
  assert.equal((await fetch(base+'/api/notebook',{method:'POST',headers,body:upload()})).status,403);
  const save=await fetch(base+'/api/notebook',{method:'POST',headers:{...headers,'X-Notebook':'1'},body:upload()});
  assert.equal(save.status,200);
  const item=await save.json();
  await stop();await start();
  const res=await fetch(base+'/api/notebook',{headers});
  assert.deepEqual((await res.json()).items,[item]);
  const photo=base+'/api/photo?id='+item.id+'&key='+item.photos[1];
  assert.deepEqual(Buffer.from(await (await fetch(photo,{headers})).arrayBuffer()),imageB);
  assert.deepEqual(Buffer.from(await (await fetch(photo+'&thumb=1',{headers})).arrayBuffer()),Buffer.concat([imageB,Buffer.from([1])]));
  const file=await fetch(base+'/api/backup',{headers});
  assert.equal(file.status,200);
  const target=connect(join(dir,'moved'));
  await readArchive(target,Readable.fromWeb(file.body));
  assert.deepEqual(list(target).items,[item]);
  target.close();
});
