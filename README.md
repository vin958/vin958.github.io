# 图小盒 · 免费在线图片工具箱（可上线 · 免运维 · 带自动迭代流水线）

一个可以直接部署上线、靠搜索流量与广告变现的静态工具站：

- **31 个可用的工具落地页** + 首页 + 关于/隐私/404，全部纯静态（无后端、无数据库、无服务器费用）
- 所有功能在浏览器本地完成，**图片不上传**（差异点，也是文案主打卖点）
- 自带 SEO 结构：每页独立 title / description / canonical / JSON-LD（WebApplication + FAQPage）/ 相关工具内链 / sitemap / robots / ads.txt
- 自带自动化：GitHub Actions 每周从关键词队列扩页 → 重建站点 → 自动部署（Cloudflare Pages）→ 向 IndexNow / 百度推送 URL
- 自带数据复盘脚本：把流量表丢进 `data/metrics.csv`，生成 `data/report.md` 告诉你哪些页面该加深、哪些该改标题

> 说句实话：**没有任何工具能“打开就自动赚钱”**。这套东西自动化的是“做页面、发页面、提交收录、按周迭代”这些重复劳动，收入最终取决于有没有真实的搜索需求和使用者。下面写的每一步都尽量压到了最少的人工。

---

## 一、目录结构

```
imgtool/
├─ site/                     ← 部署目录（已生成，直接可上线）
│  ├─ index.html             首页（31 个工具入口，按 8 个分类）
│  ├─ <slug>/index.html      每个工具一个独立落地页（目录式 URL，如 /compress-to-200kb/）
│  ├─ about/  privacy/       关于页、隐私说明（广告平台审核需要）
│  ├─ 404.html
│  └─ assets/                style.css / engine.js（图像引擎）/ tools.js（交互）/ favicon.svg
├─ scripts/
│  ├─ build.py               站点生成器（内容配置 + 模板 + sitemap/robots/ads.txt）
│  ├─ iterate.py             自动迭代：expand 从关键词队列扩页；report 生成流量复盘
│  └─ ping.py                IndexNow / 百度 API 推送
├─ data/
│  ├─ keywords.csv           关键词队列（status=new 的会被定时任务自动做成新页面）
│  └─ metrics.csv            流量数据样例（从统计后台导出后替换）
├─ .github/workflows/weekly-iterate.yml   每周自动重建 + 提交 + 推送
├─ preview/                  首页 / 工具页 / 手机端 预览截图
└─ README.md
```

## 二、上线步骤（约 15 分钟，托管与部署全免费）

**1）把代码放到 GitHub**

新建一个 **Public** 仓库，把 `imgtool/` 里的**全部内容**（不是 imgtool 文件夹本身）上传到仓库根目录。

**2）Cloudflare Pages 部署**

Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git → 选仓库：
- Framework preset：`None`
- Build command：**留空**
- Build output directory：`site`

保存部署，1 分钟后得到 `https://xxx.pages.dev`。之后每次 push 都会自动上线。

**3）绑定域名（建议，¥10~60/年）**

Pages → Custom domains 里填你的域名。免费 `*.pages.dev` 可以先用来看效果，但广告审核和中文搜索收录都更认独立域名。

**4）配置仓库 Variables（Settings → Secrets and variables → Actions → Variables）**

| 变量名 | 说明 |
| --- | --- |
| `SITE_URL` | 站点地址，如 `https://img.example.com`（不要带结尾 `/`） |
| `CONTACT_EMAIL` | 页脚与隐私页显示的联系邮箱 |
| `ADSENSE_CLIENT` | 有了之后填，如 `ca-pub-1234567890123456` |
| `ADSENSE_SLOT` | 手动广告位 ID（不填就只走 AdSense 自动广告） |
| `CF_BEACON_TOKEN` | Cloudflare Web Analytics 的 token（Pages 后台一键开启后可见） |
| `INDEXNOW_KEY` | 32 位十六进制随机串，如 `openssl rand -hex 16` 的结果（自己定一个即可） |

配置好后：Actions → `weekly-iterate` → Run workflow 跑一次（会重新生成带 canonical / sitemap / ads.txt / key 文件的站点并推送）。也可以本地跑：

```bash
cd imgtool
SITE_URL=https://你的域名 python3 scripts/build.py
```

**5）提交搜索引擎（一次性）**

- Google Search Console：添加域名 → 验证（把验证码填到变量 `GOOGLE_SITE_VERIFICATION`）→ 提交 `https://你的域名/sitemap.xml`
- Bing Webmaster Tools：同上提交 sitemap（之后 IndexNow 会自动推）
- 百度搜索资源平台：验证（变量 `BAIDU_SITE_VERIFICATION`）→「普通收录 → API 提交」拿 token → 存成 Actions **Secret**：`BAIDU_PUSH_TOKEN`
- Cloudflare Pages → 你的项目 → Metrics → 开启 Web Analytics（免费、无 Cookie、不用写代码）

## 三、变现：广告 / 流量分成（现实说明）

**Google AdSense（个人站最现实的路径）**

1. 站点上线、有 20+ 页内容（已经有了）、隐私页/关于页/联系邮箱齐全（已经有了）后申请；
2. 通过后把 `ca-pub-xxxx` 填进 `ADSENSE_CLIENT`，`scripts/build.py` 会自动注入广告脚本、在正文上下留广告位、生成 `ads.txt`；
3. 审核通常 1~4 周，内容完整、有一点点自然流量的站更容易过；
4. 红线：不要自己点广告、不要写“点击广告支持本站”之类的诱导文案、不要刷量——封号一次基本没得恢复。

