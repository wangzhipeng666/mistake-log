import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import {pipeline} from "node:stream/promises";
import { backup, readArchive, verifyDb, exportLines } from './archive.mjs';
import { connect } from './store.mjs';

process.umask(0o077);
const [action,file]=process.argv.slice(2);
const dir=process.env.DATA_DIR || 'data';
let db;
try {
  if (action==='init') {
    writeFileSync('.env','NOTEBOOK_PASSWORD='+randomBytes(24).toString('base64url')+'\n',
      {flag:'wx',mode:0o600});
    console.log('登录名为 admin，随机密码保存在项目的 .env 文件。请妥善保管。');
  } else {
    if (!['backup','restore','verify'].includes(action) || (action==='restore' && !file)) {
      throw new Error('用法：node selfhost/manage.mjs init | backup [文件] | restore 文件 | verify [文件]');
    }
    if (action!=='restore' && !existsSync(join(dir,'notebook.sqlite'))) {
      throw new Error('未找到数据库，未创建空备份。请检查 DATA_DIR。');
    }
    db=connect(dir);
    if (action==='backup' && file==='-') {
      await pipeline(exportLines(db), process.stdout);
    } else if (action==='backup') {
      const out=file || 'backups/notebook-'+new Date().toISOString().replaceAll(':','-')+'.mlog';
      mkdirSync(dirname(out),{recursive:true,mode:0o700});
      await backup(db,out);
      console.log('已导出',out);
    } else if (file) {
      console.log(await readArchive(db,file==="-"?process.stdin:file,{verifyOnly:action==='verify'}));
    } else console.log(verifyDb(db));
  }
} catch(e) {
  console.error(e.code==='EEXIST'?'文件已存在，未覆盖。':e.message);
  process.exitCode=1;
} finally {db?.close();}
