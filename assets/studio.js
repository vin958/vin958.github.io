/* 图小盒 · 证件照工作台（/id-photo-studio/）
 * 全屏工作台：换底色 / 改尺寸 / 美化 / 排版照。
 * 所有处理（背景识别、裁剪、调色、排版、编码）都在浏览器本地完成，不上传。
 */
(function () {
  'use strict';
  var IT = window.IT, h = IT && IT.h;
  var app = document.getElementById('studioApp');
  if (!app || !IT) return;

  /* ---------------- 图标 ---------------- */
  var LOGO = '<span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 17l4.5-6 3.2 3.8L14 12l5 6v1.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19.5V17z" fill="#fff"/><circle cx="16" cy="7" r="2.2" fill="#fff"/></svg></span>';
  var ICON = {
    bg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 16.5l5-5 4 4 3-3 6 6"/><circle cx="8.5" cy="8.5" r="1.6"/></svg>',
    size: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/></svg>',
    beauty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M18.5 14.5l1 2.7 2.5.8-2.5 1-1 2.7-1-2.7-2.5-1 2.5-.8z"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="1.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.2"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
  };

  /* ---------------- 数据 ---------------- */
  var SWATCHES = [
    { id: 'orig', name: '原图', kind: 'orig' },
    { id: 'transparent', name: '透明', kind: 'transparent' },
    { id: 'white', name: '白底', kind: 'solid', c1: '#ffffff' },
    { id: 'sky', name: '天蓝', kind: 'solid', c1: '#5bb8f5' },
    { id: 'blue', name: '蓝底', kind: 'solid', c1: '#3e8bd9' },
    { id: 'red', name: '红底', kind: 'solid', c1: '#ff0000' },
    { id: 'navy', name: '藏青', kind: 'solid', c1: '#1f4e79' },
    { id: 'g1', name: '浅蓝渐变', kind: 'grad', c1: '#9cd3ff', c2: '#eaf6ff' },
    { id: 'g2', name: '酒红渐变', kind: 'grad', c1: '#7b0f1e', c2: '#f6dcdc' },
    { id: 'g3', name: '灰渐变', kind: 'grad', c1: '#9ea4ac', c2: '#f4f5f6' },
    { id: 'g4', name: '蓝渐变', kind: 'grad', c1: '#0b4c8c', c2: '#2f8de0' },
    { id: 'g5', name: '红渐变', kind: 'grad', c1: '#e02020', c2: '#ffd9d6' },
    { id: 'g6', name: '浅灰渐变', kind: 'grad', c1: '#b9bdc3', c2: '#f7f8f9' }
  ];

  var SIZE_CATS = [
    { cat: '普通寸照', items: [
      { id: 'one', name: '一寸', w: 295, h: 413, mmW: 25, mmH: 35 },
      { id: 'small1', name: '小一寸', w: 260, h: 378, mmW: 22, mmH: 32 },
      { id: 'big1', name: '大一寸', w: 390, h: 567, mmW: 33, mmH: 48 },
      { id: 'two', name: '二寸', w: 413, h: 579, mmW: 35, mmH: 49 },
      { id: 'small2', name: '小二寸', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'big2', name: '大二寸', w: 413, h: 626, mmW: 35, mmH: 53 }
    ]},
    { cat: '近期热门', items: [
      { id: 'hot_idcard', name: '身份证', w: 358, h: 441, mmW: 26, mmH: 32, dpi: 350, bg: '#ffffff', note: '居民身份证：26 × 32 mm · 358 × 441 px · 350 dpi · 纯白背景；不穿白色或浅色上衣，露出双耳。' },
      { id: 'hot_social', name: '社保卡', w: 358, h: 441, mmW: 26, mmH: 32, dpi: 350, bg: '#ffffff', note: '社保卡：358 × 441 px · 白底，无回执，具体要求以当地社保经办机构为准。' },
      { id: 'hot_passport', name: '中国护照', w: 390, h: 567, mmW: 33, mmH: 48, bg: '#ffffff', note: '普通护照：33 × 48 mm · 390 × 567 px · 300 dpi · 均匀白底；不穿浅色上衣，不戴帽饰。' },
      { id: 'hot_college', name: '大学生图像采集', w: 480, h: 640, mmW: 41, mmH: 54, note: '大学生图像采集：480 × 640 px · 41 × 54 mm，背景色以学校通知为准。' },
      { id: 'hot_teacher', name: '教师资格证', w: 360, h: 480, mmW: 30, mmH: 41, bg: '#ffffff', note: '教师资格证：360 × 480 px · 30 × 41 mm，请选白色背景并穿深色衣服。' },
      { id: 'hot_one', name: '一寸（考试报名）', w: 295, h: 413, mmW: 25, mmH: 35 }
    ]},
    { cat: '学历考试', items: [
      { id: 'gaokao', name: '高考报名（5寸）', w: 1050, h: 1499, mmW: 89, mmH: 127, note: '高考报名：1050 × 1499 px · 89 × 127 mm，高清大尺寸，按当地招办要求准备。' },
      { id: 'zikao', name: '成人自考', w: 480, h: 640, mmW: 41, mmH: 54 },
      { id: 'degree_en', name: '学位英语', w: 390, h: 567, mmW: 33, mmH: 48 },
      { id: 'putonghua', name: '普通话水平测试', w: 390, h: 567, mmW: 33, mmH: 48 },
      { id: 'cet_small', name: '英语四六级（144×192）', w: 144, h: 192, mmW: 12, mmH: 16, note: '英语四六级小尺寸：144 × 192 px，像素较小，上传后可能略显模糊。' },
      { id: 'cet_big', name: '英语四六级（大一寸）', w: 390, h: 567, mmW: 33, mmH: 48 }
    ]},
    { cat: '公务员', items: [
      { id: 'guokao', name: '国考报名（二寸）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'guokao_gz', name: '国考（贵州）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'guokao_hn', name: '国考（河南）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'guokao_sc', name: '国考（四川）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'sifa', name: '国家司法考试', w: 413, h: 626, mmW: 35, mmH: 53 }
    ]},
    { cat: '医药卫生', items: [
      { id: 'yishi', name: '执业医师资格报名', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'hushi', name: '护士资格证考试', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'chuji_hushi', name: '初级护师（小二寸）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'shegong', name: '社工证', w: 295, h: 413, mmW: 25, mmH: 35 }
    ]},
    { cat: '职业资格', items: [
      { id: 'teacher', name: '教师资格证', w: 360, h: 480, mmW: 30, mmH: 41, bg: '#ffffff', note: '教师资格证：360 × 480 px，白底，穿深色衣服。' },
      { id: 'teacher384', name: '教师资格证（384×512）', w: 384, h: 512, mmW: 33, mmH: 43, bg: '#ffffff' },
      { id: 'zhongji_kj', name: '中级会计职称考试', w: 295, h: 413, mmW: 25, mmH: 35 },
      { id: 'zhuce_kj', name: '注册会计师考试', w: 295, h: 413, mmW: 25, mmH: 35 }
    ]},
    { cat: 'IT认证', items: [
      { id: 'ncet', name: '计算机等级考试（小二寸）', w: 413, h: 532, mmW: 35, mmH: 45 },
      { id: 'computer', name: '计算机考试', w: 358, h: 441, mmW: 26, mmH: 32 },
      { id: 'computer_glasses', name: '计算机考试（请勿戴眼镜）', w: 390, h: 567, mmW: 33, mmH: 48, note: '计算机考试：390 × 567 px，请勿戴眼镜。' },
      { id: 'shanxi_ncet', name: '山西省计算机等级考试', w: 295, h: 413, mmW: 25, mmH: 35 }
    ]},
    { cat: '身份证件', items: [
      { id: 'idcard', name: '身份证', w: 358, h: 441, mmW: 26, mmH: 32, dpi: 350, bg: '#ffffff', note: '居民身份证：26 × 32 mm · 358 × 441 px · 350 dpi · 纯白背景；不穿白色或浅色上衣，露出双耳。' },
      { id: 'social', name: '社保卡', w: 358, h: 441, mmW: 26, mmH: 32, dpi: 350, bg: '#ffffff', note: '社保卡：358 × 441 px · 白底。' },
      { id: 'passport2', name: '中国护照', w: 390, h: 567, mmW: 33, mmH: 48, bg: '#ffffff', note: '普通护照：33 × 48 mm · 390 × 567 px · 300 dpi · 均匀白底。' },
      { id: 'hkmo', name: '港澳通行证', w: 390, h: 567, mmW: 33, mmH: 48, bg: '#ffffff', note: '往来港澳通行证：33 × 48 mm · 390 × 567 px · 白底（同出入境证件标准）。' },
      { id: 'tw', name: '台湾通行证', w: 390, h: 567, mmW: 33, mmH: 48, bg: '#ffffff', note: '往来台湾通行证：33 × 48 mm · 390 × 567 px · 白底（同出入境证件标准）。' },
      { id: 'marriage', name: '结婚证（横版）', w: 626, h: 413, mmW: 53, mmH: 35, bg: '#ff0000', note: '结婚证：53 × 35 mm 横版 · 约 626 × 413 px · 300 dpi · 单一红底；双人合影，头部约占画面 2/3。' },
      { id: 'divorce', name: '离婚证（竖版）', w: 413, h: 626, mmW: 35, mmH: 53, bg: '#ff0000', note: '离婚证：35 × 53 mm 竖版 · 约 413 × 626 px · 300 dpi · 多数地区红底（部分地区可蓝底），以当地为准。' }
    ]},
    { cat: '旅游签证', items: [
      { id: 'thai', name: '泰国签证（二寸）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'singapore', name: '新加坡签证（小二寸）', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'schengen', name: '申根签证', w: 413, h: 531, mmW: 35, mmH: 45 },
      { id: 'usa', name: '美国签证（2×2 英寸）', w: 600, h: 600, mmW: 51, mmH: 51, bg: '#ffffff', note: '美国签证：2 × 2 英寸 · 600 × 600 px · 白底。' }
    ]},
    { cat: '图像采集', items: [
      { id: 'college', name: '大学生图像采集', w: 480, h: 640, mmW: 41, mmH: 54 },
      { id: 'zikao2', name: '成人自考', w: 480, h: 640, mmW: 41, mmH: 54 },
      { id: 'gaokao2', name: '高考报名（5寸）', w: 1050, h: 1499, mmW: 89, mmH: 127 },
      { id: 'social2', name: '社保卡', w: 358, h: 441, mmW: 26, mmH: 32, dpi: 350, bg: '#ffffff' }
    ]}
  ];
  var ITEM_MAP = {};
  SIZE_CATS.forEach(function (c) { c.items.forEach(function (it) { ITEM_MAP[it.id] = it; }); });

  var PAPERS = [
    { id: 'p5', name: '5寸相纸', desc: '127 × 89 mm · 300 dpi' },
    { id: 'p6', name: '6寸相纸', desc: '152 × 102 mm · 300 dpi' },
    { id: 'custom', name: '其他尺寸', desc: '自定义相纸毫米尺寸' }
  ];

  /* ---------------- 状态 ---------------- */
  var S = {
    mode: 'photo',
    tab: 'bg',
    src: { img: null, file: null, w: 0, h: 0, W: 0, H: 0, data: null, origCanvas: null, seed: null, name: '' },
    fg: null, fgKey: '', comp: null, compKey: '',
    bg: SWATCHES[0],
    tol: 46, feather: 1,
    preset: { id: 'one', name: '一寸', w: 295, h: 413, mmW: 25, mmH: 35, dpi: 300 },
    transform: { scale: 1, u: 0, v: 0 },
    beauty: { b: 0, c: 0, s: 0 },
    print: { paperId: 'p5', customWmm: 100, customHmm: 150, customRows: false, rows: 2, cols: 4 },
    activeCat: '普通寸照',
    picking: false, compare: false, savedCustom: [],
    view: { FW: 300, FH: 420 }
  };

  /* ---------------- 小工具 ---------------- */
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function qs(sel) { return app.querySelector(sel); }
  function qsa(sel) { return Array.prototype.slice.call(app.querySelectorAll(sel)); }
  function hexToRgb(hex) {
    hex = String(hex || '').replace('#', '');
    if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    var n = parseInt(hex, 16);
    return isNaN(n) ? { r: 255, g: 255, b: 255 } : { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''); }
  function isMobile() { return window.matchMedia('(max-width: 820px)').matches; }
  var toastTimer = null;
  function toast(msg) {
    var el = qs('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2600);
  }
  function busy(on) { var el = qs('#busy'); if (el) el.hidden = !on; }

  /** 给 JPEG 写入 JFIF 打印分辨率（DPI）：有 JFIF 段则改写，没有则在 SOI 后插入 */
  function setJpegDpi(blob, dpi) {
    return blob.arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      if (b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return blob;
      var off = 2;
      while (off + 4 <= b.length) {
        if (b[off] !== 0xFF) break;
        var marker = b[off + 1];
        if (marker === 0xDA || marker === 0xD9) break;
        var len = (b[off + 2] << 8) | b[off + 3];
        if (marker === 0xE0 && b[off + 4] === 0x4A && b[off + 5] === 0x46 && b[off + 6] === 0x49 && b[off + 7] === 0x46 && b[off + 8] === 0x00) {
          b[off + 11] = 1;
          b[off + 12] = (dpi >> 8) & 255; b[off + 13] = dpi & 255;
          b[off + 14] = (dpi >> 8) & 255; b[off + 15] = dpi & 255;
          return new Blob([b], { type: 'image/jpeg' });
        }
        if (len < 2) break;
        off += 2 + len;
      }
      var jfif = [0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, (dpi >> 8) & 255, dpi & 255, (dpi >> 8) & 255, dpi & 255, 0x00, 0x00];
      var outB = new Uint8Array(b.length + jfif.length);
      outB.set([0xFF, 0xD8], 0);
      outB.set(jfif, 2);
      outB.set(b.subarray(2), 2 + jfif.length);
      return new Blob([outB], { type: 'image/jpeg' });
    });
  }

  /* ---------------- 搭建外壳 ---------------- */
  app.innerHTML = [
    '<div class="st-app" id="stApp">',
    '  <header class="st-top">',
    '    <div class="st-top-left">',
    '      <a class="logo st-logo" href="/">' + LOGO + '<span class="st-logo-text">图小盒</span></a>',
    '      <span class="st-crumb">证件照工作台</span>',
    '    </div>',
    '    <div class="st-seg" role="tablist" aria-label="制作模式">',
    '      <button type="button" role="tab" data-mode="photo" class="is-active" aria-selected="true">寸照</button>',
    '      <button type="button" role="tab" data-mode="print" aria-selected="false">排版照</button>',
    '    </div>',
    '    <div class="st-top-right">',
    '      <a class="st-link" href="/">全部工具</a>',
    '      <button type="button" class="st-btn st-btn-ghost" id="openBtn">打开新图</button>',
    '      <button type="button" class="st-btn st-btn-primary" id="saveBtnTop">保存</button>',
    '    </div>',
    '  </header>',
    '  <div class="st-body">',
    '    <nav class="st-rail" aria-label="编辑工具">',
    '      <button type="button" data-tab="bg">' + ICON.bg + '<span>换底色</span></button>',
    '      <button type="button" data-tab="size">' + ICON.size + '<span>改尺寸</span></button>',
    '      <button type="button" data-tab="beauty">' + ICON.beauty + '<span>美化</span></button>',
    '      <button type="button" data-tab="print">' + ICON.print + '<span>排版照</span></button>',
    '    </nav>',
    '    <div class="st-panel-mask" id="panelMask"></div>',
    '    <aside class="st-panel" id="stPanel" aria-label="工具面板">',
    '      <div class="st-panel-head"><b id="panelTitle">照片底色</b><button type="button" class="st-panel-close" id="panelClose">完成</button></div>',
    '      <div class="st-panel-body">',

    /* 换底色 */
    '        <section class="st-pane" data-pane="bg">',
    '          <div class="st-bg-grid" id="bgGrid"></div>',
    '          <div class="st-sec">',
    '            <div class="st-sec-title">边缘细节</div>',
    '            <label class="st-slider-row"><span>颜色容差</span><input type="range" id="tolRange" min="10" max="120" step="2" value="46"><em id="tolVal">46</em></label>',
    '            <label class="st-slider-row"><span>边缘羽化</span><input type="range" id="featherRange" min="0" max="3" step="1" value="1"><em id="featherVal">1 px</em></label>',
    '            <div class="st-btn-row"><button type="button" class="st-mini-btn" id="pickBtn">点击照片取色</button><button type="button" class="st-mini-btn" id="resetSeedBtn">恢复自动取色</button></div>',
    '            <p class="st-hint">换底只替换与背景颜色接近、且与画面边缘相连的区域。发丝或浅色衣服被误换时，调低容差，或点“点击照片取色”后在照片背景上点一下重新取样。</p>',
    '          </div>',
    '        </section>',

    /* 改尺寸 */
    '        <section class="st-pane" data-pane="size" hidden>',
    '          <div class="st-sub">自定义尺寸</div>',
    '          <div class="st-custom-grid">',
    '            <label class="st-num"><input type="number" id="cwInput" inputmode="numeric" min="1" aria-label="宽度"><span>宽</span></label>',
    '            <label class="st-num"><input type="number" id="chInput" inputmode="numeric" min="1" aria-label="高度"><span>高</span></label>',
    '            <select class="st-input st-select" id="unitSel" aria-label="尺寸单位"><option value="px">像素</option><option value="mm">毫米</option><option value="in">英寸</option></select>',
    '          </div>',
    '          <button type="button" class="st-mini-btn st-wide" id="saveCustomBtn">保存自定义尺寸</button>',
    '          <div id="customWrap" hidden><div class="st-sub">我的尺寸</div><div class="st-size-list" id="customList"></div></div>',
    '          <div class="st-sec">',
    '            <div class="st-sec-title">尺寸模板</div>',
    '            <div class="st-search">' + ICON.search + '<input id="sizeSearch" type="search" placeholder="输入名称或尺寸" aria-label="搜索尺寸模板"></div>',
    '            <div class="st-cat-chips" id="catChips"></div>',
    '            <div class="st-size-list" id="sizeList"></div>',
    '            <p class="st-preset-note" id="presetNote" hidden></p>',
    '            <p class="st-hint">报名类照片各地要求不同，最终以考试机构或受理单位公告为准；毫米与像素按 300 dpi 换算。</p>',
    '          </div>',
    '        </section>',

    /* 美化 */
    '        <section class="st-pane" data-pane="beauty" hidden>',
    '          <div class="st-switch-row">',
    '            <div><b>一键精修</b><small>轻微提亮、提升对比与气色，保持五官自然</small></div>',
    '            <button type="button" class="st-switch-btn" id="beautySwitch" role="switch" aria-checked="false" aria-label="一键精修"><i></i></button>',
    '          </div>',
    '          <div class="st-sec">',
    '            <label class="st-slider-row"><span>亮度</span><input type="range" id="briRange" min="-30" max="30" step="1" value="0"><em id="briVal">0</em></label>',
    '            <label class="st-slider-row"><span>对比度</span><input type="range" id="conRange" min="-30" max="30" step="1" value="0"><em id="conVal">0</em></label>',
    '            <label class="st-slider-row"><span>饱和度</span><input type="range" id="satRange" min="-30" max="30" step="1" value="0"><em id="satVal">0</em></label>',
    '            <button type="button" class="st-mini-btn st-wide" id="beautyReset">还原为原图</button>',
    '            <p class="st-hint">只调整亮度、对比度与饱和度，不改变脸型和五官。证件照请保持自然，不要过度修图。</p>',
    '          </div>',
    '        </section>',

    /* 排版照 */
    '        <section class="st-pane" data-pane="print" hidden>',
    '          <p class="st-panel-sub">把同一张证件照按行列排在一张相纸上，方便整版冲印。</p>',
    '          <div class="st-size-list" id="paperList"></div>',
    '          <div class="st-paper-custom" id="paperCustom" hidden>',
    '            <label class="st-num"><input type="number" id="paperWInput" inputmode="numeric" min="40" max="500" aria-label="相纸宽度毫米"><span>宽 mm</span></label>',
    '            <label class="st-num"><input type="number" id="paperHInput" inputmode="numeric" min="40" max="500" aria-label="相纸高度毫米"><span>高 mm</span></label>',
    '          </div>',
    '          <div class="st-sec">',
    '            <label class="st-check"><input type="checkbox" id="customRowsChk"><span>自定义行列</span></label>',
    '            <div class="st-custom-grid st-grid-2" id="rowsColsWrap" hidden>',
    '              <label class="st-num"><input type="number" id="colsInput" inputmode="numeric" min="1" max="20" aria-label="列数"><span>列</span></label>',
    '              <label class="st-num"><input type="number" id="rowsInput" inputmode="numeric" min="1" max="20" aria-label="行数"><span>行</span></label>',
    '            </div>',
    '            <p class="st-preset-note" id="printInfo"></p>',
    '            <p class="st-hint">自动排版按相纸四周各留 3 mm 计算行列；排版输出 300 dpi JPEG，可直接发给冲印店或自助冲印机。</p>',
    '          </div>',
    '        </section>',

    '      </div>',
    '    </aside>',

    '    <main class="st-stage" id="stage">',
    '      <div class="st-stage-inner">',
    '        <button type="button" class="st-enhance" id="enhanceChip" aria-pressed="false"><span>一键精修</span><i class="st-switch"><em></em></i></button>',
    '        <div class="st-stage-main" id="stageMain">',
    '          <div class="st-frame-wrap" id="frameWrap">',
    '            <div class="st-ruler st-ruler-top"><span id="rulerTop">25 mm</span></div>',
    '            <div class="st-ruler st-ruler-left"><span id="rulerLeft">35 mm</span></div>',
    '            <div class="st-ruler st-ruler-bottom"><span id="rulerBottom">295 px</span></div>',
    '            <div class="st-ruler st-ruler-right"><span id="rulerRight">413 px</span></div>',
    '            <div class="st-frame" id="frame">',
    '              <canvas id="viewCanvas" aria-label="照片预览"></canvas>',
    '              <i class="st-corner tl"></i><i class="st-corner tr"></i><i class="st-corner bl"></i><i class="st-corner br"></i>',
    '              <button type="button" class="st-empty" id="empty">',
    '                <span class="st-empty-ico">' + ICON.upload + '</span>',
    '                <b>打开一张照片开始制作</b>',
    '                <span class="st-empty-sub">拖到这里，或点击选择 · JPG / PNG / WebP</span>',
    '                <small>照片只在本机浏览器处理，不上传服务器</small>',
    '              </button>',
    '            </div>',
    '          </div>',
    '        </div>',
    '        <div class="st-bar">',
    '          <button type="button" class="st-chip-btn" id="compareBtn" title="按住查看原图">对比原图</button>',
    '          <div class="st-bar-mid"><span class="st-outinfo" id="outInfo"></span><button type="button" class="st-btn st-btn-primary" id="saveBtnBottom">保存照片</button></div>',
    '          <div class="st-zoom"><button type="button" id="zoomOut" aria-label="缩小">−</button><span id="zoomLabel">100%</span><button type="button" id="zoomIn" aria-label="放大">+</button></div>',
    '        </div>',
    '        <div class="st-busy" id="busy" hidden>处理中…</div>',
    '        <div class="st-toast" id="toast" role="status" aria-live="polite"></div>',
    '      </div>',
    '    </main>',
    '  </div>',
    '  <input type="file" id="fileInput" accept="image/*" hidden>',
    '</div>'
  ].join('\n');

  /* ---------------- DOM 引用 ---------------- */
  var elApp = qs('#stApp'), elPanel = qs('#stPanel'), elPanelMask = qs('#panelMask'), elPanelClose = qs('#panelClose'),
      elPanelTitle = qs('#panelTitle'), elStage = qs('#stage'), elStageMain = qs('#stageMain'), elFrameWrap = qs('#frameWrap'),
      elFrame = qs('#frame'), viewCanvas = qs('#viewCanvas'), elEmpty = qs('#empty'), elBusy = qs('#busy'),
      elSaveTop = qs('#saveBtnTop'), elSaveBottom = qs('#saveBtnBottom'), elOpen = qs('#openBtn'), fileInput = qs('#fileInput'),
      elOutInfo = qs('#outInfo'), elEnhanceChip = qs('#enhanceChip'), elBeautySwitch = qs('#beautySwitch'),
      elCompare = qs('#compareBtn'), elZoomOut = qs('#zoomOut'), elZoomIn = qs('#zoomIn'), elZoomLabel = qs('#zoomLabel'),
      elRulerTop = qs('#rulerTop'), elRulerLeft = qs('#rulerLeft'), elRulerBottom = qs('#rulerBottom'), elRulerRight = qs('#rulerRight'),
      elBgGrid = qs('#bgGrid'), elTol = qs('#tolRange'), elTolVal = qs('#tolVal'), elFeather = qs('#featherRange'), elFeatherVal = qs('#featherVal'),
      elPick = qs('#pickBtn'), elResetSeed = qs('#resetSeedBtn'),
      elCw = qs('#cwInput'), elCh = qs('#chInput'), elUnit = qs('#unitSel'), elSaveCustom = qs('#saveCustomBtn'),
      elCustomWrap = qs('#customWrap'), elCustomList = qs('#customList'), elSizeSearch = qs('#sizeSearch'), elCatChips = qs('#catChips'),
      elSizeList = qs('#sizeList'), elPresetNote = qs('#presetNote'),
      elBri = qs('#briRange'), elCon = qs('#conRange'), elSat = qs('#satRange'), elBriVal = qs('#briVal'), elConVal = qs('#conVal'), elSatVal = qs('#satVal'),
      elBeautyReset = qs('#beautyReset'),
      elPaperList = qs('#paperList'), elPaperCustom = qs('#paperCustom'), elPaperW = qs('#paperWInput'), elPaperH = qs('#paperHInput'),
      elCustomRows = qs('#customRowsChk'), elRowsColsWrap = qs('#rowsColsWrap'), elCols = qs('#colsInput'), elRows = qs('#rowsInput'),
      elPrintInfo = qs('#printInfo'), elToast = qs('#toast');

  /* ---------------- 换底色：颜色处理 ---------------- */
  function autoSeed(data) {
    var W = S.src.W, H = S.src.H, d = data.data;
    function patch(x0, y0) {
      var r = 0, g = 0, b = 0, n = 0;
      for (var y = y0; y < y0 + 8; y++) for (var x = x0; x < x0 + 8; x++) {
        var o = (y * W + x) * 4;
        if (d[o + 3] < 20) continue;
        r += d[o]; g += d[o + 1]; b += d[o + 2]; n++;
      }
      return n ? { r: r / n, g: g / n, b: b / n } : null;
    }
    var p1 = patch(0, 0), p2 = patch(Math.max(0, W - 8), 0), p3 = patch(Math.floor((W - 8) / 2), 0);
    var pts = [p1, p2, p3].filter(function (v) { return v; });
    if (!pts.length) return { r: 255, g: 255, b: 255 };
    if (pts.length === 1) return pts[0];
    function d2(a, b) { return (a.r - b.r) * (a.r - b.r) + (a.g - b.g) * (a.g - b.g) + (a.b - b.b) * (a.b - b.b); }
    var pairs = [[pts[0], pts[1]], [pts[0], pts[2]], [pts[1], pts[2]]];
    pairs.sort(function (a, b) { return d2(a[0], a[1]) - d2(b[0], b[1]); });
    return { r: (pairs[0][0].r + pairs[0][1].r) / 2, g: (pairs[0][0].g + pairs[0][1].g) / 2, b: (pairs[0][0].b + pairs[0][1].b) / 2 };
  }
  function blurAlpha(srcA, W, H) {
    var outA = new Float32Array(srcA.length);
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var sum = 0, cnt = 0;
        for (var dy = -1; dy <= 1; dy++) {
          var yy = y + dy; if (yy < 0 || yy >= H) continue;
          for (var dx = -1; dx <= 1; dx++) {
            var xx = x + dx; if (xx < 0 || xx >= W) continue;
            sum += srcA[yy * W + xx]; cnt++;
          }
        }
        outA[y * W + x] = sum / cnt;
      }
    }
    return outA;
  }
  /** 生成“人物前景透明层”：从画面边缘开始按颜色容差洪水填充背景，边缘做软透明 + 去背景色污染 */
  function ensureFg() {
    if (!S.src.data || S.bg.kind === 'orig') return;
    var W = S.src.W, H = S.src.H, n = W * H;
    if (!S.src.seed) S.src.seed = autoSeed(S.src.data);
    var bgc = S.src.seed;
    var key = bgc.r + ',' + bgc.g + ',' + bgc.b + '|' + S.tol + '|' + S.feather;
    if (S.fg && S.fgKey === key) return;
    var d = S.src.data.data;
    var tol2 = S.tol * S.tol;
    var isBg = new Uint8Array(n), queue = new Int32Array(n), qh = 0, qt = 0;
    function match(i) {
      var o = i * 4;
      if (d[o + 3] < 20) return true;
      var dr = d[o] - bgc.r, dg = d[o + 1] - bgc.g, db = d[o + 2] - bgc.b;
      return (dr * dr + dg * dg + db * db) <= tol2;
    }
    function seedP(i) { if (!isBg[i] && match(i)) { isBg[i] = 1; queue[qt++] = i; } }
    function grow(i) { if (!isBg[i] && match(i)) { isBg[i] = 1; queue[qt++] = i; } }
    var x, y, i;
    for (x = 0; x < W; x++) { seedP(x); seedP((H - 1) * W + x); }
    for (y = 0; y < H; y++) { seedP(y * W); seedP(y * W + W - 1); }
    while (qh < qt) {
      i = queue[qh++];
      var px = i % W, py = (i / W) | 0;
      if (px > 0) grow(i - 1);
      if (px < W - 1) grow(i + 1);
      if (py > 0) grow(i - W);
      if (py < H - 1) grow(i + W);
    }
    var a = new Float32Array(n);
    var fg = new Uint8ClampedArray(n * 4);
    for (i = 0; i < n; i++) {
      if (isBg[i]) { a[i] = 0; continue; }
      var o = i * 4;
      var dr = d[o] - bgc.r, dg = d[o + 1] - bgc.g, db = d[o + 2] - bgc.b;
      var dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (d[o + 3] < 250) dist = Math.max(dist, 60);
      var px2 = i % W, py2 = (i / W) | 0, boundary = false;
      for (var oy = -1; oy <= 1 && !boundary; oy++) {
        var yy = py2 + oy; if (yy < 0 || yy >= H) continue;
        for (var ox = -1; ox <= 1; ox++) {
          var xx = px2 + ox; if (xx < 0 || xx >= W) continue;
          if (isBg[yy * W + xx]) { boundary = true; break; }
        }
      }
      var al = 1;
      if (boundary) {
        al = (dist - S.tol * 0.92) / Math.max(12, S.tol * 0.85);
        if (al < 0.06) al = 0.06;
        if (al > 1) al = 1;
      }
      a[i] = al;
    }
    for (var ps = 0; ps < S.feather; ps++) a = blurAlpha(a, W, H);
    for (i = 0; i < n; i++) {
      if (isBg[i]) a[i] = 0;
      var o2 = i * 4, al2 = a[i];
      if (al2 <= 0.02) { a[i] = 0; fg[o2] = fg[o2 + 1] = fg[o2 + 2] = fg[o2 + 3] = 0; continue; }
      var r = (d[o2] - (1 - al2) * bgc.r) / al2;
      var g = (d[o2 + 1] - (1 - al2) * bgc.g) / al2;
      var b = (d[o2 + 2] - (1 - al2) * bgc.b) / al2;
      fg[o2] = Math.max(0, Math.min(255, r));
      fg[o2 + 1] = Math.max(0, Math.min(255, g));
      fg[o2 + 2] = Math.max(0, Math.min(255, b));
      fg[o2 + 3] = al2 * 255;
    }
    var c = IT.makeCanvas(W, H), ctx = c.getContext('2d');
    var imgData = ctx.createImageData(W, H);
    imgData.data.set(fg);
    ctx.putImageData(imgData, 0, 0);
    S.fg = c; S.fgKey = key; S.comp = null;
  }
  /** 合成当前底色后的工作分辨率画布（缓存） */
  function getComposite() {
    if (!S.src.data) return null;
    if (S.bg.kind === 'orig') return S.src.origCanvas;
    ensureFg();
    if (!S.fg) return S.src.origCanvas;
    var W = S.src.W, H = S.src.H;
    var key = S.fgKey + '|' + S.bg.id + '|' + S.bg.c1 + '|' + (S.bg.c2 || '');
    if (S.comp && S.compKey === key) return S.comp;
    var c = IT.makeCanvas(W, H), ctx = c.getContext('2d');
    if (S.bg.kind === 'solid') { ctx.fillStyle = S.bg.c1; ctx.fillRect(0, 0, W, H); }
    else if (S.bg.kind === 'grad') {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, S.bg.c1); g.addColorStop(1, S.bg.c2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.drawImage(S.fg, 0, 0);
    S.comp = c; S.compKey = key;
    return c;
  }

  /* ---------------- 尺寸与画布几何 ---------------- */
  function origPreset() {
    if (!S.src.img) return { id: 'orig', name: '原尺寸', w: 0, h: 0, mmW: 0, mmH: 0, dpi: 300 };
    return { id: 'orig', name: '原尺寸', w: S.src.w, h: S.src.h, dpi: 300, mmW: Math.round(S.src.w / 300 * 25.4 * 10) / 10, mmH: Math.round(S.src.h / 300 * 25.4 * 10) / 10 };
  }
  function curPaper() {
    var p = S.print, wmm, hmm, name;
    if (p.paperId === 'p5') { wmm = 127; hmm = 89; name = '5寸相纸'; }
    else if (p.paperId === 'p6') { wmm = 152; hmm = 102; name = '6寸相纸'; }
    else { wmm = clamp(parseInt(p.customWmm, 10) || 100, 40, 500); hmm = clamp(parseInt(p.customHmm, 10) || 150, 40, 500); name = '自定义相纸'; }
    return { name: name, wmm: wmm, hmm: hmm, dpi: 300, w: Math.round(wmm / 25.4 * 300), h: Math.round(hmm / 25.4 * 300) };
  }
  function gridSpec() {
    var pp = curPaper(), pr = S.preset;
    var twmm = pr.mmW || (pr.w / (pr.dpi || 300) * 25.4), thmm = pr.mmH || (pr.h / (pr.dpi || 300) * 25.4);
    var cols, rows;
    if (S.print.customRows) {
      cols = clamp(parseInt(S.print.cols, 10) || 1, 1, 20);
      rows = clamp(parseInt(S.print.rows, 10) || 1, 1, 20);
    } else {
      cols = clamp(Math.floor((pp.wmm - 6) / twmm), 1, 20);
      rows = clamp(Math.floor((pp.hmm - 6) / thmm), 1, 20);
    }
    return { cols: cols, rows: rows, twmm: twmm, thmm: thmm, pp: pp };
  }
  /** 当前视图/输出画幅内可见的源图窗口（工作坐标），由缩放 + 拖动决定 */
  function photoCrop(dw, dh) {
    var W = S.src.W, H = S.src.H;
    if (!W || !H) return { x: 0, y: 0, w: 1, h: 1 };
    var base = Math.max(dw / W, dh / H), s = base * S.transform.scale;
    var sw = dw / s, sh = dh / s;
    var cx = W / 2 - S.transform.u * sw, cy = H / 2 - S.transform.v * sh;
    if (sw >= W) cx = W / 2; else cx = clamp(cx, sw / 2, W - sw / 2);
    if (sh >= H) cy = H / 2; else cy = clamp(cy, sh / 2, H - sh / 2);
    return { x: cx - sw / 2, y: cy - sh / 2, w: sw, h: sh };
  }
  function beautyActive() { var b = S.beauty; return !!(b.b || b.c || b.s); }
  function filterStr() {
    var b = S.beauty;
    return 'brightness(' + (1 + b.b / 100) + ') contrast(' + (1 + b.c / 100) + ') saturate(' + (1 + b.s / 100) + ')';
  }
  function drawPhoto(ctx, dw, dh, origOnly) {
    var comp = (origOnly && S.src.origCanvas) ? S.src.origCanvas : getComposite();
    if (!comp) return;
    var win = photoCrop(dw, dh);
    ctx.save();
    if (!origOnly && beautyActive() && ctx.filter !== undefined) ctx.filter = filterStr();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(comp, win.x, win.y, win.w, win.h, 0, 0, dw, dh);
    ctx.restore();
  }
  function paintSheet(ctx, pp, gs) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pp.w, pp.h);
    var cols = gs.cols, rows = gs.rows;
    var tw = gs.twmm / 25.4 * pp.dpi, th = gs.thmm / 25.4 * pp.dpi;
    if (cols * tw > pp.w - 2) { var k = (pp.w - 6) / (cols * tw); tw *= k; th *= k; }
    if (rows * th > pp.h - 2) { var k2 = (pp.h - 6) / (rows * th); tw *= k2; th *= k2; }
    var gapX = cols > 1 ? (pp.w - cols * tw) / (cols + 1) : (pp.w - tw) / 2;
    var gapY = rows > 1 ? (pp.h - rows * th) / (rows + 1) : (pp.h - th) / 2;
    if (gapX < 0) gapX = 0;
    if (gapY < 0) gapY = 0;
    var comp = S.src.img ? getComposite() : null;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var x = gapX + c * (tw + gapX), y = gapY + r * (th + gapY);
        if (x + tw > pp.w + 0.5 || y + th > pp.h + 0.5) continue;
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, tw, th); ctx.clip();
        if (!comp) { ctx.fillStyle = '#EEECE5'; ctx.fillRect(x, y, tw, th); }
        else {
          var win = photoCrop(tw, th);
          if (beautyActive() && ctx.filter !== undefined) ctx.filter = filterStr();
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(comp, win.x, win.y, win.w, win.h, x, y, tw, th);
        }
        ctx.restore();
      }
    }
  }

  /* ---------------- 绘制与同步 ---------------- */
  function drawPlaceholder(ctx) {
    var w = S.view.FW, h = S.view.FH;
    ctx.fillStyle = '#F6F5F1'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E2E6E0';
    ctx.beginPath(); ctx.arc(w / 2, h * 0.40, Math.min(w, h) * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w / 2, h * 0.86, w * 0.32, h * 0.26, 0, Math.PI, 0); ctx.fill();
  }
  function draw() {
    var ctx = viewCanvas.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S.view.FW, S.view.FH);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S.view.FW, S.view.FH);
    if (!S.src.img) { drawPlaceholder(ctx); return; }
    if (S.mode === 'print') {
      var pp = curPaper();
      ctx.save();
      ctx.scale(S.view.FW / pp.w, S.view.FH / pp.h);
      paintSheet(ctx, pp, gridSpec());
      ctx.restore();
    } else {
      drawPhoto(ctx, S.view.FW, S.view.FH, S.compare);
    }
  }
  function syncRulers() {
    if (S.mode === 'print') {
      var pp = curPaper();
      elRulerTop.textContent = pp.wmm + ' mm';
      elRulerLeft.textContent = pp.hmm + ' mm';
      elRulerBottom.textContent = pp.w + ' px';
      elRulerRight.textContent = pp.h + ' px';
    } else {
      var p = S.preset;
      elRulerTop.textContent = (Math.round(p.mmW * 10) / 10) + ' mm';
      elRulerLeft.textContent = (Math.round(p.mmH * 10) / 10) + ' mm';
      elRulerBottom.textContent = p.w + ' px';
      elRulerRight.textContent = p.h + ' px';
    }
  }
  function updateOutInfo() {
    if (S.mode === 'print') {
      var gs = gridSpec(), pp = gs.pp;
      elOutInfo.textContent = gs.cols + ' × ' + gs.rows + ' = ' + (gs.cols * gs.rows) + ' 张 · ' + pp.w + ' × ' + pp.h + ' px';
    } else {
      var p = S.preset;
      var fmt = S.bg.kind === 'transparent' ? 'PNG' : 'JPG';
      elOutInfo.textContent = p.w + ' × ' + p.h + ' px · ' + fmt + ' · ' + p.dpi + ' dpi';
    }
  }
  function syncUI() {
    qsa('.st-rail button').forEach(function (b) {
      var on = S.mode === 'print' ? b.getAttribute('data-tab') === 'print' : b.getAttribute('data-tab') === S.tab;
      b.classList.toggle('is-active', on);
    });
    qsa('.st-seg button').forEach(function (b) {
      var on = b.getAttribute('data-mode') === S.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    qsa('.st-pane').forEach(function (p) {
      var pane = p.getAttribute('data-pane');
      p.hidden = S.mode === 'print' ? pane !== 'print' : pane !== S.tab;
    });
    var titles = { bg: '照片底色', size: '照片尺寸', beauty: '人像美化', print: '证件照排版' };
    elPanelTitle.textContent = S.mode === 'print' ? titles.print : titles[S.tab];
    elFrame.classList.toggle('is-pick', S.picking && S.tab === 'bg' && S.mode === 'photo');
    elFrame.classList.toggle('is-print', S.mode === 'print');
    elEmpty.hidden = !!S.src.img;
    var bt = beautyActive();
    elEnhanceChip.classList.toggle('is-on', bt);
    elEnhanceChip.setAttribute('aria-pressed', bt ? 'true' : 'false');
    elBeautySwitch.classList.toggle('is-on', bt);
    elBeautySwitch.setAttribute('aria-checked', bt ? 'true' : 'false');
    elCompare.disabled = S.mode === 'print' || !S.src.img;
    elZoomOut.disabled = S.mode === 'print' || !S.src.img;
    elZoomIn.disabled = S.mode === 'print' || !S.src.img;
    elZoomLabel.textContent = Math.round(S.transform.scale * 100) + '%';
    elPick.classList.toggle('is-on', S.picking);
    elSaveBottom.textContent = S.mode === 'print' ? '保存排版' : '保存照片';
    elSaveTop.textContent = S.mode === 'print' ? '保存排版' : '保存';
    if (S.mode === 'print') {
      var gs = gridSpec(), pp = gs.pp;
      elPrintInfo.textContent = '当前排版：' + gs.cols + ' × ' + gs.rows + ' = ' + (gs.cols * gs.rows) + ' 张 · ' + pp.name + ' ' + pp.w + ' × ' + pp.h + ' px · ' + pp.dpi + ' dpi';
    }
  }
  function render() {
    syncUI();
    var ar = S.mode === 'print' ? (function () { var pp = curPaper(); return pp.w / pp.h; })() : (S.preset.w / S.preset.h);
    var availW = Math.max(150, elStageMain.clientWidth - 112);
    var availH = Math.max(150, elStageMain.clientHeight - 64);
    var FW = Math.min(availW, availH * ar), FH = FW / ar;
    if (FH > availH) { FH = availH; FW = FH * ar; }
    FW = Math.max(110, Math.round(FW)); FH = Math.max(110, Math.round(FH));
    S.view.FW = FW; S.view.FH = FH;
    elFrame.style.width = FW + 'px'; elFrame.style.height = FH + 'px';
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    viewCanvas.width = Math.round(FW * dpr); viewCanvas.height = Math.round(FH * dpr);
    viewCanvas.style.width = FW + 'px'; viewCanvas.style.height = FH + 'px';
    draw();
    syncRulers();
    updateOutInfo();
  }
  var rafPending = false;
  function renderView() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () { rafPending = false; draw(); });
  }
  window.addEventListener('resize', function () { clearTimeout(render._t); render._t = setTimeout(render, 120); });

  /* ---------------- 换底色面板 ---------------- */
  var customColorInput = null;
  function swatchStyle(s) {
    if (s.kind === 'solid') return 'background:' + s.c1;
    if (s.kind === 'grad') return 'background:linear-gradient(180deg,' + s.c1 + ',' + s.c2 + ')';
    return '';
  }
  function renderBgGrid() {
    elBgGrid.innerHTML = '';
    SWATCHES.forEach(function (s) {
      var cls = 'st-sw';
      if (s.kind === 'orig') cls += ' is-orig';
      if (s.kind === 'transparent') cls += ' is-alpha';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cls;
      btn.setAttribute('data-id', s.id);
      btn.setAttribute('aria-label', s.name);
      btn.title = s.name;
      btn.innerHTML = '<i class="st-sw-chip" style="' + swatchStyle(s) + '"></i><span>' + s.name + '</span>';
      btn.addEventListener('click', function () { setBg(s); });
      elBgGrid.appendChild(btn);
    });
    var cbtn = document.createElement('button');
    cbtn.type = 'button';
    cbtn.className = 'st-sw';
    cbtn.setAttribute('data-id', 'custom');
    cbtn.setAttribute('aria-label', '自定义颜色');
    cbtn.title = '自定义颜色';
    cbtn.innerHTML = '<i class="st-sw-chip is-rainbow"></i><span>自定义</span>';
    customColorInput = document.createElement('input');
    customColorInput.type = 'color';
    customColorInput.value = '#3e8bd9';
    customColorInput.className = 'st-color-input';
    customColorInput.setAttribute('aria-label', '选择自定义背景色');
    customColorInput.addEventListener('input', function () {
      setBg({ id: 'custom', name: '自定义', kind: 'solid', c1: customColorInput.value });
    });
    cbtn.addEventListener('click', function () { customColorInput.click(); });
    elBgGrid.appendChild(cbtn);
    elBgGrid.appendChild(customColorInput);
    syncSwatches();
  }
  function syncSwatches() {
    qsa('#bgGrid .st-sw').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-id') === S.bg.id);
    });
    if (customColorInput && S.bg.kind === 'solid') customColorInput.value = S.bg.c1;
  }
  function setBg(sw) {
    S.bg = sw;
    S.picking = false;
    S.comp = null;
    syncSwatches();
    if (isMobile() && S.tab === 'bg') closePanel();
    render();
  }
  function findSolid(hex) {
    hex = String(hex || '').toLowerCase();
    for (var i = 0; i < SWATCHES.length; i++) if (SWATCHES[i].kind === 'solid' && SWATCHES[i].c1 === hex) return SWATCHES[i];
    return { id: 'custom', name: '自定义', kind: 'solid', c1: hex };
  }
  function setBgByHex(hex) { setBg(findSolid(hex)); }

  /* ---------------- 改尺寸面板 ---------------- */
  var sizeSearchTimer = null, customTimer = null;
  function fmtSize(it) {
    var w = it.w || 0, h = it.h || 0, mmW = it.mmW || 0, mmH = it.mmH || 0;
    if (!w) return '上传照片后可用';
    return w + '×' + h + 'px | ' + Math.round(mmW) + '×' + Math.round(mmH) + 'mm';
  }
  function sizeCard(it) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'st-size-card' + (S.preset.id === it.id ? ' is-active' : '');
    btn.setAttribute('data-id', it.id);
    btn.innerHTML = '<b>' + it.name + '</b><span>' + fmtSize(it) + '</span>';
    btn.addEventListener('click', function () {
      if (it.id === 'orig' && !S.src.img) { toast('请先打开一张照片'); return; }
      applyItem(it);
    });
    return btn;
  }
  function renderChips() {
    elCatChips.innerHTML = '';
    SIZE_CATS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'st-chip' + (c.cat === S.activeCat ? ' is-active' : '');
      b.textContent = c.cat;
      b.addEventListener('click', function () {
        S.activeCat = c.cat;
        elSizeSearch.value = '';
        renderChips();
        renderSizeList();
      });
      elCatChips.appendChild(b);
    });
  }
  function matchQuery(it, q) {
    var hay = (it.name + ' ' + (it.w || '') + 'x' + (it.h || '') + ' ' + (it.w || '') + '×' + (it.h || '') + ' ' + (it.mmW || '') + 'x' + (it.mmH || '') + ' ' + (it.mmW || '') + '×' + (it.mmH || '') + ' ' + it.id).toLowerCase();
    return hay.indexOf(q) >= 0;
  }
  function renderSizeList() {
    elSizeList.innerHTML = '';
    var q = (elSizeSearch.value || '').trim().toLowerCase();
    elSizeList.appendChild(sizeCard(origPreset()));
    if (q) {
      var found = 0;
      SIZE_CATS.forEach(function (c) {
        c.items.forEach(function (it) {
          if (matchQuery(it, q)) { elSizeList.appendChild(sizeCard(it)); found++; }
        });
      });
      if (!found) {
        var em = document.createElement('p');
        em.className = 'st-hint';
        em.textContent = '没有匹配的尺寸，试试“一寸”“413”或“签证”。';
        elSizeList.appendChild(em);
      }
    } else {
      var cat = SIZE_CATS.filter(function (c) { return c.cat === S.activeCat; })[0];
      if (cat) cat.items.forEach(function (it) { elSizeList.appendChild(sizeCard(it)); });
    }
  }
  function renderCustomList() {
    elCustomList.innerHTML = '';
    if (!S.savedCustom.length) { elCustomWrap.hidden = true; return; }
    elCustomWrap.hidden = false;
    S.savedCustom.forEach(function (sz, idx) {
      var mmW = Math.round(sz.w / 300 * 25.4), mmH = Math.round(sz.h / 300 * 25.4);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'st-size-card';
      btn.innerHTML = '<b>自定义 ' + sz.w + '×' + sz.h + '</b><span>' + sz.w + '×' + sz.h + 'px | ' + mmW + '×' + mmH + 'mm</span>';
      btn.addEventListener('click', function () {
        S.preset = { id: 'custom-' + idx, name: '自定义', w: sz.w, h: sz.h, mmW: mmW, mmH: mmH, dpi: 300 };
        S.transform = { scale: 1, u: 0, v: 0 };
        syncUnitInputs();
        renderSizeList();
        if (isMobile()) closePanel();
        render();
      });
      var del = document.createElement('i');
      del.className = 'st-size-del';
      del.setAttribute('role', 'button');
      del.setAttribute('aria-label', '删除该自定义尺寸');
      del.title = '删除';
      del.textContent = '×';
      del.addEventListener('click', function (ev) {
        ev.stopPropagation();
        S.savedCustom.splice(idx, 1);
        persistCustom();
        renderCustomList();
      });
      btn.appendChild(del);
      elCustomList.appendChild(btn);
    });
  }
  function persistCustom() {
    try { localStorage.setItem('txh_custom_sizes', JSON.stringify(S.savedCustom)); } catch (e) {}
  }
  function loadCustom() {
    try {
      var raw = JSON.parse(localStorage.getItem('txh_custom_sizes') || '[]');
      S.savedCustom = Array.isArray(raw) ? raw.filter(function (x) { return x && x.w > 0 && x.h > 0; }).slice(0, 8) : [];
    } catch (e) { S.savedCustom = []; }
  }
  function unitFactor() { return S.unit === 'mm' ? 25.4 / 300 : S.unit === 'in' ? 1 / 300 : 1; }
  function syncUnitInputs() {
    var f = unitFactor();
    var wv = Math.round(S.preset.w * f * 100) / 100, hv = Math.round(S.preset.h * f * 100) / 100;
    elCw.value = S.preset.id === 'orig' && !S.src.img ? '' : String(wv);
    elCh.value = S.preset.id === 'orig' && !S.src.img ? '' : String(hv);
  }
  function applyCustomFromInputs() {
    var f = unitFactor();
    var wv = parseFloat(elCw.value), hv = parseFloat(elCh.value);
    if (!(wv > 0) || !(hv > 0)) return;
    var w = Math.round(wv / f), h = Math.round(hv / f);
    if (w < 20 || h < 20 || w > 4000 || h > 4000) return;
    S.preset = { id: 'custom', name: '自定义', w: w, h: h, mmW: Math.round(w / 300 * 25.4 * 10) / 10, mmH: Math.round(h / 300 * 25.4 * 10) / 10, dpi: 300 };
    S.transform = { scale: 1, u: 0, v: 0 };
    renderSizeList();
    render();
  }
  function applyItem(it) {
    S.preset = { id: it.id, name: it.name, w: it.w, h: it.h, mmW: it.mmW, mmH: it.mmH, dpi: it.dpi || 300, bg: it.bg, note: it.note };
    S.transform = { scale: 1, u: 0, v: 0 };
    if (it.bg) setBgByHex(it.bg);
    elPresetNote.hidden = !it.note;
    elPresetNote.textContent = it.note || '';
    syncUnitInputs();
    renderSizeList();
    if (isMobile()) closePanel();
    render();
  }

  /* ---------------- 美颜面板 ---------------- */
  function setBeauty(b, c, s) {
    S.beauty = { b: clamp(b, -30, 30), c: clamp(c, -30, 30), s: clamp(s, -30, 30) };
    elBri.value = String(S.beauty.b); elCon.value = String(S.beauty.c); elSat.value = String(S.beauty.s);
    elBriVal.textContent = (S.beauty.b > 0 ? '+' : '') + S.beauty.b;
    elConVal.textContent = (S.beauty.c > 0 ? '+' : '') + S.beauty.c;
    elSatVal.textContent = (S.beauty.s > 0 ? '+' : '') + S.beauty.s;
    render();
  }
  function toggleBeauty() {
    if (beautyActive()) setBeauty(0, 0, 0);
    else setBeauty(6, 8, 6);
  }

  /* ---------------- 排版面板 ---------------- */
  function renderPaperList() {
    elPaperList.innerHTML = '';
    PAPERS.forEach(function (p) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'st-size-card' + (S.print.paperId === p.id ? ' is-active' : '');
      btn.innerHTML = '<b>' + p.name + '</b><span>' + p.desc + '</span>';
      btn.addEventListener('click', function () {
        S.print.paperId = p.id;
        elPaperCustom.hidden = p.id !== 'custom';
        renderPaperList();
        if (isMobile()) closePanel();
        render();
      });
      elPaperList.appendChild(btn);
    });
  }

  /* ---------------- 照片加载 ---------------- */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name || '')) {
      toast('请选择 JPG / PNG / WebP 等图片文件');
      return;
    }
    busy(true);
    IT.loadImage(file).then(function (img) {
      var w = img.naturalWidth || img.width, hh = img.naturalHeight || img.height;
      var scale = Math.min(1, 1400 / Math.max(w, hh));
      var W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(hh * scale));
      var oc = IT.makeCanvas(W, H), octx = oc.getContext('2d');
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(img, 0, 0, W, H);
      S.src = { img: img, file: file, w: w, h: hh, W: W, H: H, data: octx.getImageData(0, 0, W, H), origCanvas: oc, seed: null, name: file.name || 'photo.jpg' };
      S.fg = null; S.fgKey = ''; S.comp = null;
      S.transform = { scale: 1, u: 0, v: 0 };
      if (S.preset.id === 'orig') S.preset = origPreset();
      elEmpty.hidden = true;
      if (isMobile()) closePanel();
      busy(false);
      renderSizeList();
      render();
      toast('已打开：' + S.src.name + '（' + w + ' × ' + hh + ' px）');
    }).catch(function (e) {
      busy(false);
      toast('读取失败：' + (e.message || e));
    });
  }

  /* ---------------- 导出 ---------------- */
  function exportPhoto() {
    var W = S.preset.w, H = S.preset.h, c = IT.makeCanvas(W, H), ctx = c.getContext('2d');
    var transparent = S.bg.kind === 'transparent';
    if (!transparent) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    var comp = getComposite();
    var win = photoCrop(W, H);
    ctx.save();
    if (beautyActive() && ctx.filter !== undefined) ctx.filter = filterStr();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(comp, win.x, win.y, win.w, win.h, 0, 0, W, H);
    ctx.restore();
    var mime = transparent ? 'image/png' : 'image/jpeg';
    return IT.canvasToBlob(c, mime, 0.92).then(function (blob) {
      if (mime === 'image/jpeg') return setJpegDpi(blob, S.preset.dpi || 300);
      return blob;
    }).then(function (blob) {
      var parts = [IT.baseName(S.src.name), safeName(S.preset.name)];
      if (S.bg.kind !== 'orig') parts.push(safeName(S.bg.name || '换底'));
      parts.push(W + 'x' + H);
      return { blob: blob, name: parts.join('-') + '.' + (mime === 'image/png' ? 'png' : 'jpg') };
    });
  }
  function exportPrint() {
    var pp = curPaper(), gs = gridSpec();
    var c = IT.makeCanvas(pp.w, pp.h), ctx = c.getContext('2d');
    paintSheet(ctx, pp, gs);
    return IT.canvasToBlob(c, 'image/jpeg', 0.92).then(function (blob) { return setJpegDpi(blob, 300); }).then(function (blob) {
      var parts = [IT.baseName(S.src.name), '排版', safeName(pp.name), gs.cols + 'x' + gs.rows, pp.w + 'x' + pp.h];
      return { blob: blob, name: parts.join('-') + '.jpg' };
    });
  }
  function doSave() {
    if (!S.src.img) { fileInput.click(); return; }
    busy(true);
    var job = S.mode === 'print' ? exportPrint() : exportPhoto();
    job.then(function (r) {
      IT.download(r.blob, r.name);
      busy(false);
      toast('已保存：' + r.name);
    }).catch(function (e) {
      busy(false);
      toast('保存失败：' + (e.message || e));
    });
  }

  /* ---------------- 面板开合与模式切换 ---------------- */
  function openPanel() { elApp.classList.add('panel-open'); }
  function closePanel() { elApp.classList.remove('panel-open'); }
  function setTab(tab) {
    if (tab === 'print') { setMode('print'); return; }
    S.mode = 'photo'; S.tab = tab;
    if (isMobile()) openPanel();
    render();
  }
  function setMode(mode) {
    S.mode = mode;
    if (mode === 'photo' && S.tab === 'print') S.tab = 'bg';
    if (mode === 'print' && isMobile()) openPanel();
    if (mode === 'photo' && isMobile()) closePanel();
    render();
  }

  /* ---------------- 事件绑定 ---------------- */
  function setScale(s) {
    S.transform.scale = clamp(Math.round(s * 100) / 100, 0.5, 4);
    elZoomLabel.textContent = Math.round(S.transform.scale * 100) + '%';
    renderView();
  }
  var drag = null;
  function bind() {
    /* 顶栏 */
    elOpen.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (f) loadFile(f);
      fileInput.value = '';
    });
    elSaveTop.addEventListener('click', doSave);
    elSaveBottom.addEventListener('click', doSave);
    qsa('.st-seg button').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });
    /* 功能栏 */
    qsa('.st-rail button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    elPanelClose.addEventListener('click', closePanel);
    elPanelMask.addEventListener('click', closePanel);
    /* 空状态 */
    elEmpty.addEventListener('click', function () { fileInput.click(); });
    /* 换底色 */
    elTol.addEventListener('input', function () {
      S.tol = parseInt(elTol.value, 10) || 46;
      elTolVal.textContent = String(S.tol);
      S.comp = null; S.fg = null; S.fgKey = '';
      clearTimeout(bind._tolT);
      bind._tolT = setTimeout(function () { if (S.src.data && S.bg.kind !== 'orig') render(); }, 160);
    });
    elFeather.addEventListener('input', function () {
      S.feather = parseInt(elFeather.value, 10) || 0;
      elFeatherVal.textContent = S.feather + ' px';
      S.comp = null; S.fg = null; S.fgKey = '';
      clearTimeout(bind._feaT);
      bind._feaT = setTimeout(function () { if (S.src.data && S.bg.kind !== 'orig') render(); }, 160);
    });
    elPick.addEventListener('click', function () {
      if (!S.src.img) { fileInput.click(); return; }
      S.picking = !S.picking;
      if (S.picking && isMobile()) closePanel();
      syncUI();
      if (S.picking) toast('在照片背景上点一下即可重新取色');
    });
    elResetSeed.addEventListener('click', function () {
      if (!S.src.img) return;
      S.src.seed = null; S.fg = null; S.fgKey = ''; S.comp = null;
      if (S.bg.kind === 'orig') { toast('已恢复自动识别；选择底色后生效'); syncUI(); return; }
      render();
      toast('已恢复自动取色');
    });
    /* 改尺寸 */
    elUnit.addEventListener('change', function () {
      S.unit = elUnit.value;
      syncUnitInputs();
    });
    elCw.addEventListener('input', function () { clearTimeout(customTimer); customTimer = setTimeout(applyCustomFromInputs, 380); });
    elCh.addEventListener('input', function () { clearTimeout(customTimer); customTimer = setTimeout(applyCustomFromInputs, 380); });
    elSaveCustom.addEventListener('click', function () {
      var f = unitFactor();
      var wv = parseFloat(elCw.value), hv = parseFloat(elCh.value);
      if (!(wv > 0) || !(hv > 0)) { toast('请先填写有效的宽高'); return; }
      var w = Math.round(wv / f), hh = Math.round(hv / f);
      if (w < 20 || hh < 20 || w > 4000 || hh > 4000) { toast('尺寸超出范围（20–4000 px）'); return; }
      S.preset = { id: 'custom', name: '自定义', w: w, h: hh, mmW: Math.round(w / 300 * 25.4 * 10) / 10, mmH: Math.round(hh / 300 * 25.4 * 10) / 10, dpi: 300 };
      S.transform = { scale: 1, u: 0, v: 0 };
      var exists = S.savedCustom.some(function (x) { return x.w === w && x.h === hh; });
      if (!exists) { S.savedCustom.unshift({ w: w, h: hh }); S.savedCustom = S.savedCustom.slice(0, 8); persistCustom(); }
      renderCustomList();
      renderSizeList();
      render();
      toast('已保存自定义尺寸 ' + w + '×' + hh);
    });
    elSizeSearch.addEventListener('input', function () {
      clearTimeout(sizeSearchTimer);
      sizeSearchTimer = setTimeout(renderSizeList, 120);
    });
    /* 美化 */
    elBeautySwitch.addEventListener('click', toggleBeauty);
    elEnhanceChip.addEventListener('click', toggleBeauty);
    elBri.addEventListener('input', function () { setBeauty(parseInt(elBri.value, 10), S.beauty.c, S.beauty.s); });
    elCon.addEventListener('input', function () { setBeauty(S.beauty.b, parseInt(elCon.value, 10), S.beauty.s); });
    elSat.addEventListener('input', function () { setBeauty(S.beauty.b, S.beauty.c, parseInt(elSat.value, 10)); });
    elBeautyReset.addEventListener('click', function () { setBeauty(0, 0, 0); });
    /* 排版 */
    elPaperW.addEventListener('input', function () {
      S.print.customWmm = parseInt(elPaperW.value, 10) || 100;
      clearTimeout(bind._ppT); bind._ppT = setTimeout(render, 220);
    });
    elPaperH.addEventListener('input', function () {
      S.print.customHmm = parseInt(elPaperH.value, 10) || 150;
      clearTimeout(bind._ppT); bind._ppT = setTimeout(render, 220);
    });
    elCustomRows.addEventListener('change', function () {
      S.print.customRows = elCustomRows.checked;
      elRowsColsWrap.hidden = !S.print.customRows;
      if (S.print.customRows) {
        var gs = gridSpec();
        elCols.value = String(S.print.cols || gs.cols);
        elRows.value = String(S.print.rows || gs.rows);
      }
      render();
    });
    elCols.addEventListener('input', function () {
      S.print.cols = parseInt(elCols.value, 10) || 1;
      clearTimeout(bind._rcT); bind._rcT = setTimeout(render, 200);
    });
    elRows.addEventListener('input', function () {
      S.print.rows = parseInt(elRows.value, 10) || 1;
      clearTimeout(bind._rcT); bind._rcT = setTimeout(render, 200);
    });
    /* 画布拖拽 / 缩放 / 取色 */
    viewCanvas.addEventListener('pointerdown', function (e) {
      if (!S.src.img || S.mode === 'print') return;
      if (S.picking) {
        var r = viewCanvas.getBoundingClientRect();
        var fx = clamp((e.clientX - r.left) / r.width, 0, 1), fy = clamp((e.clientY - r.top) / r.height, 0, 1);
        var win = photoCrop(r.width, r.height);
        var wx = clamp(Math.round(win.x + fx * win.w), 0, S.src.W - 1), wy = clamp(Math.round(win.y + fy * win.h), 0, S.src.H - 1);
        var d = S.src.data.data, o = (wy * S.src.W + wx) * 4;
        S.src.seed = { r: d[o], g: d[o + 1], b: d[o + 2] };
        S.picking = false;
        if (S.bg.kind === 'orig') {
          toast('已取色 ' + rgbHex(d[o], d[o + 1], d[o + 2]) + '，请选择要换的底色');
          syncUI();
        } else {
          S.fg = null; S.fgKey = ''; S.comp = null;
          render();
          toast('已取色 ' + rgbHex(d[o], d[o + 1], d[o + 2]) + '，已按新背景重新识别');
        }
        return;
      }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { viewCanvas.setPointerCapture(e.pointerId); } catch (err) {}
      elFrame.classList.add('is-drag');
    });
    viewCanvas.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      S.transform.u = clamp(S.transform.u + dx / S.view.FW, -1.2, 1.2);
      S.transform.v = clamp(S.transform.v + dy / S.view.FH, -1.2, 1.2);
      renderView();
    });
    function endDrag() { drag = null; elFrame.classList.remove('is-drag'); }
    viewCanvas.addEventListener('pointerup', endDrag);
    viewCanvas.addEventListener('pointercancel', endDrag);
    elFrame.addEventListener('wheel', function (e) {
      if (!S.src.img || S.mode === 'print') return;
      e.preventDefault();
      setScale(S.transform.scale * (e.deltaY < 0 ? 1.08 : 0.926));
    }, { passive: false });
    elFrame.addEventListener('dblclick', function () {
      if (!S.src.img || S.mode === 'print') return;
      S.transform = { scale: 1, u: 0, v: 0 };
      elZoomLabel.textContent = '100%';
      renderView();
    });
    /* 对比 / 缩放 */
    ['pointerdown'].forEach(function (ev) {
      elCompare.addEventListener(ev, function (e) {
        e.preventDefault();
        if (elCompare.disabled) return;
        S.compare = true; draw();
      });
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      elCompare.addEventListener(ev, function () { if (S.compare) { S.compare = false; draw(); } });
    });
    elZoomIn.addEventListener('click', function () { setScale(S.transform.scale + 0.1); });
    elZoomOut.addEventListener('click', function () { setScale(S.transform.scale - 0.1); });
    /* 拖拽图片到舞台 */
    ['dragenter', 'dragover'].forEach(function (ev) {
      elStage.addEventListener(ev, function (e) { e.preventDefault(); elStage.classList.add('is-over'); });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      elStage.addEventListener(ev, function (e) { e.preventDefault(); if (e.target === elStage) elStage.classList.remove('is-over'); });
    });
    elStage.addEventListener('drop', function (e) {
      e.preventDefault(); elStage.classList.remove('is-over');
      var files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) loadFile(files[0]);
    });
  }

  /* ---------------- 初始化 ---------------- */
  function initQuery() {
    var qs = new URLSearchParams(location.search);
    var doc = (qs.get('doc') || '').toLowerCase();
    var map = { idcard: 'idcard', passport: 'passport2', hkmo: 'hkmo', tw: 'tw', marriage: 'marriage', divorce: 'divorce' };
    if (map[doc]) {
      var it = ITEM_MAP[map[doc]] || ITEM_MAP.idcard;
      if (it) { S.activeCat = '身份证件'; applyItem(it); }
    }
    if (qs.get('mode') === 'print') S.mode = 'print';
  }
  function init() {
    S.unit = 'px';
    loadCustom();
    renderBgGrid();
    renderChips();
    renderPaperList();
    renderCustomList();
    renderSizeList();
    bind();
    initQuery();
    elPaperW.value = String(S.print.customWmm);
    elPaperH.value = String(S.print.customHmm);
    syncUnitInputs();
    render();
    setTimeout(render, 60);
  }
  init();
})();