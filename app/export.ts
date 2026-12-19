import { photoURL, type Question } from "./types";

async function sha256(text:string){
  const value=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,"0")).join("");
}
async function imageData(q:Question,key:string,thumbnail:boolean){
  const res=await fetch(photoURL(q,key,thumbnail),{cache:"no-store",mode:"same-origin",redirect:"error"});
  if(!res.ok || !res.headers.get("Content-Type")?.startsWith("image/jpeg"))
    throw new Error("图片读取失败，未生成备份。请检查登录状态和网络。");
  const blob=await res.blob();
  const sig=new Uint8Array(await blob.slice(0,3).arrayBuffer());
  if(sig[0]!==255 || sig[1]!==216 || sig[2]!==255)throw new Error("图片损坏，已停止备份。");
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(",")[1]);
    reader.onerror=()=>reject(new Error("无法读取原题图片。"));
    reader.readAsDataURL(blob);
  });
}
async function read(){
  const res=await fetch("/api/notebook",{cache:"no-store",mode:"same-origin",redirect:"error"});
  if(!res.ok || !res.headers.get("content-type")?.includes("application/json"))
    throw new Error("请登录原错题本后再导出。");
  const data=await res.json() as {items:Question[];showDemo:boolean};
  if(!Array.isArray(data.items)||typeof data.showDemo!=="boolean")throw new Error("无法识别错题本数据。");
  return data;
}

// Export only the current user's notebook through the same read APIs as the UI.
// The local file never contains login data or links to the source server.
export async function exportNotebook(progress:(text:string)=>void){
  const first=await read();
  const photos=first.items.reduce((n,q)=>n+q.photos.length,0);
  const blobs:Blob[]=[];
  const hashes:string[]=[];
  async function append(data:unknown){
    const line=JSON.stringify(data);
    hashes.push(await sha256(line));
    blobs.push(new Blob([line,"\n"]));
  }
  await append({format:"mistake-log/1",questions:first.items.length,photos,thumbnails:photos,showDemo:first.showDemo});
  let i=0;
  for (const question of first.items){
    await append({question});
    for(const key of question.photos){
      progress("正在整理图片 "+(++i)+" / "+photos);
      const original=await imageData(question,key,false);
      const thumb=await imageData(question,key,true);
      await append({key,original,thumb});
    }
  }
  if(JSON.stringify(first)!==JSON.stringify(await read()))throw new Error("导出期间错题有变动，未保存。请重试。");
  const end=JSON.stringify({sha256:await sha256(hashes.join(""))})+"\n";
  const file=new Blob([...blobs,end],{type:"application/octet-stream"});
  const url=URL.createObjectURL(file);
  const link=document.createElement("a");
  link.href=url;link.download="notebook.mlog";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  return first.items.length+" 题，"+photos+" 张原图，已生成备份";
}
