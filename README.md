# 图小盒 · 免费在线图片工具箱（已上线 · 免运维 · 带自动迭代流水线）

**线上地址：<https://vin958.github.io/>**（GitHub Pages 托管，仓库 `vin958/vin958.github.io`，免费、无需服务器）

- **40 个可用的工具落地页** + 首页 + 关于/隐私/404，全部纯静态（无后端、无数据库、无服务器费用）
- 所有功能在浏览器本地完成，**图片不上传**（差异点，也是文案主打卖点）
- 自带 SEO 结构：每页独立 title / description / canonical / JSON-LD（WebApplication + FAQPage）/ 相关工具内链 / sitemap / robots
- 自带自动化：GitHub Actions 每周一 10:15 从关键词队列扩页 → 重建站点 → 自动提交推送 → GitHub Pages 自动部署 → 向 IndexNow / 百度推送 URL
- 自带数据复盘脚本：把流量表丢进 `data/metrics.csv`，生成 `data/report.md` 告诉你哪些页面该加深、哪些该改标题

> 说句实话：**没有任何工具能“打开就自动赚钱”**。这套东西自动化的是“做页面、发页面、提交收录、按周迭代”这些重复劳动，收入最终取决于有没有真实的搜索需求和使用者。下面写的每一步都尽量压到了最少的人工。

---

## 一、仓库 / 目录结构

GitHub 仓库 `vin958/vin958.github.io` 的**根目录就是站点根**（`username.github.io` 类型仓库无需 `site/` 子目录）：

```
vin958.github.io/
├─ index.html                首页（工具入口，按 9 个分类）
├─ <slug>/index.html         每个工具一个独立落地页（目录式 URL，如 /compress-to-200kb/）
├─ about/  privacy/  404.html
├─ assets/                   style.css / engine.js（图像引擎）/ tools.js（交互）/ favicon.svg
├─ sitemap.xml  robots.txt  <INDEXNOW_KEY>.txt  .nojekyll  .build-manifest.json
├─ scripts/
│  ├─ build.py               站点生成器（内容配置 + 模板 + sitemap/robots）
│  ├─ iterate.py             自动迭代：expand 从关键词队列扩页；report 生成流量复盘
│  └─ ping.py                IndexNow / 百度 API 推送
├─ data/
│  ├─ keywords.csv           关键词队列（status=new 的会被定时任务自动做成新页面）
│  ├─ extra_pages.json       自动扩页生成的额外页面配置
│  └─ metrics.csv            流量数据样例（从统计后台导出后替换）
├─ .github/workflows/weekly-iterate.yml   每周自动重建 + 提交 + 推送
└─ README.md
```

本地项目目录 `imgtool/` 结构相同，只是多了一层 `site/` 输出目录和 `preview/` 截图；把源码放到仓库根即可运行。

## 二、已完成的部署（无需再操作）

| 项 | 当前值 |
| --- | --- |
| 站点 | <https://vin958.github.io/>（Pages 已自动启用，源 = `main` 分支根目录） |
| 仓库 | <https://github.com/vin958/vin958.github.io>（Public） |
| 构建参数 | `SITE_URL=https://vin958.github.io`，`INDEXNOW_KEY=a3f9c2d84b7e4f10a6c5d9e2b7f81346`（已写进 `weekly-iterate.yml` 的默认值） |
| 自动迭代 | `weekly-iterate.yml` 每周一 10:15 自动扩 2 个页面并推送；也已实测跑通一次（新增 `/compress-to-300kb/`、`/compress-to-50kb/`） |
| 已验证 | sitemap 内 37 个 URL 全部 200；无头浏览器线上实测首页 + 图片压缩功能正常，console 报错 0；必应站点验证文件 `BingSiteAuth.xml` 已放在根目录（`https://vin958.github.io/BingSiteAuth.xml` 返回 200） |

**后续改代码后如何发布**

```bash
# 在本地改完 scripts/ 或 assets/ 后，把改动复制进仓库并重建
git clone git@github.com:vin958/vin958.github.io.git   # 本机 SSH key 已绑定 vin958，可直接 push
cd vin958.github.io
SITE_URL=https://vin958.github.io INDEXNOW_KEY=a3f9c2d84b7e4f10a6c5d9e2b7f81346 python3 scripts/build.py
git add -A && git commit -m "update" && git push      # 推送后 1 分钟内 Pages 自动上线
```

**可选：绑定自己的域名（微信/百度收录与广告审核更认独立域名，¥10~60/年）**

1. 在域名商处添加 CNAME 记录：`www` → `vin958.github.io`，根域名用域名商的 URL 转发或 A 记录 `185.199.108.153` / `.109` / `.110` / `.111`；
2. 仓库 Settings → Pages → Custom domain 填域名并保存（勾选 Enforce HTTPS）；
3. 把 `weekly-iterate.yml` 里的默认 `SITE_URL` 改成新域名（或建 Repository Variable `SITE_URL`，变量优先级更高），重跑一次工作流即可。

