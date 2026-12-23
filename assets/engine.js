/* 图小盒 · 核心图像引擎
 * 所有处理都在浏览器本地完成，不产生任何上传请求。
 */
(function (root) {
  'use strict';

  var MAX_CANVAS_PIXELS = 24e6; // 超过约 2400 万像素自动降采样，避免移动端内存崩溃
  var _webpSupported = null;

  function $(sel, r) { return (r || document).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || document).querySelectorAll(sel)); }

  function h(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'value') e.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'multiple' || k === 'selected') e[k] = true;
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      (function add(k) {
        if (k === null || k === undefined || k === false) return;
        if (Array.isArray(k)) { k.forEach(add); return; }
        e.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
      })(arguments[i]);
    }
    return e;
  }

  function fmtBytes(n) {
    if (n === null || n === undefined || isNaN(n)) return '-';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 2 : 0) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  function guessMime(name) {
    var s = (name || '').toLowerCase();
    if (/\.png$/.test(s)) return 'image/png';
    if (/\.webp$/.test(s)) return 'image/webp';
    if (/\.gif$/.test(s)) return 'image/gif';
    if (/\.bmp$/.test(s)) return 'image/bmp';
    if (/\.svg$/.test(s)) return 'image/svg+xml';
    if (/\.avif$/.test(s)) return 'image/avif';
    return 'image/jpeg';
  }

  function extFromMime(mime) {
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/gif') return 'gif';
    return 'jpg';
  }

  function baseName(name) {
    return String(name || 'image').replace(/\.[^.]+$/, '') || 'image';
  }

  function replaceExt(name, ext) {
    return baseName(name) + '.' + ext;
  }

  function webpSupported() {
    if (_webpSupported !== null) return _webpSupported;
    try {
      _webpSupported = document.createElement('canvas').toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { _webpSupported = false; }
    return _webpSupported;
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var url = typeof src === 'string' ? src : URL.createObjectURL(src);
      var img = new Image();
      img.onload = function () {
        if (typeof src !== 'string') URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        if (typeof src !== 'string') URL.revokeObjectURL(url);
        reject(new Error('图片解码失败，请确认文件是常见图片格式（JPG / PNG / WebP / GIF）'));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) {
        if (b) resolve(b);
        else reject(new Error('导出失败：图片可能过大'));
      }, mime || 'image/png', quality);
    });
  }

  /** 把 img 画进 canvas；maxDim 限制最长边；flatten 时铺白底（给 JPEG 用） */
  function imageToCanvas(img, maxDim, flatten, bg) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var scale = 1;
    if (maxDim && Math.max(w, h) > maxDim) scale = maxDim / Math.max(w, h);
    if (w * h * scale * scale > MAX_CANVAS_PIXELS) scale = Math.min(scale, Math.sqrt(MAX_CANVAS_PIXELS / (w * h)));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var c = makeCanvas(cw, ch);
    var ctx = c.getContext('2d');
    if (flatten) { ctx.fillStyle = bg || '#ffffff'; ctx.fillRect(0, 0, cw, ch); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, cw, ch);
    return c;
  }

  function scaledCopy(canvas, s) {
    var c = makeCanvas(canvas.width * s, canvas.height * s);
    var ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
    return c;
  }

  /** 在指定体积上限内寻找最高画质的编码（先降质量，不够再缩尺寸） */
  function encodeUnderTarget(canvas, mime, targetBytes, onProgress) {
    var isPng = mime === 'image/png';
    var qualities = isPng ? [undefined] : [0.9, 0.8, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3];
    var scale = 1;
    var best = null;
    var round = 0;

    function step() {
      var c = scale < 1 ? scaledCopy(canvas, scale) : canvas;
      var i = 0;
      function tryQ() {
        if (i >= qualities.length) return nextRound();
        var q = qualities[i++];
        return canvasToBlob(c, mime, q).then(function (b) {
          var cur = { blob: b, quality: q, scale: scale };
          if (!best || b.size < best.blob.size) best = cur;
          if (onProgress) onProgress(round, b.size);
          if (b.size <= targetBytes) return cur;
          return tryQ();
        });
      }
      function nextRound() {
        round++;
        if (round >= 10) return best;
        // 按面积比估算缩放系数；PNG 直接靠缩尺寸
        var ratio = Math.sqrt(targetBytes / best.blob.size) * 0.92;
        scale = scale * Math.max(0.35, Math.min(0.86, ratio));
        if (Math.min(canvas.width, canvas.height) * scale < 48) return best;
        return step();
      }
      return tryQ();
    }
    return step();
  }

  /**
   * 压缩 / 转换主入口。
   * opts: { mime, quality(0-1), targetBytes, maxDim }
   * 返回 { blob, name, width, height, note }
   */
  function processImage(file, opts) {
    opts = opts || {};
    var srcMime = file.type || guessMime(file.name);
    var mime = opts.mime || '';
    if (!mime) {
      if (opts.targetBytes > 0) mime = 'image/jpeg';
      else if (srcMime === 'image/png') mime = 'image/png';
      else if (srcMime === 'image/webp') mime = 'image/webp';
      else mime = 'image/jpeg';
    }
    var note = '';
    if (mime === 'image/webp' && !webpSupported()) { mime = 'image/jpeg'; note = '当前浏览器不支持导出 WebP，已改用 JPEG'; }

    return loadImage(file).then(function (img) {
      // JPEG 输出没有透明通道，统一铺白底
      var canvas = imageToCanvas(img, opts.maxDim || 0, mime === 'image/jpeg', opts.bg || '#ffffff');

      if (opts.targetBytes > 0) {
        return encodeUnderTarget(canvas, mime, opts.targetBytes, opts.onProgress).then(function (res) {
          var ok = res.blob.size <= opts.targetBytes;
          return {
            blob: res.blob, name: replaceExt(file.name, extFromMime(mime)),
            width: canvas.width, height: canvas.height,
            note: note || (ok ? '' : '已达到可压缩极限，未能压到目标体积，建议同时限制尺寸')
            , quality: res.quality
          };
        });
      }

      var q = mime === 'image/png' ? undefined : (opts.quality == null ? 0.85 : opts.quality);
      return canvasToBlob(canvas, mime, q).then(function (blob) {
        var sameMime = (srcMime === mime);
        if (sameMime && blob.size >= file.size) {
          return { blob: file, name: file.name, width: canvas.width, height: canvas.height, note: '原图已是最优，无需重压', untouched: true };
        }
        return { blob: blob, name: replaceExt(file.name, extFromMime(mime)), width: canvas.width, height: canvas.height, note: note };
      });
    });
  }

  /**
   * 按目标尺寸输出。
   * opts: { width, height, percent, mode: 'cover'|'contain'|'stretch', bg, mime, quality, lock }
   */
  function resizeImage(file, opts) {
    opts = opts || {};
    var srcMime = file.type || guessMime(file.name);
    var mime = opts.mime || (srcMime === 'image/png' ? 'image/png' : 'image/jpeg');
    if (mime === 'image/webp' && !webpSupported()) mime = 'image/jpeg';
    return loadImage(file).then(function (img) {
      var iw = img.naturalWidth || img.width;
      var ih = img.naturalHeight || img.height;
      var tw, th;
      if (opts.percent) {
        tw = Math.round(iw * opts.percent / 100);
        th = Math.round(ih * opts.percent / 100);
      } else {
        tw = parseInt(opts.width, 10) || 0;
        th = parseInt(opts.height, 10) || 0;
        if (tw && !th) th = Math.round(ih * tw / iw);
        if (th && !tw) tw = Math.round(iw * th / ih);
        if (!tw && !th) { tw = iw; th = ih; }
        if (opts.lock && tw && th) {
          // 保持比例：以更严格的一边为准（cover 填满 / contain 完整放下）
          if (opts.mode === 'contain') {
            var s1 = Math.min(tw / iw, th / ih);
            var w1 = Math.round(iw * s1), h1 = Math.round(ih * s1);
            tw = w1; th = h1;
          } else {
            // cover 时目标框尺寸不变，由绘制阶段裁剪
          }
        }
      }
      if (tw > 10000 || th > 10000) throw new Error('目标尺寸过大（上限 10000px）');
      var mode = opts.mode || 'cover';
      var c = makeCanvas(tw, th);
      var ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      if (mode === 'stretch') {
        ctx.drawImage(img, 0, 0, tw, th);
      } else if (mode === 'contain') {
        ctx.fillStyle = opts.bg || '#ffffff';
        ctx.fillRect(0, 0, tw, th);
        var sc = Math.min(tw / iw, th / ih);
        var dw = iw * sc, dh = ih * sc;
        ctx.drawImage(img, (tw - dw) / 2, (th - dh) / 2, dw, dh);
      } else { // cover：等比铺满后居中裁剪
        var s = Math.max(tw / iw, th / ih);
        var sw = tw / s, sh = th / s;
        var sx = (iw - sw) / 2, sy = (ih - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
      }
      var q = mime === 'image/png' ? undefined : (opts.quality == null ? 0.9 : opts.quality);
      return canvasToBlob(c, mime, q).then(function (blob) {
        return { blob: blob, name: replaceExt(file.name, extFromMime(mime)), width: tw, height: th };
      });
    });
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name || 'download';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }

  var _scripts = {};
  function loadScript(src) {
    if (_scripts[src]) return _scripts[src];
    _scripts[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { delete _scripts[src]; reject(new Error('资源加载失败，请检查网络后重试')); };
      document.head.appendChild(s);
    });
    return _scripts[src];
  }

  function zipDownload(files, zipName) {
    return loadScript('https://fastly.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js').then(function () {
      var zip = new root.JSZip();
      files.forEach(function (f) { zip.file(f.name, f.blob); });
      return zip.generateAsync({ type: 'blob' });
    }).then(function (blob) { download(blob, zipName || '图小盒-打包.zip'); });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /** 通用拖拽/选择区；onFiles(FileList|Array) */
  function dropZone(opts) {
    opts = opts || {};
    var input = h('input', { type: 'file', accept: opts.accept || 'image/*', class: 'dz-input', multiple: !!opts.multiple, onchange: function () { if (input.files && input.files.length) opts.onFiles(Array.prototype.slice.call(input.files)); input.value = ''; } });
    var zone = h('div', { class: 'dropzone', role: 'button', tabindex: '0', onclick: function () { input.click(); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      h('div', { class: 'dz-icon', 'aria-hidden': 'true' }, '⬆'),
      h('div', { class: 'dz-title' }, opts.title || '点击选择图片，或把图片拖到这里'),
      h('div', { class: 'dz-sub' }, opts.sub || '支持 JPG / PNG / WebP / GIF，图片只在本机浏览器内处理'),
      input
    );
    if (opts.multiple) zone.classList.add('is-multi');
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); zone.classList.add('is-over'); });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-over'); });
    });
    zone.addEventListener('drop', function (e) {
      e.preventDefault(); e.stopPropagation(); zone.classList.remove('is-over');
      var files = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name); });
      if (files.length) opts.onFiles(opts.multiple ? files : [files[0]]);
      else if (opts.onReject) opts.onReject();
    });
    return zone;
  }

  root.IT = {
    $: $, $$: $$, h: h, fmtBytes: fmtBytes, guessMime: guessMime, extFromMime: extFromMime,
    baseName: baseName, replaceExt: replaceExt, makeCanvas: makeCanvas, loadImage: loadImage,
    canvasToBlob: canvasToBlob, imageToCanvas: imageToCanvas, processImage: processImage,
    resizeImage: resizeImage, encodeUnderTarget: encodeUnderTarget, download: download,
    loadScript: loadScript, zipDownload: zipDownload, copyText: copyText, dropZone: dropZone,
    webpSupported: webpSupported
  };
})(window);