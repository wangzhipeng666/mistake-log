# mistake-log

行测错题本。手机拍照、相册选图和电脑粘贴截图都可录入，每题最多 6 张。支持裁剪与旋转、题目分类、收藏、错因笔记、重新作答和掌握统计。

## 先选好数据来源

Git 仓库包含程序、建表逻辑和 6 道内置示例。个人错题、原图、缩略图、密码和备份都在 Git 之外。示例在第一次保存个人错题后自动消失，备份不计入示例。

| 现在的情况 | 在新服务器上的操作 |
| --- | --- |
| 旧站只有示例或空白页 | 运行 `sh deploy.sh`，无需搬运示例 |
| 旧站已有个人记录 | 先导出完整备份，放入 `imports/notebook.mlog`，再运行 `sh deploy.sh --migrate` |
| 已经在这台服务器部署，想更新代码 | 先备份，再执行 `git pull --ff-only` 和 `sh deploy.sh` |

迁移是一次性快照。迁移前暂时停止在旧站录题，迁移完成后手机和电脑统一访问新地址。两台独立服务器之间没有后台双向同步。

## 从旧站导出

有“导出完整备份”入口时，点击右上角头像并选择该项。备份文件 `notebook.mlog` 包含题目、时间、模块、选项、笔记、收藏、掌握状态、复习次数、图片顺序、原题 JPEG 和缩略图。文件含个人内容，请通过 SSH 或其他私密方式传输，妥善保管。

### 旧版 Sites 首页没有导出按钮时

在有旧站访问权限的电脑上使用 Node.js 24 和 Chrome。先用创建错题本的账号正常登录旧站，确认能看到自己的题目。以下工具适用于本项目原版的 ChatGPT Sites 站点。

1. 在项目根目录运行 `npm ci` 和 `node scripts/prepare-exporter.mjs https://你的旧站域名.chatgpt.site/`。请替换整个示例地址，保留末尾的 `/`。
2. 在 Chrome 的扩展程序管理页开启开发者模式，选择“加载已解压的扩展程序”，选取生成的 `outputs/old-site-export` 目录。生成的工具仅匹配指定站点首页。
3. 刷新旧站首页，点击“导出错题和图片”。等待浏览器下载完成，核对按钮上显示的个人题数和图片数，随后可移除工具。导出过程中请保持页面打开。
4. 工具只通过错题本自身的只读接口加载当前用户内容，在本地生成文件。缺图、登录过期或导出期间题目有修改会中止。无需复制登录凭据。

## 在 Linux 服务器部署

需要 Docker Engine、Docker Compose v2 和 OpenSSL。在新服务器运行以下命令。

```sh
git clone https://github.com/wangzhipeng666/mistake-log.git
cd mistake-log
mkdir -p imports
```

有历史数据时，先从原电脑把下载好的备份传到服务器。以下示例假设仓库在服务器的用户主目录下。

```sh
scp ~/Downloads/notebook.mlog 用户名@服务器地址:~/mistake-log/imports/notebook.mlog
```

回到新服务器的项目目录，执行迁移。确认输出里的 `questions`、`photos`、`thumbnails` 与导出记录相符。

```sh
sh deploy.sh --migrate
docker compose ps
```

迁移命令在启动服务前读取并核验文件，缺少备份会直接退出。导入时逐条检查记录、图片关联、数量和 SHA-256 校验和，出错即回滚。写入后再逐项比对目标库，原图和缩略图按字节比较。重复导入相同内容不会新增重复题目，目标库已有不同内容时会拒绝覆盖。迁移成功后会写入 `REQUIRE_IMPORT=1`，避免误挂空卷后直接看到空库。

完全新建时可直接运行 `sh deploy.sh`。此命令不会导入历史备份。首次部署会生成权限受限的 `.env`，登录名为 `admin`，密码见其中的 `NOTEBOOK_PASSWORD`。这是单人版，持有该密码的人可读写整个错题本。

服务默认只监听服务器的 `127.0.0.1:3080`。本地可通过 SSH 端口转发访问。

```sh
ssh -N -L 3080:127.0.0.1:3080 用户名@服务器地址
```

然后在电脑上打开 [本地错题本](http://127.0.0.1:3080)。如果需要手机访问，请在同一服务器上配置 HTTPS 反向代理，转发到 `127.0.0.1:3080`，保留 Authorization 请求头，允许至少 34 MiB 的请求体，并禁用代理缓存。请勿通过公网明文 HTTP 传输登录密码和照片。

## 备份和更新

Docker 使用命名卷 `mistake_log_data`。题目、原图和缩略图在同一个 SQLite 数据库中，服务重启、更新代码或重建容器均可复用该卷。请勿执行 `docker compose down -v` 或清除数据卷。更新前在没有人修改题目时运行以下命令。

```sh
sh backup.sh
git pull --ff-only
sh deploy.sh
```

脚本将已核对的备份保存在 `backups/`。另存一份到服务器以外的私密位置。保留原站和原备份，直至在新站打开几道多图题、核对笔记和掌握统计。核对现有数据库可执行以下命令。

```sh
docker compose exec -T notebook node selfhost/manage.mjs verify
docker compose exec -T notebook node selfhost/manage.mjs verify - < imports/notebook.mlog
```

第二条命令用于切换前的逐条核对。开始在新站录题后，内容可能与旧快照不同。恢复历史快照时选用空数据卷或新的空目录，避免覆盖当前数据。

## 无 Docker 的部署方式

使用 Node.js 24，项目自带 SQLite 支持。默认数据文件为 `data/notebook.sqlite`。Node 方式与 Docker 的数据位置独立，切换时也要通过备份迁移。

```sh
npm ci
npm run build
npm run init
# 已有 .env 时跳过 init。有历史数据时运行下面两条命令。
npm run restore -- imports/notebook.mlog
npm run verify -- imports/notebook.mlog
npm start
```

空库首次启动时如果存在 `imports/notebook.mlog`，也会自动导入并校验。命令行备份可用 `npm run backup`。如通过环境变量指定 `DATA_DIR`，请确保所有管理命令和启动命令使用同一个目录。

## 开发

- `npm run typecheck` 检查类型，`npm test` 构建独立前端并验证上传、重启、备份、恢复、损坏回滚和重复导入。
- 默认 `npm run build` 和 `npm start` 用于独立服务器。原版 Sites 适配代码保留在 `app/api`、`worker` 和 `drizzle`。运行 `npm run sites:build` 可构建 Sites 版本，它会重新生成 dist 目录。
- `npm run dev` 仅用于原版 Sites 本地开发，使用本地模拟身份和独立的 D1 / R2 存储。请勿将开发服务器作为生产服务运行。GitHub 版本未绑定个人 Sites 项目标识。

## 只带运行文件到离线服务器

在已完成 `npm ci` 的电脑上运行 `sh scripts/portable.sh`。将 `outputs/mistake-log-node24.tar.gz` 和个人备份分别传到服务器的私密目录。服务器只需要 Node.js 24，无需联网安装 npm 依赖。

```sh
tar -xzf mistake-log-node24.tar.gz
node dist/server-node/manage.mjs init
node dist/server-node/manage.mjs restore notebook.mlog
node dist/server-node/manage.mjs verify notebook.mlog
node --env-file=.env dist/server-node/serve.mjs
```

请在启动目录中保留 `.env` 和 `data/`。没有个人备份时跳过恢复与比对两行。此压缩包只含程序，不含个人题目或密码。
