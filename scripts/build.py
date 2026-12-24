#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
图小盒 · 静态站生成器

用法:
    cd imgtool
    SITE_URL=https://your-domain.com python3 scripts/build.py

可选环境变量:
    SITE_URL               站点公网地址（末尾不带 /），不填则页面不输出绝对 URL / sitemap
    ADSENSE_CLIENT         Google AdSense 发布商 ID，如 ca-pub-1234567890123456
    ADSENSE_SLOT           手动广告位 ID（不填则只注入自动广告脚本）
    CF_BEACON_TOKEN        Cloudflare Web Analytics token
    INDEXNOW_KEY           IndexNow 密钥（32 位十六进制），生成 key 文件供自动推送
    GOOGLE_SITE_VERIFICATION / BAIDU_SITE_VERIFICATION  站点验证 meta
    CONTACT_EMAIL          页脚联系邮箱
"""
import json
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# 输出目录：默认 imgtool/site；部署在「仓库根目录即站点根」的仓库（如 username.github.io）时自动输出到仓库根
_TARGET = os.environ.get("OUT_DIR", "").strip()
if _TARGET:
    SITE_DIR = Path(_TARGET).expanduser().resolve()
elif (ROOT / "site" / "assets").is_dir():
    SITE_DIR = ROOT / "site"
else:
    SITE_DIR = ROOT
DATA_DIR = ROOT / "data"
MANIFEST_PATH = SITE_DIR / ".build-manifest.json"
_written = []

SITE_NAME = "图小盒"
SITE_EN = "TUXIAOHE"
SITE_URL = os.environ.get("SITE_URL", "").strip().rstrip("/")
ADSENSE_CLIENT = (os.environ.get("ADSENSE_CLIENT") or "ca-pub-9904455574871581").strip()
ADSENSE_SLOT = os.environ.get("ADSENSE_SLOT", "").strip()
CF_BEACON_TOKEN = os.environ.get("CF_BEACON_TOKEN", "").strip()
INDEXNOW_KEY = os.environ.get("INDEXNOW_KEY", "").strip()
GOOGLE_VERIFY = os.environ.get("GOOGLE_SITE_VERIFICATION", "").strip()
BAIDU_VERIFY = os.environ.get("BAIDU_SITE_VERIFICATION", "").strip()
CONTACT_EMAIL = (os.environ.get("CONTACT_EMAIL") or "24705064@qq.com").strip()

TAGLINE = "免费在线图片工具，图片不上传"

CATS = {
    "compress": {"name": "图片压缩", "desc": "体积更小，画质看得见", "ico": "压", "hue": "#2B5D8C"},
    "convert": {"name": "格式转换", "desc": "JPG / PNG / WebP 互转", "ico": "转", "hue": "#6A4C93"},
    "resize": {"name": "改尺寸", "desc": "常用尺寸一键裁好", "ico": "寸", "hue": "#0F7C8A"},
    "watermark": {"name": "加水印", "desc": "防盗图、加备注", "ico": "印", "hue": "#B0446B"},
    "qrcode": {"name": "二维码", "desc": "网址、文字转二维码", "ico": "码", "hue": "#2F7D5B"},
    "base64": {"name": "Base64", "desc": "图片编码与本机互转", "ico": "64", "hue": "#A86A1F"},
    "exif": {"name": "隐私清理", "desc": "查看与清除拍摄信息", "ico": "隐", "hue": "#4A5568"},
    "grid": {"name": "切图", "desc": "九宫格一键切", "ico": "格", "hue": "#B5452F"},
    "idphoto": {"name": "证件照", "desc": "工作台、规格图例与换底色", "ico": "证", "hue": "#7B3FA0"},
}
CAT_ORDER = ["compress", "convert", "resize", "idphoto", "watermark", "qrcode", "base64", "exif", "grid"]

STEPS = {
    "compress": ["选择图片，可一次多张", "填目标体积（可选）或拖清晰度", "点下载，或多张打包 ZIP"],
    "convert": ["选择要转换的图片，可批量", "确认输出格式和清晰度", "下载转换后的图片"],
    "resize": ["输入宽高或百分比", "选择裁剪 / 留白方式", "选择图片，自动按尺寸输出"],
    "watermark": ["输入水印文字，选位置与透明度", "选择图片（可批量）", "下载带水印的新图片"],
    "qrcode": ["输入网址或文字", "选尺寸和颜色，实时生成", "下载 PNG 直接使用"],
    "base64": ["选择图片或粘贴编码", "查看 / 复制结果", "下载或按提示使用"],
    "exif": ["选择一张图片", "查看或清理拍摄信息", "下载处理后的图片"],
    "grid": ["选择一张图片", "选择切分方式（3×3 等）", "逐张或打包下载"],
    "studio": ["打开一张正面免冠照片", "左侧选换底色、改尺寸或美化，右上切换排版照", "拖动或缩放调整位置，点保存下载照片"],
    "idguide": ["选择证件类型，查看尺寸与比例图例", "上传已有照片，对照参考线检查比例与背景", "按提示裁剪或换底色后，再对照要求确认"],
    "bgcolor": ["选择证件规格与背景颜色", "上传证件照，自动识别背景并换色", "微调容差后下载，按规格尺寸输出"],
}

TOOL_FAQ = {
    "compress": [
        ("压缩后的图片会变模糊吗？", "默认优先保证观感，清晰度从高往低试探；只有填了目标体积且原图较大时，才会在必要时等比缩小尺寸，结果卡片会标明输出像素。"),
        ("图片会被上传到服务器吗？", "不会。压缩全程在浏览器本地完成，断网也能用；打开开发者工具的网络面板可以看到没有任何上传请求。"),
    ],
    "convert": [
        ("转换格式后画质会下降吗？", "JPG / WebP 是有损格式，默认清晰度 90%，肉眼基本看不出区别；PNG 为无损输出。想要最高画质可以把清晰度拉到 100%。"),
        ("为什么 PNG 转 JPG 后背景变白了？", "PNG / WebP 支持透明背景，JPG 不支持，透明区域会被填充为白色。"),
    ],
    "resize": [
        ("裁剪填充和完整缩放有什么区别？", "裁剪填充会铺满目标尺寸并裁掉多余边缘，适合证件照、封面图；完整缩放会保留全部画面，不足的地方留白。"),
        ("锁定宽高比是什么意思？", "只填宽或高时，另一边按原图比例自动计算，图片不会被拉变形。"),
    ],
    "watermark": [
        ("水印会破坏原图吗？", "不会。水印叠加在新导出的图片上，原文件不受影响；建议下载后先检查效果再使用。"),
        ("颜色和透明度怎么选？", "半透明可以避免大面积遮挡主体；白色文字在深色照片上更清晰，深色文字适合浅色背景。"),
    ],
    "qrcode": [
        ("二维码会过期吗？", "不会。内容是直接编码进图案的静态码，不经过任何短链服务，保存下来长期有效。"),
        ("扫不出来怎么办？", "检查内容是否过长、前景与背景对比是否足够，并保留四周空白；打印尺寸建议不小于 2 厘米。"),
    ],
    "base64": [
        ("Base64 会让图片变大吗？", "会，编码后体积约为原文件的 1.33 倍。所以大图不建议内嵌，仍用独立图片文件更合适。"),
        ("编码后的内容安全吗？", "Base64 只是编码不是加密，任何人都能还原，敏感图片不要用这种方式传递。"),
    ],
    "exif": [
        ("去掉 EXIF 会影响画质吗？", "不会明显影响。处理方式是重新编码像素，JPEG 输出质量 92%，肉眼几乎无差别；PNG 为无损输出。"),
        ("哪些信息属于隐私？", "拍摄时间、设备型号、软件信息，尤其是 GPS 经纬度——发原图可能暴露住址或常去的地点。"),
    ],
    "grid": [
        ("为什么切成正方形了？", "朋友圈、小红书的多图排版按正方形展示，工具会取画面中央的正方形区域再切分，保证每张比例一致。"),
        ("发出去顺序会乱吗？", "按文件名末尾的 1-9 顺序选择上传即可，朋友圈会按选择顺序排列。"),
    ],
    "studio": [
        ("证件照工作台和「证件照换底色」有什么区别？", "工作台把换底色、改尺寸、美化、排版照放在同一块画布上，支持 40 多种报名规格和 5 寸 / 6 寸相纸排版；换底色页更适合只需要换颜色、按单个证件规格导出的场景，两者都在浏览器本地处理。"),
        ("保存的文件符合报名系统要求吗？", "工作台会按所选规格输出像素，并在 JPEG 中写入打印分辨率（身份证 350 dpi，其余常用规格 300 dpi）。能否通过审核还取决于拍摄质量、头部比例、着装和底色，请以受理机关或报名系统公告为准。"),
        ("支持手机和平板吗？", "支持。手机上功能栏变为横向标签，点击“换底色 / 改尺寸 / 美化 / 排版照”会从底部弹出设置面板，选好后自动收起；画布拖动、缩放都能用手指操作。"),
        ("会加水印或上传照片吗？", "不会。所有处理都在浏览器本地完成，保存的照片不带任何水印，原图也不会被修改。"),
    ],
    "idguide": [
        ("这些规格是官方标准吗？", "页面规格整理自公开的行业标准与政府办事指南：居民身份证依据 GA/T 461—2019，护照与港澳台通行证依据国家移民管理局《出入境证件相片照相指引》，结婚证、离婚证依据民政部《婚姻登记工作规范》与各地婚姻登记证件照规范。各地受理窗口执行细节可能略有差异，办理前建议再和受理机关确认。"),
        ("上传照片会被保存吗？", "不会。照片只在你本机浏览器里读取像素，用来检查尺寸、比例、文件大小和背景色，不会发送到任何服务器。"),
    ],
    "bgcolor": [
        ("换底色后头发边缘会有白边吗？", "工具会按背景色做边缘羽化和颜色净化，把旧背景残留在发丝上的颜色去掉；如果发丝和背景颜色太接近，可以把“颜色容差”调小一点再试。"),
        ("为什么衣服也被换成新背景色了？", "因为衣服颜色和背景太接近（比如白底配白衬衫）。换一张穿深色衣服的照片，或者降低容差、用“吸管取色”重新取样背景后再试。"),
        ("导出的照片符合办证要求吗？", "工具会按所选规格输出像素尺寸，并在 JPEG 里写入对应 DPI（身份证 350 dpi，其余 300 dpi）。但能否通过审核还取决于拍摄质量、头部比例、着装等，建议对照“证件照规格图例”逐项检查，并以受理机关要求为准。"),
    ],
}

# ---------------------------------------------------------------- 页面数据
# 每个工具落地页：slug, cat, tool, params(注入给前端), name(卡片名), short(卡片副标题),
# h1, title, desc(meta), lede, body(正文 html), faqs(页面专属问答，其余共用 TOOL_FAQ)
P = []

P.append(dict(
    slug="compress-image", cat="compress", tool="compress", params={},
    name="图片压缩", short="体积更小，画质看得见",
    h1="在线图片压缩：体积更小，画质看得见",
    title="在线图片压缩_免费压缩JPG/PNG/WebP_本地处理 - 图小盒",
    desc="免费在线压缩图片，支持 JPG、PNG、WebP 批量压缩，可设定目标体积（如 100KB），浏览器本地处理不上传。",
    lede="拖进图片就能压，可指定目标体积或清晰度，处理完直接下载，支持批量与 ZIP 打包。",
    body="""<p>网盘上传慢、邮件发不出、网页加载卡，大多数时候只是图片体积太大。这个工具会把图片重新编码，在肉眼几乎看不出差别的前提下把体积降下来；支持一次选多张批量压缩，结果里直接显示每张省了多少。</p>
