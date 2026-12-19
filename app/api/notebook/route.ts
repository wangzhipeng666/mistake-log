import { formSchema } from "../../validation";
import { getChatGPTUser } from "../../chatgpt-auth";
import { bucket, database, getQuestion, loadNotebook } from "../../storage";
export const dynamic = "force-dynamic";
const error = (message:string,status=400)=> Response.json({error:message},{status});
const conflict = ()=> error("这道题已在其他页面更改，请刷新后再试。",409);
function hideSamples(owner:string) {
  return database().prepare("INSERT OR IGNORE INTO preferences (owner,hide_samples) VALUES (?,1)").bind(owner);
}
async function removePhotos(keys:string[]) {
  if (keys.length) await bucket().delete(keys.flatMap(k=>[k,k+".thumb"]));
}
async function jpeg(file:FormDataEntryValue|null, max:number) {
  if (!file || typeof file==="string" || file.size>max || file.size<4) return null;
  const sig = new Uint8Array(await file.slice(0,3).arrayBuffer());
  return sig[0]===255 && sig[1]===216 && sig[2]===255 ? file : null;
}
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return error("请重新登录。",401);
  return Response.json(await loadNotebook(user.userId),{headers:{"Cache-Control":"private, no-store"}});
}
export async function POST(req:Request) {
  const user = await getChatGPTUser();
  if (!user) return error("登录已过期，请重新登录。",401);
  if (req.headers.get("X-Notebook")!=="1") return error("请求无效。",403);
  if (Number(req.headers.get("Content-Length"))>32*1024*1024) return error("图片太大，请减少图片数量后再试。",413);
  const owner = user.userId;
  const db = database();
  const form = await req.formData();
  const action = form.get("action");
  if (action==="hide") {
    await hideSamples(owner).run();
    return Response.json({ok:true});
  }
  if (action==="delete") {
    const old = await getQuestion(owner,String(form.get("id")));
    if (!old || old.revision!==Number(form.get("revision"))) return conflict();
    const deleted = await db.prepare("DELETE FROM questions WHERE id=? AND owner=? AND revision=?").bind(old.id,owner,old.revision).run();
    if (!deleted.meta.changes) return conflict();
    await removePhotos(old.photos).catch(()=>console.warn("Photo cleanup failed"));
    return Response.json({ok:true});
  }
  if (action!=="save") return error("操作无效。");
  let raw;
  try {raw = JSON.parse(String(form.get("data")));} catch {return error("请检查题目信息。");}
  const parsed = formSchema.safeParse(raw);
  if (!parsed.success) return error("请检查题目信息及图片数量。");
  const data = parsed.data;
  const old = data.id ? await getQuestion(owner,data.id) : null;
  if (data.id && (!old || old.revision!==data.revision)) return conflict();
  const id = old?.id || crypto.randomUUID();
  const created = old?.created || Date.now();
  const revision = (old?.revision || 0)+1;
  const photos:string[] = [];
  const pending:{key:string;image:File;thumb:File}[] = [];
  if (new Set(data.photos).size!==data.photos.length) return error("图片重复。");
  for(const ref of data.photos) {
    if (old?.photos.includes(ref)) {photos.push(ref); continue;}
    if (!/^new[0-5]$/.test(ref)) return error("图片信息无效。");
    const image = await jpeg(form.get(ref), 5*1024*1024);
    const thumb = await jpeg(form.get(ref+"thumb"), 400*1024);
    if (!image || !thumb) return error("图片无法读取，请换一张图片。");
    const key = crypto.randomUUID();
    pending.push({key,image,thumb});
    photos.push(key);
  }
  const content = {...data.fields,photos};
  const json = JSON.stringify(content);
  try {
    for (const {key,image,thumb} of pending) {
      await bucket().put(key,await image.arrayBuffer());
      await bucket().put(key+".thumb",await thumb.arrayBuffer());
    }
    if (old) {
      const result = await db.prepare("UPDATE questions SET revision=?,data=? WHERE id=? AND owner=? AND revision=?")
        .bind(revision,json,id,owner,old.revision).run();
      if (!result.meta.changes) {
        await removePhotos(pending.map(p=>p.key));
        return conflict();
      }
    } else {
      await db.batch([db.prepare("INSERT INTO questions(id,owner,created,revision,data) VALUES(?,?,?,?,?)")
        .bind(id,owner,created,revision,json),hideSamples(owner)]);
    }
  } catch {
    await removePhotos(pending.map(p=>p.key)).catch(()=>{});
    return error("暂时无法保存，图片已保留在编辑窗口，请重试。",503);
  }
  await removePhotos(old?.photos.filter(p=>!photos.includes(p))||[]).catch(()=>console.warn("Photo cleanup failed"));
  return Response.json({...content,id,created,revision});
}
