/* 图小盒 · 工具页面交互（根据 body[data-tool] 渲染对应界面）
 * 所有运算调用 IT（engine.js），全部在本地浏览器完成。
 */
(function () {
  'use strict';
  var IT = window.IT, h = IT.h;
  var app = document.getElementById('app');
  var tool = document.body.getAttribute('data-tool');
  if (!app || !tool) return;

  var params = {};
  try { params = JSON.parse(document.body.getAttribute('data-params') || '{}') || {}; } catch (e) { params = {}; }

  /* ---------- 通用小部件 ---------- */
  function field(label, control) {
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control);
  }
  function selectCtrl(list, value) {
    var s = h('select', { class: 'ctl' }, list.map(function (o) {
      return h('option', { value: o[0], selected: String(o[0]) === String(value) }, o[1]);
    }));
    s.value = String(value == null ? '' : value);
    return s;
  }
  function numCtrl(value, placeholder, step, min) {
    return h('input', { type: 'number', class: 'ctl ctl-num', min: min == null ? '0' : String(min), step: step || '10', placeholder: placeholder || '', value: value ? String(value) : '' });
  }
  function rangeCtrl(min, max, step, value) {
    var r = h('input', { type: 'range', class: 'ctl ctl-range', min: String(min), max: String(max), step: String(step), value: String(value) });
    return r;
  }
  function readAs(file, kind) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('读取文件失败')); };
      if (kind === 'text') fr.readAsText(file); else fr.readAsDataURL(file);
    });
  }

  /* ---------- 结果列表 ---------- */
  function resultCard(r) {
    var hasImg = r.blob && /^image\//.test(r.blob.type || '');
    var delta = r.before ? Math.round((1 - r.after / r.before) * 100) : 0;
    var badge = null;
    if (r.before) {
      badge = r.after <= r.before
        ? h('span', { class: 'badge good' }, '↓ ' + delta + '%')
        : h('span', { class: 'badge warn' }, '↑ ' + Math.abs(delta) + '%');
    }
    return h('div', { class: 'result-item' },
      h('div', { class: 'result-thumb-wrap' }, hasImg ? h('img', { class: 'result-thumb', alt: '', src: URL.createObjectURL(r.blob) }) : h('span', { class: 'result-file-ico' }, 'FILE')),
      h('div', { class: 'result-info' },
        h('div', { class: 'result-name', title: r.name }, r.name),
        h('div', { class: 'result-meta' },
          r.before ? h('span', null, '原 ' + IT.fmtBytes(r.before)) : null,
          r.before ? h('span', { class: 'arrow' }, '→') : null,
          h('span', { class: 'result-after' }, IT.fmtBytes(r.after)),
          badge,
          r.size ? h('span', { class: 'dim' }, r.size) : null
        ),
        r.note ? h('div', { class: 'result-note' }, r.note) : null
      ),
      h('button', { type: 'button', class: 'btn btn-small', onclick: function () { IT.download(r.blob, r.name); } }, '下载')
    );
  }

  function makeResultList(zipName) {
    var items = [];
    var summary = h('div', { class: 'result-summary' });
    var zipBtn = h('button', { type: 'button', class: 'btn btn-primary btn-small' }, '打包下载 ZIP');
    var list = h('div', { class: 'result-list' });
    zipBtn.style.display = 'none';
    zipBtn.addEventListener('click', function () {
      zipBtn.disabled = true;
      var old = zipBtn.textContent;
      zipBtn.textContent = '正在打包…';
      IT.zipDownload(items.map(function (it) { return { name: it.name, blob: it.blob }; }), zipName || '图小盒-打包.zip')
        .then(function () { zipBtn.disabled = false; zipBtn.textContent = old; })
        .catch(function (e) { alert(e.message || '打包失败'); zipBtn.disabled = false; zipBtn.textContent = old; });
    });
    var wrap = h('div', { class: 'results' }, h('div', { class: 'result-head' }, summary, zipBtn), list);
    wrap.style.display = 'none';
    return {
      el: wrap,
      items: items,
      add: function (r) {
        items.push(r);
        list.appendChild(resultCard(r));
        wrap.style.display = '';
        zipBtn.style.display = items.length > 1 ? '' : 'none';
      },
      setSummary: function (t) { summary.textContent = t; },
      reset: function () { items.length = 0; list.innerHTML = ''; wrap.style.display = 'none'; }
    };
  }

  /* ============================================================
   * 1. 压缩 / 格式转换
   * params: { target: KB, mime: 'image/jpeg'|'image/webp'|'image/png'|'', quality: 0-100, maxDim: px, fixedMime: bool }
   * ============================================================ */
  function buildCompress(p, convertOnly) {
    var mimeSel = selectCtrl([['', '智能（推荐）'], ['image/jpeg', 'JPEG（照片首选，体积小）'], ['image/webp', 'WebP（体积最小）'], ['image/png', 'PNG（无损，体积较大）']], p.mime || '');
    var targetInput = numCtrl(p.target || '', '不限制', '10');
    var quality = rangeCtrl(30, 100, 5, p.quality || 80);
    var qualityLabel = h('span', { class: 'ctl-suffix' }, (p.quality || 80) + '%');
    quality.addEventListener('input', function () { qualityLabel.textContent = quality.value + '%'; });
    var maxDimInput = numCtrl(p.maxDim || '', '不限制', '100');
    var results = makeResultList('图小盒-压缩结果.zip');
    var status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var busy = false;

    function run(files) {
      if (busy) return;
      busy = true;
      results.reset();
      var before = 0, after = 0, okCount = 0;
      var seq = Promise.resolve();
      files.forEach(function (file, idx) {
        seq = seq.then(function () {
          status.textContent = '正在处理 ' + (idx + 1) + ' / ' + files.length + '：' + file.name;
          var opts = {
            mime: mimeSel.value,
            quality: parseInt(quality.value, 10) / 100,
            targetBytes: (parseInt(targetInput.value, 10) || 0) * 1024,
            maxDim: parseInt(maxDimInput.value, 10) || 0
          };
          if (convertOnly) { delete opts.targetBytes; opts.targetBytes = 0; }
          return IT.processImage(file, opts).then(function (res) {
            before += file.size; after += res.blob.size; okCount++;
            results.add({ name: res.name, blob: res.blob, before: file.size, after: res.blob.size, note: res.note, size: res.width + ' × ' + res.height });
          });
        }).catch(function (err) {
          results.add({ name: file.name, blob: file, before: file.size, after: file.size, note: '处理失败：' + (err && err.message || err) });
        });
      });
      seq.then(function () {
        busy = false;
        status.textContent = '';
        results.setSummary('共 ' + okCount + ' 张成功 · ' + IT.fmtBytes(before) + ' → ' + IT.fmtBytes(after) + (before ? '（体积变化 ' + Math.round((1 - after / before) * 100) + '%）' : ''));
      });
    }

    var optRow = h('div', { class: 'options' },
      convertOnly ? null : field('目标大小（KB，可选）', targetInput),
      field('输出格式', mimeSel),
      convertOnly ? null : field('最长边限制（px，可选）', maxDimInput),
      field('清晰度', h('span', { class: 'range-wrap' }, quality, qualityLabel))
    );
    app.appendChild(h('div', { class: 'tool' },
      IT.dropZone({ multiple: true, onFiles: run, title: p.dropTitle || '把图片拖到这里，或点击选择（支持多张）' }),
      optRow,
      h('div', { class: 'hint' }, convertOnly ? '转换后点击“下载”；多张可打包成 ZIP。' : '不填目标大小：按清晰度压缩。填了目标大小：优先把体积压到目标以内（不达标会自动缩小尺寸，仍不达标会给出提示）。'),
      status, results.el
    ));
  }

  function buildConvert(p) { buildCompress(p, true); }

  /* ============================================================
   * 2. 调整尺寸
   * params: { width, height, mode: 'cover'|'contain'|'stretch', percent, mime, quality }
   * ============================================================ */
  function buildResize(p) {
    var wInput = numCtrl(p.width || '', '宽', '1', '1');
    var hInput = numCtrl(p.height || '', '高', '1', '1');
    var lock = h('input', { type: 'checkbox', checked: true });
    var modeSel = selectCtrl([
      ['cover', '裁剪填充（铺满目标尺寸，多余部分裁掉）'],
      ['contain', '完整缩放（不裁剪，空白处留白）'],
      ['stretch', '拉伸（不裁剪，可能变形）']
    ], p.mode || 'cover');
    var pct = numCtrl('', '例如 50 表示缩小一半', '1', '1');
    var mimeSel = selectCtrl([['', '智能'], ['image/png', 'PNG'], ['image/jpeg', 'JPEG'], ['image/webp', 'WebP']], p.mime || '');
    var quality = rangeCtrl(60, 100, 5, p.quality || 90);
    quality.style.display = 'none';
    mimeSel.addEventListener('change', function () { quality.style.display = mimeSel.value === 'image/png' ? 'none' : ''; });
    var results = makeResultList('图小盒-尺寸调整结果.zip');
    var status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var busy = false;

    function run(files) {
      if (busy) return;
      busy = true; results.reset();
      var seq = Promise.resolve();
      files.forEach(function (file, idx) {
        seq = seq.then(function () {
          status.textContent = '正在处理 ' + (idx + 1) + ' / ' + files.length + '：' + file.name;
          return IT.resizeImage(file, {
            width: wInput.value, height: hInput.value, mode: modeSel.value,
            percent: parseFloat(pct.value) || 0, lock: lock.checked,
            mime: mimeSel.value, quality: parseInt(quality.value, 10) / 100, bg: '#ffffff'
          }).then(function (res) {
            results.add({ name: res.name, blob: res.blob, before: file.size, after: res.blob.size, size: res.width + ' × ' + res.height });
          });
        }).catch(function (err) {
          results.add({ name: file.name, blob: file, before: file.size, after: file.size, note: '处理失败：' + (err && err.message || err) });
        });
      });
      seq.then(function () {
        busy = false; status.textContent = '';
        results.setSummary('共 ' + files.length + ' 张处理完成，点击下载保存。');
      });
    }

    app.appendChild(h('div', { class: 'tool' },
      IT.dropZone({ multiple: true, onFiles: run, title: '把图片拖到这里，或点击选择（支持多张）' }),
      h('div', { class: 'options' },
        field('宽度（px）', wInput),
        field('高度（px）', hInput),
        h('label', { class: 'field field-check' }, lock, h('span', { class: 'field-label' }, '锁定宽高比')),
        field('或按百分比缩放（%）', pct),
        field('适配方式', modeSel),
        field('输出格式', mimeSel),
        field('清晰度', quality)
      ),
      h('div', { class: 'hint' }, '填宽高后点上方选图即可按目标尺寸输出；预设页面已自动填好常用尺寸。'),
      status, results.el
    ));
  }

  /* ============================================================
   * 3. 加水印
   * params: { text, pos, size, opacity, color, tilt, tiled, mime }
   * ============================================================ */
  function buildWatermark(p) {
    var textInput = h('input', { type: 'text', class: 'ctl ctl-wide', placeholder: '输入水印文字', value: p.text || '' });
    var posSel = selectCtrl([
      ['tl', '左上'], ['tc', '上中'], ['tr', '右上'],
      ['ml', '左中'], ['mc', '正中'], ['mr', '右中'],
      ['bl', '左下'], ['bc', '下中'], ['br', '右下']
    ], p.pos || 'br');
    var size = rangeCtrl(3, 15, 1, p.size || 5);
    var sizeLabel = h('span', { class: 'ctl-suffix' }, (p.size || 5) + '%');
    size.addEventListener('input', function () { sizeLabel.textContent = size.value + '%'; });
    var opacity = rangeCtrl(10, 100, 5, p.opacity || 55);
    var opacityLabel = h('span', { class: 'ctl-suffix' }, (p.opacity || 55) + '%');
    opacity.addEventListener('input', function () { opacityLabel.textContent = opacity.value + '%'; });
    var colorInput = h('input', { type: 'color', class: 'ctl ctl-color', value: p.color || '#ffffff' });
    var tilt = h('input', { type: 'checkbox', checked: p.tilt !== false });
    var tiled = h('input', { type: 'checkbox', checked: !!p.tiled });
    var mimeSel = selectCtrl([['', '智能'], ['image/jpeg', 'JPEG'], ['image/png', 'PNG'], ['image/webp', 'WebP']], p.mime || '');
    var results = makeResultList('图小盒-水印结果.zip');
    var status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var busy = false;

    function drawWatermark(ctx, W, H, opt) {
      var minDim = Math.min(W, H);
      var fs = Math.max(12, Math.round(minDim * opt.size / 100));
      ctx.font = '600 ' + fs + 'px "PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
      ctx.fillStyle = opt.color;
      ctx.globalAlpha = opt.opacity;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      var m = Math.round(minDim * 0.03);
      if (opt.tiled) {
        var tw = ctx.measureText(opt.text).width + fs * 3;
        var th = fs * 4.2;
        ctx.save();
        ctx.translate(W / 2, H / 2); ctx.rotate(-30 * Math.PI / 180); ctx.translate(-W / 2, -H / 2);
        for (var y = -H * 0.5; y < H * 1.5; y += th) {
          for (var x = -W * 0.5; x < W * 1.5; x += tw) ctx.fillText(opt.text, x, y);
        }
        ctx.restore();
      } else {
        var tw2 = ctx.measureText(opt.text).width;
        var pos = opt.pos || 'br';
        var x = pos.charAt(1) === 'l' ? m : pos.charAt(1) === 'c' ? (W - tw2) / 2 : W - m - tw2;
        var y = pos.charAt(0) === 't' ? m + fs / 2 : pos.charAt(0) === 'm' ? H / 2 : H - m - fs / 2;
        ctx.save();
        if (opt.tilt) {
          ctx.translate(x + tw2 / 2, y); ctx.rotate(-30 * Math.PI / 180);
          ctx.fillText(opt.text, -tw2 / 2, 0);
        } else {
          ctx.fillText(opt.text, x, y);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function run(files) {
      if (busy) return;
      var text = textInput.value.trim();
      if (!text) { alert('请先输入水印文字'); return; }
      busy = true; results.reset();
      var seq = Promise.resolve();
      files.forEach(function (file, idx) {
        seq = seq.then(function () {
          status.textContent = '正在处理 ' + (idx + 1) + ' / ' + files.length + '：' + file.name;
          return IT.loadImage(file).then(function (img) {
            var srcMime = file.type || IT.guessMime(file.name);
            var mime = mimeSel.value || (srcMime === 'image/png' ? 'image/png' : 'image/jpeg');
            if (mime === 'image/webp' && !IT.webpSupported()) mime = 'image/jpeg';
            var canvas = IT.imageToCanvas(img, 6000, mime === 'image/jpeg', '#ffffff');
            var ctx = canvas.getContext('2d');
            drawWatermark(ctx, canvas.width, canvas.height, {
              text: text, pos: posSel.value, size: parseInt(size.value, 10),
              opacity: parseInt(opacity.value, 10) / 100, color: colorInput.value,
              tilt: tilt.checked, tiled: tiled.checked
            });
            var q = mime === 'image/png' ? undefined : 0.9;
            return IT.canvasToBlob(canvas, mime, q).then(function (blob) {
              results.add({
                name: IT.baseName(file.name) + '-水印.' + IT.extFromMime(mime), blob: blob,
                before: file.size, after: blob.size, size: canvas.width + ' × ' + canvas.height
              });
            });
          });
        }).catch(function (err) {
          results.add({ name: file.name, blob: file, before: file.size, after: file.size, note: '处理失败：' + (err && err.message || err) });
        });
      });
      seq.then(function () { busy = false; status.textContent = ''; results.setSummary('共 ' + files.length + ' 张已加水印'); });
    }

    app.appendChild(h('div', { class: 'tool' },
      IT.dropZone({ multiple: true, onFiles: run, title: '把图片拖到这里，或点击选择（支持多张）' }),
      h('div', { class: 'options' },
        field('水印文字', textInput),
        field('位置', posSel),
        field('字号（占短边比例）', h('span', { class: 'range-wrap' }, size, sizeLabel)),
        field('透明度', h('span', { class: 'range-wrap' }, opacity, opacityLabel)),
        field('颜色', colorInput),
        h('label', { class: 'field field-check' }, tilt, h('span', { class: 'field-label' }, '倾斜 -30°')),
        h('label', { class: 'field field-check' }, tiled, h('span', { class: 'field-label' }, '平铺整张图')),
        field('输出格式', mimeSel)
      ),
      h('div', { class: 'hint' }, '白色文字适合深色照片，深色文字适合浅色背景。给证件、合同加水印时建议用平铺 + 半透明。'),
      status, results.el
    ));
  }

  /* ============================================================
   * 4. 二维码生成
   * ============================================================ */
  function buildQrcode(p) {
    var ta = h('textarea', { class: 'ctl ctl-area', rows: '3', placeholder: '输入网址或任意文字，例如 https://example.com' });
    ta.value = p.text || '';
    var sizeSel = selectCtrl([['256', '256 × 256'], ['512', '512 × 512'], ['1024', '1024 × 1024']], '512');
    var fg = h('input', { type: 'color', class: 'ctl ctl-color', value: '#111827' });
    var bg = h('input', { type: 'color', class: 'ctl ctl-color', value: '#ffffff' });
    var canvas = IT.makeCanvas(512, 512);
    canvas.className = 'qr-canvas';
    canvas.style.display = 'none';
    var msg = h('div', { class: 'status' });
    var dlBtn = h('button', { type: 'button', class: 'btn btn-primary', disabled: true }, '下载 PNG');
    var timer = null;

    function draw() {
      var text = ta.value.trim();
      if (!text) { canvas.style.display = 'none'; dlBtn.disabled = true; msg.textContent = ''; return; }
      IT.loadScript('https://fastly.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js').then(function () {
        var size = parseInt(sizeSel.value, 10);
        var qr = window.qrcode(0, 'M');
        qr.addData(text);
        qr.make();
        var n = qr.getModuleCount();
        var quiet = 4;
        var total = n + quiet * 2;
        var cell = size / total;
        canvas.width = size; canvas.height = size;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = bg.value; ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = fg.value;
        for (var r = 0; r < n; r++) {
          for (var c = 0; c < n; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(Math.round((c + quiet) * cell), Math.round((r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
        canvas.style.display = 'block';
        dlBtn.disabled = false;
        msg.textContent = '已生成，可直接下载 PNG 使用。';
      }).catch(function (e) { msg.textContent = e.message || '二维码组件加载失败'; });
    }

    function schedule() { clearTimeout(timer); timer = setTimeout(function () {
      try { draw(); } catch (e) { msg.textContent = '内容过长或无法编码：' + (e.message || ''); }
    }, 250); }

    ta.addEventListener('input', schedule);
    sizeSel.addEventListener('change', draw);
    fg.addEventListener('input', draw);
    bg.addEventListener('input', draw);
    dlBtn.addEventListener('click', function () { canvas.toBlob(function (b) { IT.download(b, '二维码-' + canvas.width + '.png'); }, 'image/png'); });

    app.appendChild(h('div', { class: 'tool' },
      h('div', { class: 'options' }, field('内容（网址 / 文字）', ta)),
      h('div', { class: 'options' },
        field('尺寸', sizeSel), field('前景色', fg), field('背景色', bg)
      ),
      h('div', { class: 'qr-stage' }, canvas, h('div', { class: 'qr-actions' }, dlBtn, msg)),
      h('div', { class: 'hint' }, '二维码在本机生成，内容不会被发送到任何服务器。深色码点配浅色底更容易被扫码识别。')
    ));
    if (ta.value.trim()) draw();
  }

  /* ============================================================
   * 5. Base64 互转
   * ============================================================ */
  function buildBase64(p) {
    if (p.mode === 'b642file' || p.mode === 'decode') return buildBase64Decode();
    return buildBase64Encode();
  }

  function buildBase64Encode() {
    var ta = h('textarea', { class: 'ctl ctl-area', rows: '6', placeholder: '选择图片后，这里会显示 Base64 编码', readonly: true });
    var stripChk = h('input', { type: 'checkbox' });
    var meta = h('div', { class: 'status' });
    var copyBtn = h('button', { type: 'button', class: 'btn' }, '复制编码');
    var preview = h('img', { class: 'b64-preview', alt: '预览' });
    preview.style.display = 'none';
    var lastUrl = '';
    var plain = '';

    function refresh() {
      if (!lastUrl) return;
      ta.value = stripChk.checked ? plain : lastUrl;
    }
    stripChk.addEventListener('change', refresh);
    copyBtn.addEventListener('click', function () {
      if (!ta.value) { meta.textContent = '还没有内容，请先选择图片'; return; }
      IT.copyText(ta.value).then(function (ok) { meta.textContent = ok ? '已复制到剪贴板（' + ta.value.length + ' 个字符）' : '复制失败，请手动全选复制'; });
    });

    app.appendChild(h('div', { class: 'tool' },
      IT.dropZone({ multiple: false, onFiles: function (files) {
        var file = files[0];
        readAs(file, 'dataurl').then(function (url) {
          lastUrl = url;
          plain = url.split(',')[1] || '';
          meta.textContent = file.name + ' · ' + IT.fmtBytes(file.size) + ' → Base64 约 ' + IT.fmtBytes(plain.length) + '（编码后增大约 33%）';
          preview.src = url; preview.style.display = 'block';
          refresh();
        });
      } }),
      h('div', { class: 'options' },
        h('label', { class: 'field field-check' }, stripChk, h('span', { class: 'field-label' }, '只复制纯 Base64（去掉 data:image/...;base64, 前缀）')),
        copyBtn
      ),
      h('div', { class: 'b64-row' }, preview, ta),
      meta,
      h('div', { class: 'hint' }, 'Base64 适用于把图片内嵌进 HTML / CSS / JSON。图片越大，编码后的文本越长，网页体积也会随之增加；大图建议仍用独立文件链接。')
    ));
  }

  function buildBase64Decode() {
    var ta = h('textarea', { class: 'ctl ctl-area', rows: '6', placeholder: '粘贴 Base64 字符串或完整的 data:image/png;base64,... ' });
    var btn = h('button', { type: 'button', class: 'btn btn-primary' }, '解析为图片');
    var meta = h('div', { class: 'status' });
    var preview = h('img', { class: 'b64-preview', alt: '预览' });
    preview.style.display = 'none';
    var out = null;

    function sniffMime(b64) {
      if (b64.indexOf('/9j/') === 0) return 'image/jpeg';
      if (b64.indexOf('iVBOR') === 0) return 'image/png';
      if (b64.indexOf('UklGR') === 0) return 'image/webp';
      if (b64.indexOf('R0lGOD') === 0) return 'image/gif';
      if (b64.indexOf('PHN2Zy') === 0 || b64.indexOf('PD94') === 0) return 'image/svg+xml';
      return 'image/png';
    }

    btn.addEventListener('click', function () {
      var raw = ta.value.trim();
      if (!raw) { meta.textContent = '请先粘贴 Base64 内容'; return; }
      var mime = '';
      var body = raw;
      var m = raw.match(/^data:([^;,]+)?(;charset=[^;,]+)?;base64,(.*)$/s);
      if (m) { mime = m[1] || sniffMime(m[3].trim()); body = m[3]; }
      else { mime = sniffMime(raw); }
      body = body.replace(/\s+/g, '');
      try {
        var bin = atob(body);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var blob = new Blob([arr], { type: mime });
        out = blob;
        var url = URL.createObjectURL(blob);
        preview.src = url; preview.style.display = 'block';
        meta.textContent = '解析成功：' + mime + ' · ' + IT.fmtBytes(blob.size);
      } catch (e) {
        out = null; preview.style.display = 'none';
        meta.textContent = '解析失败：不是有效的 Base64 字符串（请检查是否复制完整）';
      }
    });
    var dl = h('button', { type: 'button', class: 'btn', onclick: function () {
      if (!out) { meta.textContent = '请先解析出图片'; return; }
      IT.download(out, 'base64图片.' + IT.extFromMime(out.type));
    } }, '下载图片');

    app.appendChild(h('div', { class: 'tool' },
      h('div', { class: 'options' }, field('Base64 内容', ta)),
      h('div', { class: 'options' }, btn, dl),
      h('div', { class: 'b64-row' }, preview),
      meta
    ));
  }

  /* ============================================================
   * 6. EXIF 查看 / 清除
   * ============================================================ */
  var EXIF_LABELS = [
    ['Make', '相机品牌'], ['Model', '相机型号'], ['LensModel', '镜头'],
    ['DateTimeOriginal', '拍摄时间'], ['ExposureTime', '快门速度'], ['FNumber', '光圈'],
    ['ISO', 'ISO 感光度'], ['FocalLength', '焦距（mm）'], ['Orientation', '方向'],
    ['Software', '生成软件'], ['Artist', '作者'], ['Copyright', '版权']
  ];

  function loadExifr() {
    return IT.loadScript('https://fastly.jsdelivr.net/npm/exifr@7.1.3/dist/full.umd.js');
  }

  function buildExif(p) {
    var strip = p.mode === 'strip';
    var info = h('div', { class: 'exif-info' });
    var results = makeResultList('图小盒-去EXIF结果.zip');
    var status = h('div', { class: 'status' });

    function fmtVal(v) {
      if (v == null) return '';
      if (v instanceof Date) return v.toLocaleString('zh-CN');
      if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
      if (typeof v === 'object' && v.length !== undefined && typeof v !== 'string') return Array.prototype.join.call(v, ', ');
      return String(v);
    }

    function showExif(data) {
      info.innerHTML = '';
      if (!data || !Object.keys(data).length) {
        info.appendChild(h('div', { class: 'exif-empty' }, '这张图片没有可读取的 EXIF 信息（已清理过，或本身不含拍摄信息）。'));
        return 0;
      }
      var keys = Object.keys(data).filter(function (k) { return data[k] !== undefined && data[k] !== null; });
      var tbl = h('table', { class: 'exif-table' });
      EXIF_LABELS.forEach(function (pair) {
        if (data[pair[0]] !== undefined && data[pair[0]] !== null) {
          tbl.appendChild(h('tr', null, h('th', null, pair[1]), h('td', null, fmtVal(data[pair[0]]))));
        }
      });
      if (data.latitude != null && data.longitude != null) {
        var lat = Number(data.latitude).toFixed(6), lon = Number(data.longitude).toFixed(6);
        tbl.appendChild(h('tr', null, h('th', null, 'GPS 定位'),
          h('td', null, lat + ', ' + lon, ' ', h('a', { href: 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=16/' + lat + '/' + lon, target: '_blank', rel: 'noopener nofollow' }, '在地图查看'))));
      }
      info.appendChild(tbl);
      info.appendChild(h('div', { class: 'exif-count' }, '共读取到 ' + keys.length + ' 个字段。' + (data.latitude != null ? '注意：该图片包含精确拍摄位置。' : '')));
      return keys.length;
    }

    if (!strip) {
      app.appendChild(h('div', { class: 'tool' },
        IT.dropZone({ multiple: false, onFiles: function (files) {
          var file = files[0];
          info.innerHTML = ''; status.textContent = '正在读取 EXIF 信息…';
          loadExifr().then(function () {
            return window.exifr.parse(file, { gps: true }).catch(function () { return null; });
          }).then(function (data) {
            status.textContent = file.name + ' · ' + IT.fmtBytes(file.size);
            showExif(data);
          }).catch(function (e) { status.textContent = e.message || '读取失败'; });
        } }),
        status, info,
        h('div', { class: 'hint' }, 'EXIF 是照片里隐藏的拍摄信息，可能包含拍摄时间、设备型号和 GPS 位置。发到网上前建议先清除。')
      ));
    } else {
      app.appendChild(h('div', { class: 'tool' },
        IT.dropZone({ multiple: true, onFiles: function (files) {
          results.reset(); status.textContent = '';
          var seq = Promise.resolve();
          files.forEach(function (file, idx) {
            seq = seq.then(function () {
              status.textContent = '正在处理 ' + (idx + 1) + ' / ' + files.length + '：' + file.name;
              return IT.loadImage(file).then(function (img) {
                var srcMime = file.type || IT.guessMime(file.name);
                var mime = srcMime === 'image/png' ? 'image/png' : 'image/jpeg';
                // 重新绘制到 canvas 再导出 = 只保留像素，EXIF / GPS / 设备信息全部丢弃
                var canvas = IT.imageToCanvas(img, 0, mime === 'image/jpeg', '#ffffff');
                return IT.canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : 0.92).then(function (blob) {
                  results.add({
                    name: IT.baseName(file.name) + '-已去EXIF.' + IT.extFromMime(mime), blob: blob,
                    before: file.size, after: blob.size, note: '已移除拍摄信息、设备信息与 GPS 位置（像素重新编码）',
                    size: canvas.width + ' × ' + canvas.height
                  });
                });
              });
            }).catch(function (err) {
              results.add({ name: file.name, blob: file, before: file.size, after: file.size, note: '处理失败：' + (err && err.message || err) });
            });
          });
          seq.then(function () { status.textContent = ''; results.setSummary('共 ' + files.length + ' 张已清除 EXIF'); });
        } }),
        status, results.el,
        h('div', { class: 'hint' }, '清除原理：把图片重新绘制成像素后再导出，原有元数据不会保留。输出为 JPEG（PNG 原图输出 PNG），画质几乎无损。')
      ));
    }
  }

  /* ============================================================
   * 7. 九宫格切图
   * ============================================================ */
  function buildGrid(p) {
    var rowsSel = selectCtrl([['3', '九宫格 3 × 3'], ['2', '四宫格 2 × 2'], ['4', '十六宫格 4 × 4']], p.rows || '3');
    var results = makeResultList('图小盒-切图结果.zip');
    var preview = h('div', { class: 'grid-preview' });
    var status = h('div', { class: 'status' });

    function run(files) {
      var file = files[0];
      var n = parseInt(rowsSel.value, 10);
      results.reset(); preview.innerHTML = ''; status.textContent = '正在切图…';
      IT.loadImage(file).then(function (img) {
        var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        var side = Math.min(iw, ih);
        var sx = (iw - side) / 2, sy = (ih - side) / 2;
        var tile = Math.floor(side / n);
        var jobs = [];
        for (var r = 0; r < n; r++) {
          for (var c = 0; c < n; c++) {
            var canvas = IT.makeCanvas(tile, tile);
            canvas.getContext('2d').drawImage(img, sx + c * tile, sy + r * tile, tile, tile, 0, 0, tile, tile);
            jobs.push({ canvas: canvas, idx: r * n + c + 1 });
          }
        }
        var seq = Promise.resolve();
        jobs.forEach(function (job) {
          seq = seq.then(function () {
            return IT.canvasToBlob(job.canvas, 'image/png').then(function (blob) {
              var name = IT.baseName(file.name) + '-' + (n === 3 ? '九宫格' : n + 'x' + n) + '-' + job.idx + '.png';
              results.add({ name: name, blob: blob, size: tile + ' × ' + tile });
              preview.appendChild(h('img', { class: 'grid-cell', alt: String(job.idx), src: URL.createObjectURL(blob) }));
            });
          });
        });
        return seq.then(function () {
          status.textContent = '切好了：共 ' + jobs.length + ' 张，每张 ' + tile + ' × ' + tile + ' px（已按正方形居中裁剪）。';
          results.setSummary('共 ' + jobs.length + ' 张 · 点右侧按钮逐张下载，或打包 ZIP');
          preview.style.gridTemplateColumns = 'repeat(' + n + ',1fr)';
        });
      }).catch(function (e) { status.textContent = '处理失败：' + (e.message || e); });
    }

    rowsSel.addEventListener('change', function () { preview.style.gridTemplateColumns = ''; });

    app.appendChild(h('div', { class: 'tool' },
      IT.dropZone({ multiple: false, onFiles: run, title: '把一张图片拖到这里，或点击选择' }),
      h('div', { class: 'options' }, field('切分方式', rowsSel)),
      preview, status, results.el,
      h('div', { class: 'hint' }, '自动取图片中间的正方形区域切分，适合发朋友圈、小红书、抖音的多图排版。')
    ));
  }

/* ============================================================
   * 8. 证件照规格图例（idguide）
   * ============================================================ */
  var TRAVEL_POINTS = [
    '6 个月内近照，正面免冠，表情自然、双眼睁开、双唇自然闭合，全部面部特征清晰',
    '不穿白色或浅色衣服（建议深色有领上衣）；不戴帽子、头巾等头饰（宗教原因且不遮挡面部除外）',
    '五官清晰、双耳露出，头发不遮挡眉毛；不戴耳环项链等饰品',
    '常戴眼镜者可配戴，镜片不得有色、不得反光，镜框不得遮挡眼睛或造成阴影',
    '背景均匀白色（部分受理窗口接受淡蓝色 / 浅灰色，以当地为准），无阴影、无边框',
    '不得使用合成照、翻拍纸质照片；不建议美颜或修图改变外貌'
  ];
  function travelDoc(key, name, tab) {
    return {
      key: key, name: name, tab: tab,
      w: 390, h: 567, mmW: 33, mmH: 48, dpi: 300,
      bg: '#ffffff', bgLabel: '白底', bgGroups: ['white', 'lightblue'],
      bgNote: '均匀白色（部分窗口接受淡蓝色 / 浅灰色，以当地为准）',
      format: 'JPEG，24 位真彩色，300 dpi',
      fileText: '一般 30–80 KB',
      fileMin: 30, fileMax: 80,
      headText: '头部宽度 15–22 mm（脸部 189–283 px）；头部长度 28–33 mm（354–402 px）；头顶发际距上边 25–45 px；瞳孔距 82–118 px',
      source: '国家移民管理局《出入境证件相片照相指引》及出入境证件数字相片技术标准',
      points: TRAVEL_POINTS,
      guide: { faceW: [189, 283], top: [25, 45], eye: [152, 246], headLen: [354, 402], hairTop: 35, topLabel: '头顶发际距上边 25–45 px', eyeLabel: '眼睛距上边 152–246 px（儿童 152–293 px）' },
      sil: { kind: 'single', headTop: 35, headBottom: 405, halfW: 118 },
      preset: { size: [390, 567], bg: '#ffffff', quality: 85, dpi: 300 }
    };
  }
  var DOCS = {
    idcard: {
      key: 'idcard', name: '居民身份证', tab: '身份证',
      w: 358, h: 441, mmW: 26, mmH: 32, dpi: 350,
      bg: '#ffffff', bgLabel: '白底', bgGroups: ['white'],
      bgNote: '纯白背景，无边框',
      format: 'JPEG（压缩品质因子 70），24 位真彩色',
      fileText: '一般 14–20 KB（部分受理系统放宽至 30 KB 以内）',
      fileMin: 14, fileMax: 30,
      headText: '脸部宽 207 ± 14 px；头顶发际距上边 7–21 px；眼睛距下边沿 ≥ 207 px',
      source: 'GA/T 461—2019《居民身份证制证用数字相片技术要求》',
      points: [
        '近期彩色正面免冠头像，人像水平居中，神态自然、无明显畸变',
        '白色背景、无边框；不穿制式服装',
        '不穿白色或浅色上衣；不化浓妆、不染彩发、不佩戴耳环项链',
        '头发整理整齐、露出双耳，刘海不遮挡眉毛；常戴眼镜者应配戴眼镜',
        '不得对人像进行改变外貌的修饰、美化或合成'
      ],
      guide: { faceW: [193, 221], top: [7, 21], eye: [234, 234], topLabel: '头顶发际距上边 7–21 px', eyeLabel: '眼睛线：距下边沿 ≥ 207 px' },
      sil: { kind: 'single', headTop: 16, headBottom: 402, halfW: 104 },
      preset: { size: [358, 441], bg: '#ffffff', quality: 70, dpi: 350 }
    },
    passport: travelDoc('passport', '普通护照', '护照'),
    hkmo: travelDoc('hkmo', '往来港澳通行证', '港澳通行证'),
    tw: travelDoc('tw', '往来台湾通行证', '台湾通行证'),
    marriage: {
      key: 'marriage', name: '结婚证（结婚登记合影）', tab: '结婚证',
      w: 626, h: 413, mmW: 53, mmH: 35, dpi: 300,
      bg: '#ff0000', bgLabel: '红底', bgGroups: ['red'],
      bgNote: '单一红色背景（各地婚姻登记机关普遍要求红底）',
      format: 'JPEG（纸质照片按 53 × 35 mm 冲印；300 dpi 约 626 × 413 px）',
      fileText: '官方未限制电子文件大小；现场提交纸质 2 寸合影照片 3 张',
      fileMin: 0, fileMax: 0,
      headText: '双人近期半身免冠同版合影；头部约占照片高度的 2/3',
      source: '民政部《婚姻登记工作规范》及各地婚姻登记证件照规范',
      points: [
        '3 张 2 寸双方近期半身免冠同版合影证件照（横版 53 × 35 mm）',
        '近 6 个月内拍摄，正面像，头脸不歪斜，头发不遮挡五官',
        '背景为单一红色；头部约占照片的 2/3',
        '不穿露肩或吊带上衣；不戴有色眼镜、头饰、帽子',
        '不使用婚纱照、剧照、艺术照、合成照；3 张须为同一底版'
      ],
      guide: { mode: 'couple', headBottomRatio: 0.76 },
      sil: { kind: 'couple', headTop: 30, headBottom: 270, halfW: 60 },
      preset: { size: [626, 413], bg: '#ff0000', quality: 90, dpi: 300 }
    },
    divorce: {
      key: 'divorce', name: '离婚证（离婚登记单人照）', tab: '离婚证',
      w: 413, h: 626, mmW: 35, mmH: 53, dpi: 300,
      bg: '#ff0000', bgLabel: '红底', bgGroups: ['red', 'blue', 'lightblue'],
      bgNote: '单一底色：多数婚姻登记机关要求红色，部分地区允许蓝色，以当地为准',
      format: 'JPEG（纸质照片按 35 × 53 mm 冲印；300 dpi 约 413 × 626 px）',
      fileText: '官方未限制电子文件大小；现场双方各提交纸质 2 寸单人照 2 张',
      fileMin: 0, fileMax: 0,
      headText: '单人近期半身免冠同版证件照；头部约占照片高度的 2/3',
      source: '民政部《婚姻登记工作规范》及各地婚姻登记证件照规范',
      points: [
        '本人 2 寸单人近期半身免冠同版证件照（竖版 35 × 53 mm），双方各 2 张',
        '近 6 个月内拍摄，正面像，五官清晰，头发不遮挡眉眼',
        '单一底色：多数地方要求红色，部分地区允许蓝色，建议先向当地登记处确认',
        '头部约占照片的 2/3，不穿露肩或吊带上衣，不戴头饰、有色眼镜',
        '不使用婚纱照、艺术照、合成照，照片须为同一底版'
      ],
      guide: { mode: 'single', headBottomRatio: 0.76 },
      sil: { kind: 'single', headTop: 60, headBottom: 470, halfW: 118 },
      preset: { size: [413, 626], bg: '#ff0000', quality: 90, dpi: 300 }
    }
  };
  var DOC_LIST = [DOCS.idcard, DOCS.passport, DOCS.hkmo, DOCS.tw, DOCS.marriage, DOCS.divorce];

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function textWidthPx(text, fs) {
    var w = 0;
    for (var i = 0; i < text.length; i++) w += text.charCodeAt(i) > 255 ? fs : fs * 0.58;
    return w;
  }
  function rgbHex(r, g, b) {
    function h2(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + h2(r) + h2(g) + h2(b);
  }
  function classifyColor(r, g, b) {
    var max = Math.max(r, g, b), min = Math.min(r, g, b), lum = (r + g + b) / 3;
    var hex = rgbHex(r, g, b).toUpperCase();
    if (min >= 228 && max - min <= 18) return { group: 'white', name: '白色', hex: hex };
    if (max - min <= 14) return { group: lum > 200 ? 'lightgray' : 'other', name: lum > 200 ? '浅灰色' : '灰色', hex: hex };
    var sat = (max - min) / max, hue;
    if (max === r) hue = ((g - b) / (max - min)) * 60;
    else if (max === g) hue = (2 + (b - r) / (max - min)) * 60;
    else hue = (4 + (r - g) / (max - min)) * 60;
    if (hue < 0) hue += 360;
    if ((hue <= 18 || hue >= 340) && sat > 0.45) return { group: 'red', name: '红色', hex: hex };
    if (hue >= 190 && hue <= 250 && sat > 0.22) return { group: lum > 195 ? 'lightblue' : 'blue', name: lum > 195 ? '淡蓝色' : '蓝色', hex: hex };
    return { group: 'other', name: '其他颜色', hex: hex };
  }
  function sampleTopCorners(img) {
    var c = IT.makeCanvas(96, 96), ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 96, 96);
    var d = ctx.getImageData(0, 0, 96, 96).data;
    var r = 0, g = 0, b = 0, n = 0;
    for (var y = 0; y < 10; y++) {
      for (var x = 0; x < 10; x++) {
        var i1 = (y * 96 + (95 - x)) * 4, i2 = (y * 96 + x) * 4;
        r += d[i1] + d[i2]; g += d[i1 + 1] + d[i2 + 1]; b += d[i1 + 2] + d[i2 + 2]; n += 2;
      }
    }
    return classifyColor(r / n, g / n, b / n);
  }
  function silhouetteSvg(doc) {
    var W = doc.w, H = doc.h, sil = doc.sil, fill = '#B7C7C2';
    if (sil.kind === 'couple') {
      var ry = (sil.headBottom - sil.headTop) / 2, cy = (sil.headTop + sil.headBottom) / 2;
      return [W * 0.34, W * 0.66].map(function (cx) {
        return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + sil.halfW + '" ry="' + ry + '" fill="' + fill + '"/>' +
          '<ellipse cx="' + cx + '" cy="' + (H + H * 0.08) + '" rx="' + (W * 0.23) + '" ry="' + (H * 0.36) + '" fill="' + fill + '"/>';
      }).join('');
    }
    var cx0 = W / 2, ry0 = (sil.headBottom - sil.headTop) / 2, cy0 = (sil.headTop + sil.headBottom) / 2;
    return '<ellipse cx="' + cx0 + '" cy="' + cy0 + '" rx="' + sil.halfW + '" ry="' + ry0 + '" fill="' + fill + '"/>' +
      '<ellipse cx="' + cx0 + '" cy="' + (H + H * 0.05) + '" rx="' + (W * 0.45) + '" ry="' + (H * 0.24) + '" fill="' + fill + '"/>';
  }
  function svgDimH(x1, x2, y, label, fs, color) {
    var sw = Math.max(1.6, fs / 13);
    return '<g stroke="' + color + '" stroke-width="' + sw + '" fill="none">' +
      '<line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '"/>' +
      '<line x1="' + x1 + '" y1="' + (y - sw * 3) + '" x2="' + x1 + '" y2="' + (y + sw * 3) + '"/>' +
      '<line x1="' + x2 + '" y1="' + (y - sw * 3) + '" x2="' + x2 + '" y2="' + (y + sw * 3) + '"/>' +
      '</g><text x="' + ((x1 + x2) / 2) + '" y="' + (y - fs * 0.42) + '" text-anchor="middle" font-size="' + fs + '" font-weight="700" fill="' + color + '">' + escHtml(label) + '</text>';
  }
  function svgDimV(y1, y2, x, label, fs, color) {
    var sw = Math.max(1.6, fs / 13), mid = (y1 + y2) / 2, tx = x + fs * 0.95;
    return '<g stroke="' + color + '" stroke-width="' + sw + '" fill="none">' +
      '<line x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + y2 + '"/>' +
      '<line x1="' + (x - sw * 3) + '" y1="' + y1 + '" x2="' + (x + sw * 3) + '" y2="' + y1 + '"/>' +
      '<line x1="' + (x - sw * 3) + '" y1="' + y2 + '" x2="' + (x + sw * 3) + '" y2="' + y2 + '"/>' +
      '</g><text x="' + tx + '" y="' + mid + '" font-size="' + fs + '" font-weight="700" fill="' + color + '" text-anchor="middle" transform="rotate(90 ' + tx + ' ' + mid + ')">' + escHtml(label) + '</text>';
  }
  function svgMarker(num, cx, cy, r, color) {
    return '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="#fff" stroke="' + color + '" stroke-width="' + (r * 0.16).toFixed(1) + '"/>' +
      '<text x="' + cx.toFixed(1) + '" y="' + (cy + r * 0.38).toFixed(1) + '" text-anchor="middle" font-size="' + (r * 1.2).toFixed(1) + '" font-weight="800" fill="#7A2E14">' + num + '</text>';
  }
  function buildSpecSvg(doc, photoUrl, hasPhoto) {
    var W = doc.w, H = doc.h;
    var fs = Math.max(19, Math.round(W * 0.054));
    var gc = String(doc.bg).toLowerCase() === '#ff0000' ? '#FFE08A' : '#C8562F';
    var sw = Math.max(1.8, W / 220);
    var dash = (fs * 0.42).toFixed(1) + ' ' + (fs * 0.36).toFixed(1);
    var padT = fs * 2.1, padB = fs * 2.7, padL = fs * 0.6, padR = fs * 2.7;
    var vb = [-padL, -padT, W + padL + padR, H + padT + padB];
    var g = doc.guide || {}, s = [];
    var mr = fs * 0.82;
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.map(function (n) { return n.toFixed(1); }).join(' ') + '" class="spec-svg" role="img" aria-label="' + escHtml(doc.name) + '证件照规格比例图例">');
    s.push('<defs><clipPath id="specClip"><rect x="0" y="0" width="' + W + '" height="' + H + '"/></clipPath></defs>');
    s.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="' + doc.bg + '"/>');
    s.push('<g clip-path="url(#specClip)">');
    if (hasPhoto && photoUrl) {
      s.push('<image href="' + photoUrl + '" x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="xMidYMid slice"/>');
    } else {
      s.push(silhouetteSvg(doc));
    }
    // 参考线
    if (g.faceW) {
      var oL = (W - g.faceW[1]) / 2, oR = (W + g.faceW[1]) / 2, iL = (W - g.faceW[0]) / 2, iR = (W + g.faceW[0]) / 2;
      s.push('<line x1="' + oL + '" y1="0" x2="' + oL + '" y2="' + H + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      s.push('<line x1="' + oR + '" y1="0" x2="' + oR + '" y2="' + H + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      s.push('<line x1="' + iL + '" y1="0" x2="' + iL + '" y2="' + H + '" stroke="' + gc + '" stroke-width="' + (sw * 0.8) + '" stroke-dasharray="' + dash + '" opacity=".45"/>');
      s.push('<line x1="' + iR + '" y1="0" x2="' + iR + '" y2="' + H + '" stroke="' + gc + '" stroke-width="' + (sw * 0.8) + '" stroke-dasharray="' + dash + '" opacity=".45"/>');
      s.push('<line x1="0" y1="' + g.top[0] + '" x2="' + W + '" y2="' + g.top[0] + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      s.push('<line x1="0" y1="' + g.top[1] + '" x2="' + W + '" y2="' + g.top[1] + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      s.push('<line x1="0" y1="' + g.eye[0] + '" x2="' + W + '" y2="' + g.eye[0] + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      if (g.eye[1] !== g.eye[0]) s.push('<line x1="0" y1="' + g.eye[1] + '" x2="' + W + '" y2="' + g.eye[1] + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      if (g.headLen) {
        var c1 = g.hairTop + g.headLen[0], c2 = g.hairTop + g.headLen[1];
        s.push('<line x1="0" y1="' + c1 + '" x2="' + W + '" y2="' + c1 + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
        s.push('<line x1="0" y1="' + c2 + '" x2="' + W + '" y2="' + c2 + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
      }
    } else {
      var yB = H * (g.headBottomRatio || 0.76);
      s.push('<line x1="0" y1="' + yB + '" x2="' + W + '" y2="' + yB + '" stroke="' + gc + '" stroke-width="' + sw + '" stroke-dasharray="' + dash + '"/>');
    }
    s.push('</g>');
    // 序号标记（放在参考线旁，避免遮挡人脸）
    if (g.faceW) {
      var eyeMid = (g.eye[0] + g.eye[1]) / 2;
      s.push(svgMarker('2', W - mr - fs * 0.2, (g.top[0] + g.top[1]) / 2, mr, gc));
      s.push(svgMarker('1', (W + g.faceW[1]) / 2 + fs * 0.1, H * 0.62, mr, gc));
      s.push(svgMarker('3', W - mr - fs * 0.2, eyeMid, mr, gc));
      if (g.headLen) {
        var cm = g.hairTop + (g.headLen[0] + g.headLen[1]) / 2;
        s.push(svgMarker('4', W - mr - fs * 0.2, cm, mr, gc));
      }
    } else {
      s.push(svgMarker('1', W - mr - fs * 0.2, H * (g.headBottomRatio || 0.76), mr, gc));
    }
    // 尺寸标注
    s.push(svgDimH(0, W, H + fs * 1.75, doc.mmW + ' mm · ' + W + ' px', fs * 0.78, '#394A45'));
    s.push(svgDimV(0, H, W + fs * 0.7, doc.mmH + ' mm · ' + H + ' px', fs * 0.78, '#394A45'));
    s.push('</svg>');
    return s.join('');
  }
  function legendHtml(doc) {
    var g = doc.guide || {}, items = [];
    if (g.faceW) {
      items.push('<span><b>1</b>脸部宽度 ' + g.faceW[0] + '–' + g.faceW[1] + ' px（竖虚线为左右边界，外侧为上限）</span>');
      items.push('<span><b>2</b>' + escHtml(g.topLabel) + '（顶部两条横虚线之间）</span>');
      items.push('<span><b>3</b>' + escHtml(g.eyeLabel) + '</span>');
      if (g.headLen) items.push('<span><b>4</b>头部长度 ' + g.headLen[0] + '–' + g.headLen[1] + ' px（自头顶发际至下巴，不含高耸头发）</span>');
    } else {
      items.push('<span><b>1</b>人像（头顶至下巴）约占画面高度的 2/3，横虚线为头部下沿参考线</span>');
      items.push('<span style="padding-left:25px">背景须为单一颜色' + (doc.key === 'marriage' ? '（红底）' : '（多数地区要求红底）') + '，无阴影、无杂物</span>');
    }
    return items.join('');
  }

  function buildIdGuide(p) {
    var cur = DOCS[p.doc] || DOCS.idcard;
    var photo = null;
    var tabWrap = h('div', { class: 'doc-chips', role: 'tablist', 'aria-label': '选择证件类型' });
    var figWrap = h('div', { class: 'spec-figure' });
    var panel = h('div', { class: 'spec-panel' });
    var report = h('div', { class: 'check-report', 'aria-live': 'polite' });
    var checkTitle = h('h3', { class: 'check-title' }, '');
    var chipEls = {};

    DOC_LIST.forEach(function (d) {
      var b = h('button', { type: 'button', class: 'doc-chip', role: 'tab', onclick: function () { cur = DOCS[d.key] || DOCS.idcard; render(); } }, d.tab);
      chipEls[d.key] = b;
      tabWrap.appendChild(b);
    });

    function analyze() {
      if (!photo) { report.innerHTML = ''; return; }
      var doc = cur;
      var iw = photo.w, ih = photo.h, kb = photo.file.size / 1024;
      var rows = [];
      var diff = Math.abs(iw / ih - doc.w / doc.h) / (doc.w / doc.h) * 100;
      if (diff <= 2) rows.push(['ok', '画面比例', '符合（' + iw + ' × ' + ih + '，与目标比例误差 ' + diff.toFixed(1) + '%）']);
      else if (diff <= 6) rows.push(['warn', '画面比例', '接近（误差 ' + diff.toFixed(1) + '%），按 ' + doc.w + ' × ' + doc.h + ' 居中裁剪会裁掉少量边缘']);
      else rows.push(['bad', '画面比例', '不符（当前 ' + iw + ' × ' + ih + '，宽高比与 ' + doc.w + ' × ' + doc.h + ' 相差 ' + diff.toFixed(0) + '%），需要先裁剪']);
      if (iw >= doc.w && ih >= doc.h) rows.push(['ok', '像素', '满足 ' + doc.w + ' × ' + doc.h + ' px 要求，可等比缩小到规格']);
      else if (iw >= doc.w * 0.85 && ih >= doc.h * 0.85) rows.push(['warn', '像素', '略低于 ' + doc.w + ' × ' + doc.h + ' px，放大后可能发虚']);
      else rows.push(['bad', '像素', '低于 ' + doc.w + ' × ' + doc.h + ' px，清晰度可能不达标']);
      if (doc.fileMin) {
        if (kb < doc.fileMin) rows.push(['warn', '文件大小', '偏小：' + kb.toFixed(1) + ' KB，参考范围 ' + doc.fileMin + '–' + doc.fileMax + ' KB']);
        else if (kb > doc.fileMax) rows.push(['warn', '文件大小', '偏大：' + kb.toFixed(1) + ' KB，建议压缩到 ' + doc.fileMax + ' KB 以内']);
        else rows.push(['ok', '文件大小', kb.toFixed(1) + ' KB，在参考范围 ' + doc.fileMin + '–' + doc.fileMax + ' KB 内']);
      } else {
        rows.push(['ok', '文件大小', kb.toFixed(1) + ' KB（该证件现场提交纸质照片，官方未限制电子文件大小）']);
      }
      var bg = sampleTopCorners(photo.img);
      var idx = doc.bgGroups.indexOf(bg.group);
      if (idx === 0) rows.push(['ok', '背景色', '检测为' + bg.name + '（' + bg.hex + '），符合「' + doc.bgLabel + '」要求']);
      else if (idx > 0) rows.push(['warn', '背景色', '检测为' + bg.name + '（' + bg.hex + '），部分地区 / 窗口可接受，建议优先使用' + doc.bgLabel]);
      else rows.push(['bad', '背景色', '检测为' + bg.name + '（' + bg.hex + '），该证件要求' + doc.bgLabel + '；可到「证件照换底色」更换']);
      var icons = { ok: '✓', warn: '!', bad: '×' };
      report.innerHTML = '<p class="check-meta">' + escHtml(photo.file.name) + ' · ' + iw + ' × ' + ih + ' px · ' + IT.fmtBytes(photo.file.size) + '</p>' +
        '<ul class="check-list">' + rows.map(function (r) {
          return '<li class="' + r[0] + '"><span class="ck">' + icons[r[0]] + '</span><div><b>' + r[1] + '</b><span>' + escHtml(r[2]) + '</span></div></li>';
        }).join('') + '</ul>' +
        '<p class="spec-check-sub">头部大小与位置请对照图例参考线人工确认；以上结果仅供参考，最终以受理机关审核为准。</p>';
    }

    function render() {
      DOC_LIST.forEach(function (d) {
        chipEls[d.key].classList.toggle('is-active', d.key === cur.key);
        chipEls[d.key].setAttribute('aria-selected', d.key === cur.key ? 'true' : 'false');
      });
      figWrap.innerHTML = buildSpecSvg(cur, photo ? photo.url : '', !!photo) + '<div class="spec-legend">' + legendHtml(cur) + '</div>';
      var facts = [
        ['照片尺寸', cur.mmW + ' × ' + cur.mmH + ' mm' + (cur.key === 'marriage' ? '（横版）' : cur.key === 'divorce' ? '（竖版）' : '')],
        ['像素 / 分辨率', cur.w + ' × ' + cur.h + ' px · ' + cur.dpi + ' dpi'],
        ['背景颜色', cur.bgNote],
        ['格式 / 大小', cur.format + '；' + cur.fileText],
        ['头像比例', cur.headText]
      ];
      panel.innerHTML = '<div class="spec-panel-head"><b>' + escHtml(cur.name) + '</b><span class="spec-bg-tag"><i style="background:' + cur.bg + '"></i>' + escHtml(cur.bgLabel) + '</span></div>' +
        '<dl class="spec-facts">' + facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + escHtml(f[1]) + '</dd></div>'; }).join('') + '</dl>' +
        '<ul class="spec-points">' + cur.points.map(function (t) { return '<li>' + escHtml(t) + '</li>'; }).join('') + '</ul>' +
        '<p class="spec-source">依据：' + escHtml(cur.source) + '。各地受理窗口执行细节可能略有差异，请以受理机关最新要求为准。</p>' +
        '<div class="spec-actions"><a class="btn btn-primary" href="/id-photo-bg-color/?doc=' + encodeURIComponent(cur.key) + '">按此规格换底色</a>' +
        '<a class="btn" href="/resize-image/">手动裁剪尺寸</a></div>';
      checkTitle.textContent = '上传照片，自检是否符合「' + cur.name + '」要求';
      analyze();
    }

    var dz = IT.dropZone({
      multiple: false,
      title: '把要检查的证件照拖到这里，或点击选择',
      sub: '照片只在本机浏览器内读取，不上传服务器',
      onFiles: function (files) {
        var file = files[0];
        IT.loadImage(file).then(function (img) {
          if (photo && photo.url) URL.revokeObjectURL(photo.url);
          photo = { file: file, img: img, url: URL.createObjectURL(file), w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
          render();
        }).catch(function (e) {
          report.innerHTML = '<p class="check-meta">读取失败：' + escHtml(e.message || e) + '</p>';
        });
      }
    });

    app.appendChild(h('div', { class: 'tool spec-tool' },
      tabWrap,
      h('div', { class: 'spec-layout' }, figWrap, panel),
      h('div', { class: 'spec-checker' },
        checkTitle,
        h('p', { class: 'spec-check-sub' }, '上传一张现有照片，自动检查画面比例、最低像素、文件大小和背景色，并把参考线叠在照片上；照片只在浏览器本地读取。'),
        dz, report
      )
    ));
    render();
  }

  /* ============================================================
   * 9. 证件照换底色（bgcolor）
   * ============================================================ */
  var COLOR_PRESETS = [
    ['#ffffff', '白底'], ['#438edb', '证件蓝'], ['#2e5fa3', '深蓝'], ['#ff0000', '证件红'],
    ['#c8161d', '深红'], ['#b8d8f2', '淡蓝'], ['#e9edf0', '浅灰']
  ];
  var BG_PRESETS = {
    orig: { w: 0, h: 0, dpi: 0, quality: 88, bg: '', label: '换底', note: '' },
    idcard: { w: 358, h: 441, dpi: 350, quality: 70, bg: '#ffffff', label: '身份证', note: '居民身份证：26 × 32 mm · 358 × 441 px · 350 dpi · 纯白背景 · JPEG（品质因子约 70），文件一般 14–20 KB。不穿白色或浅色上衣，露出双耳。' },
    travel: { w: 390, h: 567, dpi: 300, quality: 85, bg: '#ffffff', label: '出入境证件', note: '护照 / 港澳台通行证：33 × 48 mm · 390 × 567 px · 300 dpi · 均匀白色背景 · JPEG，一般 30–80 KB。不穿浅色上衣，不戴帽饰。' },
    photo1: { w: 295, h: 413, dpi: 300, quality: 90, bg: '', label: '一寸', note: '一寸证件照：25 × 35 mm · 295 × 413 px · 300 dpi，背景色按报名系统或单位要求选择。' },
    photo2: { w: 413, h: 579, dpi: 300, quality: 90, bg: '', label: '二寸', note: '二寸证件照：35 × 49 mm · 413 × 579 px · 300 dpi，背景色按报名系统或单位要求选择。' },
    marriage: { w: 626, h: 413, dpi: 300, quality: 90, bg: '#ff0000', label: '结婚证', note: '结婚证：53 × 35 mm（横版）· 约 626 × 413 px · 300 dpi · 单一红底，头部约占画面 2/3；需双人合影、同底版纸质 3 张。' },
    divorce: { w: 413, h: 626, dpi: 300, quality: 90, bg: '#ff0000', label: '离婚证', note: '离婚证：35 × 53 mm（竖版）· 约 413 × 626 px · 300 dpi · 多数地区要求红底（部分地区允许蓝底，以当地为准）；单人照纸质各 2 张。' }
  };
  function hexToRgb(hex) {
    hex = String(hex || '').replace('#', '');
    if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    var n = parseInt(hex, 16);
    if (isNaN(n)) return { r: 255, g: 255, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function colorPresetName(hex) {
    var h = String(hex).toLowerCase();
    for (var i = 0; i < COLOR_PRESETS.length; i++) if (COLOR_PRESETS[i][0] === h) return COLOR_PRESETS[i][1];
    return '';
  }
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

  function buildBgColor(p) {
    var qdoc = '';
    try { qdoc = new URLSearchParams(location.search).get('doc') || ''; } catch (e) { qdoc = ''; }
    var doc = DOCS[qdoc] || DOCS[p.doc] || null;
    var initPreset = 'orig';
    if (doc) initPreset = (doc.key === 'passport' || doc.key === 'hkmo' || doc.key === 'tw') ? 'travel' : doc.key;
    var initInfo = BG_PRESETS[initPreset] || BG_PRESETS.orig;
    var bgColor = doc ? doc.preset.bg : '#438edb';

    var sizeSel = selectCtrl([
      ['orig', '原始尺寸（不裁剪）'],
      ['idcard', '居民身份证 · 358×441（350 dpi）'],
      ['travel', '护照 / 港澳台通行证 · 390×567（300 dpi）'],
      ['photo1', '一寸 · 295×413（300 dpi）'],
      ['photo2', '二寸 · 413×579（300 dpi）'],
      ['marriage', '结婚证 · 626×413 横版（300 dpi）'],
      ['divorce', '离婚证 · 413×626 竖版（300 dpi）']
    ], initPreset);
    var presetNote = h('div', { class: 'preset-note' }, initInfo.note || '');
    var customColor = h('input', { type: 'color', value: bgColor, 'aria-label': '自定义背景色' });
    var swatchWrap = h('div', { class: 'swatch-row' });
    var swatches = [];
    COLOR_PRESETS.forEach(function (c) {
      var b = h('button', { type: 'button', class: 'bg-swatch', title: c[1] + ' ' + c[0], 'aria-label': c[1] + ' ' + c[0], style: 'background:' + c[0], onclick: function () { setBg(c[0]); } });
      swatches.push({ el: b, color: c[0] });
      swatchWrap.appendChild(b);
    });
    swatchWrap.appendChild(h('label', { class: 'bg-custom' }, customColor, '自定义'));

    var tolRange = rangeCtrl(10, 120, 2, 46);
    var tolLabel = h('span', { class: 'ctl-suffix' }, '46');
    var featherRange = rangeCtrl(0, 3, 1, 1);
    var featherLabel = h('span', { class: 'ctl-suffix' }, '1 px');
    var fmtSel = selectCtrl([['image/jpeg', 'JPEG（证件照推荐）'], ['image/png', 'PNG']], 'image/jpeg');
    var qualityRange = rangeCtrl(50, 100, 1, initInfo.quality || 88);
    var qualityLabel = h('span', { class: 'ctl-suffix' }, (initInfo.quality || 88) + '%');
    var targetInput = numCtrl('', '不限制', '5');
    var origCanvas = h('canvas', { class: 'bg-canvas is-pick', title: '点击背景处可重新取色' });
    var outCanvas = h('canvas', { class: 'bg-canvas' });
    var origMeta = h('small', null, '');
    var outMeta = h('small', null, '');
    var status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var dlBtn = h('button', { type: 'button', class: 'btn btn-primary', disabled: true }, '下载换底照片');
    var meta = h('div', { class: 'bg-meta' }, '');

    var src = { img: null, file: null, w: 0, h: 0, data: null, seed: null };
    var work = { w: 0, h: 0, fg: null, a: null };
    var out = { blob: null, name: '', w: 0, h: 0 };
    var workCanvas = IT.makeCanvas(1, 1);
    var paintSeq = 0, maskTimer = null;

    function syncSwatches() {
      swatches.forEach(function (s) { s.el.classList.toggle('is-active', s.color.toLowerCase() === String(bgColor).toLowerCase()); });
      if (/^#[0-9a-f]{6}$/i.test(bgColor)) customColor.value = bgColor;
    }
    function setBg(color) {
      bgColor = color;
      syncSwatches();
      paint();
    }
    customColor.addEventListener('input', function () { bgColor = customColor.value; syncSwatches(); paint(); });

    function autoSeed(data) {
      var W = work.w, H = work.h, d = data.data;
      function patch(x0, y0) {
        var r = 0, g = 0, b = 0, n = 0;
        for (var y = y0; y < y0 + 8; y++) for (var x = x0; x < x0 + 8; x++) {
          var o = (y * W + x) * 4;
          if (d[o + 3] < 20) continue;
          r += d[o]; g += d[o + 1]; b += d[o + 2]; n++;
        }
        return n ? { r: r / n, g: g / n, b: b / n } : null;
      }
      var p1 = patch(0, 0), p2 = patch(W - 8, 0), p3 = patch(Math.floor((W - 8) / 2), 0);
      var pts = [p1, p2, p3].filter(function (v) { return v; });
      if (!pts.length) return { r: 255, g: 255, b: 255 };
      if (pts.length === 1) return pts[0];
      function d2(a, b) { return (a.r - b.r) * (a.r - b.r) + (a.g - b.g) * (a.g - b.g) + (a.b - b.b) * (a.b - b.b); }
      var pairs = [[pts[0], pts[1]], [pts[0], pts[2]], [pts[1], pts[2]]];
      pairs.sort(function (a, b) { return d2(a[0], a[1]) - d2(b[0], b[1]); });
      var pa = pairs[0][0], pb = pairs[0][1];
      return { r: (pa.r + pb.r) / 2, g: (pa.g + pb.g) / 2, b: (pa.b + pb.b) / 2 };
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
    function computeMask() {
      if (!src.data) return;
      var W = work.w, H = work.h, n = W * H;
      var d = src.data.data;
      var bgc = src.seed || autoSeed(src.data);
      src.seed = bgc;
      var tol = parseInt(tolRange.value, 10) || 46;
      var tol2 = tol * tol;
      var isBg = new Uint8Array(n);
      var queue = new Int32Array(n);
      var qh = 0, qt = 0;
      function match(i) {
        var o = i * 4;
        if (d[o + 3] < 20) return true;
        var dr = d[o] - bgc.r, dg = d[o + 1] - bgc.g, db = d[o + 2] - bgc.b;
        return (dr * dr + dg * dg + db * db) <= tol2;
      }
      function seedP(i) { if (!isBg[i] && match(i)) { isBg[i] = 1; queue[qt++] = i; } }
      function grow(i) { if (!isBg[i] && match(i)) { isBg[i] = 1; queue[qt++] = i; } }
      var x, y;
      for (x = 0; x < W; x++) { seedP(x); seedP((H - 1) * W + x); }
      for (y = 0; y < H; y++) { seedP(y * W); seedP(y * W + W - 1); }
      while (qh < qt) {
        var i = queue[qh++];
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
        if (d[o + 3] < 250) dist = Math.max(dist, 60); // 半透明像素按前景处理
        var px2 = i % W, py2 = (i / W) | 0;
        var boundary = false;
        for (var oy = -1; oy <= 1 && !boundary; oy++) {
          var yy = py2 + oy; if (yy < 0 || yy >= H) continue;
          for (var ox = -1; ox <= 1; ox++) {
            var xx = px2 + ox; if (xx < 0 || xx >= W) continue;
            if (isBg[yy * W + xx]) { boundary = true; break; }
          }
        }
        var al = 1;
        if (boundary) {
          al = (dist - tol * 0.92) / Math.max(12, tol * 0.85);
          if (al < 0.06) al = 0.06;
          if (al > 1) al = 1;
        }
        a[i] = al;
      }
      var passes = parseInt(featherRange.value, 10) || 0;
      for (var ps = 0; ps < passes; ps++) a = blurAlpha(a, W, H);
      for (i = 0; i < n; i++) {
        if (isBg[i]) a[i] = 0; // 背景区域保持完全透明（边界只向内羽化）
        var o2 = i * 4, al2 = a[i];
        if (al2 <= 0.02) { a[i] = 0; fg[o2] = fg[o2 + 1] = fg[o2 + 2] = 0; fg[o2 + 3] = 0; continue; }
        var r = (d[o2] - (1 - al2) * bgc.r) / al2;
        var g = (d[o2 + 1] - (1 - al2) * bgc.g) / al2;
        var b = (d[o2 + 2] - (1 - al2) * bgc.b) / al2;
        fg[o2] = Math.max(0, Math.min(255, r));
        fg[o2 + 1] = Math.max(0, Math.min(255, g));
        fg[o2 + 2] = Math.max(0, Math.min(255, b));
        fg[o2 + 3] = 255;
      }
      work.fg = fg; work.a = a;
    }
    function scheduleMask() {
      clearTimeout(maskTimer);
      maskTimer = setTimeout(function () {
        if (!src.data) return;
        status.textContent = '正在识别背景…';
        computeMask();
        paint();
      }, 180);
    }

    function paint() {
      if (!src.data || !work.fg) return;
      var b = hexToRgb(bgColor);
      var W = work.w, H = work.h, n = W * H;
      workCanvas.width = W; workCanvas.height = H;
      var wctx = workCanvas.getContext('2d');
      var imgData = wctx.createImageData(W, H);
      var outD = imgData.data, fg = work.fg, a = work.a;
      for (var i = 0; i < n; i++) {
        var o = i * 4, al = a[i];
        if (al <= 0.002) { outD[o] = b.r; outD[o + 1] = b.g; outD[o + 2] = b.b; }
        else if (al >= 0.998) { outD[o] = fg[o]; outD[o + 1] = fg[o + 1]; outD[o + 2] = fg[o + 2]; }
        else {
          var ia = 1 - al;
          outD[o] = fg[o] * al + b.r * ia;
          outD[o + 1] = fg[o + 1] * al + b.g * ia;
          outD[o + 2] = fg[o + 2] * al + b.b * ia;
        }
        outD[o + 3] = 255;
      }
      wctx.putImageData(imgData, 0, 0);

      var info = BG_PRESETS[sizeSel.value] || BG_PRESETS.orig;
      var ow = info.w || W, oh = info.h || H;
      var oc = IT.makeCanvas(ow, oh);
      var octx = oc.getContext('2d');
      octx.imageSmoothingQuality = 'high';
      if (info.w) {
        var sc = Math.max(ow / W, oh / H);
        var cw = ow / sc, ch = oh / sc;
        octx.drawImage(workCanvas, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, ow, oh);
      } else {
        octx.drawImage(workCanvas, 0, 0);
      }
      outCanvas.width = ow; outCanvas.height = oh;
      outCanvas.getContext('2d').drawImage(oc, 0, 0);
      outMeta.textContent = ow + ' × ' + oh + ' px';

      var mime = fmtSel.value === 'image/png' ? 'image/png' : 'image/jpeg';
      var token = ++paintSeq;
      var targetKB = parseInt(targetInput.value, 10) || 0;
      status.textContent = '正在生成…';
      var job;
      if (targetKB > 0) job = IT.encodeUnderTarget(oc, mime, targetKB * 1024).then(function (r) { return r.blob; });
      else job = IT.canvasToBlob(oc, mime, parseInt(qualityRange.value, 10) / 100);
      job.then(function (blob) {
        if (mime === 'image/jpeg' && info.dpi) return setJpegDpi(blob, info.dpi);
        return blob;
      }).then(function (blob) {
        if (token !== paintSeq) return;
        out.blob = blob; out.w = ow; out.h = oh;
        var cname = colorPresetName(bgColor) || bgColor.replace('#', '').toUpperCase();
        var ext = mime === 'image/png' ? 'png' : 'jpg';
        out.name = IT.baseName(src.file.name) + '-' + (info.label || '换底') + '-' + cname + '-' + ow + 'x' + oh + '.' + ext;
        dlBtn.disabled = false;
        status.textContent = '';
        meta.textContent = ow + ' × ' + oh + ' px' + (info.dpi ? ' · ' + info.dpi + ' dpi' : '') + ' · ' + (mime === 'image/png' ? 'PNG' : 'JPEG') + ' · ' + IT.fmtBytes(blob.size) + ' · 背景 ' + String(bgColor).toUpperCase();
      }).catch(function (e) {
        if (token !== paintSeq) return;
        status.textContent = '生成失败：' + (e && e.message || e);
      });
    }

    function loadFile(file) {
      status.textContent = '正在读取照片…';
      IT.loadImage(file).then(function (img) {
        src.img = img; src.file = file; src.w = img.naturalWidth || img.width; src.h = img.naturalHeight || img.height;
        var scale = Math.min(1, 1400 / Math.max(src.w, src.h));
        work.w = Math.max(1, Math.round(src.w * scale)); work.h = Math.max(1, Math.round(src.h * scale));
        origCanvas.width = work.w; origCanvas.height = work.h;
        var octx = origCanvas.getContext('2d');
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(img, 0, 0, work.w, work.h);
        src.data = octx.getImageData(0, 0, work.w, work.h);
        src.seed = null;
        origMeta.textContent = src.w + ' × ' + src.h + ' px';
        status.textContent = '正在识别背景…';
        computeMask();
        paint();
      }).catch(function (e) { status.textContent = '读取失败：' + (e.message || e); });
    }

    origCanvas.addEventListener('click', function (e) {
      if (!src.data) return;
      var r = origCanvas.getBoundingClientRect();
      var x = Math.floor((e.clientX - r.left) / r.width * work.w);
      var y = Math.floor((e.clientY - r.top) / r.height * work.h);
      x = Math.max(0, Math.min(work.w - 1, x)); y = Math.max(0, Math.min(work.h - 1, y));
      var o = (y * work.w + x) * 4, d = src.data.data;
      src.seed = { r: d[o], g: d[o + 1], b: d[o + 2] };
      status.textContent = '已取色 #' + rgbHex(d[o], d[o + 1], d[o + 2]).slice(1).toUpperCase() + '，正在重新识别背景…';
      computeMask();
      paint();
    });

    tolRange.addEventListener('input', function () { tolLabel.textContent = tolRange.value; scheduleMask(); });
    featherRange.addEventListener('input', function () { featherLabel.textContent = featherRange.value + ' px'; scheduleMask(); });
    qualityRange.addEventListener('input', function () { qualityLabel.textContent = qualityRange.value + '%'; paint(); });
    fmtSel.addEventListener('change', function () { paint(); });
    targetInput.addEventListener('input', function () { if (src.data) paint(); });
    sizeSel.addEventListener('change', function () {
      var info = BG_PRESETS[sizeSel.value] || BG_PRESETS.orig;
      presetNote.textContent = info.note || '';
      if (info.quality) { qualityRange.value = String(info.quality); qualityLabel.textContent = info.quality + '%'; }
      if (info.bg && info.bg !== bgColor) { bgColor = info.bg; syncSwatches(); }
      paint();
    });
    dlBtn.addEventListener('click', function () { if (out.blob) IT.download(out.blob, out.name); });

    syncSwatches();
    app.appendChild(h('div', { class: 'tool' },
      IT.dropZone({ multiple: false, title: '把证件照拖到这里，或点击选择', sub: '支持 JPG / PNG / WebP，照片只在本机浏览器内处理，不上传', onFiles: function (files) { loadFile(files[0]); } }),
      h('div', { class: 'options' },
        h('label', { class: 'field field-wide' }, h('span', { class: 'field-label' }, '背景颜色'), swatchWrap),
        field('输出规格', sizeSel),
        field('颜色容差', h('span', { class: 'range-wrap' }, tolRange, tolLabel)),
        field('边缘羽化', h('span', { class: 'range-wrap' }, featherRange, featherLabel)),
        field('输出格式', fmtSel),
        field('清晰度', h('span', { class: 'range-wrap' }, qualityRange, qualityLabel)),
        field('目标大小（KB，可选）', targetInput)
      ),
      presetNote,
      h('div', { class: 'bg-grid' },
        h('div', { class: 'bg-pane' }, h('div', { class: 'bg-pane-label' }, '原图', origMeta, h('small', null, '点击背景可取色')), origCanvas),
        h('div', { class: 'bg-pane' }, h('div', { class: 'bg-pane-label' }, '换底后', outMeta), outCanvas)
      ),
      status,
      h('div', { class: 'bg-actions' }, dlBtn, meta),
      h('div', { class: 'hint' }, '换底只替换与背景颜色接近、且与照片边缘相连的区域。若发丝或浅色衣服被误换，请调低“颜色容差”，或在左侧原图上点击背景处重新取色。选择证件规格后会按对应像素居中裁剪并写入 DPI；处理分辨率最长边 1400 px。')
    ));
  }

/* ============================================================
 * 11. 照片纠偏摆正（deskew）
 * 斜拍的照片 / 文档 / 证件：自动识别边缘 → 旋转 / 透视裁剪 → 正面
 * ============================================================ */
function dkQuadSize(q) {
  var wt = Math.sqrt((q[2] - q[0]) * (q[2] - q[0]) + (q[3] - q[1]) * (q[3] - q[1]));
  var wb = Math.sqrt((q[4] - q[6]) * (q[4] - q[6]) + (q[5] - q[7]) * (q[5] - q[7]));
  var hl = Math.sqrt((q[6] - q[0]) * (q[6] - q[0]) + (q[7] - q[1]) * (q[7] - q[1]));
  var hr = Math.sqrt((q[4] - q[2]) * (q[4] - q[2]) + (q[5] - q[3]) * (q[5] - q[3]));
  return { w: (wt + wb) / 2, h: (hl + hr) / 2 };
}
function dkQuadValid(q) {
  var i, sign = 0;
  for (i = 0; i < 4; i++) {
    var x1 = q[i * 2], y1 = q[i * 2 + 1], x2 = q[((i + 1) % 4) * 2], y2 = q[((i + 1) % 4) * 2 + 1];
    if (Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)) < 6) return false;
  }
  var area = Math.abs((q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3]) + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7])) / 2;
  if (!(area > 120)) return false;
  for (i = 0; i < 4; i++) {
    var ax = q[i * 2], ay = q[i * 2 + 1];
    var bx = q[((i + 1) % 4) * 2], by = q[((i + 1) % 4) * 2 + 1];
    var cx = q[((i + 2) % 4) * 2], cy = q[((i + 2) % 4) * 2 + 1];
    var cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    var sg = cross > 0 ? 1 : (cross < 0 ? -1 : 0);
    if (!sg) continue;
    if (!sign) sign = sg; else if (sign !== sg) return false;
  }
  return true;
}
/** 画面内最大的、旋转 deg° 的矩形四角（顺时针为正；用于“旋转微调 + 自动裁掉黑边”） */
function dkRectQuad(w, h, deg) {
  var a = deg % 90;
  if (a > 45) a -= 90;
  if (a <= -45) a += 90;
  if (Math.abs(a) < 0.05) return [0, 0, w, 0, w, h, 0, h];
  var rad = Math.abs(a) * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
  var W2 = w / 2, H2 = h / 2, best = null, cand, det;
  det = c * c - s * s;
  if (Math.abs(det) > 1e-4) {
    cand = { a: (W2 * c - H2 * s) / det, b: (H2 * c - W2 * s) / det };
    if (cand.a > 0 && cand.b > 0 && c * cand.a + s * cand.b <= W2 + 1e-4 && s * cand.a + c * cand.b <= H2 + 1e-4) best = cand;
  }
  cand = { a: W2 / (2 * c), b: W2 / (2 * s) };
  if (cand.a > 0 && cand.b > 0 && s * cand.a + c * cand.b <= H2 + 1e-4 && (!best || cand.a * cand.b > best.a * best.b)) best = cand;
  cand = { b: H2 / (2 * c), a: H2 / (2 * s) };
  if (cand.a > 0 && cand.b > 0 && c * cand.a + s * cand.b <= W2 + 1e-4 && (!best || cand.a * cand.b > best.a * best.b)) best = cand;
  if (!best) return [0, 0, w, 0, w, h, 0, h];
  var A = best.a, B = best.b, sg = a >= 0 ? 1 : -1;
  function pt(dx, dy) { return [W2 + dx * c - sg * dy * s, H2 + sg * dx * s + dy * c]; }
  var p0 = pt(-A, -B), p1 = pt(A, -B), p2 = pt(A, B), p3 = pt(-A, B);
  return [p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]];
}
/** 单位正方形 → 四边形 q 的透视变换系数（Heckbert） */
function dkHomography(q) {
  var x0 = q[0], y0 = q[1], x1 = q[2], y1 = q[3], x2 = q[4], y2 = q[5], x3 = q[6], y3 = q[7];
  var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  var dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  var a, b, c, d, e, f, g, h;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    a = x1 - x0; b = x3 - x0; c = x0; d = y1 - y0; e = y3 - y0; f = y0; g = 0; h = 0;
  } else {
    var det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) < 1e-9) return null;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
    a = x1 - x0 + g * x1;
    b = x3 - x0 + h * x3;
    c = x0;
    d = y1 - y0 + g * y1;
    e = y3 - y0 + h * y3;
    f = y0;
  }
  return [a, b, c, d, e, f, g, h];
}
/** 把四角四边形 q 从 srcData 透视映射为 outW×outH 的正面图（双线性采样） */
function dkWarp(srcData, sw, sh, q, outW, outH) {
  var T = dkHomography(q);
  if (!T) return null;
  var a = T[0], b = T[1], c = T[2], d = T[3], e = T[4], f = T[5], g = T[6], h = T[7];
  var sd = srcData.data;
  var img = new ImageData(outW, outH), od = img.data;
  var invW = 1 / outW, invH = 1 / outH;
  var maxX = sw - 1, maxY = sh - 1;
  var idx = 0;
  for (var y = 0; y < outH; y++) {
    var sv = (y + 0.5) * invH;
    var su0 = 0.5 * invW;
    var nu = a * su0 + b * sv + c, nv = d * su0 + e * sv + f, de = g * su0 + h * sv + 1;
    var dnu = a * invW, dnv = d * invW, dde = g * invW;
    for (var x = 0; x < outW; x++) {
      var den = de;
      if (den < 1e-6 && den > -1e-6) den = 1e-6;
      var u = nu / den, v = nv / den;
      nu += dnu; nv += dnv; de += dde;
      var uu = u < 0 ? 0 : (u > maxX ? maxX : u);
      var vv = v < 0 ? 0 : (v > maxY ? maxY : v);
      var x0 = uu | 0, y0 = vv | 0;
      var fx = uu - x0, fy = vv - y0;
      var x1 = x0 < maxX ? x0 + 1 : x0, y1 = y0 < maxY ? y0 + 1 : y0;
      var i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      od[idx] = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
      od[idx + 1] = sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11;
      od[idx + 2] = sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11;
      od[idx + 3] = 255;
      idx += 4;
    }
  }
  return img;
}
/** 自动分析：Hough 找纸张四条边线围成的四边形；失败时用投影法估计倾斜角 */
function dkAnalyze(canvas) {
  var W = canvas.width, H = canvas.height;
  var sc = Math.min(1, 640 / Math.max(W, H));
  var aw = Math.max(48, Math.round(W * sc)), ah = Math.max(48, Math.round(H * sc));
  var tmp = IT.makeCanvas(aw, ah), tc = tmp.getContext('2d');
  tc.imageSmoothingQuality = 'high';
  tc.drawImage(canvas, 0, 0, aw, ah);
  var px = tc.getImageData(0, 0, aw, ah).data;
  var n = aw * ah, gray = new Float32Array(n), blur = new Float32Array(n), mag = new Float32Array(n);
  var i, x, y, j = 0;
  for (i = 0; i < n; i++, j += 4) gray[i] = px[j] * 0.299 + px[j + 1] * 0.587 + px[j + 2] * 0.114;
  for (y = 1; y < ah - 1; y++) {
    for (x = 1; x < aw - 1; x++) {
      i = y * aw + x;
      blur[i] = (gray[i - aw - 1] + gray[i - aw] + gray[i - aw + 1] + gray[i - 1] + gray[i] + gray[i + 1] + gray[i + aw - 1] + gray[i + aw] + gray[i + aw + 1]) / 9;
    }
  }
  var hist = new Int32Array(1024), hc = 0;
  for (y = 1; y < ah - 1; y++) {
    for (x = 1; x < aw - 1; x++) {
      i = y * aw + x;
      var gx = -blur[i - aw - 1] - 2 * blur[i - 1] - blur[i + aw - 1] + blur[i - aw + 1] + 2 * blur[i + 1] + blur[i + aw + 1];
      var gy = -blur[i - aw - 1] - 2 * blur[i - aw] - blur[i - aw + 1] + blur[i + aw - 1] + 2 * blur[i + aw] + blur[i + aw + 1];
      var m = Math.sqrt(gx * gx + gy * gy);
      mag[i] = m;
      hist[m > 1023 ? 1023 : m | 0]++; hc++;
    }
  }
  var target = Math.floor(hc * 0.12), acc = 0, thr = 48;
  for (var k = 1023; k >= 0; k--) { acc += hist[k]; if (acc >= target) { thr = Math.max(48, k); break; } }
  var res = { quad: null, skew: 0, support: 0 };
  var eX = [], eY = [], eW = [];
  for (y = 2; y < ah - 2; y++) {
    for (x = 2; x < aw - 2; x++) {
      i = y * aw + x;
      if (mag[i] >= thr) { eX.push(x); eY.push(y); eW.push(Math.min(3, mag[i] / thr)); }
    }
  }
  if (eX.length < 40) return res;

  /* ---- 1) Hough 直线检测 + 四边组合 ---- */
  var nT = 180, dT = Math.PI / 180;
  var cosT = new Float32Array(nT), sinT = new Float32Array(nT);
  for (var t = 0; t < nT; t++) { cosT[t] = Math.cos(t * dT); sinT[t] = Math.sin(t * dT); }
  var rhoStep = 2, maxRho = Math.ceil(Math.sqrt(aw * aw + ah * ah)), nR = Math.ceil(2 * maxRho / rhoStep) + 1;
  var accH = new Float32Array(nT * nR);
  for (var e = 0; e < eX.length; e++) {
    var ex = eX[e], ey = eY[e], ew = eW[e];
    for (t = 0; t < nT; t++) {
      var rho = ex * cosT[t] + ey * sinT[t];
      accH[t * nR + Math.round((rho + maxRho) / rhoStep)] += ew;
    }
  }
  var sm = new Float32Array(nT * nR);
  for (t = 0; t < nT; t++) {
    for (var r = 1; r < nR - 1; r++) {
      var o = t * nR + r;
      sm[o] = accH[o - 1] + accH[o] + accH[o + 1];
    }
  }
  var peaks = [];
  for (t = 0; t < nT; t++) {
    var tp = (t + nT - 1) % nT, tn = (t + 1) % nT;
    for (r = 2; r < nR - 2; r++) {
      var v = sm[t * nR + r];
      if (v <= 0) continue;
      if (v < sm[t * nR + r - 1] || v < sm[t * nR + r + 1]) continue;
      if (v < sm[tp * nR + r] || v < sm[tn * nR + r]) continue;
      peaks.push({ t: t, rho: r * rhoStep - maxRho, v: v });
    }
  }
  peaks.sort(function (a, b) { return b.v - a.v; });
  var maxV = peaks.length ? peaks[0].v : 0, sel = [];
  for (var pi = 0; pi < peaks.length && sel.length < 44; pi++) {
    var pk = peaks[pi];
    if (pk.v < maxV * 0.07) break;
    var okp = true;
    for (var qi = 0; qi < sel.length; qi++) {
      var dt = Math.abs(sel[qi].t - pk.t); if (dt > 90) dt = 180 - dt;
      if (dt <= 2 && Math.abs(sel[qi].rho - pk.rho) <= 6) { okp = false; break; }
    }
    if (okp) sel.push(pk);
  }
  var HS = [], VS = [];
  sel.forEach(function (pk) {
    if (pk.t >= 62 && pk.t <= 118) HS.push({ t: pk.t, rho: pk.rho, v: pk.v });
    else if (pk.t <= 28 || pk.t >= 152) VS.push({ t: pk.t, rho: pk.rho, v: pk.v });
  });
  HS = HS.slice(0, 5); VS = VS.slice(0, 5);

  function support(q) {
    var good = 0, tot = 0, R = 2;
    for (var ei = 0; ei < 4; ei++) {
      var ax = q[ei * 2], ay = q[ei * 2 + 1], bx = q[((ei + 1) % 4) * 2], by = q[((ei + 1) % 4) * 2 + 1];
      var len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
      var steps = Math.max(8, Math.min(36, Math.round(len / 8)));
      for (var s = 0; s < steps; s++) {
        var f = (s + 0.5) / steps;
        var xx = Math.round(ax + (bx - ax) * f), yy = Math.round(ay + (by - ay) * f);
        var hit = 0;
        for (var dy = -R; dy <= R && !hit; dy++) {
          for (var dx = -R; dx <= R; dx++) {
            var nx = xx + dx, ny = yy + dy;
            if (nx < 0 || ny < 0 || nx >= aw || ny >= ah) continue;
            if (mag[ny * aw + nx] >= thr) { hit = 1; break; }
          }
        }
        tot++; if (hit) good++;
      }
    }
    return tot ? good / tot : 0;
  }
  function inter(l1, l2) {
    var th1 = l1.t * dT, th2 = l2.t * dT;
    var c1 = Math.cos(th1), s1 = Math.sin(th1), c2 = Math.cos(th2), s2 = Math.sin(th2);
    var det = c1 * s2 - s1 * c2;
    if (Math.abs(det) < 1e-6) return null;
    return [(l1.rho * s2 - l2.rho * s1) / det, (c1 * l2.rho - c2 * l1.rho) / det];
  }
  function orderQuad(pts) {
    var cx = 0, cy = 0, i;
    for (i = 0; i < 4; i++) { cx += pts[i][0]; cy += pts[i][1]; }
    cx /= 4; cy /= 4;
    pts.sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); });
    var best = 0, bv = Infinity;
    for (i = 0; i < 4; i++) { var v2 = pts[i][0] + pts[i][1]; if (v2 < bv) { bv = v2; best = i; } }
    var out = pts.slice(best).concat(pts.slice(0, best));
    return [out[0][0], out[0][1], out[1][0], out[1][1], out[2][0], out[2][1], out[3][0], out[3][1]];
  }

  var best = null, maxArea = aw * ah;
  if (HS.length >= 2 && VS.length >= 2) {
    for (var h1 = 0; h1 < HS.length; h1++) {
      for (var h2 = h1 + 1; h2 < HS.length; h2++) {
        if (Math.abs(HS[h1].rho - HS[h2].rho) < ah * 0.16) continue;
        for (var v1 = 0; v1 < VS.length; v1++) {
          for (var v2 = v1 + 1; v2 < VS.length; v2++) {
            if (Math.abs(VS[v1].rho - VS[v2].rho) < aw * 0.16) continue;
            var p = [inter(HS[h1], VS[v1]), inter(HS[h1], VS[v2]), inter(HS[h2], VS[v1]), inter(HS[h2], VS[v2])];
            if (!p[0] || !p[1] || !p[2] || !p[3]) continue;
            var inside = true;
            for (var ii = 0; ii < 4; ii++) {
              if (p[ii][0] < -aw * 0.06 || p[ii][0] > aw * 1.06 || p[ii][1] < -ah * 0.06 || p[ii][1] > ah * 1.06) { inside = false; break; }
            }
            if (!inside) continue;
            var q = orderQuad(p);
            var area = Math.abs((q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3]) + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7])) / 2;
            if (area < maxArea * 0.12 || area > maxArea * 0.995) continue;
            if (!dkQuadValid(q)) continue;
            var sup = support(q);
            if (sup < 0.42) continue;
            var vote = HS[h1].v + HS[h2].v + VS[v1].v + VS[v2].v;
            var score = sup * (0.72 + 0.28 * area / maxArea) + 0.03 * Math.min(1, vote / (maxV * 2));
            if (!best || score > best.score) best = { q: q, score: score, support: sup };
          }
        }
      }
    }
  }
  if (best) {
    var kx = W / aw, ky = H / ah, fq = [];
    for (i = 0; i < 4; i++) {
      fq.push(Math.max(0, Math.min(W - 1, best.q[i * 2] * kx)), Math.max(0, Math.min(H - 1, best.q[i * 2 + 1] * ky)));
    }
    if (dkQuadValid(fq)) { res.quad = fq; res.support = best.support; }
  }

  /* ---- 2) 投影法：按主方向估计倾斜角 ---- */
  var stride = Math.max(1, Math.floor(eX.length / 14000));
  var sX = [], sY = [], sW = [];
  for (e = 0; e < eX.length; e += stride) { sX.push(eX[e]); sY.push(eY[e]); sW.push(eW[e]); }
  var bOff = Math.ceil(aw * 0.5) + 4, bins = new Float32Array(Math.ceil(aw * 0.5) + ah + 12);
  function profScore(deg) {
    var rad = deg * dT, c = Math.cos(rad), s = Math.sin(rad);
    bins.fill(0);
    for (var i2 = 0; i2 < sX.length; i2++) {
      var bi = Math.round(sY[i2] * c - sX[i2] * s + bOff);
      if (bi >= 0 && bi < bins.length) bins[bi] += sW[i2] + 0.5;
    }
    var sc2 = 0;
    for (var b2 = 0; b2 < bins.length; b2++) { var v3 = bins[b2]; if (v3) sc2 += v3 * v3; }
    return sc2;
  }
  var s0 = profScore(0), bAng = 0, bScore = s0;
  for (var a1 = -24; a1 <= 24.001; a1 += 0.5) {
    var sv = profScore(a1);
    if (sv > bScore) { bScore = sv; bAng = a1; }
  }
  if (bScore > s0 * 1.12 && Math.abs(bAng) >= 0.75) {
    var cAng = bAng, cScore = bScore;
    for (var a2 = bAng - 0.5; a2 <= bAng + 0.5001; a2 += 0.1) {
      var sv2 = profScore(a2);
      if (sv2 > cScore) { cScore = sv2; cAng = a2; }
    }
    res.skew = Math.round(cAng * 10) / 10;
  }
  return res;
}

function buildDeskew(p) {
  var base = null;
  var src = { name: '', w: 0, h: 0, quarter: 0 };
  var rot = null, rotData = null;
  var quad = null;
  var angle = 0;
  var dragIdx = -1, outRaf = 0;
  var RATIO_VAL = { a4p: 210 / 297, a4l: 297 / 210, idcard: 85.6 / 54, square: 1 };
  var MAX_SRC = 3200, MAX_OUT = 3200;

  var ratioSel = selectCtrl([['auto', '自动（按四角比例）'], ['a4p', 'A4 竖版 210×297'], ['a4l', 'A4 横版 297×210'], ['idcard', '身份证 85.6×54'], ['square', '正方形 1:1']], 'auto');
  var dimSel = selectCtrl([['auto', '按原图分辨率（≤3200 px）'], ['2400', '最长边 ≤ 2400 px'], ['1800', '最长边 ≤ 1800 px'], ['1200', '最长边 ≤ 1200 px']], 'auto');
  var fmtSel = selectCtrl([['image/jpeg', 'JPG（体积小）'], ['image/png', 'PNG（无损）']], 'image/jpeg');

  var cSrc = h('canvas', { class: 'dk-canvas', id: 'dkSrc', 'aria-label': '原图：拖动四个圆点对齐四角' });
  var cOut = h('canvas', { class: 'dk-canvas', id: 'dkOut', 'aria-label': '矫正后的正面图' });
  var outMeta = h('small', { id: 'dkOutMeta' }, '');
  var status = h('div', { class: 'status', id: 'dkStatus' });
  var meta = h('span', { class: 'dk-meta', id: 'dkMeta' });
  var work = h('div', { class: 'dk-work', hidden: true });
  var angleRange = h('input', { type: 'range', id: 'dkAngle', min: '-20', max: '20', step: '0.5', value: '0', 'aria-label': '旋转微调角度' });
  var angleVal = h('span', { class: 'dk-rot-val', id: 'dkAngleVal' }, '0°');
  var btnL = h('button', { type: 'button', class: 'btn btn-small', id: 'dkRotL', title: '整张照片逆时针转 90°' }, '↺ 左转 90°');
  var btnR = h('button', { type: 'button', class: 'btn btn-small', id: 'dkRotR', title: '整张照片顺时针转 90°' }, '↻ 右转 90°');
  var btnAuto = h('button', { type: 'button', class: 'btn btn-small btn-primary', id: 'dkAuto' }, '自动识别');
  var btnReset = h('button', { type: 'button', class: 'btn btn-small', id: 'dkReset' }, '重置四角');
  var dlBtn = h('button', { type: 'button', class: 'btn btn-primary', id: 'dkDl' }, '下载正面图');

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function fullQuad() { return [0, 0, src.w, 0, src.w, src.h, 0, src.h]; }
  function ratioVal() {
    var v = ratioSel.value;
    if (v !== 'auto' && RATIO_VAL[v]) return RATIO_VAL[v];
    var qs = dkQuadSize(quad);
    return clamp(qs.w / Math.max(1, qs.h), 0.2, 5);
  }
  function outDims() {
    var qs = dkQuadSize(quad);
    var r = ratioVal();
    var baseLong = clamp(Math.round(Math.max(qs.w, qs.h)), 64, MAX_OUT);
    var opt = dimSel.value;
    var longPx = opt === 'auto' ? baseLong : clamp(Math.min(parseInt(opt, 10), baseLong), 64, MAX_OUT);
    var w, hh;
    if (r >= 1) { w = longPx; hh = Math.max(16, Math.round(longPx / r)); }
    else { hh = longPx; w = Math.max(16, Math.round(longPx * r)); }
    return { w: w, h: hh };
  }
  function setAngleUI() {
    angleRange.value = String(clamp(angle, -20, 20));
    angleVal.textContent = (Math.round(angle * 10) / 10).toFixed(1).replace(/\.0$/, '') + '°';
  }
  function updateMeta() {
    var d = outDims();
    meta.textContent = '输出 ' + d.w + ' × ' + d.h + ' px · ' + (fmtSel.value === 'image/png' ? 'PNG 无损' : 'JPG · 画质 92%');
    outMeta.textContent = d.w + ' × ' + d.h + ' px';
  }

  /* ---------- 画布渲染 ---------- */
  function renderSrc() {
    if (!rot) return;
    var W = src.w, H = src.h;
    var k = Math.min(1, 720 / Math.max(W, H));
    var pw = Math.max(1, Math.round(W * k)), ph = Math.max(1, Math.round(H * k));
    cSrc.width = pw; cSrc.height = ph;
    var ctx = cSrc.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rot, 0, 0, pw, ph);
    if (!quad) return;
    var rect = cSrc.getBoundingClientRect();
    var cssW = rect.width || pw;
    var s = pw / cssW;
    var q = [];
    for (var i = 0; i < 8; i++) q.push(quad[i] * (i % 2 === 0 ? pw / W : ph / H));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, pw, ph);
    ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); ctx.lineTo(q[4], q[5]); ctx.lineTo(q[6], q[7]); ctx.closePath();
    ctx.fillStyle = 'rgba(8, 20, 18, .52)';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); ctx.lineTo(q[4], q[5]); ctx.lineTo(q[6], q[7]); ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, .35)'; ctx.lineWidth = 5 * s; ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.5 * s; ctx.stroke();
    var R = 9 * s;
    for (i = 0; i < 4; i++) {
      var hx = q[i * 2], hy = q[i * 2 + 1];
      ctx.beginPath(); ctx.arc(hx, hy, R + 2.5 * s, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0, 0, 0, .28)'; ctx.fill();
      ctx.beginPath(); ctx.arc(hx, hy, R, 0, Math.PI * 2);
      ctx.fillStyle = i === dragIdx ? '#C8562F' : '#1C6B66';
      ctx.fill();
      ctx.lineWidth = 2 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, hy, R * 0.34, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    }
    ctx.restore();
  }
  function renderOut() {
    if (!rot || !quad || !dkQuadValid(quad)) return;
    var r = ratioVal(), long = 520, pw, ph;
    if (r >= 1) { pw = long; ph = Math.max(1, Math.round(long / r)); }
    else { ph = long; pw = Math.max(1, Math.round(long * r)); }
    var img;
    try { img = dkWarp(rotData, src.w, src.h, quad, pw, ph); } catch (e) { img = null; }
    if (!img) return;
    cOut.width = pw; cOut.height = ph;
    cOut.getContext('2d').putImageData(img, 0, 0);
    updateMeta();
  }
  function renderAll() { renderSrc(); renderOut(); }
  function scheduleOut() {
    if (outRaf) return;
    outRaf = requestAnimationFrame(function () { outRaf = 0; renderOut(); });
  }

  /* ---------- 旋转 90° 与原图 ---------- */
  function buildRot() {
    var bw = base.width, bh = base.height;
    var dir = ((src.quarter % 4) + 4) % 4;
    var swap = dir % 2 === 1;
    var W = swap ? bh : bw, H = swap ? bw : bh;
    var c = IT.makeCanvas(W, H), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    x.imageSmoothingQuality = 'high';
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(dir * Math.PI / 2);
    x.drawImage(base, -bw / 2, -bh / 2);
    x.restore();
    rot = c; rotData = x.getImageData(0, 0, W, H);
    src.w = W; src.h = H;
  }

  /* ---------- 自动识别 ---------- */
  function autoDetect() {
    status.textContent = '正在分析画面边缘与倾斜角度…';
    setTimeout(function () {
      if (!rot) return;
      var r;
      try { r = dkAnalyze(rot); } catch (e) { r = { quad: null, skew: 0 }; }
      if (r.quad) {
        // 自动识别的四角略向内收 0.7%，避免把纸张外侧的背景边带进正面图
        var cx = 0, cy = 0, ii;
        for (ii = 0; ii < 4; ii++) { cx += r.quad[ii * 2]; cy += r.quad[ii * 2 + 1]; }
        cx /= 4; cy /= 4;
        quad = r.quad.map(function (v, i2) { return (i2 % 2 === 0 ? cx : cy) + (v - (i2 % 2 === 0 ? cx : cy)) * 0.993; });
        angle = 0; setAngleUI();
        status.textContent = '已自动识别边缘并矫正为正面；可拖动原图上的四个圆点微调，或点“重置四角”。';
      } else if (Math.abs(r.skew) >= 0.75) {
        angle = r.skew; setAngleUI();
        quad = dkRectQuad(src.w, src.h, angle);
        status.textContent = '未识别到完整边框，已按画面主方向自动旋转 ' + Math.abs(r.skew).toFixed(1) + '° 并裁掉四角黑边；可拖动四个圆点继续微调。';
      } else {
        angle = 0; setAngleUI(); quad = fullQuad();
        status.textContent = '未发现明显倾斜，可直接拖动原图上的四个圆点选择要保留的正面区域，或用“旋转微调”摆正。';
      }
      renderAll();
    }, 30);
  }

  /* ---------- 拖动四角 ---------- */
  function evPos(e) {
    var r = cSrc.getBoundingClientRect();
    var bx = (e.clientX - r.left) * (cSrc.width / Math.max(1, r.width));
    var by = (e.clientY - r.top) * (cSrc.height / Math.max(1, r.height));
    return { x: bx * src.w / cSrc.width, y: by * src.h / cSrc.height, cssW: r.width };
  }
  cSrc.addEventListener('pointerdown', function (e) {
    if (!quad || !rot) return;
    var pos = evPos(e);
    var hitR = 26 * (src.w / Math.max(1, pos.cssW));
    var idx = -1, best = Infinity;
    for (var i = 0; i < 4; i++) {
      var d = Math.sqrt((quad[i * 2] - pos.x) * (quad[i * 2] - pos.x) + (quad[i * 2 + 1] - pos.y) * (quad[i * 2 + 1] - pos.y));
      if (d < best) { best = d; idx = i; }
    }
    if (idx < 0 || best > hitR) return;
    dragIdx = idx;
    try { cSrc.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
    renderSrc();
  });
  cSrc.addEventListener('pointermove', function (e) {
    if (dragIdx < 0 || !quad) return;
    var pos = evPos(e);
    quad[dragIdx * 2] = clamp(pos.x, 0, src.w - 1);
    quad[dragIdx * 2 + 1] = clamp(pos.y, 0, src.h - 1);
    e.preventDefault();
    renderSrc();
    scheduleOut();
  });
  function endDrag(e) {
    if (dragIdx < 0) return;
    dragIdx = -1;
    if (e) { try { cSrc.releasePointerCapture(e.pointerId); } catch (err) {} }
    if (quad && dkQuadValid(quad)) {
      status.textContent = '已手动调整四角，右侧为矫正后的正面预览。';
      renderSrc(); renderOut();
    } else {
      status.textContent = '四个角的顺序交叉了，请重新拖动圆点，让它们按左上 → 右上 → 右下 → 左下排列。';
      renderSrc();
    }
  }
  cSrc.addEventListener('pointerup', endDrag);
  cSrc.addEventListener('pointercancel', endDrag);

  /* ---------- 工具按钮 ---------- */
  angleRange.addEventListener('input', function () {
    angle = parseFloat(angleRange.value) || 0;
    angleVal.textContent = angle.toFixed(1).replace(/\.0$/, '') + '°';
    if (!rot) return;
    quad = dkRectQuad(src.w, src.h, angle);
    renderAll();
  });
  btnL.addEventListener('click', function () { if (!base) return; src.quarter = (src.quarter + 3) % 4; buildRot(); autoDetect(); });
  btnR.addEventListener('click', function () { if (!base) return; src.quarter = (src.quarter + 1) % 4; buildRot(); autoDetect(); });
  btnAuto.addEventListener('click', function () { if (rot) autoDetect(); });
  btnReset.addEventListener('click', function () { if (!rot) return; angle = 0; setAngleUI(); quad = fullQuad(); status.textContent = '已重置四角为整张照片。'; renderAll(); });
  ratioSel.addEventListener('change', renderOut);
  dimSel.addEventListener('change', updateMeta);
  fmtSel.addEventListener('change', updateMeta);

  /* ---------- 导出 ---------- */
  function finishBtn(text) { dlBtn.disabled = false; dlBtn.textContent = text; }
  function doExport() {
    if (!rot || !quad || !dkQuadValid(quad)) { status.textContent = '四角位置无效，请调整后再下载。'; return; }
    var d = outDims();
    var mime = fmtSel.value, q = mime === 'image/jpeg' ? 0.92 : undefined;
    var oldText = dlBtn.textContent;
    dlBtn.disabled = true; dlBtn.textContent = '正在生成…';
    status.textContent = '正在生成正面图（' + d.w + ' × ' + d.h + ' px）…';
    setTimeout(function () {
      var img = null;
      try { img = dkWarp(rotData, src.w, src.h, quad, d.w, d.h); } catch (e) { img = null; }
      if (!img) { status.textContent = '四角顺序异常，无法生成，请调整四角后重试。'; finishBtn(oldText); return; }
      var canvas = IT.makeCanvas(d.w, d.h);
      canvas.getContext('2d').putImageData(img, 0, 0);
      IT.canvasToBlob(canvas, mime, q).then(function (blob) {
        var ext = mime === 'image/png' ? 'png' : 'jpg';
        var name = IT.baseName(src.name) + '-正面.' + ext;
        IT.download(blob, name);
        meta.textContent = d.w + ' × ' + d.h + ' px · ' + IT.fmtBytes(blob.size) + ' · ' + name;
        status.textContent = '已生成并下载：' + name + '（' + d.w + ' × ' + d.h + ' px）';
        finishBtn(oldText);
      }).catch(function (e) {
        status.textContent = '导出失败：' + (e.message || e);
        finishBtn(oldText);
      });
    }, 40);
  }
  dlBtn.addEventListener('click', doExport);

  /* ---------- 读取文件 ---------- */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|bmp|avif)$/i.test(file.name || '')) {
      status.textContent = '请选择 JPG / PNG / WebP 等图片文件。';
      return;
    }
    status.textContent = '正在读取照片…';
    IT.loadImage(file).then(function (img) {
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      var k = Math.min(1, MAX_SRC / Math.max(iw, ih));
      var bw = Math.max(1, Math.round(iw * k)), bh = Math.max(1, Math.round(ih * k));
      var c = IT.makeCanvas(bw, bh), x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, bw, bh);
      x.drawImage(img, 0, 0, bw, bh);
      base = c; src.name = file.name; src.quarter = 0; quad = null; angle = 0;
      setAngleUI();
      work.hidden = false; toolbar.hidden = false;
      meta.textContent = '正在分析…';
      buildRot();
      renderSrc();
      autoDetect();
    }).catch(function (e) { status.textContent = '读取失败：' + (e.message || e); });
  }

  var ro = null;
  if (window.ResizeObserver) {
    ro = new ResizeObserver(function () { if (rot && quad) renderSrc(); });
  }

  var toolbar = h('div', { class: 'dk-toolbar', hidden: true },
    btnL, btnR, btnAuto, btnReset,
    h('label', { class: 'dk-rot', title: '以画面中心旋转，并自动裁掉旋转后露出的黑边' },
      h('span', null, '旋转微调'), angleRange, angleVal)
  );
  app.appendChild(h('div', { class: 'tool dk-tool' },
    IT.dropZone({
      multiple: false,
      title: '把拍歪 / 拍斜的照片拖到这里，或点击选择',
      sub: '支持 JPG / PNG / WebP，纸张、证件、文档斜拍都能自动转正；照片只在本机处理，不上传',
      onFiles: function (files) { loadFile(files[0]); }
    }),
    toolbar,
    work
  ));
  work.appendChild(h('div', { class: 'dk-grid' },
    h('div', { class: 'dk-pane' },
      h('div', { class: 'dk-pane-label' }, '原图', h('small', null, '拖动四个圆点对齐纸张 / 证件四角')),
      h('div', { class: 'dk-stage' }, cSrc)
    ),
    h('div', { class: 'dk-pane' },
      h('div', { class: 'dk-pane-label' }, '矫正后（正面）', outMeta),
      h('div', { class: 'dk-stage dk-stage-out' }, cOut)
    )
  ));
  work.appendChild(h('div', { class: 'options' },
    field('输出比例', ratioSel),
    field('输出清晰度', dimSel),
    field('导出格式', fmtSel)
  ));
  work.appendChild(h('div', { class: 'dk-actions' }, dlBtn, meta));
  work.appendChild(status);
  work.appendChild(h('div', { class: 'hint' }, '自动流程：先用边缘检测找出画面里最强的横、竖边线，围成四边形后做透视变换拉正成正面；识别不到完整边框时，改用投影法估计倾斜角，自动旋转并裁掉四角黑边。自动结果不满意时，直接拖动原图上的四个圆点对齐纸张四角即可。“旋转微调”会在旋转的同时自动裁掉露出的黑边；为速度与内存，处理分辨率最长边 3200 px。'));
  if (ro) { try { ro.observe(cSrc.parentNode); } catch (e) {} }
}

  /* ---------- 分发 ---------- */
  var builders = {
    compress: buildCompress, convert: buildConvert, resize: buildResize,
    watermark: buildWatermark, qrcode: buildQrcode, base64: buildBase64,
    exif: buildExif, grid: buildGrid, idguide: buildIdGuide, bgcolor: buildBgColor,
    deskew: buildDeskew
  };
  try {
    (builders[tool] || function () { app.textContent = '该工具正在开发中'; })(params);
  } catch (e) {
    app.textContent = '初始化失败：' + (e.message || e);
  }
})();