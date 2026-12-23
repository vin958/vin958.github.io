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

  /* ---------- 分发 ---------- */
  var builders = {
    compress: buildCompress, convert: buildConvert, resize: buildResize,
    watermark: buildWatermark, qrcode: buildQrcode, base64: buildBase64,
    exif: buildExif, grid: buildGrid
  };
  try {
    (builders[tool] || function () { app.textContent = '该工具正在开发中'; })(params);
  } catch (e) {
    app.textContent = '初始化失败：' + (e.message || e);
  }
})();