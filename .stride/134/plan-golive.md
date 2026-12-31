# #134 上线交接单（执行者用）

用户已同意全部上线：网页、电脑版下载、安卓版下载，网址 `https://blackbean.jeffrey-hub-private.com`。

## 规则

- 服务器地址和密钥位置在 `C:\Users\Administrator\.blackbean\skills\jeffrey-product-ops-skill\local.md`（`SERVER_PRIMARY`、`SSH_KEY`）。仓库是公开的：这两个值不许写进任何会提交的文件，脚本要在运行时从该文件读取。
- 服务器上只新建本单列出的目录和一个站点配置文件。不许改、删任何现有站点的配置、证书和文件。每次重载 nginx 前先 `sudo nginx -t`。
- 任何一步结果和预期不一样就停下上报，不要换办法硬做。命令超过 15 分钟没结束按挂住处理。
- 不改应用代码、不改版本号、不推送、不建合并请求（主对话做）。只提交 `.stride/134/`。`.stride/` 其他改动和 `packages/android/` 不要碰。

## 一、生成正式版页面

`build/build.ts` 加参数 `--site <输出目录>`。不带参数时行为和现在完全一样（原型照旧，原型检查照旧通过）。带参数时输出到 `D:\BleackBean-Env\tmp\task134\site`（不提交）：

1. 录屏和封面图写成独立文件 `media/<名字>-<内容哈希前8位>.<扩展名>`，页面用相对地址引用；视频仍按需加载。
2. 下载按钮改成真实链接（样子不变）：
   - 电脑版：默认 `href="/download/blackbean-<版本>.exe"`（版本取生成时的最新发布）。页面打开时请求 `/latest.yml`（不缓存），读出 `version`、`path`、`size`，更新两个电脑版按钮的链接和版本信息行（大小 = size/1048576 四舍五入，单位“兆”）。读取失败保持默认值。
   - 安卓版：`href="/download/BlackBean-<版本>-android.apk"` 并带 `download`。安装包取 `.stride/133/BlackBean-1.3.0-android.apk`，复制到输出目录 `download/`；页面上的大小按该文件实际字节数算（字节/1000，单位“千字节”）。
3. 正式版里不能出现任何“这是原型”的提示和相关脚本。
4. 版本信息行其他文字、页面内容和样式都不改。

## 二、部署脚本 `build/deploy.ps1`

以后更新网页内容也用它。做这些事：运行 `build.ts --site`；用 `scp` 把 `media/`、`download/` 传到服务器 `/var/www/blackbean/`；`index.html` 先传成 `index.html.new` 再 `mv` 覆盖。不删服务器上的旧文件。地址和密钥从 `local.md` 读。

## 三、首次建站（只做一次，不写进脚本）

1. `sudo install -d -o ubuntu -g ubuntu /var/www/blackbean /var/www/blackbean-acme`
2. 写 `/etc/nginx/sites-enabled/blackbean`，先只放下面配置里第一个 `server`（80 端口），`nginx -t` 后重载。
3. `sudo certbot certonly --webroot -w /var/www/blackbean-acme -d blackbean.jeffrey-hub-private.com --deploy-hook "systemctl reload nginx" --non-interactive`。如果它要邮箱或要同意条款，停下上报。
4. 运行 `deploy.ps1` 上传。
5. 把第二个 `server` 追加进同一文件，`nginx -t` 后重载。

配置内容（原样使用；多行内容先写到本地临时文件，用 `scp` 传上去再 `sudo cp`，不要在命令行里拼）：

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name blackbean.jeffrey-hub-private.com;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/blackbean-acme;
        default_type text/plain;
        try_files $uri =404;
    }
    location / {
        return 301 https://$host$request_uri;
    }
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name blackbean.jeffrey-hub-private.com;
    ssl_certificate /etc/letsencrypt/live/blackbean.jeffrey-hub-private.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/blackbean.jeffrey-hub-private.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
    root /var/www/blackbean;
    index index.html;
    location = /latest.yml {
        alias /var/www/app/opencode/latest.yml;
        default_type text/plain;
        add_header Cache-Control "no-cache" always;
    }
    location ~ ^/download/(blackbean-[0-9]+\.[0-9]+\.[0-9]+\.exe)$ {
        alias /var/www/app/opencode/$1;
        default_type application/octet-stream;
        add_header Content-Disposition "attachment" always;
    }
    location ~ \.apk$ {
        types { application/vnd.android.package-archive apk; }
        add_header Content-Disposition "attachment" always;
        try_files $uri =404;
    }
    location /media/ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }
    location / {
        add_header Cache-Control "no-cache" always;
        try_files $uri $uri/ =404;
    }
}
```

## 四、线上验证

本机代理会把域名解析成假地址：`curl.exe` 要加 `--noproxy "*" --resolve blackbean.jeffrey-hub-private.com:443:<服务器IP>`。浏览器检查用 Playwright 启动参数 `--host-resolver-rules=MAP blackbean.jeffrey-hub-private.com <服务器IP>` 加 `--no-proxy-server`。

1. `https://.../` 返回 200 且证书有效；`http://` 跳到 `https://`。
2. `/latest.yml` 返回当前版本；电脑版链接的响应头是 200、大小 339108895、带附件下载头（用只取响应头的请求，不要整包下载）。
3. 安卓安装包整个下载下来，哈希与 `.stride/133/` 里的一致，类型和附件头正确。
4. 写 `build/live.ts`：在 1440×900 和 390×844 打开线上页面，电脑版和安卓版每段演示滚到后都能播放；无页面报错、无失败请求；下载按钮链接正确；页面里没有“原型”字样。要求全部通过，截图放 `D:\BleackBean-Env\tmp\task134\live-*.png`。
5. 确认原有站点没受影响：`https://app.jeffrey-hub-private.com/opencode/latest.yml` 和 `https://agent.jeffrey-hub-private.com/blackbean/` 仍是 200。
6. 重新运行 `build.ts`（不带参数）和 `check.ts`，原型检查仍通过；检查改动过的截图如无实质变化用 `git checkout` 还原。

## 五、收尾

- 更新 `handoff.md`：已上线、网址、以后更新网页运行 `deploy.ps1`、发新版后电脑版链接和大小自动跟着变、安卓版和更新日志要重新部署才会变。
- 任务台（614）：产出里加一条线上网页 `页面总览` 不需要重复上传原型；新增验收 `官网已上线：打开 https://blackbean.jeffrey-hub-private.com 能看到页面，电脑版和安卓版安装包能下载。通过标准：从外网打开正常、下载到的安装包与发布的一致。` 附线上截图两张（电脑、手机）。结论写：`官网已上线。` 并写明观察到的实际情况。任务保持进行中。
- 本地提交，信息 `feat(site): publish the product site with real downloads`。
