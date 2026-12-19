import {useState,useRef,useEffect,type PointerEvent} from "react";
import {Camera,ImagePlus,RotateCw,Trash2,Crop as CropIcon,Check,ChevronLeft,ChevronRight,Plus,LoaderCircle} from "lucide-react";
import {empty,subjects,photoURL,type Fields,type Question} from "./types";
import {Dialog,Confirm} from "./dialog";
import {type Attachment,type Crop,formatPhoto,frame,maxPhotos,makeJpeg} from "./media";

function CameraCapture({close,save,choose}:{close:()=>void;save:(file:Blob)=>void;choose:()=>void}) {
  const ref=useRef<HTMLVideoElement>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    let stream:MediaStream|undefined,live=true;
    async function start(){
      try{
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:3840},height:{ideal:2160}},audio:false});
        if (!live){stream.getTracks().forEach(t=>t.stop());return;}
        if (ref.current) ref.current.srcObject=stream;
      } catch{setError(true);}
    }
    start();
    return ()=>{live=false;stream?.getTracks().forEach(t=>t.stop());};
  },[]);
  async function take(){
    const video=ref.current!;
    const c=document.createElement("canvas");
    c.width=video.videoWidth;c.height=video.videoHeight;
    c.getContext("2d")!.drawImage(video,0,0);
    try{save(await makeJpeg(c,.97));}catch{setError(true);}
  }
  return <Dialog title="拍摄原题" close={close} kind="camera">
    <div className="modalBody">{error?<p>暂时无法使用摄像头。请检查相机权限，或从设备选择图片。</p>:
      <video ref={ref} muted playsInline autoPlay onCanPlay={()=>setReady(true)}/>}</div>
    <div className="modalFoot"><button className="btn" onClick={choose}><ImagePlus/>选择图片</button>
      {!error&&<button disabled={!ready} className="btn primary" onClick={take}><Camera/>拍照</button>}</div>
  </Dialog>;
}

function Cropper({src,close,apply}:{src:string;close:()=>void;apply:(crop:Crop)=>void}) {
  const [crop,setCrop]=useState<Crop>({...frame,x:.05,y:.05,w:.9,h:.9});
  const drag = useRef<{x:number;y:number;from:Crop;handle:string}|null>(null);
  function pos(e:PointerEvent<HTMLDivElement>) {
    const rect=e.currentTarget.getBoundingClientRect();
    return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
  }
  function move(e:PointerEvent<HTMLDivElement>){
    if (!drag.current) return;
    const {x,y}=pos(e),{from,handle}=drag.current;
    const dx=x-drag.current.x,dy=y-drag.current.y;
    const limit=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
    if(handle==="move") {
      setCrop({...from,x:limit(from.x+dx,0,1-from.w),y:limit(from.y+dy,0,1-from.h)});
    } else {
      const l=handle.includes("l")?limit(from.x+dx,0,from.x+from.w-.08):from.x;
      const r=handle.includes("r")?limit(from.x+from.w+dx,from.x+.08,1):from.x+from.w;
      const t=handle.includes("t")?limit(from.y+dy,0,from.y+from.h-.08):from.y;
      const b=handle.includes("b")?limit(from.y+from.h+dy,from.y+.08,1):from.y+from.h;
      setCrop({x:l,y:t,w:r-l,h:b-t});
    }
  }
  return <Dialog title="裁剪原题" close={close} kind="cropper">
    <div className="modalBody"><p className="tip">拖动四角调整范围，拖动选区移动位置</p>
      <div className="cropArea" onPointerDown={e=>{
        const handle=(e.target as HTMLElement).dataset.handle;
        if(!handle)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={...pos(e),handle,from:crop};
      }} onPointerMove={move} onLostPointerCapture={()=>drag.current=null}>
        <img src={src} alt="待裁剪的原题" draggable={false}/>
        <div data-handle="move" className="cropBox" style={{top:crop.y*100+"%",left:crop.x*100+"%",width:crop.w*100+"%",height:crop.h*100+"%"}}>
          {["tl","tr","bl","br"].map(h=><i key={h} data-handle={h} className={h}/>)}
        </div>
      </div>
    </div>
    <footer className="modalFoot"><button className="btn" onClick={()=>setCrop(frame)}>重置</button>
      <button className="btn primary" onClick={()=>apply(crop)}>完成裁剪</button></footer>
  </Dialog>;
}