**配置仓库 Variables（Settings → Secrets and variables → Actions → Variables，全部可选）**

| 变量名 | 说明 |
| --- | --- |
| `SITE_URL` | 站点地址，如 `https://img.example.com`（不带结尾 `/`；不填用默认的 `https://vin958.github.io`） |
| `CONTACT_EMAIL` | 页脚与隐私页显示的联系邮箱（默认已设为 `24705064@qq.com`，想换邮箱可在变量里覆盖） |
| `ADSENSE_CLIENT` | AdSense 发布商 ID，已默认填入 `ca-pub-9904455574871581`（想换可在变量里覆盖） |
| `ADSENSE_SLOT` | 手动广告位 ID（不填就只走 AdSense 自动广告） |
| `CF_BEACON_TOKEN` | Cloudflare Web Analytics 的 token（统计用，可选） |
| `INDEXNOW_KEY` | 32 位十六进制随机串（已有默认值，可自行更换：`openssl rand -hex 16`） |
| `GOOGLE_SITE_VERIFICATION` / `BAIDU_SITE_VERIFICATION` | 搜索引擎站长平台验证码 |

## 三、提交搜索引擎（一次性，建议尽快做）

- Google Search Console：添加资源 → 验证（把验证码填到变量 `GOOGLE_SITE_VERIFICATION`）→ 提交 `https://vin958.github.io/sitemap.xml`
- Bing Webmaster Tools：同上提交 sitemap（之后 `ping.py` 会通过 IndexNow 自动推新页面）
- 百度搜索资源平台：验证（变量 `BAIDU_SITE_VERIFICATION`）→「普通收录 → API 提交」拿 token → 存成 Actions **Secret**：`BAIDU_PUSH_TOKEN`
- 统计：Cloudflare Web Analytics / Google Analytics 任选其一（免费、无 Cookie），用于每周复盘

## 四、变现：广告 / 流量分成（现实说明）

**Google AdSense（个人站最现实的路径）**

1. 站点已上线、已有 37 页内容、隐私页/关于页/联系邮箱齐全，且全站 `<head>` 已注入 AdSense 验证脚本、`ads.txt` 已生成，可直接在 AdSense 后台提交审核；
3. 通过后把 `ca-pub-xxxx` 填进 `ADSENSE_CLIENT`，`scripts/build.py` 会自动注入广告脚本、在正文上下留广告位、生成 `ads.txt`；
4. 审核通常 1~4 周，内容完整、有一点点自然流量的站更容易过；
5. 红线：不要自己点广告、不要写“点击广告支持本站”之类的诱导文案、不要刷量——封号一次基本没得恢复。

**国内流量分成**（百度联盟、360 联盟等）通常要求 ICP 备案 + 企业资质，个人站门槛高，先用 AdSense 更现实；等有备案再考虑。

**收入预期要说清楚**

月收入粗略 ≈ 月浏览量 ÷ 1000 × RPM（每千次浏览收入）。中文工具站 RPM 普遍在几元到几十元人民币量级，新站前 1~3 个月基本只有零星搜索流量。也就是说：**它是一份需要 3~6 个月才能见到稳定收益的“慢生意”**，不是躺赚。别买流量、别点点自己的广告。

## 五、“自动迭代”这条链路里，什么是自动的

```
每周一 10:15（GitHub Actions，免开电脑）
  ├─ iterate.py expand --limit 2     关键词队列里取 2 个 new → 生成同工具不同参数的新页面
  ├─ build.py                        重建全部页面 + sitemap + 内链 + 结构化数据
  ├─ git commit & push               云端自动提交
  ├─ GitHub Pages                    自动部署上线
  └─ ping.py                         IndexNow（Bing/Yandex 等）+ 百度 API 推送本次全部 URL

每两周（约 10 分钟，人工参与的唯一环节）
  ├─ 从统计后台导出 URL / 浏览量 → 填进 data/metrics.csv
  └─ python3 scripts/iterate.py report → 生成 data/report.md：
       有流量页 → 优先加深（首页入口、内链、补问答）
       零流量页 → 改标题换搜索词；两周仍为 0 就换关键词重发
       新想法 → 按 keywords.csv 格式加一行（status=new），下周自动上线
```

自动扩页的规矩：**只扩展“同一工具 + 不同参数”的页面**（例如压缩到 300KB、小一寸 260×378）——每页都是真正能用的功能页，不是凑字数的空壳；不要在队列里塞没有对应功能的词，否则会被搜索引擎当垃圾页。

## 六、现有工具与页面清单（40 个工具页）

