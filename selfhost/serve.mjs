import { serverFor } from './http.mjs';
import { connect, setting } from './store.mjs';
import { readArchive, verifyDb } from './archive.mjs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

process.umask(0o077);
const dir = process.env.DATA_DIR || 'data';
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3080);
const file = join(process.env.IMPORT_DIR || 'imports','notebook.mlog');
const db = connect(dir);
try {
  if (existsSync(file) && !setting(db,'imported')) {
    console.log('正在导入初始备份…');
    const result = await readArchive(db,file);
    const verified = await readArchive(db,file,{verifyOnly:true});
    console.log('导入完成，已核对题目和图片',verified);
    if (result.sha256!==verified.sha256) throw new Error('导入期间源文件发生变化。');
  } else if (process.env.REQUIRE_IMPORT==='1' && !setting(db,'imported')) {
    throw new Error('已开启迁移保护，请先放置 imports/notebook.mlog。');
  }
  if (process.env.VERIFY_ON_START==='1') console.log('数据库检查',verifyDb(db));
} finally {db.close();}
const server=serverFor({dir,password:process.env.NOTEBOOK_PASSWORD});
server.listen(port,host,()=>console.log('行测错题本已启动，监听 '+host+':'+port));
for (const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>server.close());