export type Draft = {q?:Question; files:File[]; selected?:Fields["subject"]};
type Props={draft:Draft;close:()=>void;save:(fields:Fields,photos:Attachment[])=>Promise<void>};
export function Editor({draft,close,save}:Props){
  const {q}=draft;
  const [fields,setFields]=useState<Fields>(q||{...empty,subject:draft.selected||empty.subject});
  const [photos,setPhotos]=useState<Attachment[]>(()=>q?.photos.map(key=>({key,src:photoURL(q,key)}))||[]);
  const [idx,setIdx]=useState(0);
  const [busy,setBusy]=useState("");
  const [dirty,setDirty]=useState(false);
  const [error,setError]=useState("");
  const [mode,setMode]=useState<""|"camera"|"crop"|"exit">("");
  const [over,setOver]=useState(false);
  const library=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null);
  const urls=useRef(new Set<string>());
  const started=useRef(false);
  const current=photos[idx];
  function edit(changes:Partial<Fields>){setDirty(true);setFields({...fields,...changes});}
  function exit(){if(!busy){if(dirty)setMode("exit");else close();}}
  function takePhoto(){
    if (window.matchMedia("(pointer:coarse)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent)) camera.current?.click();
    else setMode("camera");
  }
  async function add(blobs:Blob[]){
    if (busy||!blobs.length) return;
    if (photos.length+blobs.length>maxPhotos){setError("每道题最多 6 张图，还能添加 "+(maxPhotos-photos.length)+" 张。");return;}
    setBusy("正在处理图片…");setError("");
    const added:Attachment[]=[];
    try {
      for(const blob of blobs){
        const item=await formatPhoto(blob);
        added.push(item);urls.current.add(item.src);
      }
    }catch(e){setError((e as Error).message);}
    if (added.length) {
      setPhotos([...photos,...added]);setDirty(true);setIdx(photos.length);
    }
    setBusy("");
  }
  useEffect(()=>{
    if (!started.current){started.current=true;void add(draft.files);}
    const list=urls.current;
    return ()=>list.forEach(url=>URL.revokeObjectURL(url));
  },[]);
  useEffect(()=>{
    function paste(e:ClipboardEvent) {
      if (!mode && e.clipboardData?.files.length) {e.preventDefault();void add(Array.from(e.clipboardData.files));}
    }
    window.addEventListener("paste",paste);
    return ()=>window.removeEventListener("paste",paste);
  });
  async function change(rotate:boolean,crop?:Crop) {
    setBusy("正在处理图片…"); setError(""); setMode("");
    try{
      const item=await formatPhoto(current.src,rotate,crop);
      urls.current.add(item.src);
      setPhotos(photos.map((p,n)=>n===idx?item:p));setDirty(true);
    }catch(e){setError((e as Error).message);}
    setBusy("");
  }
  function remove(){
    setPhotos(photos.filter((_,n)=>n!==idx));
    setIdx(Math.max(0,idx-1));setDirty(true);setError("");
  }
  function shift(offset:number){
    const next=photos.slice();
    next.splice(idx,1);next.splice(idx+offset,0,current);
    setPhotos(next);setIdx(idx+offset);setDirty(true);
  }
  async function submit(){
    if (!photos.length) {setError("请先拍照或选择一张原题图片。");return;}
    setBusy("正在保存…");setError("");
    try{await save(fields,photos);}catch(e){setError((e as Error).message);setBusy("");}
  }
  return <Dialog title={q?"编辑错题":"录入错题"} close={exit} kind="editor">
    <div className="modalBody">
      <input hidden type="file" accept="image/*" multiple ref={library} onChange={e=>{void add(Array.from(e.target.files||[]));e.target.value="";}}/>
      <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={e=>{void add(Array.from(e.target.files||[]));e.target.value="";}}/>
      <div className={"drop"+(over?" over":"")+(current?" loaded":"")} onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)}
        onDrop={e=>{e.preventDefault();setOver(false);void add(Array.from(e.dataTransfer.files));}}>
        {current?<><img className="editorPhoto" src={current.src} alt={"原题图 "+(idx+1)}/>
          <div className="photoActions">
            <button disabled={!!busy||idx===0} className="icon" aria-label="将图片前移" title="前移" onClick={()=>shift(-1)}><ChevronLeft/></button>
            <span>{idx+1} / {photos.length}</span>
            <button disabled={!!busy||idx===photos.length-1} className="icon" aria-label="将图片后移" title="后移" onClick={()=>shift(1)}><ChevronRight/></button>
            <div className="spacer"/>
            <button disabled={!!busy} onClick={()=>setMode("crop")}><CropIcon/>裁剪</button>
            <button disabled={!!busy} onClick={()=>change(true)}><RotateCw/>旋转</button>
            <button disabled={!!busy} className="icon" aria-label="移除图片" onClick={remove}><Trash2/></button>
          </div></>:<>
          <div className="addMethods">
            <button className="btn primary" disabled={!!busy} onClick={takePhoto}><Camera/>拍照录入</button>
            <button className="btn" disabled={!!busy} onClick={()=>library.current?.click()}><ImagePlus/>上传图片</button>
          </div>
          <p className="tip"><span className="desktop">也可拖入或粘贴图片，</span>每道题最多 6 张图</p>
        </>}
      </div>
      {current&&<div className="thumbs">
        {photos.map((p,i)=><button key={p.src} disabled={!!busy} className={idx===i?"sel":""} onClick={()=>setIdx(i)}><img src={p.src} alt={"第 "+(i+1)+" 张"}/></button>)}
        {photos.length<maxPhotos&&<>
          <button disabled={!!busy} onClick={takePhoto} title="继续拍照" aria-label="继续拍照"><Camera/></button>
          <button disabled={!!busy} onClick={()=>library.current?.click()} title="继续上传" aria-label="继续上传"><Plus/></button>
        </>}
      </div>}
      <div className="labelRow">行测模块 <span>选填</span></div>
      <div className="choices">{subjects.map(s=><button key={s} className={fields.subject===s?"sel":""} onClick={()=>edit({subject:s})}>{s}</button>)}</div>
      <label className="labelRow" htmlFor="headline">题目标题 <span>选填</span></label>
      <input id="headline" type="text" className="control" placeholder="如 图形推理、2026 国考第 62 题" value={fields.title} maxLength={80} onChange={e=>edit({title:e.target.value})}/>
      <div className="answerFields">
        {(["choice","answer"] as const).map(key=><div key={key}><div className="labelRow">{key==="choice"?"我的答案":"正确答案"}</div>
          <div className={"choices letters "+key}>{["A","B","C","D"].map(a=><button key={a} className={fields[key]===a?"sel":""} onClick={()=>edit({[key]:fields[key]===a?"":a})}>{a}</button>)}</div></div>)}
      </div>
      <label className="labelRow" htmlFor="reflection">错因与解析 <span>选填</span></label>
      <textarea id="reflection" rows={3} className="control" value={fields.note} maxLength={5000} placeholder="记下做错的原因、解题思路或知识点…" onChange={e=>edit({note:e.target.value})}/>
    </div>
    {error&&<div className="formError" role="alert">{error}</div>}
    <footer className="modalFoot">
      <button className="btn" disabled={!!busy} onClick={exit}>取消</button>
      <button className="btn primary" disabled={!!busy} onClick={submit}>{busy?<LoaderCircle className="spin"/>:<Check/>}{busy||(q?"保存修改":"保存错题")}</button>
    </footer>
    {mode==="exit"&&<Confirm title="放弃本次修改？" message="当前编辑的内容尚未保存。" label="放弃修改" danger close={()=>setMode("")} ok={close}/>}
    {mode==="crop"&&<Cropper src={current.src} close={()=>setMode("")} apply={crop=>change(false,crop)}/>}
    {mode==="camera"&&<CameraCapture close={()=>setMode("")} save={file=>{setMode("");void add([file]);}} choose={()=>{setMode("");library.current?.click();}}/>}
  </Dialog>;
}