| 分类 | 页面（URL 目录） |
| --- | --- |
| 图片压缩 | `compress-image` 综合压缩 · `compress-jpg` · `compress-png` · `compress-to-100kb` / `200kb` / `300kb` / `500kb` / `1mb` · `compress-to-50kb` · `compress-batch` 批量 |
| 格式转换 | `convert-image` · `jpg-to-png` · `png-to-jpg` · `webp-to-jpg` · `jpg-to-webp` · `png-to-webp` · `webp-to-png` |
| 改尺寸 | `resize-image` · `photo-deskew` 照片纠偏摆正（斜拍自动旋转 / 透视矫正） · `id-photo-1inch`(295×413) · `id-photo-2inch`(413×579) · `xiaohongshu-cover`(1080×1440) · `wechat-cover`(900×383) · `taobao-main-image`(800×800) |
| 证件照 | `id-photo-specs` 身份证/护照/港澳台通行证/结婚离婚证规格图例 + 上传自检 · `id-photo-bg-color` 白/蓝/红等底色在线更换，可按证件规格裁剪并写入 DPI |
| 加水印 | `add-watermark` · `watermark-batch` 平铺批量 · `id-card-watermark` 身份证防冒用 |
| 二维码 | `qrcode-generator` · `qrcode-url` |
| Base64 | `image-to-base64` · `base64-to-image` |
| 隐私清理 | `exif-viewer` 查看拍摄信息/GPS · `remove-exif` 一键清除 |
| 切图 | `grid-split` 九宫格 / 四宫格 / 十六宫格 |

关键词队列 `data/keywords.csv` 里还有 5 个待发布词（小一寸、大一寸、1920×1080 壁纸、B 站封面 1146×717、400×400 头像），会在接下来两周被自动做成页面。

每个页面都是**真实可用的功能页**（不是文字页）：压缩支持目标体积与批量 ZIP；改尺寸支持裁剪填充/留白/拉伸；水印支持位置/透明度/倾斜/平铺；二维码本地生成可调色；九宫格自动居中正方形切分；证件照规格图例给出各证件尺寸/像素/底色/文件大小与头部比例的 SVG 参考线与中文图例，并可上传照片按比例、像素、体积、底色四项自检；证件照换底色在浏览器本地做边缘洪水填充 + 软透明 + 去色边，支持常用色板与自定义取色；照片纠偏摆正用边缘检测 + Hough 找纸张/证件四边做透视变换，识别不到完整边框时按画面主方向自动旋转裁边，并可拖四角手动微调。

## 七、本地开发与验证

```bash
cd imgtool
SITE_URL=https://vin958.github.io python3 scripts/build.py   # 重新生成 site/
python3 -m http.server 8765 --directory site                 # 本地预览 http://127.0.0.1:8765
python3 scripts/iterate.py expand --limit 1                  # 试一下自动扩页（写入 data/extra_pages.json）
python3 scripts/iterate.py report                            # 试一下流量复盘（写入 data/report.md）
```

- 纯原生 JS，无构建工具、无 npm 依赖；Python 只用标准库。
- 二维码生成与 ZIP 打包分别从 jsDelivr 加载 `qrcode-generator`、`jszip`（首次点击时才加载）；其余功能断网可用。
- 无外部字体、无追踪脚本（默认）；开启 Cloudflare Web Analytics / AdSense 后才会注入对应脚本。

## 八、合规与风控清单（对照检查）

- [x] 隐私页说明“图片不上传”与第三方统计/广告 Cookie
- [x] 关于页 + 真实联系邮箱 `24705064@qq.com`
- [x] 不做刷量、不买流量、不诱导点击广告
- [x] 广告位不遮挡主功能、不贴按钮
- [x] 自动扩页只扩“有真实功能的参数页”
- [ ] 上线后自己用手机拍一张带 GPS 的原图，分别在“查看 EXIF”和“去 EXIF”里验证效果（自测 30 秒）
- [ ] AdSense 通过前不要放任何别的弹窗/跳转广告

## 九、可能踩到的坑

| 现象 | 原因 / 处理 |
| --- | --- |
| Actions 自动提交失败（403 / refusing to allow GitHub App） | 若工作流自己修改了 `.github/workflows/` 下的文件会被 GITHUB_TOKEN 拒绝；本地用 SSH push 即可（本机 key 已绑定 vin958） |
| 页面没有 canonical、没有 sitemap.xml | 没设 `SITE_URL` 就构建了；`weekly-iterate.yml` 已带默认值，本地构建记得带 `SITE_URL=...` |
| 二维码 / 打包下载没反应 | 首次使用要从 jsDelivr 加载组件，网络不通时会提示失败；重试或换网络即可 |
| 手机上传超大原图卡顿 | 引擎会把画布限制在约 2400 万像素内自动降采样；老手机建议单张处理 |
| 想加一个工具分类/新功能 | 功能写在 `assets/tools.js` 并在 `engine.js` 复用已有函数，再到 `scripts/build.py` 的 `P` 列表加页面数据，重跑 build 即可 |