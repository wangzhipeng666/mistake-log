import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const url = new URL(process.argv[2]);
if(url.protocol!=='https:' || !url.hostname.endsWith('.chatgpt.site') ||
  url.hostname==='chatgpt.site' || url.username || url.password || url.port || url.pathname!=='/' ||
  url.search || url.hash) throw new Error('请指定原错题本站点的完整 HTTPS 根地址。');
const folder = resolve('outputs/old-site-export');
await mkdir(folder,{recursive:true});
await build({entryPoints:['selfhost/legacy-export.ts'],outfile:folder+'/export.js',bundle:true,format:'iife'});
await writeFile(folder+'/manifest.json',JSON.stringify({
  manifest_version:3,name:'行测错题本 · 本地导出',version:'1.0.0',
  description:'在指定旧版错题本首页提供本地下载按钮，仅在手动点击后读取题目和图片。',
  content_scripts:[{matches:[url.origin+'/'],js:['export.js'],run_at:'document_idle'}]
},null,2));
console.log('仅匹配此旧站首页：',url.origin,'\n本地导出工具：',folder);
