import {createRoot} from "react-dom/client";
import Notebook from "../app/notebook";
import type {Question} from "../app/types";
import "../app/globals.css";

const root=createRoot(document.getElementById("root")!);
async function load(){
  try {
    const res=await fetch("/api/notebook",{cache:"no-store"});
    if (!res.ok) throw new Error();
    const data=await res.json() as {items:Question[];showDemo:boolean};
    root.render(<Notebook initial={data.items} demo={data.showDemo} user="我的错题本" selfHosted/>);
  } catch {
    root.render(<div className="empty"><h2>无法加载错题本</h2>
      <p>请检查网络和登录状态后重试。</p>
      <button className="btn primary" onClick={()=>location.reload()}>重新加载</button></div>);
  }
}
void load();