<p>和多数在线压缩网站不同，图小盒不需要把图片传到服务器：压缩在你自己的浏览器里完成，没有排队、没有等待，也没有每日次数限制。</p>""",
    faqs=[("不设目标体积时默认压到什么程度？", "默认清晰度 80%，这是画质和体积比较平衡的档位；想更小往左拉，想更清晰往右拉。")],
))
P.append(dict(
    slug="compress-jpg", cat="compress", tool="compress", params={"mime": "image/jpeg"},
    name="JPG 压缩", short="照片压缩首选",
    h1="JPG 图片压缩",
    title="JPG压缩_在线压缩JPG图片_免费无水印 - 图小盒",
    desc="JPG 图片在线压缩，可调清晰度或指定目标体积，批量处理，画质清晰，浏览器本地完成不上传。",
    lede="JPG 照片压缩专用：输出仍为 JPG，兼容所有软件和平台。",
    body="""<p>JPG 是最通用的照片格式，也是压缩收益最大的格式。重新编码时默认清晰度 80%，对照片类内容来说体积一般能减少 50% 以上，而手机上几乎看不出差别。</p>
<p>如果平台对体积有硬性要求（比如 200KB、500KB），直接在“目标大小”里填上限，工具会自动帮你压进去。</p>""",
    faqs=[("会损失画质吗？", "JPG 本身是有损格式，重新编码会有一点损失；不设目标体积时只降质量不缩尺寸，80% 清晰度对照片几乎看不出差异。")],
))
P.append(dict(
    slug="compress-png", cat="compress", tool="compress", params={"mime": "image/png"},
    name="PNG 压缩", short="无损重编码",
    h1="PNG 图片压缩（无损重编码，也可转 JPG）",
    title="PNG压缩_在线压缩PNG图片_无损转码 - 图小盒",
    desc="在线压缩 PNG 图片，支持无损重编码，也可转为体积更小的 JPG / WebP，批量处理，本地不上传。",
    lede="PNG 体积大？先做无损重编码；还不够小，切到 JPG / WebP 能再小一大截。",
    body="""<p>PNG 是无损格式，压缩空间有限：工具会先做一次无损重编码（文件元信息、冗余数据会被丢弃）。如果你追求更小的体积，把“输出格式”切到 JPEG 或 WebP，照片类 PNG 通常能再小 70% 以上。</p>
<p>需要保留透明背景时请继续输出 PNG 或 WebP；转成 JPG 会把透明区域填成白色。</p>""",
    faqs=[("为什么 PNG 压缩后有时没变小？", "PNG 是无损格式，浏览器重新编码只能做无损优化；真正让它变小的是改格式（JPEG / WebP）或缩小尺寸。")],
))
for _kb, _slug in [(100, "compress-to-100kb"), (200, "compress-to-200kb"), (500, "compress-to-500kb"), (1024, "compress-to-1mb")]:
    _label = "1MB" if _kb == 1024 else f"{_kb}KB"
    P.append(dict(
        slug=_slug, cat="compress", tool="compress", params={"target": _kb},
        name=f"压缩到 {_label}", short=f"目标体积 ≤ {_label}",
        h1=f"图片压缩到 {_label} 以内",
        title=f"图片压缩到{_label}_在线压缩图片体积至{_label} - 图小盒",
        desc=f"在线把图片压缩到 {_label} 以内，自动调节质量与尺寸，支持 JPG/PNG/WebP，批量处理，本地不上传。",
        lede=f"报名系统、政务网站、招聘平台常限制单张图片不超过 {_label}。填好目标体积，拖图即压。",
        body=f"""<p>与其反复拿清晰度滑块试运气，不如直接把目标体积填进去：工具会先在清晰度上找空间，不够再小幅等比缩小尺寸，直到压进 {_label} 以内，并在结果卡片里告诉你最终的像素尺寸。</p>
<p>整个压缩过程在浏览器本地完成，不上传、不排队；一次可以拖进几十张批量处理，处理完打包成 ZIP 下载。预设页已经帮你把目标体积填好，直接选图就行。</p>""",
        faqs=[(f"压不到 {_label} 怎么办？", f"画面极其复杂（比如满屏噪点）时算法会缩小尺寸继续尝试；若仍提示达到极限，可把“最长边限制”设为 1080 或 800 再试。"),
              ("会改变图片尺寸吗？", f"优先只降质量不动尺寸；只有质量降到 30% 仍超过 {_label} 时才会等比缩小，最终结果会在卡片上标明。")],
    ))
P.append(dict(
    slug="compress-batch", cat="compress", tool="compress", params={"batch": True},
    name="批量图片压缩", short="一次处理几十张",
    h1="批量图片压缩（多张一次搞定，打包下载）",
    title="批量图片压缩_在线批量压缩多张图片 - 图小盒",
    desc="一次选择多张图片批量压缩，统一质量或目标体积，支持打包 ZIP 下载，本地处理，免费无数量限制。",
    lede="几十张图要一起压？全部拖进来，处理完打包成 ZIP 一次下载。",
    body="""<p>做电商详情页、整理活动照片、给客户批量发图时，一张张压缩太费时间。这里支持一次选择几十张图片，统一按相同的清晰度或目标体积处理，结果列表实时显示每张压缩前后的体积。</p>
<p>全部处理完点右上角的“打包下载 ZIP”即可一次保存。所有计算都在本地进行，再多张图也不会排队等待。</p>""",
    faqs=[("一次最多能选多少张？", "没有硬性上限，实际数量取决于电脑内存。建议单次 50-100 张以内，处理更流畅。")],
))

P.append(dict(
    slug="convert-image", cat="convert", tool="convert", params={},
    name="图片格式转换", short="JPG / PNG / WebP 互转",
    h1="图片格式转换：JPG / PNG / WebP 互转",
    title="图片格式转换_在线转换JPG/PNG/WebP_免费 - 图小盒",
    desc="免费在线转换图片格式，JPG、PNG、WebP 互转，支持批量，保留透明背景，浏览器本地完成。",
    lede="选图 → 选输出格式 → 下载。批量也行，透明背景该留的会留。",
    body="""<p>不同平台对图片格式的要求不一样：网页用 WebP 加载更快，部分系统只认 PNG，打印店和办公软件只收 JPG。这里可以一键互转，支持批量。</p>
<p>转换完全在浏览器里完成。PNG / WebP 的透明背景会被保留；只有转成 JPEG 时才会铺上白底，因为 JPEG 格式本身不支持透明。</p>""",
    faqs=[("能转成 HEIC 或 AVIF 吗？", "浏览器自带编码器暂不支持导出 HEIC / AVIF，目前支持 JPG、PNG、WebP 之间互转。")],
))
P.append(dict(
    slug="jpg-to-png", cat="convert", tool="convert", params={"mime": "image/png"},
    name="JPG 转 PNG", short="无损输出",
    h1="JPG 转 PNG",
    title="JPG转PNG_在线把JPG转换成PNG - 图小盒",
    desc="在线把 JPG 转成 PNG，无损输出，支持批量转换，免费无限制，图片本地处理不上传。",
    lede="需要无损编辑或平台只收 PNG？把 JPG 拖进来即转。",
    body="""<p>JPG 转 PNG 适合需要无损二次编辑、或者上传平台只接受 PNG 的场景。输出为无损 PNG，文件通常会比原 JPG 大一些，这是格式特性，属于正常现象。</p>