**国内流量分成**（百度联盟、360 联盟等）通常要求 ICP 备案 + 企业资质，个人站门槛高，先用 AdSense 更现实；等有备案再考虑。

**收入预期要说清楚**

月收入粗略 ≈ 月浏览量 ÷ 1000 × RPM（每千次浏览收入）。中文工具站 RPM 普遍在几元到几十元人民币量级，新站前 1~3 个月基本只有零星搜索流量。也就是说：**它是一份需要 3~6 个月才能见到稳定收益的“慢生意”**，不是躺赚。别买流量、别点点自己的广告。

## 四、“自动迭代”这条链路里，什么是自动的

```
每周一 10:15（GitHub Actions，免开电脑）
  ├─ iterate.py expand --limit 2     关键词队列里取 2 个 new → 生成同工具不同参数的新页面
  ├─ build.py                        重建全部页面 + sitemap + 内链 + 结构化数据
  ├─ git commit & push               云端自动提交
  ├─ Cloudflare Pages                自动部署上线
  └─ ping.py                         IndexNow（Bing/Yandex 等）+ 百度 API 推送本次全部 URL

每两周（约 10 分钟，人工参与的唯一环节）
  ├─ 从 Cloudflare Web Analytics 导出 URL / 浏览量 → 填进 data/metrics.csv
  └─ python3 scripts/iterate.py report → 生成 data/report.md：
       有流量页 → 优先加深（首页入口、内链、补问答）
       零流量页 → 改标题换搜索词；两周仍为 0 就换关键词重发
       新想法 → 按 keywords.csv 格式加一行（status=new），下周自动上线
```

自动扩页的规矩：**只扩展“同一工具 + 不同参数”的页面**（例如压缩到 300KB、小一寸 260×378）——每页都是真正能用的功能页，不是凑字数的空壳；不要在队列里塞没有对应功能的词，否则会被搜索引擎当垃圾页。

## 五、现有工具与页面清单

| 分类 | 页面（URL 目录） |
| --- | --- |
| 图片压缩 | `compress-image` 综合压缩 · `compress-jpg` · `compress-png` · `compress-to-100kb` / `200kb` / `500kb` / `1mb` · `compress-batch` 批量 |
| 格式转换 | `convert-image` · `jpg-to-png` · `png-to-jpg` · `webp-to-jpg` · `jpg-to-webp` · `png-to-webp` · `webp-to-png` |
| 改尺寸 | `resize-image` · `id-photo-1inch`(295×413) · `id-photo-2inch`(413×579) · `xiaohongshu-cover`(1080×1440) · `wechat-cover`(900×383) · `taobao-main-image`(800×800) |
| 加水印 | `add-watermark` · `watermark-batch` 平铺批量 · `id-card-watermark` 身份证防冒用 |
| 二维码 | `qrcode-generator` · `qrcode-url` |
| Base64 | `image-to-base64` · `base64-to-image` |
| 隐私清理 | `exif-viewer` 查看拍摄信息/GPS · `remove-exif` 一键清除 |
| 切图 | `grid-split` 九宫格 / 四宫格 / 十六宫格 |

每个页面都是**真实可用的功能页**（不是文字页）：压缩支持目标体积与批量 ZIP；改尺寸支持裁剪填充/留白/拉伸；水印支持位置/透明度/倾斜/平铺；二维码本地生成可调色；九宫格自动居中正方形切分。

## 六、本地开发与验证

```bash
cd imgtool
python3 scripts/build.py                       # 重新生成 site/
python3 -m http.server 8765 --directory site   # 本地预览 http://127.0.0.1:8765
python3 scripts/iterate.py expand --limit 1    # 试一下自动扩页（写入 data/extra_pages.json）
python3 scripts/iterate.py report              # 试一下流量复盘（写入 data/report.md）
```

- 纯原生 JS，无构建工具、无 npm 依赖；Python 只用标准库。
- 二维码生成与 ZIP 打包分别从 jsDelivr 加载 `qrcode-generator`、`jszip`（首次点击时才加载）；其余功能断网可用。
- 无外部字体、无追踪脚本（默认）；开启 Cloudflare Web Analytics / AdSense 后才会注入对应脚本。

## 七、合规与风控清单（对照检查）

- [x] 隐私页说明“图片不上传”与第三方统计/广告 Cookie
- [x] 关于页 + 联系邮箱
- [x] 不做刷量、不买流量、不诱导点击广告
- [x] 广告位不遮挡主功能、不贴按钮
- [x] 自动扩页只扩“有真实功能的参数页”
- [ ] 上线后自己用手机拍一张带 GPS 的原图，分别在“查看 EXIF”和“去 EXIF”里验证效果（自测 30 秒）
- [ ] AdSense 通过前不要放任何别的弹窗/跳转广告

## 八、可能踩到的坑

| 现象 | 原因 / 处理 |
| --- | --- |
| 页面没有 canonical、没有 sitemap.xml | 没设 `SITE_URL` 就构建了；设好变量后重跑一次 `weekly-iterate` |
| 二维码 / 打包下载没反应 | 首次使用要从 jsDelivr 加载组件，网络不通时会提示失败；重试或换网络即可 |
| 手机上传超大原图卡顿 | 引擎会把画布限制在约 2400 万像素内自动降采样；老手机建议单张处理 |
| 想加一个工具分类/新功能 | 功能写在 `site/assets/tools.js` 并在 `engine.js` 复用已有函数，再到 `scripts/build.py` 的 `P` 列表加页面数据，重跑 build 即可 |