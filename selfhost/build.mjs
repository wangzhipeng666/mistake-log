import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
const dir = 'dist/standalone';
await mkdir(dir,{recursive:true});
await cp('public',dir,{recursive:true});
await cp('selfhost/index.html',dir+'/index.html');
await build({
  entryPoints:['selfhost/client.tsx'],bundle:true,external:['/grain.svg'],format:'esm',jsx:'automatic',
  minify:true,target:'es2022',outfile:dir+'/notebook.js',logLevel:'info',
  define:{'process.env.NODE_ENV':'"production"'}
});
// Bundle the server separately from the web root, so the portable release
// only needs Node 24. SQLite stays inside Node.
await build({
  entryPoints:['selfhost/serve.mjs','selfhost/manage.mjs'],bundle:true,
  platform:'node',format:'esm',target:'node24',outdir:'dist/server-node',
  outExtension:{'.js':'.mjs'},logLevel:'info'
});