<p>注意：转格式只能保留现有画质，JPG 已经丢失的细节不会因为转成 PNG 而回来。</p>""",
    faqs=[("JPG 转 PNG 后画质会变好吗？", "不会。PNG 的优势是无损保存，后续编辑不再损失画质；已经损失的部分无法恢复。")],
))
P.append(dict(
    slug="png-to-jpg", cat="convert", tool="convert", params={"mime": "image/jpeg", "quality": 90},
    name="PNG 转 JPG", short="体积直降",
    h1="PNG 转 JPG",
    title="PNG转JPG_在线把PNG转换成JPG_体积更小 - 图小盒",
    desc="PNG 在线转 JPG，体积大幅减小，透明背景自动填充白色，清晰度可调，批量免费，本地处理。",
    lede="照片类 PNG 转 JPG，体积往往能小 80% 左右。",
    body="""<p>PNG 转 JPG 最常见的目的是减小体积和满足上传要求。截图、照片类 PNG 转成 JPG 后通常能小一大截，清晰度默认 90%，肉眼看不出区别。</p>
<p>透明背景在 JPEG 里没有对应概念，会被统一填充为白色。需要保留透明请改用 WebP。</p>""",
    faqs=[("透明背景变白了怎么办？", "JPEG 不支持透明通道。必须保留透明时，请选择“输出格式 → WebP”，体积同样很小。")],
))
P.append(dict(
    slug="webp-to-jpg", cat="convert", tool="convert", params={"mime": "image/jpeg", "quality": 90},
    name="WebP 转 JPG", short="解决打不开的问题",
    h1="WebP 转 JPG",
    title="WebP转JPG_在线把WebP转换成JPG - 图小盒",
    desc="WebP 在线转 JPG，解决老软件和平台不兼容问题，支持批量，清晰度可调，图片本地处理。",
    lede="网页保存下来的 WebP，很多软件打不开，转 JPG 最省事。",
    body="""<p>从网页、公众号文章保存下来的图片很多是 WebP，部分老版本办公软件、打印机和上传系统不认。转成 JPG 兼容性最好，清晰度默认 90%。</p>
<p>支持一次选多张批量转换，也可以只转其中一张。</p>""",
    faqs=[("WebP 更小，为什么还要转 JPG？", "为了兼容性。PPT、老版 Photoshop、打印店和一些政务/报名系统目前仍不支持 WebP。")],
))
P.append(dict(
    slug="jpg-to-webp", cat="convert", tool="convert", params={"mime": "image/webp", "quality": 85},
    name="JPG 转 WebP", short="网站配图更轻",
    h1="JPG 转 WebP（网站提速）",
    title="JPG转WebP_在线转换成WebP格式 - 图小盒",
    desc="JPG 在线转 WebP，体积更小，适合网站与文章配图提速，免费、批量、本地处理不上传。",
    lede="同样画面，WebP 通常比 JPG 小 25%–35%。",
    body="""<p>WebP 是网页提速最省事的办法：同样的画面体积更小、加载更快。默认清晰度 85%，放到网站上几乎看不出和原 JPG 的区别。</p>
<p>现代浏览器（Chrome、Edge、Safari 14+、Firefox）和微信都能正常打开 WebP。</p>""",
    faqs=[("转成 WebP 后 Word / PPT 能插入吗？", "新版 Office 可以，老版本可能不行；如果文档要发给别人，建议还是保留一份 JPG。")],
))
P.append(dict(
    slug="png-to-webp", cat="convert", tool="convert", params={"mime": "image/webp", "quality": 90},
    name="PNG 转 WebP", short="透明背景也保留",
    h1="PNG 转 WebP（保留透明背景）",
    title="PNG转WebP_在线转换_保留透明背景 - 图小盒",
    desc="PNG 在线转 WebP，保留透明背景同时体积更小，适合图标、商品图、App 资源，本地处理。",
    lede="既保留透明，又把体积降下来——做图标和界面素材的常用操作。",
    body="""<p>PNG 转 WebP 的最大好处是“透明保留 + 体积更小”。默认清晰度 90%，适合图标、Logo、商品图、UI 素材等需要透明背景的内容。</p>
<p>输出为带透明通道的 WebP 文件，可直接用于网页与 App 资源。</p>""",
    faqs=[("透明背景还能保留吗？", "可以。WebP 支持透明通道，PNG 转 WebP 不会出现白底。")],
))
P.append(dict(
    slug="webp-to-png", cat="convert", tool="convert", params={"mime": "image/png"},
    name="WebP 转 PNG", short="无损可编辑",
    h1="WebP 转 PNG",
    title="WebP转PNG_在线把WebP转换成PNG - 图小盒",
    desc="WebP 在线转 PNG，无损输出、保留透明通道，适合二次编辑与兼容上传，本地处理免费。",
    lede="要进 PS 编辑，或者平台只收 PNG？转一下就行。",
    body="""<p>需要二次编辑或者上传平台只收 PNG 时，把 WebP 转成 PNG 即可。输出无损，透明区域完整保留。</p>
<p>文件体积通常会变大，这是无损格式的代价，换来的是兼容性和可编辑性。</p>""",
    faqs=[("文件会变大吗？", "通常会，一般是原 WebP 的几倍。体积敏感的场景建议直接用压缩页重新压一次。")],
))

P.append(dict(
    slug="resize-image", cat="resize", tool="resize", params={},
    name="图片改尺寸", short="按宽高或百分比缩放",
    h1="在线改图片尺寸（宽高 / 百分比）",
    title="在线改图片尺寸_调整图片宽高_免费 - 图小盒",
    desc="在线修改图片宽高或按百分比缩放，支持裁剪填充、留白、拉伸三种方式，批量处理，本地免费。",
    lede="输入宽高或百分比就行，可锁定比例，支持铺满裁剪和完整缩放。",
    body="""<p>上传照片有尺寸限制、做封面要精确像素，打开画图软件太慢。输入宽高或百分比就能得到指定尺寸的图片，还可以选择“铺满裁剪”或“完整缩放”。</p>
<p>勾选“锁定宽高比”后只填一边，另一边会按原图比例自动计算，图片不会被拉变形。批量处理时所有图片使用同一套参数。</p>""",
    faqs=[("只填宽度可以吗？", "可以。保持勾选“锁定宽高比”，高度会按原图比例自动算出来。")],
))
_SPECS = [
    ("id-photo-1inch", "一寸照片", "295×413", 295, 413, "一寸证件照尺寸", "25×35 mm 对应 300 dpi 下的 295×413 像素。选一张正面照，自动按这个比例居中裁剪并输出 JPG。", "自己拍的手机照片能用吗？", "可以，背景简洁、光线均匀、正面免冠的清晰照片效果最好；裁剪前尽量让头部居中。"),
    ("id-photo-2inch", "二寸照片", "413×579", 413, 579, "二寸证件照尺寸", "二寸照片标准为 35×49 mm，对应 300 dpi 下 413×579 像素，常用于护照、签证、考试报名等场景。", "小一寸、大一寸去哪做？", "在“图片改尺寸”页手动输入像素即可：小一寸 260×378，大一寸 390×567。"),
    ("xiaohongshu-cover", "小红书封面", "1080×1440", 1080, 1440, "小红书 3:4 竖版封面", "小红书竖版封面推荐 3:4，也就是 1080×1440 像素。图片会被自动居中裁剪成这个比例，在信息流里不会被拉伸变形。", "横图能用吗？", "可以，会取中间 3:4 的区域；主体尽量放在画面中央。"),
    ("wechat-cover", "公众号封面", "900×383", 900, 383, "微信公众号头图尺寸", "公众号头图推荐 900×383（2.35:1）。在手机列表里会被截取左侧正方形区域展示，重要内容请放在画面左侧偏中。", "为什么列表里只有一小块？", "列表只展示头图左侧的正方形区域，裁剪时把标题和主体放左边更稳妥。"),
    ("taobao-main-image", "淘宝主图", "800×800", 800, 800, "电商 1:1 主图", "电商主图标准是 1:1 正方形，800×800 是最常用的尺寸，也满足多数平台的最小像素要求。", "支持 1200×1200 吗？", "可以，把宽度和高度都改成 1200 再选图即可，输出逻辑一样。"),
]
for _slug, _name, _size, _w, _h, _h1tail, _body, _fq, _fa in _SPECS:
    P.append(dict(
        slug=_slug, cat="resize", tool="resize",
        params={"width": _w, "height": _h, "mode": "cover", "mime": "image/jpeg", "quality": 90},
        name=_name, short=f"{_size} px",
        h1=f"{_name}尺寸裁剪（{_size} px）",
        title=f"{_name}尺寸_{_size}_在线裁剪制作 - 图小盒",
        desc=f"在线制作{_name}，{_size} 像素自动居中裁剪，免费、不上传，手机电脑都能用。",
        lede=f"已预填 {_size}，选一张图自动裁好。",
        body=f"<p>{_body}</p>\n<p>裁剪和编码都在浏览器本地完成，照片不会被上传；需要微调尺寸时直接改上面的宽高数值即可。</p>",
        faqs=[(_fq, _fa)],
    ))

P.append(dict(
    slug="add-watermark", cat="watermark", tool="watermark", params={},
    name="图片加水印", short="文字 / 批量 / 可平铺",
    h1="在线给图片加水印（文字 / 批量 / 可平铺）",
    title="在线加水印_图片加文字水印_免费批量 - 图小盒",
    desc="免费在线给图片加文字水印，支持九宫格定位、透明度、倾斜、整图平铺和批量处理，本地处理不上传。",
    lede="输文字、选位置、拖透明度，支持整图倾斜平铺和批量导出。",
    body="""<p>发图前加个署名或“样品”字样，能减少被随意搬运。支持九宫格位置、字号、透明度、颜色，还可以整张图倾斜平铺，批量处理多张。</p>
