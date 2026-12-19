import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { change, connect, list, RequestError } from './store.mjs';
import { exportLines } from './archive.mjs';

const limit=34*1024*1024;
const hash = text => createHash('sha256').update(text).digest();
const staticTypes = {
  'index.html':'text/html; charset=utf-8', 'notebook.js':'text/javascript; charset=utf-8',
  'notebook.css':'text/css; charset=utf-8', 'favicon.svg':'image/svg+xml',
  'avatar.svg':'image/svg+xml', 'grain.svg':'image/svg+xml', 'study.png':'image/png',
};

async function parseForm(request) {
  const type = request.headers['content-type'] ?? '';
  if (!type.toLowerCase().startsWith('multipart/form-data;')) throw new RequestError('请选择图片。');
  const tooLarge = () => new RequestError('请减少图片数量或裁剪图片后重试。',413);
  if (Number(request.headers['content-length'])>limit) throw tooLarge();
  let size=0;
  const chunks=[];
  for await(const bytes of request) {
    size+=bytes.length;
    if (size>limit) throw tooLarge();
    chunks.push(bytes);
  }
  try {
    return await new Response(Buffer.concat(chunks),{headers:{'content-type':type}}).formData();
  } catch { throw new RequestError('无法读取上传的表单。'); }
}

export function serverFor({dir,password,web='dist/standalone'}) {
  if (!password || password.length<16 || /[\r\n]/.test(password)) {
    throw new Error('请设置至少 16 位的 NOTEBOOK_PASSWORD。可运行 npm run init 生成。');
  }
  const expected=hash('Basic '+Buffer.from('admin:'+password).toString('base64'));
  const assets=new Map(Object.entries(staticTypes).map(([name,type])=>
    ['/'+name,{type,content:readFileSync(join(web,name))}]));
  const db=connect(dir);
  const image=db.prepare('SELECT original AS bytes FROM photos WHERE question=? AND key=?');
  const thumb=db.prepare('SELECT thumb AS bytes FROM photos WHERE question=? AND key=?');
  const server=createServer(async (req,res)=>{
    const send=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
    try {
      const {pathname,searchParams:params}=new URL(req.url,'http://localhost');
      if (pathname==='/healthz' && req.method==='GET') return send(200,{ok:true});
      if (!timingSafeEqual(expected,hash(req.headers.authorization || ''))) {
        res.setHeader('WWW-Authenticate','Basic realm="Mistake Log", charset="UTF-8"');
        return send(401,{error:'需要登录。'});
      }
      if (req.method==='POST' && pathname==='/api/notebook') {
        if(req.headers['x-notebook']!=='1'||req.headers['sec-fetch-site']==='cross-site')
          return send(403,{error:'请求无效。'});
        return send(200,await change(db,await parseForm(req)));
      }
      if (req.method!=='GET' && req.method!=='HEAD') return send(405,{error:'不支持该请求。'});
      if (pathname==='/api/notebook') return send(200,list(db));
      if (pathname==='/api/photo') {
        const found=(params.has('thumb')?thumb:image).get(params.get('id'),params.get('key'));
        if (!found) return send(404,{error:'找不到原题图片。'});
        res.writeHead(200,{'Content-Type':'image/jpeg'});
        return res.end(found.bytes);
      }
      if (pathname==='/api/backup') {
        res.setHeader('Content-Disposition','attachment; filename="notebook.mlog"');
        res.setHeader('Content-Type','application/octet-stream');
        const snapshot=connect(dir);
        try { await pipeline(Readable.from(exportLines(snapshot)),res); }
        finally { snapshot.close(); }
        return;
      }
      const asset=assets.get(pathname==='/'?'/index.html':pathname);
      if(!asset) return send(404,{error:'页面不存在。'});
      res.writeHead(200,{'Content-Type':asset.type});
      res.end(asset.content);
    } catch(error) {
      if (res.headersSent || res.destroyed) {res.destroy(); return;}
      if (error instanceof RequestError) return send(error.status,{error:error.message});
      console.error('操作失败',error.code || error.name);
      send(500,{error:'数据库或文件操作失败，请检查服务器存储。'});
    }
  });
  server.on('close',()=>db.close());
  return server;
}
