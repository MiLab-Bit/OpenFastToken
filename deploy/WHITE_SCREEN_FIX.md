# 白屏（Blank Page）事故复盘与修复

> 版本：2026-12-31 · 适用于 `web/default` 前端 + `fasttoken` 后端 + nginx 静态托管

## 症状

访问站点根路径返回 200，但页面纯白，`#root` 永远为空；控制台可能出现：

```
Uncaught SyntaxError: Unexpected token '<'
Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of "text/html"
```

服务端本身没有宕机：HTML、API、后端进程、数据库都正常。

## 三个叠加根因

1. **缺失的静态资源被回退成 index.html，且状态码 200**
   后端对所有未匹配路径做 SPA 回退（返回 index.html）。浏览器按 `<script src>` 去取旧 hash 分块时，拿到的是 HTML，解析即失败，React 不挂载 → 白屏。
   *触发条件*：换版部署删除了上一版 `dist/assets/**`，而用户浏览器仍持有旧 `index.html`。

2. **JS 没有被压缩**
   构建产物 Content-Type 是 `text/javascript; charset=utf-8`，而 nginx `gzip_types` 只写了 `application/javascript`，未命中 → 入口 chunk（~2.9MB）原样传输。弱网/丢包时首屏空白可持续数十秒，甚至因截断出现同样的解析错误。

3. **字体路径同样命中了回退**
   `/fonts/*.woff2` 被后端当路由处理，返回 index.html 而非字体文件（磁盘上文件其实存在）。

## 修复内容

### nginx（`deploy/nginx/fasttoken.conf` + `deploy/nginx/00-fasttoken-cache-map.conf`）

- `/assets/`、`/fonts/` 由 nginx 直接读磁盘托管（`^~` 前缀，禁用正则覆盖），`try_files $uri =404`：缺失就是真 404，不再吐 HTML。
- 带 hash 的产物 `Cache-Control: immutable`，`max-age=31536000`；404 用 `no-store`（`map $status` 分状态设置，避免把 404 缓存一年）。
- `gzip on` 且 `gzip_types` 补上 `text/javascript`；`gzip_vary on`。
- `location /` 改为 `try_files $uri @fasttoken_app`：磁盘上存在的静态文件直接给，其余全部回源后端。
  这一步很关键——`/v1`、`/v1beta`、`/mj`、`/:mode/mj`、`/suno`、`/kling`、`/jimeng`、`/uploads` 都是 relay 接口，
  如果把 `location /` 整段改成静态托管，这些接口会被 index.html 顶掉。
- 根级图片（logo/banner）单独 7 天缓存；`charset utf-8`。

### 前端入口（`web/default/index.html`）

新增 boot guard：捕获 `script/link` 加载失败、`SyntaxError`、`Loading chunk` 类错误，自动刷新一次（`sessionStorage` 60s 去重，防死循环）；15 秒后 `#root` 仍为空则渲染可见的「重新加载」提示，杜绝永久纯白页。

### 部署脚本（`deploy.sh`）

`--with-frontend` 构建前把 `dist/assets` 备份到 `.assets.keepprev`，构建后以 `cp -an` 合并回去：旧 hash 分块继续可用，缓存了旧 HTML 的浏览器不会 404。

## 验证

```bash
# JS 应带 content-encoding: gzip，且明显小于原始体积
curl -sS -o /dev/null -D - -H 'Accept-Encoding: gzip' https://<host>/assets/js/index.<hash>.js | grep -iE 'content-encoding|content-type'

# 缺失分块必须是 404 + no-store
curl -sS -o /dev/null -D - https://<host>/assets/js/not-exist.js | grep -iE 'HTTP/|cache-control'

# 字体必须是 font/woff2
curl -sS -o /dev/null -D - https://<host>/fonts/inter-latin-wght-normal.woff2 | grep -i content-type

# SPA 路由仍回退 index.html
curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' https://<host>/pricing
```

浏览器侧：无痕窗口打开首页，`#root` 有子节点、`document.body.innerText` 非空、控制台无报错。

## 回滚

```bash
cp /etc/nginx/conf.d/fasttoken.conf.bak-<ts> /etc/nginx/conf.d/fasttoken.conf
nginx -t && systemctl reload nginx
```

前端入口回滚：`web/default/index.html.bak-<ts>`。