<p>水印叠加在新导出的图片上，原文件不变。透明度和字号都可以实时调整，下载前可以先试两次找到合适的观感。</p>""",
    faqs=[("水印能去掉吗？", "半透明水印覆盖在主体上，很难在不破坏画面的情况下彻底去除，这正是它防盗图的原因。")],
))
P.append(dict(
    slug="watermark-batch", cat="watermark", tool="watermark",
    params={"tiled": True, "opacity": 35, "size": 4, "text": "仅供预览"},
    name="批量加水印", short="统一平铺半透明",
    h1="批量图片加水印（统一平铺半透明）",
    title="批量加水印_一次给多张图片加水印 - 图小盒",
    desc="一次给多张图片批量添加统一水印，预置倾斜平铺半透明样式，支持打包 ZIP 下载，本地免费。",
    lede="预置了倾斜平铺的“仅供预览”样式，一次拖进多张，打包下载。",
    body="""<p>一整套图要加同样的水印，一张张处理太费事。这里一次拖进所有图片，统一文字、字号和透明度，处理完可以打包成 ZIP 一次下载。</p>
<p>预设样式是倾斜平铺 + 35% 透明度的“仅供预览”，可以直接用，也可以改成自己的署名或公司名。</p>""",
    faqs=[("能每张设置不同的水印文字吗？", "同一批使用同一套样式；不同文字分两批处理即可，每批几秒钟。")],
))
P.append(dict(
    slug="id-card-watermark", cat="watermark", tool="watermark",
    params={"text": "仅供办理业务使用 他用无效", "color": "#ffffff", "opacity": 30, "size": 5, "pos": "mc", "tilt": False, "tiled": False},
    name="身份证照片加水印", short="防冒用，本地处理",
    h1="身份证照片加水印（仅供办理业务使用）",
    title="身份证加水印_证件照加水印_仅供办理业务使用 - 图小盒",
    desc="给身份证、户口本、合同等证件照片加水印，标注“仅供办理业务使用 他用无效”，本地处理不上传，保护隐私。",
    lede="发给中介、平台、商家前，先加上一行“仅供办理业务使用 他用无效”。",
    body="""<p>把身份证照片发给中介、平台或商家前，加一行“仅供办理业务使用 他用无效”的水印，能降低被挪用或冒用的风险。水印直接叠加在照片上，文字内容、位置、透明度都能改。</p>
<p>证件照片本身很敏感，所以这里全程在浏览器本地处理，不上传服务器；处理完下载新图，原图不受影响。</p>""",
    faqs=[("水印放在哪个位置比较好？", "放在证件空白处或轻微压在照片上即可，不要遮挡姓名、号码和有效期。也可以勾选“平铺整张图”提高防护力。")],
))

P.append(dict(
    slug="qrcode-generator", cat="qrcode", tool="qrcode", params={},
    name="二维码生成器", short="免费、不过期",
    h1="在线二维码生成器（免费、不过期）",
    title="在线二维码生成器_免费生成二维码图片 - 图小盒",
    desc="免费在线生成二维码，支持网址和任意文字，可调尺寸与颜色，下载高清 PNG，内容本地生成不过期。",
    lede="输入内容实时生成，可选尺寸和配色，下载 PNG，没有任何有效期限制。",
    body="""<p>把网址、文本、联系方式变成二维码，贴在物料上、发到群里都能扫。二维码直接根据内容生成，是静态码，不经过第三方短链，不存在“用几个月就失效”的问题。</p>
<p>支持 256 / 512 / 1024 像素三种导出尺寸，可自定义前景色和背景色。内容只在你本机编码，不会被记录或发送到任何服务器。</p>""",
    faqs=[("能生成带 Logo 的二维码吗？", "当前版本生成纯码；需要居中 Logo 可以用其他工具合成，注意不要遮挡三个定位角。")],
))
P.append(dict(
    slug="qrcode-url", cat="qrcode", tool="qrcode", params={},
    name="网址二维码", short="链接一键变码",
    h1="网址转二维码",
    title="网址生成二维码_把链接转成二维码 - 图小盒",
    desc="把网址链接生成二维码图片，免费、不过期、可下载高清 PNG，本地生成无追踪。",
    lede="把活动页、菜单、个人主页链接粘贴进来，立即得到二维码。",
    body="""<p>把活动页、菜单、微信号链接粘贴进来就能生成二维码，支持 256 到 1024 像素导出。二维码内容就是你的原始网址，不会被替换或劫持。</p>
<p>网址越长二维码点阵越密，打印物料时建议选 512 像素以上，并保留四周白边。</p>""",
    faqs=[("二维码指向的网址以后能改吗？", "这是静态码，内容固定。需要随时改链接的话，得用可编辑的短链服务，但那类二维码依赖第三方，存在停服失效风险。")],
))

P.append(dict(
    slug="image-to-base64", cat="base64", tool="base64", params={"mode": "encode"},
    name="图片转 Base64", short="一键复制 data URL",
    h1="图片转 Base64 编码（在线、即时）",
    title="图片转Base64_在线图片编码_data URL - 图小盒",
    desc="在线把图片转换成 Base64 编码，支持 PNG/JPG/WebP，一键复制 data URL，本地处理不上传。",
    lede="选择图片即得完整 data URL，也可只复制纯 Base64。",
    body="""<p>写 HTML、CSS 内联图标、JSON 配置时，经常需要把图片变成一段 Base64 文本。选择图片即可得到完整的 data URL，也可以勾选“只复制纯 Base64”去掉前缀。</p>
<p>编码在本地完成，不上传。注意 Base64 会让体积增加约 33%，只适合小图标、占位图等小文件。</p>""",
    faqs=[("怎么在 HTML 里使用？", "直接写 &lt;img src=\"data:image/png;base64,xxxx\"&gt;，图片会随页面一起加载，不额外发请求。")],
))
P.append(dict(
    slug="base64-to-image", cat="base64", tool="base64", params={"mode": "decode"},
    name="Base64 转图片", short="粘贴还原成图",
    h1="Base64 转图片（在线解析预览）",
    title="Base64转图片_在线Base64解码还原图片 - 图小盒",
    desc="粘贴 Base64 字符串或 data URL，在线还原成图片并下载，支持 PNG/JPG/WebP/GIF，本地解析。",
    lede="粘贴一段 Base64，还原成图片，预览、下载都行。",
    body="""<p>拿到一段 Base64 看不懂是什么图？粘贴进来就能还原成图片并预览、下载。支持完整的 data URL 或纯 Base64 字符串，自动识别 PNG / JPG / WebP / GIF。</p>
<p>解析只在浏览器本地进行，内容不会上传到服务器。</p>""",
    faqs=[("为什么解析失败？", "最常见的原因是复制不完整。请从开头复制到结尾，工具会自动忽略中间的空白字符。")],
))

P.append(dict(
    slug="exif-viewer", cat="exif", tool="exif", params={"mode": "view"},
    name="图片 EXIF 查看", short="时间 / 设备 / GPS",
    h1="查看图片 EXIF 信息（拍摄时间 / 设备 / GPS）",
    title="查看图片EXIF_照片拍摄信息与GPS查询 - 图小盒",
    desc="在线查看照片 EXIF 信息，包括相机型号、拍摄时间、GPS 位置、曝光参数等，本地读取不上传。",
    lede="照片里藏着拍摄时间、设备型号，甚至精确坐标——发图前看一眼。",
    body="""<p>手机拍的原图里藏着很多信息：什么设备拍的、几点拍的、甚至精确的经纬度。选择照片即可查看，尤其建议在发图前检查一下有没有带 GPS 定位。</p>
<p>读取完全在本地完成，照片不会上传。查出隐私信息后，可以直接到“图片去 EXIF”页面一键清除。</p>""",
    faqs=[("截图有 EXIF 吗？", "通常没有。截图是重新生成的图片，不包含拍摄信息；只有相机和手机直接拍的原图才有。")],
))
P.append(dict(
    slug="remove-exif", cat="exif", tool="exif", params={"mode": "strip"},
    name="图片去 EXIF", short="清除定位与设备信息",
    h1="一键去除图片 EXIF / GPS 隐私信息",
    title="图片去EXIF_在线清除照片GPS位置信息 - 图小盒",
    desc="在线清除照片的 EXIF、GPS 定位与设备信息，批量处理，本地重编码不上传，免费。",
    lede="发到二手平台、租房网站前，先把拍摄时间和定位清掉。",
    body="""<p>把原图发到二手平台、租房网站或社交平台前，最好先清除拍摄信息，避免暴露住址、行程或设备。工具会把图片重新编码，只保留画面本身，元数据全部丢弃。</p>
<p>支持批量处理：一次选多张，全部清理后打包下载。原文件不会被修改。</p>""",
    faqs=[("清除后还是原图吗？", "不是原始文件了，但画质几乎无损（JPEG 质量 92%），肉眼难以分辨。")],
))

P.append(dict(
    slug="grid-split", cat="grid", tool="grid", params={"rows": "3"},
    name="九宫格切图", short="朋友圈 / 小红书排版",
    h1="九宫格切图（朋友圈 / 小红书多图排版）",
    title="九宫格切图_在线把一张图切成九宫格 - 图小盒",
    desc="在线把一张图切成 3×3 九宫格，自动居中裁剪为正方形，支持打包下载，免费本地处理。",
    lede="一张图切成 9 张，自动取中间正方形，打包 ZIP 下载。",
    body="""<p>想把一张大图发成九宫格？选择图片后会自动取中央正方形区域，并在浏览器里切成 9 张，可以逐张下载或打包成 ZIP。也支持四宫格和十六宫格。</p>
