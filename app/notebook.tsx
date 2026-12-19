"use client";
import {useEffect,useRef,useState} from "react";
import {exportNotebook} from "./export";
import {Download,BookOpen, LibraryBig, Star, ChartNoAxesColumn, Search, X, Plus, SlidersHorizontal, ChevronDown, LayoutGrid,List, CalendarDays, Images, Check, CloudCheck, RotateCcw, Camera, CircleCheck, FolderSearch, NotebookPen, Trash2, CheckCheck} from "lucide-react";
import {type Question,type Fields,type Subject,day,photoURL,subjects,questionTitle} from "./types";
import {sampleQuestions,sampleText,Paper} from "./examples";
import {Reader,StarBtn,Status,Tag} from "./reader";
import {Editor,type Draft} from "./editor";
import {Dialog,Confirm} from "./dialog";
import type {Attachment} from "./media";

const nav=["错题库","我的收藏","学习统计"];
const navIcons=[LibraryBig,Star,ChartNoAxesColumn];
const statusLabels=["全部状态","待复习","已掌握"];
const sorts=["最新录入","最早录入","复习次数最少"];
type Filter = "全部"|Subject;
type Review = {ids:string[];current:number;learned:number};
type Props = {initial:Question[];demo:boolean;user:string;selfHosted?:boolean};
async function post<T=unknown>(action:string,data:Record<string,string>={},files:Attachment[]=[]){
  const form=new FormData();
  form.set("action",action);
  for (const [key,value] of Object.entries(data)) form.set(key,value);
  files.forEach((file,i)=>{
    if (file.file && file.thumb){
      form.set("new"+i,file.file,"photo.jpg");
      form.set("new"+i+"thumb",file.thumb,"preview.jpg");
    }
  });
  const res=await fetch("/api/notebook",{method:"POST",body:form,headers:{"X-Notebook":"1"}});
  if(!res.headers.get("content-type")?.includes("application/json")) throw new Error("暂时无法连接错题本，请检查网络后再试。");
  const json=await res.json() as T & {error?:string};
  if (!res.ok) throw new Error(json.error||"保存失败，请再试一次。");
  return json;
}
function saveEntry(q:Question|undefined,fields:Fields,photos:Attachment[]):Promise<Question>{
  return post<Question>("save",{data:JSON.stringify({id:q?.id,revision:q?.revision,fields,photos:photos.map((p,i)=>p.key||"new"+i)})},photos);
}
function Statistics({items,open}:{items:Question[];open:(s:Filter)=>void}){
  const reviewed=items.reduce((sum,i)=>sum+i.reviews,0);
  const learned=items.filter(q=>q.mastered).length;
  return <section className="stats">
    <div className="statsSummary">
      {[[items.length,"收录错题"],[reviewed,"累计复习次数"],[items.length-learned,"待复习"],[items.length?Math.round(learned/items.length*100)+"%":"—","掌握率"]].map(([n,label])=>
        <div key={label}><span>{label}</span><strong>{n}</strong></div>)}
    </div>
    <h2>各模块掌握情况</h2>
    <p className="tip">选择模块查看错题，进度条显示已掌握的题目占比。</p>
    {subjects.map(s=>{
      const group=items.filter(i=>i.subject===s);
      const n=group.filter(i=>i.mastered).length;
      if(!group.length&&s==="未分类")return null;
      return <button className="stat" key={s} onClick={()=>open(s)}>
        <b>{s}</b><span className="progress"><i style={{width:(group.length?n/group.length*100:0)+"%"}}/></span>
        <span>已掌握 {n} / {group.length}</span>
      </button>;
    })}
  </section>;
}
export default function Notebook({initial,demo,user,selfHosted=false}:Props){
  const [exporting,setExporting]=useState("");
  async function download(){
    if(selfHosted){window.location.assign("/api/backup");return;}
    if(exporting)return;
    setExporting("正在准备备份…");
    try {setToast(await exportNotebook(setExporting));setPopup("");}
    catch(e){fail(e);}
    finally{setExporting("");}
  }
  const [examples,setExamples]=useState(demo);
  const [items,setItems]=useState<Question[]>(()=>demo?sampleQuestions():initial);
  const [page,setPage]=useState(0);
  const [filter,setFilter]=useState<Filter>("全部");
  const [status,setStatus]=useState(0);
  const [sort,setSort]=useState(0);
  const [keyword,setKeyword]=useState("");
  const [list,setList]=useState(false);
  const [popup,setPopup]=useState("");
  const [draft,setDraft]=useState<Draft|null>(null);
  const [active,setActive]=useState("");
  const [review,setReview]=useState<Review|null>(null);
  const [busy,setBusy]=useState(false);
  const [toast,setToast]=useState("");
  const [error,setError]=useState("");
  const [drag,setDrag]=useState(false);
  const lastRequest=useRef(0);
  const search=useRef<HTMLInputElement>(null);
  const [searchOpen,setSearchOpen]=useState(false);
  const currentId=review?review.ids[review.current]:active;
  const current=items.find(q=>q.id===currentId);
  const completed=review&&review.current>=review.ids.length;
  const locked=!!(draft||active||review||busy||popup==="hide"||error);
  const scope=page===1?items.filter(x=>x.starred):items;
  const mastered=scope.filter(x=>x.mastered).length;
  const query=keyword.trim().toLowerCase();
  const filtered=scope.filter(q=>{
    if(filter!=="全部"&&filter!==q.subject)return false;
    if(status && (status===2)!==q.mastered)return false;
    return !query||[questionTitle(q),q.subject,q.note,day(q.created),q.demo!==undefined?sampleText(q.demo):""].join(" ").toLowerCase().includes(query);
  }).sort((a,b)=>sort===1?a.created-b.created:sort===2?(a.reviews-b.reviews||a.created-b.created):b.created-a.created);
  function reset(){
    setFilter("全部");setStatus(0);setKeyword("");setSort(0);setPopup("");setSearchOpen(false);
  }
  function navigate(i:number){
    reset();setPage(i);window.scrollTo({top:0,behavior:"instant"});
  }
  function add(files:File[]=[]){
    setPopup("");setDrag(false);
    setDraft({files,selected:filter==="全部"?undefined:filter});
  }
  function start(){
    let group=filtered.filter(q=>!q.mastered);
    if(!group.length)group=filtered;
    if(!group.length){setToast("当前范围还没有可复习的错题");return;}
    setReview({ids:group.map(q=>q.id),current:0,learned:0});
  }
  function closeReader(){
    if(busy)return;
    setReview(null);setActive("");
  }
  function fail(err:unknown){setError(err instanceof Error?err.message:"操作失败，请稍后再试。");}
  function updateExamples(next:Question[]){
    setItems(next);
    try{localStorage.setItem("xc-samples",JSON.stringify(next));}catch{}
  }
  async function change(q:Question,patch:Partial<Question>){
    if(busy)return false;
    const latest={...q,...patch};
    setBusy(true);lastRequest.current++;
    try{
      if(examples)updateExamples(items.map(i=>i.id===q.id?latest:i));
      else {
        const updated=await saveEntry(q,latest,q.photos.map(key=>({key,src:""})));
        setItems(prev=>prev.map(x=>x.id===q.id?updated:x));
      }
      if(patch.starred!==undefined)setToast(patch.starred?"已加入我的收藏":"已取消收藏");
      else if(!review)setToast(latest.mastered?"已标为掌握":"已移回待复习");
      return true;
    } catch(err){fail(err);return false;}finally{setBusy(false);}
  }
  async function hide(){
    if(busy)return;
    setBusy(true);lastRequest.current++;
    try{
      await post("hide");
      setExamples(false);setItems([]);navigate(0);setToast("示例题已移除");
    }catch(err){fail(err);}finally{setBusy(false);}
  }
  async function erase(q:Question){
    if(busy)return;
    setBusy(true);lastRequest.current++;
    try{
      const next=items.filter(i=>i.id!==q.id);
      if(examples){
        if(!next.length){await post("hide");setExamples(false);setItems([]);}
        else updateExamples(next);
      } else {
        await post("delete",{id:q.id,revision:String(q.revision)});
        setItems(next);
      }
      setActive("");setToast("已删除错题");
    }catch(err){fail(err);}finally{setBusy(false);}
  }
  async function storeDraft(fields:Fields,photos:Attachment[]){
    lastRequest.current++;
    const q=draft?.q;
    const item=await saveEntry(q,fields,photos);
    if (q) setItems(prev=>prev.map(i=>i.id===q.id?item:i));
    else {
      setItems(prev=>[item,...(examples?[]:prev)]);
      setExamples(false);navigate(0);
    }
    setDraft(null);setToast(q?"已保存修改":"已收录新错题");
  }
  useEffect(()=>{
    try{
      setList(localStorage.getItem("xc-view")==="list");
      if(demo){
        const stored=JSON.parse(localStorage.getItem("xc-samples")||"null");
        if(Array.isArray(stored)&&stored.length&&stored.every(i=>typeof i.demo==="number"&&i.demo>=0&&i.demo<6))setItems(stored);
      }
    }catch{}
  },[demo]);
  useEffect(()=>{
    if(!toast)return;
    const timer=setTimeout(()=>setToast(""),2300);
    return ()=>clearTimeout(timer);
  },[toast]);
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(locked)return;
      if(e.key==="Escape"){setPopup("");setSearchOpen(false);search.current?.blur();return;}
      if (e.key==="/"&&document.activeElement!==search.current){
        e.preventDefault();setSearchOpen(true);requestAnimationFrame(()=>search.current?.focus());
      }
    }
    function outside(e:Event){if(!(e.target as Element)?.closest(".popover")) setPopup(previous=>previous==="hide"?previous:"");}
    function paste(e:ClipboardEvent){
      if(!locked&&e.clipboardData?.files.length){e.preventDefault();add(Array.from(e.clipboardData.files));}
    }
    function dragover(e:DragEvent){if(e.dataTransfer?.types.includes("Files")){e.preventDefault();if(!locked)setDrag(true);}}
    function leave(e:DragEvent){if(!e.relatedTarget)setDrag(false);}
    function drop(e:DragEvent){
      e.preventDefault();setDrag(false);
      if(!locked&&e.dataTransfer?.files.length)add(Array.from(e.dataTransfer.files));
    }
    async function sync(){
      if(locked||document.hidden)return;
      const request=++lastRequest.current;
      try{
        const res=await fetch("/api/notebook",{cache:"no-store"});
        if(res.ok){
          const data=await res.json() as {showDemo:boolean;items:Question[]};
          if(!data.showDemo && request===lastRequest.current){setExamples(false);setItems(data.items);}
        }
      }catch{}
    }
    window.addEventListener("keydown",key);window.addEventListener("pointerdown",outside);window.addEventListener("paste",paste);
    window.addEventListener("dragover",dragover);window.addEventListener("dragleave",leave);window.addEventListener("drop",drop);
    document.addEventListener("visibilitychange",sync);window.addEventListener("focus",sync);
    return ()=>{
      window.removeEventListener("keydown",key);window.removeEventListener("pointerdown",outside);window.removeEventListener("paste",paste);
      window.removeEventListener("dragover",dragover);window.removeEventListener("dragleave",leave);window.removeEventListener("drop",drop);
      document.removeEventListener("visibilitychange",sync);window.removeEventListener("focus",sync);
    };
  });
  function toggle(name:string){setPopup(popup===name?"":name);}
  return <>
    <header className="top"><div className="wrap topBar">
      <button className="brand" onClick={()=>navigate(0)}><img src="/favicon.svg" alt=""/>行测错题本</button>
      <nav>{nav.map((label,i)=>{
        const Icon=navIcons[i];
        return <button key={label} aria-current={page===i?"page":undefined} onClick={()=>navigate(i)}><Icon/>{label}</button>;
      })}</nav>
      <div className="spacer"/>
      <button className="icon searchMobile" aria-label="搜索" onClick={()=>{setSearchOpen(true);requestAnimationFrame(()=>search.current?.focus());}}><Search/></button>
      <div className={"searchBox"+(searchOpen?" opened":"")}>
        <Search/><input type="search" aria-label="搜索错题" placeholder="搜索错题、笔记…" ref={search} value={keyword} onChange={e=>{if(page===2)setPage(0);setKeyword(e.target.value);}}/>
        {keyword||searchOpen?<button aria-label="清除搜索" onClick={()=>{setKeyword("");setSearchOpen(false);}}><X/></button>:<kbd>/</kbd>}
      </div>
      <div className="popover profile">
        <button aria-label="个人信息" className="avatar" onClick={()=>toggle("user")}><img alt="" src="/avatar.svg"/></button>
        {popup==="user"&&<div className="menu account">
          <b>{user}</b>
          <p><CloudCheck/>{selfHosted?"个人服务器 · 单用户":"个人错题仅自己可见"}</p>
          <p>{selfHosted?"在其他设备打开同一服务器即可查看。":"使用同一账号登录即可跨设备查看。"}</p>
          <button disabled={!!exporting} onClick={download}><Download/>{exporting||"导出完整备份"}</button>
          {examples&&<button onClick={()=>setPopup("hide")}><Trash2/>移除示例题</button>}
        </div>}
      </div>
    </div></header>
    <main className="wrap">
      <section className="hero">
        <div className="copy">
          <div className="heading"><h1>{["我的错题本","我的收藏","学习统计"][page]}</h1>
          </div>
          <div className="counts">
            <button onClick={()=>{reset();if(page===2)setPage(0);}}>{page===1?"已收藏":"共收录"}<b>{scope.length}</b>题</button>
            <i/><button onClick={()=>{reset();setStatus(1);if(page===2)setPage(0);}}>待复习<b>{scope.length-mastered}</b>题</button>
            <i/><button onClick={()=>{reset();setStatus(2);if(page===2)setPage(0);}}>已掌握<b>{mastered}</b>题</button>
          </div>
          <div className="heroActions">
            <button className="btn primary" onClick={()=>add()}><Plus strokeWidth={2.5}/>录入错题</button>
            <button className="btn start" onClick={start} disabled={!filtered.length}><BookOpen/>开始复习</button>
          </div>
        </div>
        <img className="mascot" src="/study.png" alt="" fetchPriority="high"/>
        {examples&&<button className="sampleLabel" title="移除示例题" onClick={()=>setPopup("hide")}>示例题<X/></button>}
      </section>
      {page===2?<Statistics items={items} open={s=>{navigate(0);setFilter(s);}}/>:<>
        <div className="toolbar">
          <div className="tabs" aria-label="行测模块">{(["全部",...subjects] as Filter[]).map(s=>
            s==="未分类"&&!scope.some(i=>i.subject===s)&&filter!==s?null:
              <button key={s} aria-pressed={filter===s} onClick={()=>setFilter(s)}>{s}</button>)}</div>
          <div className="tools">
            <div className="popover">
              <button className={"filterBtn"+(status||sort?" use":"")} aria-label="筛选与排序" onClick={()=>toggle("filters")}><SlidersHorizontal/><span>筛选</span><ChevronDown/></button>
              {popup==="filters"&&<div className="menu filters">
                <h4>掌握状态</h4>
                {statusLabels.map((s,i)=><button key={s} className={status===i?"chosen":""} onClick={()=>{setStatus(i);setPopup("");}}>{s}{status===i&&<Check/>}</button>)}
                <h4>排序方式</h4>
                {sorts.map((s,i)=><button key={s} className={sort===i?"chosen":""} onClick={()=>{setSort(i);setPopup("");}}>{s}{sort===i&&<Check/>}</button>)}
              </div>}
            </div>
            <i/>
            <div className="switch">{[LayoutGrid,List].map((Icon,i)=><button key={i} className="icon" aria-label={i?"列表视图":"网格视图"} aria-pressed={list===!!i}
              onClick={()=>{setList(!!i);try{localStorage.setItem("xc-view",i?"list":"grid");}catch{}}}><Icon/></button>)}</div>
          </div>
        </div>
        {(status!==0||query||sort!==0)&&<div className="applied">
          {status!==0&&<button onClick={()=>setStatus(0)}>{statusLabels[status]}<X/></button>}
          {sort!==0&&<button onClick={()=>setSort(0)}>{sorts[sort]}<X/></button>}
          {query&&<button onClick={()=>setKeyword("")}>搜索“{keyword}”<X/></button>}
          共 {filtered.length} 题
        </div>}
        <section className={"cards"+(list?" asList":"")} aria-label="错题列表">
          {filtered.map(q=><article key={q.id} className="card">
            <button className="openCard" onClick={()=>setActive(q.id)} aria-label={"查看"+questionTitle(q)}>
              <div className="preview">
                {q.demo!==undefined?<Paper i={q.demo}/>:<img src={photoURL(q,q.photos[0],true)} alt={questionTitle(q)} loading="lazy"/>}
                {q.photos.length>1&&<span className="multiples"><Images/>{q.photos.length}</span>}
              </div>
              <div className="caption">
                <div className="qTitle"><Tag q={q}/><h3>{questionTitle(q)}</h3></div>
                <div className="qMeta"><CalendarDays/>{day(q.created)}<div className="spacer"/><Status q={q}/></div>
              </div>
            </button>
            <StarBtn q={q} busy={busy} click={()=>change(q,{starred:!q.starred})}/>
          </article>)}
        </section>
        {!filtered.length&&<section className="empty">
          {scope.length?<FolderSearch/>:page===1?<Star/>:<NotebookPen/>}
          <h2>{scope.length?"没有符合条件的错题":page===1?"还没有收藏错题":"录入第一道错题"}</h2>
          <p>{scope.length?"换个关键词，或清除筛选条件再看看。":page===1?"点击错题上的星标，就能在这里找到它。":"拍照或上传原题图片，随时回顾解题思路。"}</p>
          {scope.length?<button className="btn" onClick={reset}><RotateCcw/>清除筛选</button>:page===1?<button className="btn" onClick={()=>navigate(0)}><LibraryBig/>查看错题库</button>:<button className="btn primary" onClick={()=>add()}><Camera/>拍照或上传</button>}
        </section>}
      </>}
    </main>
    {drag&&<div className="dragOverlay"><Images/>松开鼠标，录入原题</div>}
    {toast&&!locked&&<div className="toast" role="status"><CircleCheck/>{toast}</div>}
    {draft&&<Editor draft={draft} close={()=>setDraft(null)} save={storeDraft}/>}
    {current&&!draft&&<Reader key={current.id} q={current} busy={busy} close={closeReader}
      update={patch=>change(current,patch)} erase={()=>erase(current)}
      edit={()=>setDraft({q:current,files:[]})}
      session={review?{position:review.current+1,count:review.ids.length,next:learned=>setReview({...review,current:review.current+1,learned:review.learned+Number(learned)})}:undefined}/>}
    {completed&&<Dialog title="本轮复习完成" close={closeReader} kind="confirm">
      <div className="finish"><CheckCheck/><h2>复习了 {review.current} 道题</h2>
        <p>已掌握 {review.learned} 题，仍需复习 {review.current-review.learned} 题</p>
        <button className="btn primary" onClick={closeReader}>完成</button></div>
    </Dialog>}
    {popup==="hide"&&<Confirm title="移除示例题？" message="这些题目仅供体验。移除后可以从空白错题本开始，保存第一道自己的错题也会自动移除示例。" label="移除示例" close={()=>setPopup("")} ok={hide} busy={busy}/>}
    {error&&<Dialog title="操作未完成" close={()=>setError("")} kind="confirm"><div className="modalBody">{error}</div>
      <footer className="modalFoot"><button onClick={()=>setError("")} className="btn primary">知道了</button></footer></Dialog>}
  </>;
}
