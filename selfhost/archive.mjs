// The archive is newline-delimited JSON with one row per question or photo.
// A digest covers the ordered rows, including the complete JPEG bytes.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { isDeepStrictEqual } from 'node:util';
import { storedQuestion } from '../app/validation.ts';
import { checkJpeg, imageLimit, thumbLimit, list, savePhoto, saveRow, setting, setSetting } from './store.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');
function requireValid(condition, message = '数据包格式错误或不完整') {
  if (!condition) throw new Error(message);
}

function checkDb(db) {
  requireValid(db.prepare('PRAGMA quick_check').get().quick_check === 'ok', '数据库完整性校验失败');
  requireValid(!db.prepare('PRAGMA foreign_key_check').get(), '数据库中有无主图片');
}

export function totals(db) {
  const {items,showDemo} = list(db);
  const count = db.prepare('SELECT count(*) AS n FROM photos').get().n;
  requireValid(items.reduce((n,q)=>n+q.photos.length,0)===count, '原图数量与题目引用不一致');
  return {questions:items.length,photos:count,thumbnails:count,showDemo};
}

export function verifyDb(db) {
  checkDb(db);
  const getPhoto = db.prepare('SELECT original,thumb FROM photos WHERE question=? AND key=?');
  for (const item of list(db).items) {
    const q = storedQuestion.parse(item);
    requireValid(new Set(q.photos).size===q.photos.length);
    for (const key of q.photos) {
      const data=getPhoto.get(q.id,key);
      checkJpeg(data?.original,imageLimit);
      checkJpeg(data?.thumb,thumbLimit);
    }
  }
  return totals(db);
}

// Use a dedicated connection for a consistent read snapshot during a streamed export.
export async function* exportLines(db) {
  db.exec('BEGIN');
  try {
    checkDb(db);
    const summary = totals(db);
    const hash = createHash('sha256');
    function encode(row) {
      const line=JSON.stringify(row);
      hash.update(digest(line));
      return line+'\n';
    }
    yield encode({format:'mistake-log/1',...summary});
    const photo=db.prepare('SELECT original,thumb FROM photos WHERE key=? AND question=?');
    for (const item of list(db).items) {
      const question=storedQuestion.parse(item);
      yield encode({question});
      for (const key of question.photos) {
        const pair=photo.get(key,question.id);
        checkJpeg(pair?.original,imageLimit);
        checkJpeg(pair?.thumb,thumbLimit);
        yield encode({key,original:Buffer.from(pair.original).toString('base64'),thumb:Buffer.from(pair.thumb).toString('base64')});
      }
    }
    yield JSON.stringify({sha256:hash.digest('hex')})+'\n';
  } finally { db.exec('ROLLBACK'); }
}

export async function backup(db, path) {
  await pipeline(exportLines(db), createWriteStream(path,{flags:'wx',mode:0o600}));
}

function unpack(str, limit) {
  requireValid(typeof str==='string' && str.length<=4*Math.ceil(limit/3));
  const bytes=Buffer.from(str,'base64');
  requireValid(bytes.toString('base64')===str,'图片编码无效');
  checkJpeg(bytes,limit);
  return bytes;
}

// A private writer connection is required. Both restore and verify compare every row,
// not just counts. A failed import rolls back all inserted records and image pairs.
export async function readArchive(db, source, {verifyOnly=false}={}) {
  db.exec(verifyOnly?'BEGIN':'BEGIN IMMEDIATE');
  const rows=createInterface({input:typeof source==='string'?createReadStream(source):source,crlfDelay:Infinity});
  try {
    const existing=list(db);
    const fresh=!existing.items.length && !setting(db,'imported') && !setting(db,'hideDemo');
    const compare=verifyOnly || !fresh;
    const seen=new Set();
    const hash=createHash('sha256');
    const lookup=db.prepare('SELECT original,thumb FROM photos WHERE question=? AND key=?');
    let header,footer,q,index=0,photos=0;
    for await (const line of rows) {
      requireValid(!footer && line.length<=8*1024*1024);
      const row=JSON.parse(line);
      if (row.sha256) {
        requireValid(header && row.sha256===hash.digest('hex'),'备份校验和不一致');
        footer=row;
        continue;
      }
      hash.update(digest(line));
      if (!header) {
        requireValid(row.format==='mistake-log/1' && typeof row.showDemo==='boolean' &&
          Number.isSafeInteger(row.questions) && row.questions>=0 && Number.isSafeInteger(row.photos) &&
          row.photos>=0 && row.thumbnails===row.photos && (!row.questions || !row.showDemo));
        header=row;
        continue;
      }
      if (row.question) {
        requireValid(!q || index===q.photos.length,'上一道题有缺图');
        q=storedQuestion.parse(row.question);
        requireValid(!seen.has(q.id) && new Set(q.photos).size===q.photos.length,'重复题目或图片');
        seen.add(q.id);
        index=0;
        if (compare) {
          const match=db.prepare('SELECT data FROM questions WHERE id=?').get(q.id);
          requireValid(match && isDeepStrictEqual(JSON.parse(match.data),q),'目标库与备份内容不同，已停止，未覆盖已有记录');
        } else saveRow(db,q);
      } else {
        requireValid(q && index<q.photos.length && q.photos[index++]===row.key,'图片顺序或关联错误');
        const original=unpack(row.original,imageLimit);
        const thumb=unpack(row.thumb,thumbLimit);
        if (compare) {
          const found=lookup.get(q.id,row.key);
          requireValid(found && original.equals(found.original) && thumb.equals(found.thumb),'图片校验不一致');
        } else savePhoto(db,q.id,row.key,original,thumb);
        photos++;
      }
    }
    requireValid(header && footer && (!q || index===q.photos.length) &&
      seen.size===header.questions && photos===header.photos,'数据包截断或题图数量不匹配');
    if (!compare) {
      if (!header.showDemo) setSetting(db,'hideDemo','1');
      setSetting(db,'imported',footer.sha256);
    }
    const summary=totals(db);
    requireValid(isDeepStrictEqual(header,{format:'mistake-log/1',...summary}),'目标库有其他记录或设置不同，未覆盖已有数据');
    checkDb(db);
    db.exec('COMMIT');
    return {...summary,sha256:footer.sha256};
  } catch(error) {
    db.exec('ROLLBACK');
    throw error;
  } finally { rows.close(); }
}