<p>切图在本地完成，不会上传图片。发朋友圈时按文件名 1-9 的顺序依次选择，展示顺序就不会乱。</p>""",
    faqs=[("原图不是正方形会怎样？", "会取画面中央最大的正方形区域再切分；如果主体不在中间，建议先裁剪一下再切。")],
))


P.append(dict(
    slug="id-photo-studio", cat="idphoto", tool="studio", params={}, layout="studio",
    name="证件照工作台", short="换底色 / 改尺寸 / 美化 / 排版照",
    h1="证件照工作台：换底色、改尺寸、美化、排版照一站式制作",
    title="证件照工作台_证件照换底色/改尺寸/排版照在线制作 - 图小盒",
    desc="在线证件照工作台：一寸、二寸、身份证、护照、结婚证等 40 多种规格模板，白底/蓝底/红底与渐变一键换底色，亮度对比度精修，5 寸 / 6 寸相纸排版，浏览器本地处理不上传。",
    lede="打开一张照片，在同一个工作台里换底色、按报名规格裁剪、轻度精修，还能排成 5 寸 / 6 寸相纸整版。照片不上传，保存无水印。",
    body="""<p>证件照工作台把做证件照最常用的四件事放到同一块画布上：换底色、改尺寸、美化、排版照。左侧选工具，中间实时预览，右上角一键保存；所有处理都在浏览器本地完成，适合处理身份证、护照、结婚证这类敏感照片。</p>
<h2>换底色：白底、蓝底、红底与渐变</h2>
<p>内置纯白、天蓝、证件蓝、纯红、藏青等常用底色，也有 6 种渐变和自定义取色。背景识别只替换与照片边缘相连、颜色接近的区域，并在发丝边缘做软透明与去色边处理；如果浅色衣服被误换，可以调低“颜色容差”，或点击“点击照片取色”在照片背景上重新取样。</p>
<h2>改尺寸：40 多种报名规格</h2>
<p>按普通寸照、近期热门、学历考试、公务员、医药卫生、职业资格、IT 认证、身份证件、旅游签证、图像采集分类整理了一寸、二寸、身份证 358×441（350 dpi）、护照 / 港澳台通行证 390×567、结婚证 626×413、离婚证 413×626 等常用规格；也可以自定义宽高（像素 / 毫米 / 英寸）并保存为“我的尺寸”。选中规格后画布按对应比例裁剪，保存时自动写入 DPI。</p>
<h2>美化与排版照</h2>
<p>“一键精修”只做轻度提亮、增加对比与饱和度，不改变脸型和五官；“排版照”支持 5 寸、6 寸相纸和自定义相纸，自动计算行列（5 寸相纸排一寸照为 4 × 2 共 8 张），输出 300 dpi 整版 JPG，可直接送冲印。</p>
<h2>操作方式</h2>
<ul>
<li>在画布内拖动调整人物位置，滚轮或右下角 ± 缩放，双击画布复位；按住“对比原图”可以查看未处理的照片。</li>
<li>所有处理在浏览器本地完成，保存的照片不带水印，原图不会被修改；手机上功能栏变为横向标签，设置面板从底部弹出。</li>
</ul>
<p>不确定某个证件对头部比例、背景色或文件大小的要求，可以先看 <a href="/id-photo-specs/">证件照规格图例</a> 对照参考线自检；只需要简单换底色也可以用 <a href="/id-photo-bg-color/">证件照换底色</a>。</p>""",
    faqs=[
        ("工作台支持哪些证件规格？", "覆盖一寸、小一寸、大一寸、二寸、小二寸、大二寸等普通寸照，以及身份证、社保卡、护照、港澳台通行证、结婚证、离婚证、教师资格证、公务员考试、医师/护士资格、计算机等级考试、英语四六级、普通话、泰国/新加坡/申根/美国签证、大学生图像采集等 40 多种规格；也可以自定义宽高。"),
        ("换底色后背景边缘自然吗？", "工具会先识别与画面边缘相连的背景区域，对人物边缘按颜色差异做软透明，并把旧背景残留在发丝上的颜色去掉，再合成新底色。背景越干净、衣服与背景反差越大，效果越好。"),
    ],
))

P.append(dict(
    slug="id-photo-specs", cat="idphoto", tool="idguide", params={"doc": "idcard"},
    name="证件照规格图例", short="身份证 / 护照 / 通行证 / 结婚证",
    h1="证件照规格图例：身份证、护照、港澳台通行证、结婚证照片要求",
    title="证件照尺寸规格图例_身份证/护照/港澳通行证/结婚证照片要求 - 图小盒",
    desc="整理居民身份证、普通护照、往来港澳通行证、往来台湾通行证、结婚证、离婚证的证件照尺寸、像素、背景色与文件大小要求，配比例图例与上传自检，本地处理不上传。",
    lede="每种证件要多大、什么底色、头占多少、文件多大，一图看清；还能上传现有照片自动检查是否符合。",
    body="""<p>办身份证、护照、港澳台通行证、结婚证或离婚证时，照片不合格是最常见的“白跑一趟”。这张页面把公安、移民管理、民政部门公开的证件照规格整理成一张可切换的图例：每种证件需要多少毫米、多少像素、什么底色、头部占多大、文件控制在多少 KB，一屏看清；还可以上传你手头的照片，自动检查比例、像素、文件大小和背景色是否对得上。</p>
<h2>各类证件照规格速查表</h2>
<div class="table-wrap"><table class="spec-table">
<thead><tr><th>证件类型</th><th>相片尺寸</th><th>像素 / 分辨率</th><th>背景</th><th>文件与份数</th><th>主要依据</th></tr></thead>
<tbody>
<tr><td><b>居民身份证</b></td><td>26 × 32 mm</td><td>358 × 441 px · 350 dpi</td><td>纯白、无边框</td><td>JPEG，一般 14–20 KB（部分系统放宽到 30 KB）</td><td>GA/T 461—2019《居民身份证制证用数字相片技术要求》</td></tr>
<tr><td><b>普通护照</b></td><td>33 × 48 mm</td><td>390 × 567 px · 300 dpi</td><td>均匀白色</td><td>JPEG，一般 30–80 KB</td><td>国家移民管理局《出入境证件相片照相指引》</td></tr>
<tr><td><b>往来港澳通行证</b></td><td>33 × 48 mm</td><td>390 × 567 px · 300 dpi</td><td>均匀白色（部分窗口接受淡蓝色）</td><td>JPEG，一般 30–80 KB</td><td>同上（出入境证件统一标准）</td></tr>
<tr><td><b>往来台湾通行证</b></td><td>33 × 48 mm</td><td>390 × 567 px · 300 dpi</td><td>均匀白色 / 浅灰 / 淡蓝</td><td>JPEG，一般 30–80 KB</td><td>同上（出入境证件统一标准）</td></tr>
<tr><td><b>结婚证</b>（双方合影）</td><td>53 × 35 mm（横版）</td><td>约 626 × 413 px · 300 dpi</td><td>单一红底</td><td>纸质 2 寸合影 3 张</td><td>民政部《婚姻登记工作规范》及各地婚姻登记证件照规范</td></tr>
<tr><td><b>离婚证</b>（本人单人）</td><td>35 × 53 mm（竖版）</td><td>约 413 × 626 px · 300 dpi</td><td>单一底色，多数要求红底</td><td>纸质 2 寸单人照，双方各 2 张</td><td>同上</td></tr>
</tbody></table></div>
<p>说明：结婚证、离婚证以纸质照片现场提交为主，像素数按 300 dpi 冲印换算仅供参考；各地婚姻登记处对底色、头部比例的执行可能略有差异，部分地方允许离婚证使用蓝底，办理前建议向当地受理机关确认。</p>
<h2>证件照通用拍摄要求</h2>
<ul>
<li><b>时间与真实性：</b>近 6 个月内拍摄的彩色正面免冠照，人脸清晰、神态自然，不使用合成照、翻拍照，不建议美颜修图。</li>
<li><b>着装：</b>不穿制式服装，不穿白色或浅色上衣（身份证、出入境证件尤其注意）；不穿露肩或吊带上衣办理婚姻登记照片。</li>
<li><b>五官与饰品：</b>头发不遮挡眉毛、露出双耳；不戴帽子、头巾、耳环项链；常戴眼镜者应配戴眼镜，镜片不得有色、不得反光或遮挡眼睛。</li>
<li><b>背景：</b>身份证、出入境证件为均匀白色；结婚证为红色；背景要干净无阴影，不能有墙面裂缝、衣架、他人入镜。</li>
</ul>
<h2>自检与换底色</h2>
<p>在上方选好证件类型后，上传一张照片，工具会在本机检查画面比例、最低像素、文件大小和背景色，并把参考线叠在照片上，方便你直接看出头部大小和位置是否合适。背景颜色不符，可以到 <a href="/id-photo-bg-color/">证件照换底色</a> 一键换成白底、蓝底或红底，并按对应规格输出尺寸与 DPI；需要纯手工微调时也可以用 <a href="/resize-image/">图片改尺寸</a>。</p>""",
    faqs=[
        ("身份证照片一定要 358×441 像素吗？", "按 GA/T 461—2019，制证用数字相片规格为 358 × 441 像素、350 dpi、白色背景；线上采集系统通常会自动裁剪，但如果要求你自行上传，就按这个规格准备。"),
        ("结婚证照片可以自己拍吗？", "可以自己拍，但需满足双方近期半身免冠同版合影、红底、头部约占画面 2/3、不穿露肩或吊带上衣等要求；建议找照相馆或用三脚架拍摄，避免合成照和浓妆照。"),
    ],
))

P.append(dict(
    slug="id-photo-bg-color", cat="idphoto", tool="bgcolor", params={},
    name="证件照换底色", short="白底 / 蓝底 / 红底一键换",
    h1="证件照换底色：白底、蓝底、红底在线更换",
    title="证件照换底色_在线更换白底蓝底红底_免费 - 图小盒",
    desc="在线给证件照更换背景色，支持白底、蓝底、红底、浅灰、淡蓝等常用颜色与自定义颜色，可按身份证、护照、港澳通行证、结婚证等规格输出尺寸与 DPI，浏览器本地处理不上传。",
    lede="上传证件照，点一下换成白底 / 蓝底 / 红底，还能按身份证、护照、通行证、结婚证的规格输出尺寸和 DPI。",
    body="""<p>报名系统要求蓝底、身份证要求白底、结婚登记要求红底——手头只有一种底色的照片怎么办？这个工具可以给证件照一键换底色，支持白底、证件蓝、深蓝、证件红、深红、淡蓝、浅灰等常用颜色，也可以用调色盘自选任意颜色。</p>
