import { env } from "cloudflare:workers";
import type { Question } from "./types";
export function database() {
  if (!env.DB) throw new Error("DB unavailable");
  return env.DB;
}
export function bucket() {
  if (!env.BUCKET) throw new Error("Bucket unavailable");
  return env.BUCKET;
}
type Row = {id:string; revision:number; created:number; data:string};
function unpack({id,revision,created,data}:Row):Question {
  return {...JSON.parse(data),id,created,revision};
}
export async function getQuestion(owner:string, id:string) {
  const row = await database().prepare("SELECT id,revision,created,data FROM questions WHERE owner=? AND id=?").bind(owner,id).first<Row>();
  return row ? unpack(row) : null;
}
export async function loadNotebook(owner:string) {
  const db = database();
  const [rows,pref] = await Promise.all([
    db.prepare("SELECT id,revision,created,data FROM questions WHERE owner=? ORDER BY created DESC").bind(owner).all<Row>(),
    db.prepare("SELECT hide_samples FROM preferences WHERE owner=?").bind(owner).first()
  ]);
  return {items: rows.results.map(unpack), showDemo: !pref && !rows.results.length};
}
