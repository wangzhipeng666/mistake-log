import {useEffect,useRef,useState} from "react";
import {Star, Pencil, Trash2, Check, Eye, RotateCcw, CalendarDays, ZoomIn, ZoomOut, Expand, BookCheck, Download} from "lucide-react";
import {type Question, day, photoURL,subjects,questionTitle} from "./types";
import {Paper} from "./examples";
import {Dialog,Confirm} from "./dialog";
export function Tag({q}:{q:Question}){
  return <span className={"tag s"+subjects.indexOf(q.subject)}>{q.subject}</span>;
}
export function Status({q}:{q:Question}){
  return <span className={"status"+(q.mastered?" learned":"")}><i/>{q.mastered?"已掌握":"待复习"}</span>;
}
export function StarBtn({q,click,busy=false}:{q:Question;click:()=>void;busy?:boolean}){
  const text=q.starred?"取消收藏":"收藏";
  return <button aria-label={text} title={text} className={"star icon"+(q.starred?" active":"")} onClick={click} disabled={busy}><Star/></button>;
}
type Props = {
  q:Question; close:()=>void; edit:()=>void; erase:()=>Promise<void>; update:(changes:Partial<Question>)=>Promise<boolean>;
  session?:{position:number;count:number;next:(mastered:boolean)=>void};busy:boolean;
};
export function Reader({q,close,edit,erase,update,session,busy}:Props){
  const [deleting,setDeleting]=useState(false);
  const [reveal,setReveal]=useState(false);
  const [choice,setChoice]=useState("");
  const [zoom,setZoom]=useState(1);
  const [index,setIndex]=useState<number|null>(null);
  const visible=!session||reveal;
  const answerPanel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(reveal) answerPanel.current?.scrollIntoView({block:"center",behavior:"instant"});
  },[reveal]);
  async function mark(mastered:boolean){
    const ok=await update({mastered,reviews:q.reviews+(session?1:0)});
    if(ok) {
      if(session)session.next(mastered);else close();
    }
  }
  function original(i:number){
    return q.demo!==undefined?<Paper i={q.demo}/>:<img src={photoURL(q,q.photos[i])} alt={"原题图片 "+(i+1)}/>;
  }
  return <Dialog close={close} kind="reader"
    title={session?"错题复习  "+session.position+" / "+session.count:"错题详情"}
    actions={<StarBtn q={q} busy={busy} click={()=>update({starred:!q.starred})}/>}>
    {session&&<div className="progress"><i style={{width:(session.position/session.count)*100+"%"}}/></div>}
    <div className="modalBody">
      <div className="qTitle"><Tag q={q}/><h3>{questionTitle(q)}</h3></div>
      <div className="qMeta"><CalendarDays/>{day(q.created)}<span>复习 {q.reviews} 次</span><Status q={q}/></div>
      {(q.demo!==undefined?["sample"]:q.photos).map((key,i)=>
        <button key={key} className="original" onClick={()=>{setZoom(1);setIndex(i);}} aria-label="放大查看原题">
          {original(i)}<span><Expand/></span></button>)}
      {session&&!visible&&<><div className="labelRow">重新作答 <span>可直接查看答案</span></div>
        <div className="choices retry">{["A","B","C","D"].map(a=><button key={a} onClick={()=>setChoice(choice===a?"":a)} className={choice===a?"sel":""}>{a}</button>)}</div>
      </>}
      {visible&&<>
        <div ref={answerPanel} className="answers" aria-live="polite">
          <div>{session?"本次作答":"我的答案"} <strong className={(session?choice:q.choice)===q.answer&&q.answer?"green":""}>{(session?choice:q.choice)||"未填写"}</strong></div>
          <div>正确答案 <strong className="green">{q.answer||"未填写"}</strong></div>
          {session&&choice&&q.answer&&<b className={choice===q.answer?"green":"red"}>{choice===q.answer?"答对了":"答错了"}</b>}
        </div>
        <h4>错因与解析</h4><p className="note">{q.note||"暂未添加解析"}</p>
      </>}
    </div>
    <div className="modalFoot">
      {!session?<><button className="icon red" title="删除错题" aria-label="删除错题" disabled={busy} onClick={()=>setDeleting(true)}><Trash2/></button>
        <div className="spacer"/>
        {q.demo===undefined&&<button className="btn" disabled={busy} onClick={edit}><Pencil/>编辑</button>}
        <button className="btn primary" disabled={busy} onClick={()=>mark(!q.mastered)}>{q.mastered?<RotateCcw/>:<Check/>}{q.mastered?"移回待复习":"标为已掌握"}</button></>:
        reveal?<><button className="btn" disabled={busy} onClick={()=>mark(false)}><RotateCcw/>还需复习</button>
          <button className="btn primary" disabled={busy} onClick={()=>mark(true)}><BookCheck/>已掌握</button></>:
        <button className="btn primary" disabled={busy} onClick={()=>setReveal(true)}><Eye/>查看答案与解析</button>}
    </div>
    {deleting&&<Confirm danger title="删除这道错题？" message="原题图片和复习记录将一并删除，删除后无法恢复。" close={()=>setDeleting(false)} label="确认删除" ok={erase} busy={busy}/>}
    {index!==null&&<Dialog title={"原题图片"+(q.photos.length>1?" "+(index+1)+" / "+q.photos.length:"")} close={()=>setIndex(null)} kind="viewer" actions={<>
      {q.demo===undefined&&<a className="icon" href={photoURL(q,q.photos[index])} title="下载图片" download={(q.title||"原题")+"-"+(index+1)+".jpg"}><Download/></a>}
      <button className="icon" aria-label="缩小" disabled={zoom<=1} onClick={()=>setZoom(zoom-.5)}><ZoomOut/></button>
      <button className="icon" aria-label="放大" disabled={zoom>=4} onClick={()=>setZoom(zoom+.5)}><ZoomIn/></button>
    </>}>
      <div className="zoomArea"><div style={{width:zoom*100+"%"}}>{original(index)}</div></div>
    </Dialog>}
  </Dialog>;
}
