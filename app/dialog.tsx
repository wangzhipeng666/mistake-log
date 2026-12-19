import {useEffect,useRef,type ReactNode} from "react";
import { X } from "lucide-react";
export function Dialog({title,children,close,kind="",actions}:{title:string;children:ReactNode;close:()=>void;kind?:string;actions?:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  const onBackdrop=useRef(false);
  useEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog ref={ref} aria-label={title} className={kind}
    onCancel={e=>{e.preventDefault();close();}}
    onPointerDown={e=>onBackdrop.current=e.target===ref.current}
    onClick={e=>{if(e.target===ref.current && onBackdrop.current)close();}}>
    <div className="modal">
      <div className="modalHead"><h2>{title}</h2><div className="spacer"/>{actions}
        <button className="icon" onClick={close} aria-label="关闭"><X/></button>
      </div>
      {children}
    </div>
  </dialog>;
}
export function Confirm({title,message,label,close,ok,danger=false,busy=false}:{title:string;message:string;label:string;close:()=>void;ok:()=>void;danger?:boolean;busy?:boolean}){
  return <Dialog title={title} kind="confirm" close={close}>
    <div className="modalBody">{message}</div>
    <div className="modalFoot"><button className="btn" disabled={busy} onClick={close}>取消</button>
      <button className={"btn "+(danger?"danger":"primary")} disabled={busy} onClick={ok}>{label}</button></div>
  </Dialog>;
}
