import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { formSchema, storedQuestion } from '../app/validation.ts';

export class RequestError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const badPhoto = () => new RequestError('图片不完整，请检查原图和缩略图。');
const conflict = () => new RequestError('记录已更改，请刷新页面后重试。', 409);

export function connect(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'notebook.sqlite'));
  db.exec('PRAGMA busy_timeout=10000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, created INTEGER NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS photos (
      key TEXT PRIMARY KEY, question TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      original BLOB NOT NULL, thumb BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS question_images ON photos(question);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  `);
  return db;
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function setting(db, key) {
  return db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value;
}

export function setSetting(db, key, value) {
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(key, value);
}

export function list(db) {
  const items = db.prepare('SELECT data FROM questions ORDER BY created DESC,id').all()
    .map(row => JSON.parse(row.data));
  return {items, showDemo: !items.length && !setting(db,'hideDemo')};
}

export function saveRow(db, question, update = false) {
  const {id, revision, created} = question;
  const json = JSON.stringify(question);
  if (update) {
    if (!db.prepare('UPDATE questions SET revision=?,data=? WHERE id=? AND revision=?')
      .run(revision,json,id,revision-1).changes) throw conflict();
  } else {
    db.prepare('INSERT INTO questions VALUES(?,?,?,?)').run(id,created,revision,json);
  }
}

export const imageLimit = 5 * 1024 * 1024;
export const thumbLimit = 400 * 1024;
export function checkJpeg(bytes, limit) {
  if (!bytes || bytes.length < 4 || bytes.length > limit ||
      bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw badPhoto();
}

export function savePhoto(db, id, key, original, thumb) {
  checkJpeg(original, imageLimit);
  checkJpeg(thumb, thumbLimit);
  db.prepare('INSERT INTO photos VALUES(?,?,?,?)').run(key, id, original, thumb);
}

async function readPhoto(file, limit) {
  if (!(file instanceof Blob) || file.size > limit) throw badPhoto();
  const data = Buffer.from(await file.arrayBuffer());
  checkJpeg(data,limit);
  return data;
}

export async function change(db, form) {
  switch (form.get('action')) {
    case 'hide':
      setSetting(db, 'hideDemo', '1');
      return {ok:true};
    case 'delete': {
      const removed = db.prepare('DELETE FROM questions WHERE id=? AND revision=?')
        .run(String(form.get('id')), Number(form.get('revision')));
      if (!removed.changes) throw conflict();
      return {ok:true};
    }
    case 'save': break;
    default: throw new RequestError('不支持的操作。');
  }
  let raw;
  try { raw = JSON.parse(String(form.get('data'))); } catch { throw new RequestError('需要题目信息。'); }
  const parsed = formSchema.safeParse(raw);
  if (!parsed.success) throw new RequestError('请检查题目信息及图片数量。');
  const {id, revision, fields, photos} = parsed.data;
  if (new Set(photos).size !== photos.length) throw new RequestError('图片重复。');
  const incoming = new Map();
  for (const ref of photos) {
    if (!/^new[0-5]$/.test(ref)) continue;
    const original = await readPhoto(form.get(ref), imageLimit);
    const thumb = await readPhoto(form.get(ref+'thumb'), thumbLimit);
    incoming.set(ref, {key:randomUUID(),original,thumb});
  }

  // No await between the version check and commit. A partial photo set is never visible.
  return transaction(db, () => {
    const row = id && db.prepare('SELECT data FROM questions WHERE id=?').get(id);
    const old = row && JSON.parse(row.data);
    if (id && (!old || old.revision !== revision)) throw conflict();
    const kept = photos.map(ref => {
      if (incoming.has(ref)) return incoming.get(ref).key;
      if (!old?.photos.includes(ref)) throw badPhoto();
      return ref;
    });
    const q = storedQuestion.parse({...fields, photos:kept, id:id ?? randomUUID(),
      created:old?.created ?? Date.now(), revision:(old?.revision ?? 0)+1});
    saveRow(db, q, !!old);
    for (const {key,original,thumb} of incoming.values()) savePhoto(db,q.id,key,original,thumb);
    for (const key of old?.photos ?? []) {
      if (!kept.includes(key)) db.prepare('DELETE FROM photos WHERE key=? AND question=?').run(key,q.id);
    }
    setSetting(db,'hideDemo','1');
    return q;
  });
}