<p>换底时不是简单地把白色覆盖上去：工具会从照片边缘识别背景区域，按颜色容差做边缘羽化，并把旧背景残留在发丝上的颜色“净化”掉，让换完的底色更自然。如果衣服颜色和背景太接近（比如白底配白衬衫），可以调低容差，或在原图上点一下背景重新取色。</p>
<h2>常见证件照底色要求</h2>
<ul>
<li><b>白底：</b>居民身份证（358×441 px，350 dpi）、普通护照、往来港澳通行证、往来台湾通行证（390×567 px，300 dpi），以及各类考试报名、简历证件照。</li>
<li><b>红底：</b>结婚证（双人合影，53×35 mm，横版）、多数地区的离婚证（单人，35×53 mm，竖版）；部分地区离婚证也接受蓝底，以当地要求为准。</li>
<li><b>蓝底：</b>部分单位入职、社保卡、简历照等常用；深蓝、天蓝可按接收方要求调整。</li>
</ul>
<p>选定“证件规格”后，工具会按对应像素裁剪输出，并把打印分辨率（DPI）写入 JPEG 文件：身份证 350 dpi，其余常用规格 300 dpi，方便打印店按对应毫米尺寸冲印。不确定自己的照片是否达标，可以先用 <a href="/id-photo-specs/">证件照规格图例</a> 对照参考线自检。</p>
<h2>使用提示</h2>
<ul>
<li>原图背景越干净、人物衣着与背景颜色反差越大，换底效果越好；建议穿深色有领上衣拍白底/蓝底证件照。</li>
<li>按规格输出时采用居中裁剪，头部不在画面中间的照片建议先用 <a href="/resize-image/">图片改尺寸</a> 或手机相册裁正，再来换底色。</li>
<li>全部处理都在本机浏览器完成，证件照不会上传到任何服务器，适合处理身份证、护照这类敏感照片。</li>
</ul>""",
    faqs=[
        ("换底后如何输出身份证要求的 358×441、350 dpi？", "在上方“输出规格”里选“身份证 · 358×441”，背景选白底，工具会自动按该像素居中裁剪，并在导出 JPEG 中写入 350 dpi 的打印分辨率。"),
        ("可以一次换多张吗？", "当前版本一次处理一张，方便实时预览和微调；批量换底色可以每张几秒钟完成。"),
    ],
))

# ---------------------------------------------------------------- HTML 片段
PAGES = P
def esc(s):
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def head_html(title, desc, path, jsonld=None):
    parts = [
        "<!doctype html>",
        '<html lang="zh-CN">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
        f"<title>{esc(title)}</title>",
        f'<meta name="description" content="{esc(desc)}">',
        '<meta name="theme-color" content="#F4F3EE">',
        '<meta name="color-scheme" content="light">',
        '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">',
        '<link rel="stylesheet" href="/assets/style.css">',
    ]
    if SITE_URL:
        parts.append(f'<link rel="canonical" href="{SITE_URL}{path}">')
        parts.append(f'<meta property="og:url" content="{SITE_URL}{path}">')
    parts.append(f'<meta property="og:title" content="{esc(title)}">')
    parts.append(f'<meta property="og:description" content="{esc(desc)}">')
    parts.append('<meta property="og:type" content="website">')
    parts.append(f'<meta property="og:site_name" content="{SITE_NAME}">')
    parts.append('<meta name="twitter:card" content="summary">')
    if GOOGLE_VERIFY:
        parts.append(f'<meta name="google-site-verification" content="{esc(GOOGLE_VERIFY)}">')
    if BAIDU_VERIFY:
        parts.append(f'<meta name="baidu-site-verification" content="{esc(BAIDU_VERIFY)}">')
    if ADSENSE_CLIENT:
        parts.append(f'<meta name="google-adsense-account" content="{esc(ADSENSE_CLIENT)}">')
        parts.append(
            f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={esc(ADSENSE_CLIENT)}" crossorigin="anonymous"></script>'
        )
    if CF_BEACON_TOKEN:
        parts.append(
            "<script defer src=\"https://static.cloudflareinsights.com/beacon.min.js\" data-cf-beacon='{\"token\": \"" + esc(CF_BEACON_TOKEN) + "\"}'></script>"
        )
    if jsonld:
        parts.append('<script type="application/ld+json">' + json.dumps(jsonld, ensure_ascii=False) + "</script>")
    parts.append("</head>")
    return "\n".join(parts)


LOGO_SVG = (
    '<span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none">'
    '<path d="M4 17l4.5-6 3.2 3.8L14 12l5 6v1.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19.5V17z" fill="#fff"/>'
    '<circle cx="16" cy="7" r="2.2" fill="#fff"/></svg></span>'
)


def header_html():
    nav = [("compress", "压缩"), ("convert", "格式转换"), ("resize", "改尺寸"), ("idphoto", "证件照"),
           ("watermark", "加水印"), ("qrcode", "二维码"), ("base64", "Base64"), ("exif", "去EXIF"), ("grid", "切图")]
    nav_html = "".join(f'<a href="/#{cid}">{label}</a>' for cid, label in nav)
    return (
        '<header class="site-header"><div class="container header-inner">'
        f'<a class="logo" href="/">{LOGO_SVG}{SITE_NAME}</a>'
        f'<nav class="site-nav" aria-label="工具分类">{nav_html}</nav>'
        "</div></header>"
    )


def footer_html():
    tool_links = [("compress-image", "图片压缩"), ("convert-image", "格式转换"), ("id-photo-studio", "证件照工作台"), ("id-photo-bg-color", "证件照换底色"),
                  ("id-photo-specs", "证件照规格图例"), ("add-watermark", "加水印"), ("qrcode-generator", "二维码生成"), ("remove-exif", "去除 EXIF")]
    more_links = [("compress-batch", "批量压缩"), ("grid-split", "九宫格切图"), ("id-photo-1inch", "一寸照片")]
    tools_html = "".join(f'<a href="/{slug}/">{label}</a>' for slug, label in tool_links)
    more_html = "".join(f'<a href="/{slug}/">{label}</a>' for slug, label in more_links)
    return (
        '<footer class="site-footer"><div class="container">'
        '<div class="foot-grid">'
        f'<div class="foot-brand"><a class="logo" href="/">{LOGO_SVG}{SITE_NAME}</a>'
        "<p>所有图片都在你的浏览器本地处理，不上传服务器。免费、免注册、无次数限制。</p></div>"
        f'<div class="foot-col"><b>常用工具</b>{tools_html}</div>'
        f'<div class="foot-col"><b>更多</b>{more_html}<a href="/about/">关于我们</a><a href="/privacy/">隐私说明</a>'
        f'<a href="mailto:{esc(CONTACT_EMAIL)}">联系邮箱</a></div>'
        "</div>"
        f'<div class="foot-bottom"><span>© 2026 {SITE_NAME} · 图片本地处理，不上传服务器</span>'
        f'<span>联系：<a href="mailto:{esc(CONTACT_EMAIL)}" style="color:inherit">{esc(CONTACT_EMAIL)}</a></span></div>'
        "</div></footer>"
    )


def ad_slot(name="mid"):
    if ADSENSE_CLIENT and ADSENSE_SLOT:
        return (
            f'<div class="ad-slot" data-ad="{name}">'
            f'<ins class="adsbygoogle" style="display:block" data-ad-client="{esc(ADSENSE_CLIENT)}" '
            f'data-ad-slot="{esc(ADSENSE_SLOT)}" data-ad-format="auto" data-full-width-responsive="true"></ins>'
            "<script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>"
        )
    return f'<div class="ad-slot" data-ad="{name}" aria-hidden="true"></div>'


# ---------------------------------------------------------------- 页面渲染
def render_studio_page(pg):
    """证件照工作台：全屏编辑器（studio.js 渲染）+ 页面下方说明与 FAQ（利于搜素与查阅）。"""
    path = f"/{pg['slug']}/"
    faqs = list(pg.get("faqs", [])) + TOOL_FAQ.get("studio", [])
    faq_html = "".join(f'<details><summary>{esc(q)}</summary><p>{a}</p></details>' for q, a in faqs)
    steps_html = "".join(f"<li>{esc(x)}</li>" for x in STEPS["studio"])
    jsonld = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": pg["name"] + " - " + SITE_NAME,
        "url": (SITE_URL + path) if SITE_URL else path,
        "applicationCategory": "MultimediaApplication",
        "operatingSystem": "Any (Web Browser)",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CNY"},
        "description": pg["desc"],
    }
    faq_ld = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a.replace("<p>", "").replace("</p>", "")}}
            for q, a in faqs
        ],
    }
    return "\n".join([
        head_html(pg["title"], pg["desc"], path, jsonld),
        '<body class="studio-page">',
        '<div id="studioApp" class="studio-shell"></div>',
        '<noscript><p style="padding:16px 20px;text-align:center">证件照工作台需要启用 JavaScript 才能运行，也可以先使用 <a href="/id-photo-bg-color/">证件照换底色</a> 或 <a href="/resize-image/">图片改尺寸</a>。</p></noscript>',
        '<article class="studio-guide"><div class="container">',
        f'<div class="crumb"><a href="/">首页</a> / <a href="/#idphoto">证件照</a> / {esc(pg["name"])}</div>',
        f'<h1>{esc(pg["h1"])}</h1>',
        f'<p class="lede">{esc(pg["lede"])}</p>',
        '<div class="content">',
        pg["body"],
        f'<h2>使用方法</h2><ol class="steps">{steps_html}</ol>',
        f'<h2>常见问题</h2><div class="faq">{faq_html}</div>',
        '</div>',
        '</div></article>',
        footer_html(),
        f'<script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>',
        '<script src="/assets/engine.js"></script>',
        '<script src="/assets/studio.js"></script>',
        '</body></html>',
    ])


def render_tool_page(pg):
    cat = CATS[pg["cat"]]
    path = f"/{pg['slug']}/"
    faqs = list(pg.get("faqs", [])) + TOOL_FAQ.get(pg["tool"], [])
    faq_html = "".join(
        f'<details><summary>{esc(q)}</summary><p>{a}</p></details>' for q, a in faqs
    )
    steps_html = "".join(f"<li>{esc(s)}</li>" for s in STEPS[pg["tool"]])
    same_cat = [x for x in PAGES if x["cat"] == pg["cat"] and x["slug"] != pg["slug"]]
    others = [x for x in PAGES if x["cat"] != pg["cat"]][:6]
    related = (same_cat + others)[:10]
    related_html = "".join(
        f'<a href="/{x["slug"]}/"><span class="side-ico" style="color:{CATS[x["cat"]]["hue"]};background:color-mix(in srgb,{CATS[x["cat"]]["hue"]} 13%,#fff)">{CATS[x["cat"]]["ico"]}</span>{esc(x["name"])}</a>'
        for x in related
    )
    LOCK_SVG = ('<span class="sp-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" '
                'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/>'
                '<path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>')

    jsonld = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": pg["name"] + " - " + SITE_NAME,
        "url": (SITE_URL + path) if SITE_URL else path,
        "applicationCategory": "MultimediaApplication",
        "operatingSystem": "Any (Web Browser)",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CNY"},
        "description": pg["desc"],
    }
    faq_ld = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a.replace("<p>", "").replace("</p>", "")}}
            for q, a in faqs
        ],
    }

    parts = [
        head_html(pg["title"], pg["desc"], path, jsonld),
        "<body data-tool=\"" + pg["tool"] + "\" data-params='" + esc(json.dumps(pg["params"], ensure_ascii=False)) + "'>",
        header_html(),
        '<main class="container">',
        '<div class="tool-layout">',
        '<div class="tool-main">',
        '<section class="page-head">',
        (f'<div class="crumb"><a href="/">首页</a> / {esc(pg["name"])}</div>' if cat["name"] == pg["name"] else
         f'<div class="crumb"><a href="/">首页</a> / <a href="/#{pg["cat"]}">{cat["name"]}</a> / {esc(pg["name"])}</div>'),
        f'<h1>{esc(pg["h1"])}</h1>',
        f'<p class="lede">{esc(pg["lede"])}</p>',
        "</section>",
        '<section class="app-card"><div id="app"></div></section>',
        ad_slot("mid"),
        '<article class="content">',
        pg["body"],
        f'<h2>使用方法</h2><ol class="steps">{steps_html}</ol>',
        f'<h2>常见问题</h2><div class="faq">{faq_html}</div>',
        "</article>",
        ad_slot("bottom"),
        "</div>",
        '<aside class="tool-side">',
        f'<section class="side-card related"><h2>相关工具</h2><div class="side-links">{related_html}</div></section>',
        f'<div class="side-card side-privacy">{LOCK_SVG}<div><b>图片不会离开你的设备</b>'
        f'<p>所有处理都在浏览器本地完成，不上传服务器。<a href="/privacy/">了解隐私说明</a></p></div></div>',
        "</aside>",
        "</div>",
        "</main>",
        footer_html(),
        f'<script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>',
        '<script src="/assets/engine.js"></script>',
        '<script src="/assets/tools.js"></script>',
        "</body></html>",
    ]
    return "\n".join(parts)


def card_html(pg):
    c = CATS[pg["cat"]]
    key = f'{pg["name"]} {pg["short"]} {pg["slug"]} {c["name"]}'
    return (
        f'<a class="tool-card" href="/{pg["slug"]}/" style="--cat:{c["hue"]}" data-k="{esc(key)}">'
        f'<span class="tool-ico">{c["ico"]}</span>'
        f'<span class="tc-body"><b>{esc(pg["name"])}</b><span>{esc(pg["short"])}</span></span>'
        "</a>"
    )


HOME_SEARCH_JS = """<script>
(function () {
  var input = document.getElementById('toolSearch');
  if (!input) return;
  var cards = Array.prototype.slice.call(document.querySelectorAll('.tool-card'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('.cat-section'));
  var empty = document.getElementById('searchEmpty');
  var clear = document.getElementById('searchClear');
  function apply() {
    var q = input.value.trim().toLowerCase();
    var total = 0;
    cards.forEach(function (c) {
      var hit = !q || (c.getAttribute('data-k') || '').toLowerCase().indexOf(q) > -1;
      if (hit) { c.removeAttribute('hidden'); total++; } else { c.setAttribute('hidden', ''); }
    });
    sections.forEach(function (s) {
      if (s.querySelector('.tool-card:not([hidden])')) { s.removeAttribute('hidden'); } else { s.setAttribute('hidden', ''); }
    });
    if (empty) { if (total > 0) { empty.setAttribute('hidden', ''); } else { empty.removeAttribute('hidden'); } }
    if (clear) { if (q) { clear.removeAttribute('hidden'); } else { clear.setAttribute('hidden', ''); } }
  }
  input.addEventListener('input', apply);
  input.addEventListener('search', apply);
  input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { input.value = ''; apply(); } });
  if (clear) clear.addEventListener('click', function () { input.value = ''; apply(); input.focus(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== input && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
      e.preventDefault(); input.focus();
    }
  });
})();
</script>"""


def render_home():
    sections = []
    for cid in CAT_ORDER:
        c = CATS[cid]
        items = [pg for pg in PAGES if pg["cat"] == cid]
        cards = "".join(card_html(pg) for pg in items)
        sections.append(
            f'<section class="cat-section" id="{cid}" style="--cat:{c["hue"]}">'
            f'<div class="cat-head"><h2>{c["name"]}</h2><small>{esc(c["desc"])}</small>'
            f'<span class="cat-count">{len(items)} 个工具</span></div>'
            f'<div class="tool-grid">{cards}</div></section>'
        )
    sections_html = "\n".join(sections)
    home_desc = "图小盒是免费在线图片工具箱：图片压缩、JPG/PNG/WebP 互转、改尺寸、证件照工作台（换底色/改尺寸/排版照）、证件照规格图例、加水印、二维码生成、Base64、去 EXIF、九宫格切图。全部在浏览器本地处理，图片不上传，免注册无限次。"
    jsonld = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": SITE_NAME,
        "url": SITE_URL or "/",
        "description": home_desc,
    }
    body = f"""<body>
{header_html()}
<main class="container">
  <section class="hero">
    <div class="hero-copy">
      <span class="hero-kicker">图片工具箱 · 本地处理</span>
      <h1>免费在线图片工具，<em>全部在本地处理</em></h1>
      <p class="lede">压缩、格式转换、改尺寸、证件照工作台、加水印、二维码、去 EXIF、九宫格切图——打开网页就能用，不用注册，<strong>图片不会被上传到任何服务器</strong>。</p>
      <form class="hero-search" id="heroSearchForm" role="search" onsubmit="return false">
        <label class="search-box" for="toolSearch">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="toolSearch" type="search" placeholder="搜索工具：压缩 / 证件照 / 换底色 / 排版照" autocomplete="off" enterkeyhint="search" aria-label="搜索工具">
          <button type="button" class="search-clear" id="searchClear" hidden aria-label="清空搜索">×</button>
        </label>
      </form>
      <div class="hero-badges"><span class="pill"><i></i>本地处理，不上传</span><span class="pill"><i></i>免注册，无次数限制</span><span class="pill"><i></i>支持批量与 ZIP 打包</span></div>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="art-card">
        <div class="art-file">身份证扫描件.png</div>
        <div class="art-mock"><div class="art-thumb"></div><div class="art-bars"><i></i><i style="width:64%"></i></div></div>
        <div class="art-progress"><span></span></div>
        <div class="art-stats"><div><b>659 KB</b><small>原始大小</small></div><span class="art-arrow">→</span><div><b class="ok">98 KB</b><small>压缩后 · -85%</small></div></div>
      </div>
      <span class="art-chip art-chip-a">本地处理，不上传</span>
      <span class="art-chip art-chip-b">JPG ⇄ PNG ⇄ WebP</span>
    </div>
  </section>
  {ad_slot("home")}
  {sections_html}
  <div class="search-empty" id="searchEmpty" hidden>
    <b>没有找到匹配的工具</b>
    <p>换个关键词试试，比如「压缩」「一寸」「水印」「二维码」。</p>
  </div>
  <article class="content home-about">
    <h2>为什么图片要放在本地处理？</h2>
    <p>大多数在线图片工具需要先把文件上传到服务器，处理完再下载。图小盒把这些步骤全部搬进浏览器：用 Canvas 和 Web Worker 在你的电脑、手机上直接完成压缩与转换。这意味着速度更快、没有排队，也没有次数限制，更重要的是——身份证、合同、证件照这类敏感图片不会离开你的设备。</p>
    <h2>常用工具推荐</h2>
    <ul>
      <li>证件照 / 报名系统限尺寸：<a href="/id-photo-studio/">证件照工作台</a>、<a href="/id-photo-specs/">证件照规格图例</a>、<a href="/id-photo-bg-color/">证件照换底色</a>、<a href="/id-photo-1inch/">一寸照片 295×413</a>、<a href="/compress-to-200kb/">压缩到 200KB</a></li>
      <li>发图前保护隐私：<a href="/remove-exif/">去除 EXIF 定位</a>、<a href="/id-card-watermark/">身份证照片加水印</a></li>
      <li>做网站 / 文章配图：<a href="/jpg-to-webp/">JPG 转 WebP</a>、<a href="/compress-image/">图片压缩</a>、<a href="/xiaohongshu-cover/">小红书封面</a></li>
    </ul>
    <h2>常见问题</h2>
    <div class="faq">
      <details><summary>需要注册或付费吗？</summary><p>不需要。所有工具免费使用，不强制注册，也不限制使用次数。</p></details>
      <details><summary>图片真的不会上传吗？</summary><p>是的。所有处理由浏览器内的 JavaScript 完成，页面不包含任何上传接口，断网也能正常使用。</p></details>
      <details><summary>导出图片会带水印吗？</summary><p>不会。除了你主动使用的“加水印”工具，其他工具导出的图片都不会添加任何水印。</p></details>
    </div>
  </article>
