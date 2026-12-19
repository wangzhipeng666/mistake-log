import {exportNotebook} from "../app/export";

// A local migration button for an older edition without the export menu.
if (location.pathname==="/" && document.title==="行测错题本") {
  const button=document.createElement("button");
  button.textContent="导出错题和图片";
  button.style.cssText="position:fixed;bottom:82px;right:20px;padding:12px 20px;border-radius:15px;color:white;background:#273847;z-index:99;font:16px sans-serif";
  button.onclick=async event=>{
    if(!event.isTrusted||button.disabled)return;
    button.disabled=true;
    try{
      button.textContent=await exportNotebook(message=>button.textContent=message);
    }catch(e){
      button.textContent=(e as Error).message+" · 重试";
    }finally{button.disabled=false;}
  };
  document.body.appendChild(button);
}
