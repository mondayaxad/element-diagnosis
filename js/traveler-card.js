// js/traveler-card.js
// 旅人の記録（仮称）β1：カードの描画（Canvas 2D・1600×900）と、入力の整形（純粋関数）。
//   ・画面のプレビューと PNG 保存は同じ描画を使う（見た目の差を作らない）。
//   ・描画は「はみ出した文字」を報告する（draw() の戻り値 report.truncated）。テストで長文・絵文字・多言語を確かめる。
//   ・段階（tier）0 が無料の正式表示。3/5/6 は Preview 限定の比較見本（opts.compare === true の時だけ描く）。
//     本番では権限を確かめずに上位の意匠を描かない（β2 以降でサーバーの権利確認と結び付ける）。
//   ・画像は端末内でだけ扱う（このファイルは画像を送信・保存しない）。
(function (root) {
  'use strict';

  var W = 1600, H = 900;
  var FONT_JP = '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", "YuMincho", serif';
  var FONT_EN = '"Cormorant Garamond", "IM Fell English", ' + FONT_JP;
  var FONT_EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
  var JP = FONT_JP + ', ' + FONT_EMOJI;
  var EN = FONT_EN + ', ' + FONT_EMOJI;

  var THEMES = ['night', 'silver', 'edge'];
  var THEME_LABEL = { night: '夜', silver: '白銀', edge: 'EDGE' };
  var GENDER_LABEL = { hidden: '', female: '女性', male: '男性', other: 'その他' };
  var VC_LABEL = { hidden: '', ok: '可', sometimes: '時々', listen: '聞き専', ng: '不可' };
  var DEVICES = ['PC', 'PS5', 'PS4', 'iOS', 'Android', 'Xbox'];
  var TIERS = [0, 3, 5, 6];

  // ---------- 入力の整形（純粋関数） ----------
  function graphemes(s) {
    s = String(s == null ? '' : s);
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        var seg = new Intl.Segmenter('ja', { granularity: 'grapheme' });
        var out = [];
        var it = seg.segment(s)[Symbol.iterator]();
        for (var r = it.next(); !r.done; r = it.next()) out.push(r.value.segment);
        return out;
      }
    } catch (e) { /* 下の方法で数える */ }
    return Array.from(s);
  }
  // 制御文字・改行を除き、前後の空白を落とし、書記素単位で上限に切る
  function cleanText(s, max, allowNewline) {
    var t = String(s == null ? '' : s);
    t = allowNewline ? t.replace(/\r\n?/g, '\n') : t.replace(/[\r\n\t]+/g, ' ');
    // eslint-disable-next-line no-control-regex
    t = t.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '');
    if (allowNewline) t = t.replace(/\n{2,}/g, '\n');
    t = t.replace(/[ \u3000]{2,}/g, ' ');
    t = t.replace(/^\s+|\s+$/g, '');
    if (max) { var g = graphemes(t); if (g.length > max) t = g.slice(0, max).join(''); }
    return t;
  }
  function textLength(s) { return graphemes(s).length; }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function parseTime(s) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var h = +m[1], mi = +m[2];
    if (h > 24 || mi > 59 || (h === 24 && mi !== 0)) return null;
    return h * 60 + mi;
  }
  // 活動時間の表示。終了が開始以前なら「翌」を付ける（0:00 終了は 24:00 と書く）
  function formatActiveTime(start, end) {
    var a = parseTime(start), b = parseTime(end);
    if (a == null || b == null) return '';
    var fmt = function (m) { return Math.floor(m / 60) + ':' + pad2(m % 60); };
    if (a === 1440) a = 0;
    if (b === 0 && a !== 0) return fmt(a) + '–24:00';
    if (b === a) return fmt(a) + '–翌' + fmt(b);
    if (b < a) return fmt(a) + '–翌' + fmt(b);
    return fmt(a) + '–' + fmt(b);
  }

  function defaultState() {
    return {
      v: 1, theme: 'night', accent: 'auto', sample: false,
      name: '', gender: 'hidden', oshi: [], ar: '', timeShow: false, timeStart: '21:00', timeEnd: '00:00',
      devices: [], vc: 'hidden', bio: '',
      eti: { show: false, code: '', keywords: true },
      favorites: [], tags: [],
      image: { zoom: 1, cx: 0.5, cy: 0.5, flip: false },
    };
  }
  // 見本（初期表示）。本人の情報と混同しないよう state.sample = true（画面・カードに「見本」と出す）
  function sampleState() {
    var s = defaultState();
    s.sample = true;
    s.name = 'Aster'; s.gender = 'hidden'; s.oshi = ['旅の仲間']; s.ar = '60';
    s.timeShow = true; s.timeStart = '21:00'; s.timeEnd = '00:00';
    s.devices = ['PC', 'iOS']; s.vc = 'ok'; s.bio = '気軽に一緒に旅を。';
    s.eti = { show: true, code: 'ANSW', keywords: true };
    s.favorites = ['anemo']; s.tags = ['探索好き', '推しを極める', '読書', 'カフェ巡り'];
    return s;
  }

  // 保存データ・画面入力を、描画に使ってよい形へ正規化する（未知の値は捨てる）
  function normalizeState(input, data) {
    var s = defaultState();
    var i = input && typeof input === 'object' ? input : {};
    var L = (data && data.LIMITS) || { name: 24, oshi: 3, oshiItem: 16, bio: 70, tags: 6, arMin: 1, arMax: 60 };
    if (THEMES.indexOf(i.theme) >= 0) s.theme = i.theme;
    var elKeys = data ? data.ELEMENTS.map(function (e) { return e.key; }) : [];
    if (i.accent === 'auto' || elKeys.indexOf(i.accent) >= 0) s.accent = i.accent;
    s.sample = i.sample === true;
    s.name = cleanText(i.name, L.name);
    if (Object.prototype.hasOwnProperty.call(GENDER_LABEL, i.gender)) s.gender = i.gender;
    if (Array.isArray(i.oshi)) {
      s.oshi = i.oshi.map(function (o) { return cleanText(o, L.oshiItem); }).filter(Boolean).slice(0, L.oshi);
    }
    var ar = String(i.ar == null ? '' : i.ar).replace(/[^\d]/g, '');
    if (ar) { var n = Math.min(L.arMax, Math.max(L.arMin, parseInt(ar, 10))); s.ar = String(n); }
    s.timeShow = i.timeShow === true;
    if (parseTime(i.timeStart) != null) s.timeStart = i.timeStart;
    if (parseTime(i.timeEnd) != null) s.timeEnd = i.timeEnd;
    if (Array.isArray(i.devices)) s.devices = DEVICES.filter(function (d) { return i.devices.indexOf(d) >= 0; });
    if (Object.prototype.hasOwnProperty.call(VC_LABEL, i.vc)) s.vc = i.vc;
    s.bio = cleanText(i.bio, L.bio, true);
    var e = i.eti && typeof i.eti === 'object' ? i.eti : {};
    s.eti.show = e.show === true;
    s.eti.code = data && data.TYPES && Object.prototype.hasOwnProperty.call(data.TYPES, e.code) ? e.code : '';
    if (!s.eti.code) s.eti.show = false;
    s.eti.keywords = e.keywords !== false;
    if (Array.isArray(i.favorites)) s.favorites = elKeys.filter(function (k) { return i.favorites.indexOf(k) >= 0; });
    if (Array.isArray(i.tags) && data) {
      var all = [];
      data.TAG_GROUPS.forEach(function (g) { g.tags.forEach(function (t) { all.push(t); }); });
      var seen = {};
      s.tags = i.tags.filter(function (t) { if (all.indexOf(t) < 0 || seen[t]) return false; seen[t] = 1; return true; }).slice(0, L.tags);
    }
    var im = i.image && typeof i.image === 'object' ? i.image : {};
    var num = function (v, lo, hi, d) { v = +v; return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    s.image = { zoom: num(im.zoom, 1, 4, 1), cx: num(im.cx, 0, 1, 0.5), cy: num(im.cy, 0, 1, 0.5), flip: im.flip === true };
    return s;
  }

  // 投稿文（コピー用）。個人を特定する情報・自由記述は入れない（名前も入れない：本人が投稿時に足す）
  function shareText(state, data, url) {
    var lines = ['旅人の記録をつくりました。'];
    if (state.eti && state.eti.show && data && data.TYPES[state.eti.code]) {
      var t = data.TYPES[state.eti.code];
      lines.push('ETI：' + t.name + '（' + t.code + '・自己選択）');
    }
    lines.push('#元素診断 #旅人の記録');
    if (url) lines.push(url);
    return lines.join('\n');
  }

  // カードに載る項目の一覧（公開前の確認用）
  function visibleItems(state, data) {
    var out = [];
    out.push(['ニックネーム', state.name || '（未入力：「旅人」と表示）']);
    out.push(['性別', state.gender === 'hidden' ? '表示しない' : GENDER_LABEL[state.gender]]);
    if (state.oshi.length) out.push(['推し', state.oshi.join('・')]);
    if (state.ar) out.push(['冒険ランク', 'AR ' + state.ar]);
    if (state.timeShow) out.push(['活動時間', formatActiveTime(state.timeStart, state.timeEnd)]);
    if (state.devices.length) out.push(['ハード', state.devices.join(' / ')]);
    if (state.vc !== 'hidden') out.push(['VC', VC_LABEL[state.vc]]);
    if (state.eti.show && data && data.TYPES[state.eti.code]) {
      var t = data.TYPES[state.eti.code];
      out.push(['ETI', t.name + ' ' + t.code + '（自己選択）' + (state.eti.keywords ? '・' + t.keywords : '')]);
    }
    if (state.favorites.length && data) {
      out.push(['好きな元素', data.ELEMENTS.filter(function (e) { return state.favorites.indexOf(e.key) >= 0; }).map(function (e) { return e.ja; }).join('・')]);
    }
    if (state.tags.length) out.push(['タグ', state.tags.map(function (t) { return '#' + t; }).join(' ')]);
    if (state.bio) out.push(['ひとこと', state.bio]);
    return out;
  }

  // ---------- 色 ----------
  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return [58, 138, 96];
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(hex, toHex, t) {
    var a = hexToRgb(hex), b = hexToRgb(toHex);
    var c = a.map(function (v, k) { return Math.round(v + (b[k] - v) * t); });
    return '#' + c.map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function rgba(hex, a) { var c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function accentElement(state, data) {
    if (!data) return null;
    var key = state.accent;
    if (key === 'auto') {
      if (state.eti.code && data.TYPES[state.eti.code]) key = data.TYPES[state.eti.code].element;
      else if (state.favorites.length) key = state.favorites[0];
      else key = 'anemo';
    }
    for (var k = 0; k < data.ELEMENTS.length; k++) if (data.ELEMENTS[k].key === key) return data.ELEMENTS[k];
    return data.ELEMENTS[4];
  }

  function palette(theme, base) {
    var p = paletteBase(theme, base);
    p.name = p.name || p.fg; p.body = p.body || p.fg; p.line = p.line || p.accent;
    return p;
  }
  function paletteBase(theme, base) {
    if (theme === 'silver') {
      return {
        bg0: '#f4f5f6', bg1: '#e3e7ea', fg: '#1f2a33', muted: '#56626b', faint: '#8b959c',
        rule: 'rgba(31,42,51,.28)', accent: mix(base, '#1f2a33', 0.18), accentSoft: rgba(mix(base, '#ffffff', 0.2), 0.55),
        unlit: 0.42, dark: false,
      };
    }
    if (theme === 'edge') {
      return {
        bg0: '#f6f6f4', bg1: '#ebebe8', fg: '#111417', muted: '#454c52', faint: '#80878c',
        rule: 'rgba(17,20,23,.32)', accent: mix(base, '#0b0d0f', 0.08), accentSoft: rgba(base, 0.6), slab: '#15181b',
        unlit: 0.45, dark: false,
      };
    }
    // 夜：承認モックの実測値（背景 #1d232f・見出し/ひとこと ほぼ白・本文 明るい灰・名前と線は元素色を灰みに寄せた色）
    return {
      bg0: '#1d232f', bg1: '#1a202b', fg: '#d6dce2', body: '#ccd3d9', muted: '#aeb6bf', faint: '#7d8893',
      rule: 'rgba(214,224,232,.22)', ruleStrong: 'rgba(222,230,236,.48)',
      name: mix(base, '#e6eef1', 0.86), line: mix(base, '#97a8b4', 0.72),
      accent: mix(base, '#ffffff', 0.42), accentSoft: rgba(mix(base, '#ffffff', 0.3), 0.55),
      unlit: 0.6, dark: true,
    };
  }

  // ---------- 文字のはめ込み ----------
  function setFont(ctx, f) { ctx.font = f.style + ' ' + f.weight + ' ' + Math.round(f.size) + 'px ' + f.family; }
  function measure(ctx, text, f) {
    setFont(ctx, f);
    var w = ctx.measureText(text).width;
    return f.track ? w + (graphemes(text).length - 1) * f.track * f.size : w;
  }
  // 一行に収まるよう縮める。min まで縮めても入らなければ、maxLines 行まで折り返す。それでも入らなければ末尾を … にする（truncated）
  function fit(ctx, text, f, maxW, minSize, maxLines) {
    var size = f.size;
    var ff = { style: f.style, weight: f.weight, family: f.family, size: size, track: f.track || 0 };
    while (size > minSize && measure(ctx, text, ff) > maxW) { size -= 1; ff.size = size; }
    if (measure(ctx, text, ff) <= maxW) return { lines: [text], font: ff, truncated: false };
    var g = graphemes(text);
    var lines = [];
    var cur = '';
    for (var k = 0; k < g.length; k++) {
      var nxt = cur + g[k];
      if (measure(ctx, nxt, ff) > maxW && cur) {
        lines.push(cur);
        cur = g[k].replace(/^\s+/, '');
      } else cur = nxt;
    }
    if (cur) lines.push(cur);
    var truncated = false;
    if (lines.length > (maxLines || 1)) {
      truncated = true;
      lines = lines.slice(0, maxLines || 1);
      var last = lines[lines.length - 1];
      while (last && measure(ctx, last + '…', ff) > maxW) last = graphemes(last).slice(0, -1).join('');
      lines[lines.length - 1] = last + '…';
    }
    return { lines: lines, font: ff, truncated: truncated };
  }
  function drawLines(ctx, fitted, x, y, lh, color, align) {
    setFont(ctx, fitted.font);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    for (var k = 0; k < fitted.lines.length; k++) {
      if (fitted.font.track) fillTracked(ctx, fitted.lines[k], x, y + k * lh, fitted.font.track * fitted.font.size);
      else ctx.fillText(fitted.lines[k], x, y + k * lh);
    }
    ctx.textAlign = 'left';
  }
  // 字間をあけて一文字ずつ描く（ctx.letterSpacing は Safari の旧版で使えないため）
  function fillTracked(ctx, text, x, y, sp) {
    var g = graphemes(text);
    for (var k = 0; k < g.length; k++) { ctx.fillText(g[k], x, y); x += ctx.measureText(g[k]).width + sp; }
  }
  function isLatin(s) { return /^[\x20-\x7e -ɏ]+$/.test(s); }

  // ---------- 疑似乱数（意匠の配置を毎回同じにする） ----------
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 100000) / 100000; };
  }

  // ---------- 形 ----------
  function sparkle(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r);
    ctx.closePath();
    if (fill) ctx.fill(); else ctx.stroke();
  }

  // 元素ごとの効果（形を変える：炎=火線、水=流線、氷=結晶、雷=稲妻、風=風の帯、岩=鉱石面、草=葉脈）
  function elementEffect(ctx, key, box, color, alpha, seed) {
    var r = rng(seed || 7);
    ctx.save();
    ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var k, x, y, n;
    if (key === 'pyro') {
      for (k = 0; k < 9; k++) {
        x = box.x + box.w * (0.1 + 0.85 * r()); y = box.y + box.h;
        var hgt = box.h * (0.35 + 0.5 * r()), amp = 18 + 26 * r();
        ctx.lineWidth = 1.5 + 2.5 * r();
        ctx.beginPath(); ctx.moveTo(x, y);
        for (n = 1; n <= 24; n++) { var t = n / 24; ctx.lineTo(x + Math.sin(t * 7 + k) * amp * (1 - t), y - hgt * t); }
        ctx.stroke();
      }
    } else if (key === 'hydro') {
      for (k = 0; k < 7; k++) {
        y = box.y + box.h * (0.15 + 0.75 * r()); var a2 = 14 + 22 * r(), ph = r() * 6;
        ctx.lineWidth = 1.2 + 2 * r();
        ctx.beginPath();
        for (n = 0; n <= 40; n++) { x = box.x + box.w * n / 40; var yy = y + Math.sin(n / 40 * 9 + ph) * a2; if (n) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); }
        ctx.stroke();
      }
    } else if (key === 'cryo') {
      for (k = 0; k < 8; k++) {
        x = box.x + box.w * r(); y = box.y + box.h * r(); var s = 22 + 46 * r();
        ctx.lineWidth = 1.2 + r();
        for (n = 0; n < 6; n++) {
          var an = n * Math.PI / 3 + r() * 0.2;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(an) * s, y + Math.sin(an) * s); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * s * 0.55, y + Math.sin(an) * s * 0.55);
          ctx.lineTo(x + Math.cos(an + 0.5) * s * 0.75, y + Math.sin(an + 0.5) * s * 0.75); ctx.stroke();
        }
      }
    } else if (key === 'electro') {
      for (k = 0; k < 5; k++) {
        x = box.x + box.w * (0.1 + 0.8 * r()); y = box.y;
        ctx.lineWidth = 1.5 + 2.5 * r();
        ctx.beginPath(); ctx.moveTo(x, y);
        while (y < box.y + box.h) { x += (r() - 0.5) * 90; y += 30 + 50 * r(); ctx.lineTo(x, y); }
        ctx.stroke();
      }
    } else if (key === 'anemo') {
      for (k = 0; k < 6; k++) {
        var y0 = box.y + box.h * (0.3 + 0.7 * r()), y1 = box.y + box.h * r() * 0.6;
        ctx.lineWidth = 1 + 3 * r();
        ctx.beginPath();
        ctx.moveTo(box.x - 40, y0);
        ctx.bezierCurveTo(box.x + box.w * 0.35, y0 - 120 * r(), box.x + box.w * 0.6, y1 + 160 * r(), box.x + box.w + 40, y1);
        ctx.stroke();
      }
    } else if (key === 'geo') {
      for (k = 0; k < 9; k++) {
        x = box.x + box.w * r(); y = box.y + box.h * r(); var s2 = 24 + 50 * r();
        ctx.lineWidth = 1.2 + r();
        ctx.beginPath();
        ctx.moveTo(x, y - s2); ctx.lineTo(x + s2 * 0.55, y); ctx.lineTo(x, y + s2 * 0.8); ctx.lineTo(x - s2 * 0.55, y); ctx.closePath();
        ctx.moveTo(x, y - s2); ctx.lineTo(x, y + s2 * 0.8); ctx.moveTo(x - s2 * 0.55, y); ctx.lineTo(x + s2 * 0.55, y);
        ctx.stroke();
      }
    } else if (key === 'dendro') {
      for (k = 0; k < 5; k++) {
        x = box.x + box.w * r(); y = box.y + box.h; var len = box.h * (0.4 + 0.5 * r());
        ctx.lineWidth = 1.5 + 1.5 * r();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 40 * (r() - 0.5), y - len * 0.5, x + 60 * (r() - 0.5), y - len); ctx.stroke();
        for (n = 1; n < 6; n++) {
          var py = y - len * n / 6, side = n % 2 ? 1 : -1, lx = x + side * (30 + 20 * r());
          ctx.beginPath(); ctx.moveTo(x, py); ctx.quadraticCurveTo((x + lx) / 2, py - 24, lx, py - 30); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // 武器ごとの幾何学パーツ（記章の外枠）
  function weaponFrame(ctx, weapon, cx, cy, s, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'miter';
    var d = function (r) { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.stroke(); };
    if (weapon === 'claymore') {
      ctx.lineWidth = 4; d(s * 0.62); ctx.lineWidth = 1.5; d(s * 0.72);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.72, cy); ctx.lineTo(cx + s * 0.72, cy); ctx.stroke();
    } else if (weapon === 'polearm') {
      d(s * 0.6);
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.95); ctx.lineTo(cx, cy + s * 0.95); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.95); ctx.lineTo(cx + 7, cy - s * 0.8); ctx.lineTo(cx - 7, cy - s * 0.8); ctx.closePath(); ctx.stroke();
    } else if (weapon === 'catalyst') {
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.78, s * 0.3, -0.5, 0, Math.PI * 2); ctx.stroke();
    } else if (weapon === 'bow') {
      d(s * 0.6);
      ctx.beginPath(); ctx.arc(cx + s * 0.25, cy, s * 0.8, Math.PI * 0.68, Math.PI * 1.32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.17, cy - s * 0.72); ctx.lineTo(cx - s * 0.17, cy + s * 0.72); ctx.stroke();
    } else {
      d(s * 0.62);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.75, cy + s * 0.75); ctx.lineTo(cx + s * 0.75, cy - s * 0.75); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- 画像 ----------
  // 画像を box に「覆う」ように置く。zoom・中心（cx, cy：画像上の割合）・左右反転
  function imageRect(img, box, im) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;
    var scale = Math.max(box.w / iw, box.h / ih) * (im.zoom || 1);
    var dw = iw * scale, dh = ih * scale;
    var cx = (im.cx == null ? 0.5 : im.cx), cy = (im.cy == null ? 0.5 : im.cy);
    var dx = box.x + box.w / 2 - cx * dw, dy = box.y + box.h / 2 - cy * dh;
    dx = Math.min(box.x, Math.max(box.x + box.w - dw, dx));
    dy = Math.min(box.y, Math.max(box.y + box.h - dh, dy));
    return { x: dx, y: dy, w: dw, h: dh };
  }
  function drawImageIn(ctx, img, box, im, alpha) {
    var r = imageRect(img, box, im);
    if (!r) return;
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    if (im.flip) { ctx.translate(box.x * 2 + box.w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  // ---------- テーマの構図 ----------
  // 面の質感は光と陰の階調だけで出す（画素ごとの粒子は保存 PNG を 1MB 以上重くし、X の再圧縮で消えるため使わない）
  // photo：画像の矩形（覆う基準）、clip：画像の切り抜き、text：文字の領域
  function layoutFor(theme) {
    if (theme === 'silver') {
      return {
        photo: { x: 780, y: 0, w: 820, h: H },
        clip: function (ctx) { ctx.beginPath(); ctx.ellipse(1335, 450, 545, 700, 0, 0, Math.PI * 2); },
        text: { x: 92, w: 680 }, badgeX: 790, bottomBand: false,
      };
    }
    if (theme === 'edge') {
      return {
        photo: { x: 860, y: 0, w: 740, h: H },
        clip: function (ctx) { ctx.beginPath(); ctx.moveTo(1050, 0); ctx.lineTo(1600, 0); ctx.lineTo(1600, H); ctx.lineTo(860, H); ctx.lineTo(970, 470); ctx.closePath(); },
        text: { x: 96, w: 690 }, badgeX: 800, bottomBand: true,
      };
    }
    // 夜は drawNight（人物ポスター）が描く。ここでは人物の枠だけを返す（drawGhost などの共通処理用）
    return { photo: { x: 0, y: 0, w: 900, h: H }, clip: function (ctx) { ctx.beginPath(); ctx.rect(0, 0, 900, H); }, text: { x: 830, w: 680 }, badgeX: 1540, bottomBand: false };
  }

  function drawBackground(ctx, theme, pal, accent) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, pal.bg0); g.addColorStop(1, pal.bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (theme === 'silver') {
      // 明るい曲線と余白
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
      for (var k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(-50, 640 - k * 60); ctx.bezierCurveTo(420, 360 - k * 50, 760, 160 + k * 30, 1180, -40); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(160,172,182,.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-50, 700); ctx.bezierCurveTo(460, 420, 780, 210, 1200, -20); ctx.stroke();
      var rg = ctx.createRadialGradient(330, 120, 20, 330, 120, 620);
      rg.addColorStop(0, 'rgba(255,255,255,.7)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, 1000, 900);
    } else {
      // 白黒と大胆な直線
      ctx.fillStyle = pal.slab;
      ctx.beginPath(); ctx.moveTo(950, 0); ctx.lineTo(1600, 0); ctx.lineTo(1600, H); ctx.lineTo(760, H); ctx.lineTo(900, 470); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(17,20,23,.07)';
      ctx.beginPath(); ctx.moveTo(1220, 0); ctx.lineTo(1340, 0); ctx.lineTo(1020, H); ctx.lineTo(900, H); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawPlaceholder(ctx, lay, pal, accentHex, assets, accentKey, name, theme) {
    var b = lay.photo;
    ctx.save();
    lay.clip(ctx); ctx.clip();
    var g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    g.addColorStop(0, rgba(accentHex, pal.dark ? 0.32 : 0.22)); g.addColorStop(1, rgba(accentHex, pal.dark ? 0.06 : 0.04));
    ctx.fillStyle = pal.dark ? '#13212c' : '#e9ecee';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h);
    var em = assets && assets.emblems && assets.emblems[accentKey];
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (em && em.complete !== false && (em.naturalWidth || em.width)) {
      ctx.globalAlpha = pal.dark ? 0.34 : 0.3;
      ctx.drawImage(em, cx - 280, cy - 280, 560, 560);
      ctx.globalAlpha = 1;
    }
    var glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(b.w, b.h) * 0.6);
    glow.addColorStop(0, rgba(accentHex, pal.dark ? 0.18 : 0.12)); glow.addColorStop(1, rgba(accentHex, 0));
    ctx.fillStyle = glow; ctx.fillRect(b.x, b.y, b.w, b.h);
    // 小さな星（画像なしでも平板にしない。配置は固定）
    var r = rng(5);
    ctx.fillStyle = pal.dark ? 'rgba(255,255,255,.55)' : 'rgba(31,42,51,.28)';
    for (var k = 0; k < 26; k++) { var sx = b.x + b.w * r(), sy = b.y + b.h * r(); sparkle(ctx, sx, sy, 2 + 5 * r(), true); }
    ctx.restore();
  }

  function drawPhoto(ctx, lay, state, assets, pal) {
    var img = assets && assets.photo;
    ctx.save();
    lay.clip(ctx); ctx.clip();
    drawImageIn(ctx, img, lay.photo, state.image);
    // 文字側へなじませる薄い影（白銀・EDGE）
    if (state.theme === 'silver') {
      var g3 = ctx.createLinearGradient(780, 0, 1020, 0);
      g3.addColorStop(0, 'rgba(244,245,246,.85)'); g3.addColorStop(1, 'rgba(244,245,246,0)');
      ctx.fillStyle = g3; ctx.fillRect(780, 0, 260, H);
    } else {
      var g4 = ctx.createLinearGradient(860, 0, 1120, 0);
      g4.addColorStop(0, 'rgba(21,24,27,.55)'); g4.addColorStop(1, 'rgba(21,24,27,0)');
      ctx.fillStyle = g4; ctx.fillRect(840, 0, 320, H);
    }
    ctx.restore();
  }

  function drawFrameLines(ctx, theme, pal, accent) {
    ctx.save();
    if (theme === 'silver') {
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(1335, 450, 557, 712, 0, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
      ctx.strokeStyle = rgba(accent, 0.45); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(1335, 450, 575, 730, 0, Math.PI * 0.66, Math.PI * 1.3); ctx.stroke();
    } else {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(1050, 0); ctx.lineTo(1062, 0); ctx.lineTo(982, 470); ctx.lineTo(970, 470); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(970, 470); ctx.lineTo(982, 470); ctx.lineTo(872, H); ctx.lineTo(860, H); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // 夜のポスター用：指定の行数に収まる最大の大きさを探す（収まらなければ最小の大きさで折り返して切る）
  function fitLines(ctx, text, f, maxW, minSize, maxLines) {
    var last = null;
    for (var size = f.size; size >= minSize; size -= 1) {
      var r = fit(ctx, text, { style: f.style, weight: f.weight, family: f.family, size: size, track: f.track }, maxW, size, maxLines);
      if (!r.truncated) return r;
      last = r;
    }
    return last || fit(ctx, text, f, maxW, minSize, maxLines);
  }
  // 語（または推し・タグの一件）の途中では折り返さない：大きい順に試し、各行に語を詰める。どの大きさでも収まらなければ fitLines
  function fitTokens(ctx, tokens, sep, f, maxW, minSize, maxLines) {
    for (var size = f.size; size >= minSize; size -= 1) {
      var ff = { style: f.style, weight: f.weight, family: f.family, size: size, track: f.track || 0 };
      var lines = [], cur = '', ok = true;
      for (var k = 0; k < tokens.length; k++) {
        if (measure(ctx, tokens[k], ff) > maxW) { ok = false; break; }
        var nxt = cur ? cur + sep + tokens[k] : tokens[k];
        if (cur && measure(ctx, nxt, ff) > maxW) { lines.push(cur); cur = tokens[k]; } else cur = nxt;
      }
      if (cur) lines.push(cur);
      if (ok && lines.length <= maxLines) return { lines: lines, font: ff, truncated: false };
    }
    return fitLines(ctx, tokens.join(sep), f, maxW, minSize, maxLines);
  }
  function fitNameLatin(ctx, name, f, maxW, S) {
    var words = name.split(/\s+/).filter(Boolean);
    var r = fitTokens(ctx, words, ' ', f, maxW, S(120), 1);
    if (!r.truncated && r.lines.length === 1) return r;
    r = fitTokens(ctx, words, ' ', f, maxW, S(84), 2);
    if (!r.truncated) return r;
    return fitTokens(ctx, words, ' ', f, maxW, S(64), 3);
  }
  // 和文の名前を二行にする時は、文字の種類が変わる所（かな→カタカナ、漢字→かな等）で切る（「アス／テリスク」のように語を割らない）
  function charKind(c) { return /[゠-ヿｦ-ﾟ]/.test(c) ? 'k' : /[぀-ゟ]/.test(c) ? 'h' : /[一-鿿㐀-䶿]/.test(c) ? 'c' : /[A-Za-z0-9]/.test(c) ? 'l' : 'o'; }
  function fitNameJa(ctx, name, f, maxW, minSize) {
    var g = graphemes(name);
    for (var size = f.size; size >= minSize; size -= 1) {
      var ff = { style: f.style, weight: f.weight, family: f.family, size: size, track: f.track || 0 };
      if (measure(ctx, name, ff) <= maxW) return { lines: [name], font: ff, truncated: false };
      var best = -1, bestScore = Infinity;
      for (var k = 1; k < g.length; k++) {
        var a = charKind(g[k - 1]), b = charKind(g[k]);
        var boundary = a !== b && !(a === 'c' && b === 'h') ; // 漢字＋送りがなは一語として割らない
        if (!boundary) continue;
        var l1 = g.slice(0, k).join(''), l2 = g.slice(k).join('');
        var w1 = measure(ctx, l1, ff), w2 = measure(ctx, l2, ff);
        if (w1 > maxW || w2 > maxW) continue;
        var score = Math.abs(w1 - w2);
        if (score < bestScore) { bestScore = score; best = k; }
      }
      if (best > 0) return { lines: [g.slice(0, best).join(''), g.slice(best).join('')], font: ff, truncated: false };
    }
    return fitLines(ctx, name, f, maxW, minSize, 3);
  }

  // ============================================================
  // 夜テーマ（無料版 0/6 が基準）：斜線入りの夜の紙を背景に、斜線の左へ人物を大きく、右に名前とプロフィール（2026-12-07 改訂）
  //   描く順序：背景（assets/traveler/night/bg-free.jpg・全面）→（段階3以上）元素の帯の奥側 → 人物（斜線の左で切る）
  //             →（段階6）肩の手前を横切る帯 → 斜線 → 名前・推し・ひとこと → タグ・プレイ情報 → 正式記章
  //   斜線は背景画像に描かれている位置（上端 x=741・下端 x=441）に合わせ、人物の切り抜きと線の引き直しに使う。
  //   人物なし：斜線の左は空にせず、旅の記録を表す星座（0/6 は灯らない星）を描く。
  // ============================================================
  var NIGHT = {
    moon: '#eef0e8', fg2: '#d3d8de', fg3: '#a9b2bc', navy: [8, 16, 22],
    top: 741, bottom: 441, // 背景画像の斜線（1600×900 に縮めた時の位置）
    photoBox: { x: 0, y: 0, w: 760, h: 900 }, // 斜線の左に見える範囲の中央へ人物を置く
    textX: 830, textR: 1510,
  };
  function navy(a) { return 'rgba(' + NIGHT.navy.join(',') + ',' + a + ')'; }
  function nightLineX(y) { return NIGHT.top + (NIGHT.bottom - NIGHT.top) * y / H; }
  function nightClip(ctx) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(NIGHT.top, 0); ctx.lineTo(NIGHT.bottom, H); ctx.lineTo(0, H); ctx.closePath(); }
  function ready(img) { return !!(img && (img.naturalWidth || img.width)); }

  function nightBackground(ctx, bg) {
    ctx.fillStyle = '#132632'; ctx.fillRect(0, 0, W, H);
    if (ready(bg)) ctx.drawImage(bg, 0, 0, W, H);
    else {
      // 背景が読めない時：同じ配色の面と斜線（保存は whenReady で背景を待つため、通常は通らない）
      ctx.fillStyle = '#0d1820'; ctx.beginPath(); ctx.moveTo(NIGHT.top, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(NIGHT.bottom, H); ctx.closePath(); ctx.fill();
    }
  }

  // 元素ごとの帯の強さ（岩の層・氷の霧は面が大きいので、伸ばさず・手前の帯は淡く）
  var NIGHT_EDGE_TUNE = { geo: { stretch: false, front: 0.35 }, cryo: { stretch: false, front: 0.4 }, dendro: { stretch: true, front: 0.6 } };
  function edgeTune(key) { return NIGHT_EDGE_TUNE[key] || { stretch: true, front: 1 }; }
  // 元素の帯（下辺右）。段階3：細い一筋／段階5：幅を持たせる／段階6：さらに濃く（肩の手前の帯は nightFrontBand）
  function nightEdge(ctx, edge, tier, key) {
    if (!ready(edge) || tier < 3) return;
    ctx.save();
    if (tier >= 5 && edgeTune(key).stretch) {
      // 下辺を基準に縦へ伸ばして帯に幅を出す
      var k = tier >= 6 ? 1.35 : 1.25;
      ctx.globalAlpha = tier >= 6 ? 0.95 : 0.85;
      ctx.translate(0, H); ctx.scale(1, k); ctx.translate(0, -H);
    } else ctx.globalAlpha = tier >= 5 ? 0.85 : 0.7;
    ctx.drawImage(edge, 0, 0, W, H);
    ctx.restore();
  }
  // 段階6：同じ帯を左右反転して持ち上げ、人物の肩の手前を横切らせる（斜線の左だけ）。最も明るい縁は一か所に絞る
  function nightFrontBand(ctx, edge, key) {
    if (!ready(edge)) return;
    var fa = edgeTune(key).front;
    ctx.save();
    nightClip(ctx); ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    // 帯を左右反転し、斜めに傾けて肩の手前（左下）を横切らせる
    ctx.translate(0, -70);
    ctx.translate(0, 820); ctx.rotate(-0.22); ctx.translate(0, -820);
    ctx.translate(W, 0); ctx.scale(-1, 1);
    ctx.globalAlpha = fa;
    ctx.drawImage(edge, 0, 0, W, H);
    if (fa >= 1) { ctx.globalAlpha = 0.55; ctx.drawImage(edge, 0, 0, W, H); }
    ctx.restore();
  }

  // 人物：斜線の左で切る。背景透過の原画も写真も同じ枠に置き、本人の位置・拡大を優先する
  function nightPortrait(ctx, state, img) {
    ctx.save();
    nightClip(ctx); ctx.clip();
    drawImageIn(ctx, img, NIGHT.photoBox, state.image);
    // 斜線へ向かってわずかに沈め、文字の面と分ける
    var g = ctx.createLinearGradient(380, 0, 760, 0);
    g.addColorStop(0, navy(0)); g.addColorStop(1, navy(0.28));
    ctx.fillStyle = g; ctx.fillRect(0, 0, 760, H);
    var f = ctx.createLinearGradient(0, 700, 0, H);
    f.addColorStop(0, navy(0)); f.addColorStop(1, navy(0.35));
    ctx.fillStyle = f; ctx.fillRect(0, 700, 760, H - 700);
    ctx.restore();
  }

  // 人物なし：斜線の左に星座（旅の記録の印）。0/6 は灯らない。配置は固定
  function nightConstellation(ctx, col) {
    var pts = [[150, 610], [250, 470], [205, 330], [330, 238], [470, 300], [520, 165]];
    ctx.save();
    nightClip(ctx); ctx.clip();
    var glow = ctx.createRadialGradient(330, 360, 20, 330, 360, 480);
    glow.addColorStop(0, 'rgba(170,205,214,.13)'); glow.addColorStop(1, 'rgba(170,205,214,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, 760, H);
    ctx.strokeStyle = 'rgba(200,220,226,.34)'; ctx.lineWidth = 1.3; ctx.setLineDash([3, 7]);
    ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
    ctx.setLineDash([]);
    pts.forEach(function (p) {
      ctx.strokeStyle = 'rgba(222,234,238,.7)'; ctx.lineWidth = 1.4;
      sparkle(ctx, p[0], p[1], 15, false);
      ctx.fillStyle = 'rgba(236,242,244,.8)'; ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, Math.PI * 2); ctx.fill();
    });
    // 細かな星（固定の乱数）
    var r = rng(17);
    ctx.fillStyle = 'rgba(230,238,240,.42)';
    for (var k = 0; k < 60; k++) { var sx = 20 + 700 * r(), sy = 20 + 860 * r(); if (sx < nightLineX(sy) - 12) { ctx.beginPath(); ctx.arc(sx, sy, 0.6 + 1.1 * r(), 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore();
  }

  // 斜線を引き直す（人物の上にも細く通す）
  function nightLine(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(176,206,212,.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(NIGHT.top, -2); ctx.lineTo(NIGHT.bottom, H + 2); ctx.stroke();
    ctx.restore();
  }

  function drawNight(ctx, state, assets, data, tier, el, type, typeEl, typeW, report) {
    var hasPhoto = ready(assets && assets.photo);
    var edgeKey = type ? type.element : el.key;
    var edge = assets && assets.edges && assets.edges[edgeKey];
    nightBackground(ctx, assets && assets.background);
    // 段階5以上：右奥に人物の横顔を淡く（同じ画像を反転）
    if (tier >= 5 && hasPhoto) drawGhost(ctx, state, assets.photo, { dark: true });
    nightEdge(ctx, edge, tier, edgeKey);
    if (hasPhoto) nightPortrait(ctx, state, assets.photo);
    else nightConstellation(ctx);
    if (tier >= 6) nightFrontBand(ctx, edge, edgeKey);
    nightLine(ctx);

    var plan = null;
    for (var sc = 1; sc >= 0.7; sc -= 0.05) {
      plan = planNightPoster(ctx, state, data, type, typeEl, typeW, NIGHT.textX, NIGHT.textR, sc, tier, el, assets);
      if (plan.ok) break;
    }
    if (!plan.ok) report.overflowY = true;
    plan.ops.forEach(function (op) { op(); });
    plan.truncated.forEach(function (t) { report.truncated.push(t); });
  }

  // 文字組み。上から：記章＋作品名 → 名前 → 推し → ひとこと → タグ。下辺にプレイ情報。sc で全体を縮める
  function planNightPoster(ctx, state, data, type, typeEl, typeW, x0, R, sc, tier, el, assets) {
    var ops = [], truncated = [];
    var S = function (n) { return Math.round(n * sc); };
    var tw = R - x0;
    var jp = function (size, weight, track) { return { style: 'normal', weight: weight || '500', family: JP, size: size, track: track || 0 }; };

    // 正式記章（元素色が最も鮮やかな一か所）＋ 小さな作品名。段階3以上は記章に武器の枠とタイプ名
    var es = S(76);
    var ey = S(96);
    var titleBase = ey + es / 2 + S(9);
    var emKey = type ? type.element : el.key;
    ops.push(function () {
      var em = assets && assets.emblems && assets.emblems[emKey];
      var ecol = (type ? typeEl.color : el.color);
      ctx.save();
      if (tier >= 3 && type) weaponFrame(ctx, type.weapon, x0 + es / 2, ey + es / 2, es * 0.78, mix(ecol, '#ffffff', 0.35));
      if (em && (em.naturalWidth || em.width)) {
        ctx.shadowColor = rgba(mix(ecol, '#ffffff', 0.2), 0.85); ctx.shadowBlur = S(22);
        var d = es * 1.3;
        ctx.drawImage(em, x0 + es / 2 - d / 2, ey + es / 2 - d / 2, d, d);
        ctx.drawImage(em, x0 + es / 2 - d / 2, ey + es / 2 - d / 2, d, d);
      }
      ctx.restore();
      var tx = x0 + es + S(18);
      var tf = jp(S(24), '500', 0.32);
      drawLines(ctx, { lines: ['旅人の記録'], font: tf }, tx, titleBase, 0, NIGHT.fg3);
      var w = measure(ctx, '旅人の記録', tf);
      // 段階名（診断連携・解析・完全解析）は下端の情報に出すため、ここはタイプ名とコードだけ（星座と重ねない）
      var sub = tier >= 3 && type ? type.name + '  ' + type.code : "TRAVELER'S RECORD";
      ctx.font = 'italic 500 ' + S(22) + 'px ' + FONT_EN; ctx.fillStyle = NIGHT.fg3; ctx.textAlign = 'left';
      if (tier >= 3 && type) { ctx.font = '500 ' + S(22) + 'px ' + FONT_JP; ctx.fillStyle = mix(ecol, '#ffffff', 0.55); }
      ctx.fillText(sub, tx + w + S(22), titleBase);
      var subEnd = tx + w + S(22) + ctx.measureText(sub).width;
      // 星座（段階3以上で点灯。無料版は描かない。場所は作品名の行の右端に確保）
      if (tier >= 3) {
        var n = 6, sx = Math.max(R - n * S(30) + S(10), subEnd + S(30)), sy = titleBase - S(8);
        if (tier >= 6) {
          // 完全解析：6点をつなぐ
          ctx.strokeStyle = rgba(mix(ecol, '#ffffff', 0.5), 0.55); ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (var q = 0; q < n; q++) { var px = sx + q * S(30), py = sy + (q % 2 ? -S(5) : S(5)); if (q) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
          ctx.stroke();
        }
        for (var k = 0; k < n; k++) {
          var on = k < tier;
          ctx.fillStyle = on ? mix(ecol, '#ffffff', 0.5) : 'transparent';
          ctx.strokeStyle = on ? mix(ecol, '#ffffff', 0.5) : 'rgba(238,240,232,.35)';
          ctx.lineWidth = 1.4;
          if (on) { ctx.shadowColor = ecol; ctx.shadowBlur = 10; } else ctx.shadowBlur = 0;
          sparkle(ctx, sx + k * S(30), sy + (k % 2 ? -S(5) : S(5)), on ? S(10) : S(8), on);
        }
        ctx.shadowBlur = 0;
      }
    });
    var y = ey + es + S(40);

    // 名前：最も大きく（月白）。欧文は Cormorant の斜体、和文は明朝。推し名より小さくしない
    var name = state.name || '旅人';
    var latin = isLatin(name);
    var nf = latin ? { style: 'italic', weight: '600', family: EN, size: S(196) } : { style: 'normal', weight: '600', family: JP, size: S(124) };
    var nfit = latin ? fitNameLatin(ctx, name, nf, tw, S) : fitNameJa(ctx, name, nf, tw, S(60));
    if (nfit.truncated) truncated.push('name');
    var nlh = nfit.font.size * (latin ? 0.96 : 1.14);
    y += nfit.font.size * (latin ? 0.74 : 0.9);
    (function (yy, f) {
      ops.push(function () {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = S(24); ctx.shadowOffsetY = S(4);
        drawLines(ctx, f, x0 - (latin ? S(8) : 0), yy, nlh, NIGHT.moon);
        ctx.restore();
      });
    })(y, nfit);
    y += (nfit.lines.length - 1) * nlh + S(latin ? 40 : 44);

    // 推し（名前の直下）
    if (state.oshi.length) {
      var lab = jp(S(24), '500', 0.2);
      var labW = measure(ctx, '推し', lab) + S(20);
      var of = fitTokens(ctx, state.oshi, '・', jp(S(40), '600'), tw - labW, S(26), 2);
      if (of.truncated) truncated.push('oshi');
      var olh = of.font.size * 1.3;
      (function (yy, f) {
        ops.push(function () {
          drawLines(ctx, { lines: ['推し'], font: lab }, x0, yy - S(4), 0, NIGHT.fg3);
          drawLines(ctx, f, x0 + labW, yy, olh, NIGHT.fg2);
        });
      })(y + of.font.size, of);
      y += of.font.size + (of.lines.length - 1) * olh + S(52);
    } else y += S(12);

    // ひとこと（1〜2行）
    if (state.bio) {
      // 1〜2行を基本に、長い時だけ3行（切らずに読める大きさを優先）
      var btext = state.bio.split('\n').join(' ');
      var bf = fitLines(ctx, btext, jp(S(34), '500', 0.04), tw, S(27), 2);
      if (bf.truncated) bf = fitLines(ctx, btext, jp(S(30), '500', 0.04), tw, S(22), 3);
      if (bf.truncated) truncated.push('bio');
      var blh = bf.font.size * 1.5;
      (function (yy, f) { ops.push(function () { drawLines(ctx, f, x0, yy, blh, NIGHT.fg2); }); })(y + bf.font.size, bf);
      y += bf.font.size + (bf.lines.length - 1) * blh + S(30);
    }
    // 段階5以上：本人同意の個別紹介（Preview 比較では見本の文）
    if (tier >= 5) {
      (function (yy) {
        ops.push(function () {
          ctx.font = '500 ' + S(28) + 'px ' + JP; ctx.fillStyle = mix(el.color, '#ffffff', 0.55);
          ctx.fillText('— 自由な発想と柔軟な視点', x0, yy);
        });
      })(y + S(28));
      y += S(50);
    } else if (tier === 3 && type && state.eti.keywords) {
      (function (yy) {
        var f = fit(ctx, type.keywords, jp(S(26), '500'), tw, S(18), 1);
        if (f.truncated) truncated.push('keywords');
        ops.push(function () { drawLines(ctx, f, x0, yy, 0, mix(el.color, '#ffffff', 0.55)); });
      })(y + S(26));
      y += S(48);
    }

    // タグ（遊び方とゲーム外の趣味を同列に）
    if (state.tags.length) {
      var tf = fitTokens(ctx, state.tags.map(function (t) { return '#' + t; }), '　', jp(S(29), '500', 0.03), tw, S(20), 2);
      if (tf.truncated) truncated.push('tags');
      var tlh = tf.font.size * 1.5;
      (function (yy, f) { ops.push(function () { drawLines(ctx, f, x0, yy, tlh, NIGHT.fg3); }); })(y + tf.font.size, tf);
      y += tf.font.size + (tf.lines.length - 1) * tlh;
    }
    var textBottom = y;

    // 下辺のプレイ情報（AR・活動時間・機種・VC・性別・ETI）と好きな元素
    var items = [];
    if (state.ar) items.push('AR ' + state.ar);
    if (state.timeShow) items.push(formatActiveTime(state.timeStart, state.timeEnd));
    if (state.devices.length) items.push(state.devices.join(' / '));
    if (state.vc !== 'hidden') items.push('VC ' + VC_LABEL[state.vc]);
    if (state.gender !== 'hidden') items.push(GENDER_LABEL[state.gender]);
    if (type) items.push((tier >= 3 ? 'ETI ' + (tier >= 6 ? '完全解析' : tier >= 5 ? '解析' : '診断連携') : 'ETI 自己選択') + '  ' + typeEl.ja + '×' + typeW.ja);
    var favs = data ? data.ELEMENTS.filter(function (e) { return state.favorites.indexOf(e.key) >= 0; }) : [];
    var fs = S(34), favW = favs.length ? S(22) + favs.length * (fs + S(6)) : 0;
    // 段階3以上は下辺に元素の帯が入るため、情報の行をその上へ上げる
    var baseY = H - S(tier >= 3 ? 118 : 54);
    // 項目の切れ目でだけ改行する（「風×片手剣」などを途中で割らない）。2行に収まるまで字を縮める
    var inf = null, SEP = '   ·   ';
    if (items.length) {
      for (var isz = S(26); isz >= S(17); isz--) {
        var f0 = jp(isz, '500', 0.04), lines = [], cur = '';
        for (var q = 0; q < items.length; q++) {
          var cand = cur ? cur + SEP + items[q] : items[q];
          if (cur && measure(ctx, cand, f0) > tw - (q === items.length - 1 ? favW : 0)) { lines.push(cur); cur = items[q]; } else cur = cand;
        }
        lines.push(cur);
        var widest = Math.max.apply(null, lines.map(function (l) { return measure(ctx, l, f0); }));
        inf = { lines: lines, font: f0 };
        if (lines.length <= 2 && widest <= tw && measure(ctx, lines[lines.length - 1], f0) + favW <= tw) break;
      }
      if (inf.lines.length > 2 || Math.max.apply(null, inf.lines.map(function (l) { return measure(ctx, l, inf.font); })) > tw) truncated.push('info');
    }
    var ilh = inf ? inf.font.size * 1.5 : 0;
    var infoTop = baseY - (inf ? inf.font.size + (inf.lines.length - 1) * ilh : fs);
    if (inf || favs.length) {
      ops.push(function () {
        var iy = baseY - (inf ? (inf.lines.length - 1) * ilh : 0);
        if (inf) drawLines(ctx, inf, x0, iy, ilh, '#b9c1ca');
        // 好きな元素：正式記章を小さく（ETI の判定元素とは別の入力。色は控えめ）
        if (favs.length) {
          var lastW = inf ? measure(ctx, inf.lines[inf.lines.length - 1], inf.font) : -S(22);
          var fx = x0 + lastW + S(22);
          favs.forEach(function (e, k) {
            var im = assets && assets.emblems && assets.emblems[e.key];
            if (!im || !(im.naturalWidth || im.width)) return;
            ctx.save(); ctx.globalAlpha = 0.82;
            ctx.drawImage(im, fx + k * (fs + S(6)), baseY - fs + S(6), fs, fs);
            ctx.restore();
          });
        }
      });
    }
    return { ops: ops, truncated: truncated, ok: textBottom <= infoTop - S(36) };
  }

  // ---------- 本体 ----------
  // state：normalizeState の結果。assets：{ photo, emblems: {key: img}, emblemsGray: {key: canvas} }
  // opts：{ tier（0/3/5/6）, compare（Preview の比較見本）, data（TravelerData） }
  function draw(ctx, state, assets, opts) {
    opts = opts || {};
    var data = opts.data;
    var tier = TIERS.indexOf(opts.tier) >= 0 && opts.compare === true ? opts.tier : 0;
    var report = { truncated: [], tier: tier, overflowY: false };
    var el = accentElement(state, data) || { key: 'anemo', color: '#3a8a60', ja: '風' };
    var pal = palette(state.theme, el.color);
    var lay = layoutFor(state.theme);
    var type = state.eti.show && data ? data.TYPES[state.eti.code] : null;
    var typeEl = type ? data.ELEMENTS.filter(function (e) { return e.key === type.element; })[0] : null;
    var typeW = type ? data.WEAPONS.filter(function (w) { return w.key === type.weapon; })[0] : null;
    var hasPhoto = !!(assets && assets.photo && (assets.photo.naturalWidth || assets.photo.width));

    ctx.save();
    // 文字の組み方を日本語に固定する（画面上の canvas はページの lang=ja を受け継ぎ、保存用の canvas は受け継がないため、
    // 指定しないとプレビューと保存 PNG で空白の幅などが変わる）
    if ('lang' in ctx) ctx.lang = 'ja';
    ctx.clearRect(0, 0, W, H);
    if (state.theme === 'night') {
      drawNight(ctx, state, assets, data, tier, el, type, typeEl, typeW, report);
      if (state.sample) drawMark(ctx, 'SAMPLE · 見本', pal, state.theme);
      if (opts.compare === true && tier > 0) drawMark(ctx, 'PREVIEW 比較見本 · 実際の権利とは無関係', pal, state.theme, true);
      ctx.restore();
      return report;
    }
    drawBackground(ctx, state.theme, pal, pal.accent);

    // 段階3以上：元素の効果（文字側に薄く）
    if (tier >= 3) {
      elementEffect(ctx, el.key, { x: 0, y: 0, w: 900, h: H }, pal.accent, tier >= 6 ? 0.2 : 0.12, 11);
    }

    if (hasPhoto) drawPhoto(ctx, lay, state, assets, pal);
    else drawPlaceholder(ctx, lay, pal, el.color, assets, el.key, state.name, state.theme);

    // 段階5以上：残像（半透明の多層画像）
    if (tier >= 5 && hasPhoto) drawGhost(ctx, state, assets.photo, pal);
    // 段階6：人物と背景の融合（画像の上にも元素の効果）
    if (tier >= 6) {
      ctx.save();
      ctx.globalCompositeOperation = pal.dark ? 'screen' : 'multiply';
      elementEffect(ctx, el.key, lay.photo, pal.dark ? pal.accent : mix(el.color, '#ffffff', 0.25), 0.35, 23);
      ctx.restore();
    }

    drawFrameLines(ctx, state.theme, pal, pal.accent);

    // EDGE：下の黒帯（ひとこと）
    var tx = lay.text.x, tw = lay.text.w;
    var bottomLimit = lay.bottomBand ? 780 : (H - 60);

    // ---- 文字の流し込み（入らなければ全体を縮める） ----
    var badgeW = tier >= 3 && type ? 260 : 0;
    var plan = null;
    for (var sc = 1; sc >= 0.7; sc -= 0.05) {
      plan = planText(ctx, state, data, type, typeEl, typeW, tx, tw, badgeW, sc, tier, pal);
      if (plan.bottom <= bottomLimit) break;
    }
    if (plan.bottom > bottomLimit) report.overflowY = true;
    plan.ops.forEach(function (op) { op(); });
    plan.truncated.forEach(function (t) { report.truncated.push(t); });

    var ey = plan.emblemY;
    var es = Math.round(58 * plan.scale), egap = Math.round(16 * plan.scale);
    var starsW = 6 * 32 + 96;
    if (tier >= 3) {
      var per = Math.floor((tw - starsW - 20) / 7);
      if (per < es + egap) { es = Math.max(40, Math.round(per * 0.78)); egap = Math.max(6, per - es); }
    }
    if (data) {
      data.ELEMENTS.forEach(function (e, k) {
        var x = tx + k * (es + egap);
        var lit = state.favorites.indexOf(e.key) >= 0;
        var img = lit ? assets && assets.emblems && assets.emblems[e.key] : assets && assets.emblemsGray && assets.emblemsGray[e.key];
        if (img && (img.naturalWidth || img.width)) {
          ctx.save();
          ctx.globalAlpha = lit ? 1 : pal.unlit;
          if (lit && pal.dark) { ctx.shadowColor = rgba(e.color, 0.8); ctx.shadowBlur = 14; }
          ctx.drawImage(img, x - es * 0.12, ey - es * 0.12, es * 1.24, es * 1.24);
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = lit ? e.color : pal.faint; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x + es / 2, ey); ctx.lineTo(x + es, ey + es / 2); ctx.lineTo(x + es / 2, ey + es); ctx.lineTo(x, ey + es / 2); ctx.closePath(); ctx.stroke();
          ctx.restore();
        }
      });
    }
    // 星座（段階3以上：0/3/5/6）
    if (tier >= 3) {
      var sx = tx + 7 * (es + egap) + 4, sy = ey + es / 2;
      ctx.save();
      ctx.strokeStyle = pal.rule; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx, ey + 4); ctx.lineTo(sx, ey + es - 4); ctx.stroke();
      var pts = [];
      for (var k = 0; k < 6; k++) pts.push([sx + 30 + k * 32, sy + (k % 2 ? -6 : 6)]);
      if (tier >= 6) {
        ctx.strokeStyle = pal.accent; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.5;
        ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      pts.forEach(function (p, i) {
        var on = i < tier;
        ctx.fillStyle = on ? pal.accent : 'transparent';
        ctx.strokeStyle = on ? pal.accent : pal.faint;
        ctx.lineWidth = 1.5;
        if (on && pal.dark) { ctx.shadowColor = pal.accent; ctx.shadowBlur = 10; } else ctx.shadowBlur = 0;
        sparkle(ctx, p[0], p[1], on ? 12 : 9, on);
      });
      ctx.shadowBlur = 0;
      ctx.fillStyle = pal.muted; ctx.font = 'italic 500 30px ' + EN;
      ctx.fillText(tier + '/6', pts[5][0] + 22, sy + 10);
      ctx.restore();
    }

    // 記章のバッジ（段階3以上・正式タイプ名・コード・記章）
    if (tier >= 3 && type) drawBadge(ctx, state.theme, lay, pal, type, typeEl, tier, assets);

    // 見本・比較の印
    if (state.sample) drawMark(ctx, 'SAMPLE · 見本', pal, state.theme);
    if (opts.compare === true && tier > 0) drawMark(ctx, 'PREVIEW 比較見本 · 実際の権利とは無関係', pal, state.theme, true);

    ctx.restore();
    return report;
  }

  // 残像：画像をもう一度、半透明で文字側の奥に置く（縁は放射状に溶かす。矩形の跡を残さない）
  function drawGhost(ctx, state, img, pal) {
    if (typeof document === 'undefined') return;
    var box = state.theme === 'night' ? { x: 1020, y: 0, w: 580, h: 640 } : { x: 300, y: 60, w: 560, h: 640 };
    var c = document.createElement('canvas'); c.width = box.w; c.height = box.h;
    var x = c.getContext('2d');
    var im = { zoom: (state.image.zoom || 1) * 1.08, cx: state.image.cx, cy: state.image.cy, flip: !state.image.flip };
    drawImageIn(x, img, { x: 0, y: 0, w: box.w, h: box.h }, im);
    x.globalCompositeOperation = 'destination-in';
    var m = x.createRadialGradient(box.w / 2, box.h * 0.42, 30, box.w / 2, box.h * 0.45, Math.max(box.w, box.h) * 0.5);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.55, 'rgba(0,0,0,.6)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(0, 0, box.w, box.h);
    ctx.save();
    ctx.globalAlpha = pal.dark ? 0.16 : 0.13;
    ctx.drawImage(c, box.x, box.y);
    ctx.restore();
  }

  function drawMark(ctx, text, pal, theme, second) {
    ctx.save();
    ctx.font = '600 22px ' + JP;
    var w = ctx.measureText(text).width + 28;
    var x = theme === 'night' ? 24 : W - w - 24, y = second ? 64 : 22;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(x, y, w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x + 14, y + 25);
    ctx.restore();
  }

  function drawBadge(ctx, theme, lay, pal, type, typeEl, tier, assets) {
    var right = lay.badgeX;
    var cx = right - 210, cy = 128, s = 64;
    ctx.save();
    var em = assets && assets.emblems && assets.emblems[type.element];
    weaponFrame(ctx, type.weapon, cx, cy, s * 1.25, pal.accent);
    if (em && (em.naturalWidth || em.width)) {
      if (pal.dark) { ctx.shadowColor = rgba(typeEl.color, 0.7); ctx.shadowBlur = 18; }
      ctx.drawImage(em, cx - s * 0.78, cy - s * 0.78, s * 1.56, s * 1.56);
      ctx.shadowBlur = 0;
    }
    var nx = cx + s + 14;
    ctx.fillStyle = pal.fg; ctx.font = '600 34px ' + JP; ctx.fillText(type.name, nx, cy - 18);
    ctx.fillStyle = pal.muted; ctx.font = 'italic 500 30px ' + EN;
    ctx.fillText(type.code.split('').join(' '), nx, cy + 18);
    var label = tier >= 6 ? '完全解析' : tier >= 5 ? '解析' : '診断連携';
    ctx.font = '600 20px ' + JP;
    var lw = ctx.measureText(label).width + 26;
    ctx.fillStyle = theme === 'night' ? rgba(typeEl.color, 0.55) : typeEl.color;
    ctx.beginPath(); ctx.moveTo(nx + 8, cy + 32); ctx.lineTo(nx + lw + 8, cy + 32); ctx.lineTo(nx + lw, cy + 62); ctx.lineTo(nx, cy + 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, nx + 13, cy + 54);
    ctx.restore();
  }

  function planText(ctx, state, data, type, typeEl, typeW, tx, tw, badgeW, sc, tier, pal) {
    var ops = [], truncated = [];
    var y = Math.round(118 * sc);
    var S = function (n) { return Math.round(n * sc); };
    var headW = tw - badgeW;
    // 見出し「旅人の記録 ——」
    (function (yy) {
      ops.push(function () {
        ctx.fillStyle = pal.fg; ctx.font = '500 ' + S(46) + 'px ' + JP; ctx.textBaseline = 'alphabetic';
        ctx.fillText('旅人の記録', tx, yy);
        var w = ctx.measureText('旅人の記録').width;
        ctx.fillStyle = pal.rule; ctx.fillRect(tx + w + 22, yy - S(15), Math.max(0, Math.min(200, headW - w - 40)), 2);
      });
    })(y);
    // 名前
    var name = state.name || '旅人';
    var latin = isLatin(name);
    var nf = latin ? { style: 'italic', weight: '500', family: EN, size: S(156) } : { style: 'normal', weight: '700', family: JP, size: S(108) };
    var nfit = fit(ctx, name, nf, headW, S(latin ? 56 : 46), 3);
    if (nfit.truncated) truncated.push('name');
    var nlh = nfit.font.size * 1.05;
    y += S(24) + nfit.font.size * (latin ? 0.92 : 0.95);
    (function (yy, f) { ops.push(function () { drawLines(ctx, f, tx - (latin ? 4 : 0), yy, nlh, pal.fg); }); })(y, nfit);
    y += (nfit.lines.length - 1) * nlh + S(latin ? 44 : 40);
    // 3列の情報
    var colRows = [[], [], []];
    if (state.gender !== 'hidden') colRows[0].push('性別：' + GENDER_LABEL[state.gender]);
    var oshiText = state.oshi.length ? '推し：' + state.oshi.join('・') : '';
    var oshiWide = false;
    if (oshiText) {
      // 列に二行で収まらない長さなら、表の下の全幅の行へ出す
      if (measure(ctx, oshiText, { style: 'normal', weight: '400', family: JP, size: S(30) }) > S(300) * 2) oshiWide = true;
      else colRows[0].push({ text: oshiText, lines: 2 });
    }
    if (state.ar) colRows[1].push('AR ' + state.ar);
    if (state.timeShow) colRows[1].push(formatActiveTime(state.timeStart, state.timeEnd));
    if (state.devices.length) colRows[1].push({ text: state.devices.join(' / '), lines: 2 });
    if (state.vc !== 'hidden') colRows[2].push('VC：' + VC_LABEL[state.vc]);
    if (type) {
      colRows[2].push(typeEl.ja + ' × ' + typeW.ja);
      colRows[2].push(tier >= 3 ? 'ETI ' + (tier >= 6 ? '完全解析' : tier >= 5 ? '解析' : '診断連携') : 'ETI 自己選択');
    }
    var cols = colRows.map(function (r, k) { return { rows: r, k: k }; }).filter(function (c) { return c.rows.length; });
    if (cols.length) {
      var gap = S(24);
      var avail = tw - gap * 2 * (cols.length - 1);
      var fs = S(32), lh;
      var base = { style: 'normal', weight: '400', family: JP, size: fs };
      // 列の幅は中身に合わせる（一行の項目の最大幅。折り返す項目は 300px までを要求）。入らなければ全体の字を縮める
      cols.forEach(function (c) {
        c.need = 110;
        c.rows.forEach(function (row) {
          var w = typeof row === 'string' ? measure(ctx, row, base) : Math.min(measure(ctx, row.text, base), S(300));
          c.need = Math.max(c.need, w);
        });
      });
      var needSum = cols.reduce(function (a2, c) { return a2 + c.need; }, 0);
      if (needSum > avail) fs = Math.max(S(22), Math.floor(fs * avail / needSum));
      var extra = Math.max(0, avail - needSum * fs / S(32));
      cols.forEach(function (c) { c.w = c.need * fs / S(32) + extra * (c.need / needSum); });
      cols.forEach(function (c) {
        c.rows.forEach(function (row) {
          if (typeof row !== 'string') return;
          var f0 = fit(ctx, row, { style: 'normal', weight: '400', family: JP, size: fs }, c.w, S(22), 1);
          fs = Math.min(fs, f0.font.size);
        });
      });
      lh = Math.round(fs * 1.5);
      var top = y;
      var maxBottom = y;
      var cx = tx;
      cols.forEach(function (c, ci) {
        var cw = c.w;
        var cy = top + fs;
        c.rows.forEach(function (row) {
          var text = typeof row === 'string' ? row : row.text;
          var ml = typeof row === 'string' ? 1 : row.lines;
          var f = fit(ctx, text, { style: 'normal', weight: '400', family: JP, size: fs }, cw, ml > 1 ? fs : S(22), ml);
          if (f.truncated) truncated.push('info');
          (function (yy, ff, xx) { ops.push(function () { drawLines(ctx, ff, xx, yy, ff.font.size * 1.3, pal.fg); }); })(cy, f, cx);
          cy += lh + (f.lines.length - 1) * f.font.size * 1.3;
        });
        var colBottom = cy - lh + S(14);
        maxBottom = Math.max(maxBottom, colBottom);
        if (ci < cols.length - 1) {
          (function (xx) { ops.push(function () { ctx.fillStyle = pal.rule; ctx.fillRect(xx, top - S(4), 2, maxBottomRef.v - top + S(4)); }); })(cx + cw + gap);
        }
        cx += cw + gap * 2;
      });
      var maxBottomRef = { v: maxBottom };
      y = maxBottom + S(34);
    }
    if (oshiWide) {
      var of = fit(ctx, oshiText, { style: 'normal', weight: '400', family: JP, size: S(30) }, tw, S(22), 2);
      if (of.truncated) truncated.push('oshi');
      var olh = of.font.size * 1.4;
      (function (yy, f) { ops.push(function () { drawLines(ctx, f, tx, yy, olh, pal.fg); }); })(y + of.font.size - S(6), of);
      y += of.font.size + (of.lines.length - 1) * olh + S(24);
    }
    // ETI の類型（自己選択の時は名前・コードを本文に。段階3以上はバッジに名前があるので短文だけ）
    if (type) {
      var line = tier >= 3 ? '' : type.name + '  ' + type.code;
      var kw = state.eti.keywords ? type.keywords : '';
      if (tier >= 5) kw = '';
      if (line || kw) {
        (function (yy) {
          ops.push(function () {
            var x = tx;
            ctx.textBaseline = 'alphabetic';
            if (line) {
              ctx.fillStyle = pal.accent; ctx.font = '600 ' + S(34) + 'px ' + JP; ctx.fillText(type.name, x, yy);
              x += ctx.measureText(type.name).width + S(14);
              ctx.fillStyle = pal.muted; ctx.font = 'italic 500 ' + S(30) + 'px ' + EN; ctx.fillText(type.code, x, yy);
              x += ctx.measureText(type.code).width + S(22);
            }
            if (kw) {
              var f = fit(ctx, kw, { style: 'normal', weight: '400', family: JP, size: S(26) }, tx + tw - x, S(18), 1);
              if (f.truncated) truncated.push('keywords');
              drawLines(ctx, f, x, yy, S(30), pal.muted);
            }
          });
        })(y + S(30));
        y += S(66);
      }
    }
    // 段階5以上：本人同意の個別紹介（Preview 比較では見本の文）
    if (tier >= 5) {
      (function (yy) {
        ops.push(function () {
          var t = '自由な発想と柔軟な視点';
          ctx.font = '500 ' + S(30) + 'px ' + JP; ctx.fillStyle = pal.accent;
          var w = ctx.measureText(t).width;
          ctx.fillText(t, tx + S(70), yy);
          ctx.fillStyle = pal.accent; ctx.globalAlpha = 0.6;
          ctx.fillRect(tx, yy - S(10), S(54), 2); ctx.fillRect(tx + S(86) + w, yy - S(10), S(54), 2);
          ctx.globalAlpha = 1;
        });
      })(y + S(30));
      y += S(54);
    }
    // 記章の行
    y += S(8);
    var emblemY = y;
    y += S(58) + S(34);
    // タグ
    if (state.tags.length) {
      var tagText = state.tags.map(function (t) { return '#' + t; }).join('   ');
      var tf = fit(ctx, tagText, { style: 'normal', weight: '400', family: JP, size: S(28) }, tw, S(20), 2);
      if (tf.truncated) truncated.push('tags');
      (function (yy, f) { ops.push(function () { drawLines(ctx, f, tx, yy, f.font.size * 1.4, pal.muted); }); })(y + tf.font.size, tf);
      y += tf.font.size + (tf.lines.length - 1) * tf.font.size * 1.4 + S(22);
    }
    var textBottom = y;
    // ひとこと（下端に固定。EDGE は黒帯）
    if (state.bio) {
      var bioLines = state.bio.split('\n').join(' ');
      var bw = state.theme === 'edge' ? 660 : tw - S(40);
      var bf = fit(ctx, bioLines, { style: 'normal', weight: '500', family: JP, size: S(36) }, bw, S(23), 3);
      if (bf.truncated) truncated.push('bio');
      var blh = bf.font.size * 1.35;
      var bh = bf.font.size + (bf.lines.length - 1) * blh;
      if (state.theme === 'edge') {
        var bandTop = Math.min(800, H - bh - 44);
        ops.push(function () {
          ctx.fillStyle = pal.slab;
          ctx.beginPath(); ctx.moveTo(0, bandTop); ctx.lineTo(840, bandTop); ctx.lineTo(840 - (H - bandTop) * 0.33, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pal.accent;
          ctx.beginPath(); ctx.moveTo(tx + 12, bandTop + 22); ctx.lineTo(tx + 22, bandTop + 22); ctx.lineTo(tx + 6, H - 22); ctx.lineTo(tx - 4, H - 22); ctx.closePath(); ctx.fill();
          drawLines(ctx, bf, tx + 40, bandTop + (H - bandTop - bh) / 2 + bf.font.size * 0.85, blh, '#f4f5f5');
        });
        return { ops: ops, truncated: truncated, bottom: textBottom, emblemY: emblemY, scale: sc, bottomLimitOverride: bandTop };
      }
      var by = H - S(56) - (bf.lines.length - 1) * blh;
      ops.push(function () {
        ctx.fillStyle = pal.rule; ctx.fillRect(tx, by - bf.font.size - S(22), tw, 1.5);
        ctx.fillStyle = pal.accent;
        ctx.beginPath(); ctx.moveTo(tx + 14, by - bf.font.size + 2); ctx.lineTo(tx + 20, by - bf.font.size + 2); ctx.lineTo(tx + 6, by + 6); ctx.lineTo(tx, by + 6); ctx.closePath(); ctx.fill();
        drawLines(ctx, bf, tx + 40, by, blh, pal.fg);
      });
      textBottom = Math.max(textBottom, 0);
      return { ops: ops, truncated: truncated, bottom: textBottom + (bh + S(40)), emblemY: emblemY, scale: sc };
    }
    return { ops: ops, truncated: truncated, bottom: textBottom, emblemY: emblemY, scale: sc };
  }

  // 記章の灰色版（Safari の Canvas は filter が使えないため、画素で作る）
  function grayEmblem(img, dark) {
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    try {
      var d = x.getImageData(0, 0, c.width, c.height);
      var p = d.data;
      for (var k = 0; k < p.length; k += 4) {
        var l = 0.3 * p[k] + 0.59 * p[k + 1] + 0.11 * p[k + 2];
        l = dark ? Math.min(255, l * 1.15 + 20) : l * 0.55;
        p[k] = p[k + 1] = p[k + 2] = l;
      }
      x.putImageData(d, 0, 0);
    } catch (e) { return null; }
    return c;
  }

  var API = {
    W: W, H: H, THEMES: THEMES, THEME_LABEL: THEME_LABEL, GENDER_LABEL: GENDER_LABEL, VC_LABEL: VC_LABEL, DEVICES: DEVICES, TIERS: TIERS,
    graphemes: graphemes, cleanText: cleanText, textLength: textLength, formatActiveTime: formatActiveTime, parseTime: parseTime,
    defaultState: defaultState, sampleState: sampleState, normalizeState: normalizeState, shareText: shareText, visibleItems: visibleItems,
    accentElement: accentElement, palette: palette, imageRect: imageRect, layoutFor: layoutFor, mix: mix,
    draw: draw, grayEmblem: grayEmblem,
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.TravelerCard = API;
})(typeof window !== 'undefined' ? window : globalThis);