</main>
{footer_html()}
{HOME_SEARCH_JS}
<script type="application/ld+json">{json.dumps(jsonld, ensure_ascii=False)}</script>
</body></html>"""
    return head_html(f"{SITE_NAME} · {TAGLINE}", home_desc, "/", None) + "\n" + body


def render_simple(slug, title, h1, paragraphs, desc, related_links=True):
    path = f"/{slug}/"
    body_html = "".join(f"<p>{x}</p>" for x in paragraphs)
    links = ""
    if related_links:
        links = '<div class="related"><h2>开始使用工具</h2><div class="related-list">' + \
                "".join(f'<a href="/{pg["slug"]}/">{esc(pg["name"])}</a>' for pg in PAGES[:10]) + "</div></div>"
    html_doc = "\n".join([
        head_html(f"{title} - {SITE_NAME}", desc, path),
        "<body>",
        header_html(),
        '<main class="container narrow">',
        f'<section class="page-head"><div class="crumb"><a href="/">首页</a> / {esc(title)}</div><h1>{h1}</h1></section>',
        f'<article class="content">{body_html}{links}</article>',
        "</main>",
        footer_html(),
        "</body></html>",
    ])
    return html_doc


def write(rel_path, content):
    fp = SITE_DIR / rel_path
    fp.parent.mkdir(parents=True, exist_ok=True)
    fp.write_text(content, encoding="utf-8")
    _written.append(rel_path)


def _clean_previous():
    """只删除上一轮 manifest 记录过的生成文件，避免误删源码 / 素材 / 用户自己的文件。"""
    if not MANIFEST_PATH.exists():
        return
    try:
        prev = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except Exception:
        return
    for rel in prev:
        fp = SITE_DIR / rel
        if not fp.is_file():
            continue
        try:
            fp.unlink()
        except OSError:
            continue
        d = fp.parent
        while d != SITE_DIR and d.exists():
            try:
                if any(d.iterdir()):
                    break
                d.rmdir()
            except OSError:
                break
            d = d.parent


def main():
    global PAGES
    # 合并自动扩展页面（由 scripts/iterate.py 生成，可选）
    extra_file = DATA_DIR / "extra_pages.json"
    if extra_file.exists():
        try:
            extra = json.loads(extra_file.read_text(encoding="utf-8"))
            known = {p["slug"] for p in P}
            for e in extra:
                if e.get("slug") and e["slug"] not in known and e.get("tool") in STEPS:
                    if e.get("cat") not in CATS:
                        e["cat"] = "compress"
                    e.setdefault("params", {})
                    e.setdefault("short", "在线工具")
                    e.setdefault("lede", e.get("desc", ""))
                    e.setdefault("body", f"<p>{e.get('desc', '')}</p><p>处理过程全部在浏览器本地完成，不上传图片，免费使用。</p>")
                    e.setdefault("faqs", [])
                    P.append(e)
        except Exception as exc:  # noqa
            print("[warn] extra_pages.json 解析失败，已忽略:", exc)
    PAGES = P
    # 清理上一轮生成的页面（manifest 记录制，源码 / assets 不受影响）
    _clean_previous()

    # 首页
    write("index.html", render_home())
    # 工具页
    for pg in PAGES:
        if pg.get("layout") == "studio":
            write(f"{pg['slug']}/index.html", render_studio_page(pg))
        else:
            write(f"{pg['slug']}/index.html", render_tool_page(pg))
    # 关于 / 隐私
    write("about/index.html", render_simple(
        "about", "关于图小盒", "关于图小盒",
        [
            f"图小盒（{SITE_EN}）是一个免费的在线图片工具箱：所有功能都在浏览器本地完成，图片不会被上传到任何服务器。",
            "我们相信“工具应该即开即用”。所以这里没有强制注册、没有下载客户端、没有每日次数限制，也没有导出水印。",
            "目前提供的工具包括：图片压缩、格式转换、尺寸调整、证件照工作台（换底色 / 改尺寸 / 美化 / 排版照）、证件照规格图例与换底色、证件照/封面尺寸、加水印、二维码生成、Base64 编码、EXIF 查看与清除、九宫格切图。",
            f"如果你有建议或合作意向，欢迎联系：{CONTACT_EMAIL}",
        ],
        "关于图小盒：免费在线图片工具箱，全部在浏览器本地处理，图片不上传。",
    ))
    write("privacy/index.html", render_simple(
        "privacy", "隐私说明", "隐私说明",
        [
            "图小盒的核心原则只有一条：你的图片不会被上传。所有图片处理（压缩、格式转换、尺寸裁剪、证件照工作台、证件照换底色与规格自检、加水印、EXIF 读取与清除、Base64 编解码、九宫格切图、二维码生成）都在你自己的浏览器中完成，文件不会发送到我们的服务器，也不会被保存。",
            "本网站不设置登录、不收集姓名手机号。页面可能使用第三方统计（如 Cloudflare Web Analytics）与广告服务（如 Google AdSense）：这些第三方可能通过 Cookie 收集访问量、浏览器类型、粗略地区等匿名信息，用于统计与展示广告，其数据处理受对应第三方的隐私政策约束。",
            "页面内使用的二维码生成、九宫格切图等开源库从公共 CDN（jsDelivr）加载，加载时会建立网络连接，这属于正常的静态资源访问。",
            f"如有隐私相关疑问，请联系：{CONTACT_EMAIL}。",
        ],
        "图小盒隐私说明：图片全部在浏览器本地处理，不上传服务器。",
    ))
    # 404
    write("404.html", "\n".join([
        head_html(f"页面不存在 - {SITE_NAME}", "页面不存在", "/404.html"),
        "<body>", header_html(),
        '<main class="container narrow"><section class="page-head notfound"><h1>页面走丢了</h1><p class="lede">你访问的页面不存在或已移动，去首页看看所有工具吧。</p><p style="margin-top:20px"><a class="btn btn-primary" href="/">返回首页</a></p></section></main>',
        footer_html(), "</body></html>",
    ]))

    # sitemap / robots
    if SITE_URL:
        urls = [("/", "1.0")] + [(f"/{pg['slug']}/", "0.8") for pg in PAGES] + [("/about/", "0.3"), ("/privacy/", "0.3")]
        sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
        for u, pr in urls:
            sm.append(f"<url><loc>{SITE_URL}{u}</loc><changefreq>weekly</changefreq><priority>{pr}</priority></url>")
        sm.append("</urlset>")
        write("sitemap.xml", "\n".join(sm))
        write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE_URL}/sitemap.xml\n")
    else:
        (SITE_DIR / "robots.txt").write_text("User-agent: *\nAllow: /\n", encoding="utf-8")
        print("[warn] 未设置 SITE_URL，已跳过 sitemap.xml 与 canonical 输出。上线前请用 SITE_URL=https://你的域名 重新生成。")

    # ads.txt
    if ADSENSE_CLIENT and "-" in ADSENSE_CLIENT:
        pub = ADSENSE_CLIENT.split("-", 1)[1]
        write("ads.txt", f"google.com, {pub}, DIRECT, f08c47fec0942fa0\n")
    # IndexNow key 文件
    if INDEXNOW_KEY:
        write(f"{INDEXNOW_KEY}.txt", INDEXNOW_KEY)
    MANIFEST_PATH.write_text(json.dumps(sorted(set(_written)), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"[ok] 已生成 {len(PAGES) + 4} 个页面 → {SITE_DIR}")


if __name__ == "__main__":
    main()