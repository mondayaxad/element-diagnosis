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
  // 事実（プレイ情報・タグ）は細いゴシック、名前・見出し・ひとことは明朝（「感情は明朝、事実はゴシック」）
  var SANS = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif, ' + FONT_EMOJI;
  var EN = FONT_EN + ', ' + FONT_EMOJI;

  var THEMES = ['night', 'silver', 'edge'];
  var THEME_LABEL = { night: '夜', silver: '白銀', edge: 'EDGE' };
  var GENDER_LABEL = { hidden: '', female: '女性', male: '男性', other: 'その他' };
  // テスター版：ETI の自己選択は使わない（無料版のカード・確認一覧・投稿文に出さない。段階3以上の比較見本だけ類型を使う）
  var ETI_SELF_SELECT = false;
  // 年齢：表示しない（初期）／年代／年代の前半・後半／年齢の直接入力。本人が掲載を選んだ時だけカードに出す
  var AGE_MODES = ['hidden', 'adult', 'decade', 'half', 'exact'];   // 第35回：adult＝「20歳以上」（自己申告の表記）
  var BATTLE_IDS = ['burst', 'combo', 'reaction', 'balance', 'support', 'oshi', 'skill', 'abyss', 'roman', 'steady'], BATTLE_MAX = 3, BATTLE_KEEP = 4;
  // 第35回：カードの紋章付きチップ（星縁の BATTLE_STYLES と同じ名前・色。dark＝夜、light＝白銀）。前に4つ保存した人は消さず、カードには先頭3つ
  var BATTLE_INFO = { burst: ['一撃必殺', '#D9947C', '#A4543A'], combo: ['連撃・手数', '#8CB9DC', '#3D6F96'], reaction: ['元素反応', '#B29ADD', '#6E55A3'], balance: ['チームバランス', '#8FC5AD', '#3F7C63'], support: ['支援・サポート', '#CDC69A', '#7A7238'],
    oshi: ['推しで戦う', '#D5A0BC', '#A1517B'], skill: ['技術を極めたい', '#8ACAD2', '#307782'], abyss: ['高難度攻略', '#8D9CD6', '#505EAB'], roman: ['ロマン火力', '#E6B36D', '#97601F'], steady: ['安定重視', '#AABBC7', '#526674'] };
  var AGE_DECADES = ['10', '20', '30', '40', '50', '60'];
  var AGE_MIN = 12, AGE_MAX = 99;
  function ageText(s) {
    if (!s || !s.age) return '';
    var a = s.age;
    if (a.mode === 'adult') return '20歳以上';
    if (a.mode === 'decade') return a.decade + '代';
    if (a.mode === 'half') return a.decade + '代' + (a.half === 'late' ? '後半' : '前半');
    if (a.mode === 'exact' && a.value) return a.value + '歳';
    return '';
  }
  // MBTI：16 タイプから本人が選ぶ（任意・初期は表示しない＝''）
  var MBTI_TYPES = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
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
      v: 1, theme: 'night', accent: 'auto', sample: false, cardTheme: '',
      battle: [], name: '', gender: 'hidden', age: { mode: 'hidden', decade: '20', half: 'early', value: '' }, mbti: '', oshi: [], ar: '', timeShow: false, timeStart: '21:00', timeEnd: '00:00',
      devices: [], vc: 'hidden', bio: '',
      eti: { show: false, code: '', keywords: true },
      favorites: [], tags: [], play: [], playDerived: [],
      image: { zoom: 1, cx: 0.5, cy: 0.5, flip: false },
    };
  }
  // 見本（初期表示）。本人の情報と混同しないよう state.sample = true（画面・カードに「見本」と出す）
  function sampleState() {
    var s = defaultState();
    s.sample = true;
    // 第37回：見本でも任意の項目（推しキャラ・タグ・原神で好きなこと・戦闘スタイル）は空。例は入力欄のプレースホルダーで示す
    s.name = 'Aster'; s.gender = 'hidden'; s.oshi = []; s.ar = '60';
    s.timeShow = true; s.timeStart = '21:00'; s.timeEnd = '00:00';
    s.devices = ['PC', 'iOS']; s.vc = 'ok'; s.bio = '気軽に一緒に旅を。';
    s.eti = { show: true, code: 'ANSW', keywords: true };
    s.favorites = ['anemo']; s.tags = []; s.play = []; s.battle = [];
    // 見本の人物画像（仮素材）の焦点：顔と肩を大きく（docs/traveler/ASSETS.md の推奨トリミング）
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
    if (Object.prototype.hasOwnProperty.call(PAID_THEMES, i.cardTheme)) s.cardTheme = i.cardTheme;   // 第45回：有償テーマ（所有の確認は描く側）
    s.name = cleanText(i.name, L.name);
    if (Object.prototype.hasOwnProperty.call(GENDER_LABEL, i.gender)) s.gender = i.gender;
    if (MBTI_TYPES.indexOf(String(i.mbti || '').toUpperCase()) >= 0) s.mbti = String(i.mbti).toUpperCase();
    var ag = i.age && typeof i.age === 'object' ? i.age : {};
    if (AGE_MODES.indexOf(ag.mode) >= 0) s.age.mode = ag.mode;
    if (AGE_DECADES.indexOf(String(ag.decade)) >= 0) s.age.decade = String(ag.decade);
    if (ag.half === 'early' || ag.half === 'late') s.age.half = ag.half;
    var av = String(ag.value == null ? '' : ag.value).replace(/[^\d]/g, '').slice(0, 3);
    if (av) s.age.value = String(Math.min(AGE_MAX, Math.max(AGE_MIN, parseInt(av, 10))));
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
    // 2026-12-11：戦闘スタイル（任意・カードの画像には出さない。星縁の BATTLE_STYLES と同じ id）
    if (Array.isArray(i.battle)) s.battle = i.battle.filter(function (b, n) { return BATTLE_IDS.indexOf(b) >= 0 && i.battle.indexOf(b) === n; }).slice(0, BATTLE_KEEP);
    if (Array.isArray(i.favorites)) s.favorites = elKeys.filter(function (k) { return i.favorites.indexOf(k) >= 0; });
    if (Array.isArray(i.tags) && data) {
      // 第35回：古いタグは同じ意味の新しい名前に（「螺旋挑戦」→「ボス戦・腕試し」など）。一覧から外したものも保存済みなら残す
      var all = (data.TIME_TAGS || []).concat(data.LEGACY_TAGS || []), alias = data.TAG_ALIAS || {};
      data.TAG_GROUPS.forEach(function (g) { g.tags.forEach(function (t) { all.push(t); }); });
      var seen = {};
      s.tags = i.tags.map(function (t) { return alias[t] || t; }).filter(function (t) { if (all.indexOf(t) < 0 || seen[t]) return false; seen[t] = 1; return true; }).slice(0, L.tags);
    }
    // 第35回：原神で好きなこと（推しキャラの下・3つまで）。カードの画像には出さず、タグの候補と星縁のページに使う
    if (Array.isArray(i.play) && data) {
      var game = (data.TAG_GROUPS.filter(function (g) { return g.key === 'game'; })[0] || { tags: [] }).tags, al2 = data.TAG_ALIAS || {};
      s.play = i.play.map(function (t) { return al2[t] || t; }).filter(function (t, n, a) { return game.indexOf(t) >= 0 && a.indexOf(t) === n; }).slice(0, L.play || 3);
    }
    // 第36回：遊び方から自動で加えたタグ（外す時は、自動で加えたものだけ外す。自分で選んだタグは残す）
    s.playDerived = Array.isArray(i.playDerived) ? i.playDerived.filter(function (t, n, a) { return s.tags.indexOf(t) >= 0 && a.indexOf(t) === n; }) : [];
    var im = i.image && typeof i.image === 'object' ? i.image : {};
    var num = function (v, lo, hi, d) { v = +v; return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    s.image = { zoom: num(im.zoom, 1, 4, 1), cx: num(im.cx, 0, 1, 0.5), cy: num(im.cy, 0, 1, 0.5), flip: im.flip === true };
    return s;
  }

  // 投稿文（コピー用）。個人を特定する情報・自由記述は入れない（名前も入れない：本人が投稿時に足す）
  function shareText(state, data, url) {
    var lines = ['旅人の記録をつくりました。'];
    if (ETI_SELF_SELECT && state.eti && state.eti.show && data && data.TYPES[state.eti.code]) {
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
    out.push(['年齢', ageText(state) || '表示しない']);
    out.push(['性別', state.gender === 'hidden' ? '表示しない' : GENDER_LABEL[state.gender]]);
    out.push(['MBTI', state.mbti || '表示しない']);
    if (state.oshi.length) out.push(['推し', state.oshi.join('・')]);
    if (state.ar) out.push(['冒険ランク', 'AR ' + state.ar]);
    if (state.timeShow) out.push(['活動時間', formatActiveTime(state.timeStart, state.timeEnd)]);
    if (state.devices.length) out.push(['ハード', state.devices.join(' / ')]);
    if (state.vc !== 'hidden') out.push(['VC', VC_LABEL[state.vc]]);
    if (ETI_SELF_SELECT && state.eti.show && data && data.TYPES[state.eti.code]) {
      var t = data.TYPES[state.eti.code];
      out.push(['ETI', t.name + ' ' + t.code + '（自己選択）' + (state.eti.keywords ? '・' + t.keywords : '')]);
    }
    if (state.favorites.length && data) {
      out.push(['好きな元素', data.ELEMENTS.filter(function (e) { return state.favorites.indexOf(e.key) >= 0; }).map(function (e) { return e.ja; }).join('・')]);
    }
    if (state.tags.length) out.push(['タグ', state.tags.map(function (t) { return '#' + t; }).join(' ')]);
    if (state.battle && state.battle.length) out.push(['戦闘スタイル', state.battle.slice(0, BATTLE_MAX).map(function (b) { return BATTLE_INFO[b][0]; }).join('・')]);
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
      if (ETI_SELF_SELECT && state.eti.code && data.TYPES[state.eti.code]) key = data.TYPES[state.eti.code].element;
      else if (state.favorites.length) key = state.favorites[0];
      else key = 'anemo';
    }
    for (var k = 0; k < data.ELEMENTS.length; k++) if (data.ELEMENTS[k].key === key) return data.ELEMENTS[k];
    return data.ELEMENTS[4];
  }

  function palette(theme, base) {
    var p = paletteBase(theme, base);
    p.base = base; p.name = p.name || p.fg; p.body = p.body || p.fg; p.line = p.line || p.accent;
    return p;
  }
  function paletteBase(theme, base) {
    if (theme === 'silver') {
      return {
        bg0: '#f4f5f6', bg1: '#e3e7ea', fg: '#1f2a33', muted: '#56626b', faint: '#8b959c',
        rule: 'rgba(31,42,51,.28)', ruleStrong: 'rgba(31,42,51,.34)', accent: mix(base, '#1f2a33', 0.18), accentSoft: rgba(mix(base, '#ffffff', 0.2), 0.55),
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
    // 第35回：タグの並びは、タグの切れ目でだけ折り返す（「#」だけが行末に残らないように）
    if (f.sep && text.indexOf(f.sep) > 0) {
      var parts = text.split(f.sep), tl = [], tc = '', fits = true;
      parts.forEach(function (pt) { var nx3 = tc ? tc + f.sep + pt : pt; if (measure(ctx, nx3, ff) > maxW && tc) { tl.push(tc); tc = pt; } else tc = nx3; if (measure(ctx, tc, ff) > maxW) fits = false; });
      if (tc) tl.push(tc);
      if (fits && tl.length <= (maxLines || 1)) return { lines: tl, font: ff, truncated: false };
    }
    // 欧文（空白を含む）は単語の切れ目で折り返す。一語が一行に入らない時だけ文字で切る
    if (/^[\x20-\x7e]+$/.test(text) && /\s/.test(text.trim())) {
      var words = text.trim().split(/\s+/), wl = [], wc = '', ok = true;
      words.forEach(function (wd) {
        var nx2 = wc ? wc + ' ' + wd : wd;
        if (measure(ctx, nx2, ff) > maxW && wc) { wl.push(wc); wc = wd; } else wc = nx2;
        if (measure(ctx, wc, ff) > maxW) ok = false;
      });
      if (wc) wl.push(wc);
      if (ok) g = null;
      if (ok && wl.length <= (maxLines || 1)) return { lines: wl, font: ff, truncated: false };
      if (ok) g = graphemes(text);
    }
    var lines = [];
    var cur = '';
    for (var k = 0; k < g.length; k++) {
      var nxt = cur + g[k];
      // 行頭禁則：句読点・閉じ括弧などは前の行の末尾にぶら下げる
      if (measure(ctx, nxt, ff) > maxW && cur && !/^[、。，．・：；？！ー）」』】〉》〕｝\]\)!?,.:;ぁぃぅぇぉっゃゅょァィゥェォッャュョ…]$/.test(g[k])) {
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
      else {
        ctx.fillText(fitted.lines[k], x, y + k * lh);
        if (REC) { var lw = ctx.measureText(fitted.lines[k]).width, lx = align === 'center' ? x - lw / 2 : align === 'right' ? x - lw : x; recBox(ctx, lx, lx + lw, y + k * lh, fitted.lines[k]); }
      }
    }
    ctx.textAlign = 'left';
  }
  // 字間をあけて一文字ずつ描く（ctx.letterSpacing は Safari の旧版で使えないため）
  // 情報の行：「推し：」「性別：」「VC：」などの見出し部分だけを控えめな色で描く（幅は同じ全角の空白に置き換えて保つ）
  function drawInfoLines(ctx, fitted, x, y, lh, color, labelColor) {
    var first = fitted.lines[0] || '';
    var k = first.indexOf('：');
    if (k < 1 || k > 3) { drawLines(ctx, fitted, x, y, lh, color); return; }
    var label = first.slice(0, k), rest = first.slice(k + 1);
    var f = fitted.font;
    // 見出しは値より一回り小さく淡く（メリハリ）
    var lf = { style: f.style, weight: f.weight, family: f.family, size: Math.round(f.size * 0.8), track: f.track };
    drawLines(ctx, { lines: [label], font: lf }, x, y, 0, labelColor);
    var dx = measure(ctx, label + '\u3000', f);
    drawLines(ctx, { lines: [rest], font: f }, x + dx, y, 0, color);
    if (fitted.lines.length > 1) drawLines(ctx, { lines: fitted.lines.slice(1), font: f }, x, y + lh, lh, color);
  }
  function fillTracked(ctx, text, x, y, sp) {
    var g = graphemes(text), x0 = x;
    for (var k = 0; k < g.length; k++) { ctx.fillText(g[k], x, y); x += ctx.measureText(g[k]).width + sp; }
    if (REC) recBox(ctx, x0, x - sp, y, text);
  }
  // 第53回：有償テーマの局所補正のため、描いた文字の外接矩形を記録する（REC が配列の時だけ。通常は何もしない）
  var REC = null, REC_ROLE = '';
  function recBox(ctx, x0, x1, y, text) {
    var m = ctx.measureText(text), fs = parseFloat((/(\d+(?:\.\d+)?)px/.exec(ctx.font) || [])[1]) || 20;
    var a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent;
    if (!(a > 0)) a = fs * 0.8;
    if (!(d >= 0)) d = fs * 0.15;
    REC.push({ x0: x0, x1: x1, y0: y - a, y1: y + d, role: REC_ROLE, color: typeof ctx.fillStyle === 'string' ? ctx.fillStyle : '' });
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
  // 夜の斜線：背景画像 assets/traveler/night/bg-free.jpg に描かれた線の位置（1600×900 に縮めた時）
  var NIGHT_TOP = 741, NIGHT_BOTTOM = 441;
  function nightSplit(y) { return NIGHT_TOP + (NIGHT_BOTTOM - NIGHT_TOP) * y / H; }
  // 夜の記章の並び（承認モックの順：炎・水・風・雷・草・氷・岩）
  var NIGHT_EMBLEM_ORDER = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];

  // 面の質感は光と陰の階調だけで出す（画素ごとの粒子は保存 PNG を 1MB 以上重くし、X の再圧縮で消えるため使わない）
  // photo：画像の矩形（覆う基準）、clip：画像の切り抜き、text：文字の領域
  // ---- フリー版 v2（星縁・2026-12-07 の改修指示書とモックアップ。docs/traveler/reference/free-v2-20261207/）----
  // 共通テンプレート（外周フレーム・斜線・大型紋章・区切り線・MONDAY）は全元素で同じ。元素ごとの違いはこの設定だけで持つ。
  // 承認前は風だけ（指示書 Phase 2）。Phase 4 で他の元素の設定（専用背景など）を足すと、その元素も v2 になる。
  //   tone：カードの元素色（名前・線・紋章の銀に混ぜる色。元素アイコンの色に合わせる）
  //   dir：素材のフォルダ（assets/traveler/night/<dir>/。bg.webp＝段階0の背景、layers の src＝重ねる透過素材）
  //   layers：段階ごとに重ねる素材。from＝その段階から、alpha＝段階ごとの不透明度、front＝人物の手前（文字の下）
  //   sparkles：段階6で足す微細な星の位置
  // 最終改修指示書（2026-12-07・wind_card_final。docs/traveler/reference/wind-final-20261207/）：
  //   主役は本人の肖像と名前。診断称号と元素紋章は個性を引き立てる装飾。解放は 4 段階（既存の 0/3/5/6 → 1/4〜4/4）で、
  //   右上の紋章の四方の菱形（上 → 右 → 下 → 左）と銀細工の進化で表す。
  //   tone：元素色（名前の淡い色・菱形の宝石面・好きな元素の光）
  //   dir：素材のフォルダ（assets/traveler/night/<dir>/）。bg.webp＝4/4 専用の遠景（1〜3/4 は従来の夜紺の紙の質感）
  //   backdrop：4/4 の遠景の暗幕（dim＝全体を沈める強さ、text＝文字の背後をさらに沈める強さ）
  //   layers：段階ごとの気流（同時に重ねず切り替える）。from＝その段階から、alpha＝段階ごとの不透明度、mask＝見せる範囲
  var NIGHT_FREE_V2 = {
    anemo: {
      tone: '#5fcdb4', dir: 'anemo',
      backdrop: { dim: 0.3, text: 0.42, flow: 0.42 },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.24, 5: 0 }, mask: 'corner' }, // 2/4 微かな右下の気流（wind_linked_overlay）
        { src: 't5', from: 5, alpha: { 5: 0.26, 6: 0 }, mask: 'edge' },   // 3/4 外縁の繊細な気流（wind_analysis_overlay。右端と下辺だけ）
      ],
    },
    // 氷（2026-12-07 氷元素展開指示 v2）：2/4 右下の淡い霜、3/4 右端と下辺の氷晶＋ごく薄い寒色の色調、4/4 専用の遠景（雪山・天文宮・透明な氷膜）
    cryo: {
      tone: '#a8d6e8', dir: 'cryo',
      backdrop: { dim: 0.12, text: 0.25, flow: 0.28 },
      tint: { color: '#43677f', alpha: { 5: 0.08, 6: 0 } },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.34, 5: 0 }, mask: 'corner' },
        { src: 't5', from: 5, alpha: { 5: 0.2, 6: 0 }, mask: 'edge' },
      ],
    },
    // 雷（2026-12-10 依頼者提供の素材）：2/4 右下の細い稲妻、3/4 右端と下辺の紫の結晶と稲妻＋ごく薄い紫の色調、4/4 専用の遠景（紫の雷雲・尖塔・透明な紫の膜）
    electro: {
      tone: '#c3a6ee', dir: 'electro',
      backdrop: { dim: 0.12, text: 0.25, flow: 0.28 },
      tint: { color: '#4b3a70', alpha: { 5: 0.08, 6: 0 } },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.75, 5: 0 }, mask: 'corner' },
        { src: 't5', from: 5, alpha: { 5: 0.45, 6: 0 }, mask: 'edge' },
      ],
    },
    // 炎（2026-12-10 依頼者提供の素材）：2/4 右下の燃える葉脈、3/4 右端と下辺の深紅の炎の帯＋ごく薄い赤の色調、4/4 専用の遠景（深紅の峡谷と門・透明な炎の膜。同日差し替え）
    pyro: {
      tone: '#f0a58c', dir: 'pyro',
      backdrop: { dim: 0.12, text: 0.25, flow: 0.28 },
      tint: { color: '#6e2f2a', alpha: { 5: 0.08, 6: 0 } },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.6, 5: 0 }, mask: 'corner' },
        { src: 't5', from: 5, alpha: { 5: 0.3, 6: 0 }, mask: 'edge' },
      ],
    },
    // 草（2026-12-10 依頼者提供の素材）：2/4 右下の淡い葉、3/4 右端と下辺の葉の蔓＋ごく薄い緑の色調、4/4 専用の遠景（大樹と遺跡・金の葉脈）
    dendro: {
      tone: '#b4d68c', dir: 'dendro',
      backdrop: { dim: 0.12, text: 0.25, flow: 0.28 },
      tint: { color: '#2f5a2c', alpha: { 5: 0.08, 6: 0 } },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.5, 5: 0 }, mask: 'corner' },
        { src: 't5', from: 5, alpha: { 5: 0.25, 6: 0 }, mask: 'edge' },
      ],
    },
    // 岩（2026-12-10 依頼者提供の素材）：2/4 右下の岩肌と金の筋、3/4 右端と下辺の琥珀の結晶の帯＋ごく薄い琥珀の色調、4/4 専用の遠景（柱状の岩の峡谷と門・透明な結晶の膜）
    geo: {
      tone: '#e2c48a', dir: 'geo',
      backdrop: { dim: 0.12, text: 0.25, flow: 0.28 },
      tint: { color: '#5e4a26', alpha: { 5: 0.08, 6: 0 } },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.5, 5: 0 }, mask: 'corner' },
        { src: 't5', from: 5, alpha: { 5: 0.25, 6: 0 }, mask: 'edge' },
      ],
    },
    // 水（2026-12-10 依頼者提供の素材）：2/4 右下の水面と水滴、3/4 右端と下辺の水の帯＋ごく薄い青の色調、4/4 専用の遠景（月夜の水上の回廊・水の帯）
    hydro: {
      tone: '#9cc4ec', dir: 'hydro',
      backdrop: { dim: 0.12, text: 0.25, flow: 0.28 },
      tint: { color: '#22436e', alpha: { 5: 0.08, 6: 0 } },
      layers: [
        { src: 't3', from: 3, alpha: { 3: 0.5, 5: 0 }, mask: 'corner' },
        { src: 't5', from: 5, alpha: { 5: 0.3, 6: 0 }, mask: 'edge' },
      ],
    },
  };
  // 白銀 v2（2026-12-11 依頼者提供の背景）：段階ごとに独立した背景（1/4 マット・2/4 サテン・3/4 真珠光沢・4/4 鏡面）。炎などの元素エフェクトは使わない
  //   曲線・楕円・銀の縁は背景の画像に含まれる（コードでは描かない）。楕円の内側（人物の窓）は SILVER_WINDOW
  var SILVER_FREE_V2 = {
    pyro: { tone: '#c8634e', dir: 'pyro', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } },
    hydro: { tone: '#3f6fc8', dir: 'hydro', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } },   // 2026-12-11：蒼銀〜サファイア
    electro: { tone: '#7a5cb8', dir: 'electro', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } }, // 2026-12-11：紫銀〜アメジスト
    anemo: { tone: '#3f9e8c', dir: 'anemo', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } },     // 2026-12-11：翡翠色（草と分けて青緑寄り）
    cryo: { tone: '#5aa9c4', dir: 'cryo', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } },       // 2026-12-11：アイスブルー（水より淡く冷たい）
    geo: { tone: '#b8893e', dir: 'geo', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } },         // 2026-12-11：シャンパンベージュ → 琥珀色
    dendro: { tone: '#7fa63a', dir: 'dendro', stages: { 0: 's1', 3: 's2', 5: 's3', 6: 's4' } },   // 2026-12-11：セージグリーン → 若葉色
  };
  var SILVER_WINDOW = { cx: 1540, cy: 426, rx: 758, ry: 778 }; // 背景の色の楕円の内側（7 元素の各 4 枚で同じ位置。実測）
  function silverV2(theme, key) { return theme === 'silver' && !!SILVER_FREE_V2[key]; }
  function silverStageKey(cfg, tier) { return tierValue(cfg.stages, tier, 's1'); }
  // 第45回：有償カードテーマ（7元素に1種ずつ・税込500円の買い切り）。背景と枠が一体の完成画像1枚を全段階で使う。
  //   紋章：形と名前は本人の ETI、色はテーマの元素。菱形の点灯数は本人の段階。配置は夜（紋章が右上）と白銀（左上）の二つ
  var PAID_THEMES = {
    pyro: { id: 'card_theme_pyro', ja: '残火', src: 'pyro' }, hydro: { id: 'card_theme_hydro', ja: '深潮', src: 'hydro' },
    anemo: { id: 'card_theme_anemo', ja: '蒼天', src: 'anemo' }, electro: { id: 'card_theme_electro', ja: '宵灯', src: 'electro' },
    dendro: { id: 'card_theme_dendro', ja: '翠晶', src: 'dendro' }, cryo: { id: 'card_theme_cryo', ja: '霜光', src: 'cryo' },
    geo: { id: 'card_theme_geo', ja: '琥珀', src: 'geo' },
  };
  var PAID_ORDER = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];
  // 第53回：有償テーマの文字の役割別の色（name 最も明るい・body 元素の淡色・title/tag 有彩色・label/signature 一段落とす・gem 紋章・shadow 局所補正）。文字は指定色 100％
  var PAID_TEXT = {
    pyro: { name: '#FFF3EF', body: '#FFDFD8', title: '#FFABA5', label: '#EBC4C1', tag: '#FFB7AF', gem: '#FF817C', signature: '#D9ADAB', shadow: '#26060F' },
    hydro: { name: '#F1F8FF', body: '#D9EDFF', title: '#9EDBFF', label: '#C3DAF5', tag: '#ADE2FF', gem: '#6FC5FF', signature: '#B9D1ED', shadow: '#061634' },
    anemo: { name: '#F0FFFA', body: '#D3F8ED', title: '#93EFDB', label: '#BDE4DC', tag: '#A2F4E0', gem: '#69DFC9', signature: '#ACD7CF', shadow: '#042529' },
    electro: { name: '#F4F3FF', body: '#E0E3FF', title: '#BDC4FF', label: '#CACDF1', tag: '#C5C9FF', gem: '#9BA9FF', signature: '#BCBFE4', shadow: '#10122F' },
    dendro: { name: '#F5FAEB', body: '#E1F4D7', title: '#C0EA90', label: '#C6DEC1', tag: '#D0F1AC', gem: '#ACDB79', signature: '#B9D2B1', shadow: '#061E15' },
    cryo: { name: '#F5FCFF', body: '#E5F7FF', title: '#B9EDFF', label: '#D1E8FA', tag: '#C7F2FF', gem: '#A4E5FF', signature: '#DAEEFF', shadow: '#0B213D' },
    geo: { name: '#FFF4DB', body: '#FFE7C5', title: '#FFD48A', label: '#EACFAC', tag: '#FFE0A6', gem: '#F2BE67', signature: '#DEC196', shadow: '#291609' },
  };
  // 第53回：局所補正の濃さ（0〜1）。文字の役割と位置（1600×900 の座標）で、背景の明るい所に重なる時だけ。通常の暗い範囲は 0
  //   役割：head 見出し／name 名前／title 正式タイプ名／code コード／body 性格紹介／label 項目名／value 値／tag タグ／battle 戦闘スタイル／bio ひとこと／sig MONDAY／icon 7元素
  var LOW = { tag: 1, battle: 1, bio: 1 };
  var PAID_SHADE = {
    pyro: function (b) { return LOW[b.role] && b.x1 > 1000 && b.y1 > 560 ? 0.2 : 0; },   // 右下の赤い線を横切る追加の文字だけ
    hydro: function (b) { if (b.role === 'icon') return b.x0 > 1240 ? 0.25 : 0; if (LOW[b.role]) return 0.25; return (b.role === 'body' || b.role === 'value') && b.x1 > 1220 ? 0.25 : 0; },
    anemo: function (b) { if (b.role === 'head') return 0.35; if (b.role === 'title' || b.role === 'code') return 0.4; if (b.role !== 'icon' && b.y0 < 360 && b.x1 > 1000) return 0.4; return LOW[b.role] && b.x1 > 1240 ? 0.2 : 0; },   // 上部の風の光（長い名前・情報の右側も）
    electro: function (b) { return LOW[b.role] && b.x1 > 1250 ? 0.2 : 0; },   // 右端の稲妻に重なるタグだけ
    dendro: function (b) { return (LOW[b.role] || b.role === 'body') && b.x1 > 1150 && b.y1 > 480 ? 0.2 : 0; },   // 葉の先端
    cryo: function (b) { if (b.role === 'sig') return 0.5; if (b.role === 'icon') return b.x0 > 1240 ? 0.35 : 0; if (b.role === 'body' || b.role === 'value' || b.role === 'label' || LOW[b.role]) return b.x1 > 1220 ? 0.35 : 0.15; return 0; },
    geo: function (b) { return b.y1 > 520 ? 0.3 : 0; },   // Y260（設計値）以降の金の段差
  };
  // 計測（scripts/paid-card-contrast.mjs）で目標に届かなかった所だけ 5 ポイントずつ足した値
  var PAID_SHADE_BOOST = { anemo: { head: 0.1, label: 0.2 }, cryo: { tag: 0.1, battle: 0.05, bio: 0.3 }, hydro: { tag: 0.1, bio: 0.2 }, geo: { battle: 0.15, bio: 0.15 } };
  // 署名（MONDAY）の右端。氷は右下の氷晶の上で消えるため、局所補正で足りない時は左へ寄せる（指示書の例外）
  var PAID_SIG_RIGHT = { cryo: 1200 };
  function paidSrc(key) { return PAID_THEMES[key] ? '/assets/traveler/paid/' + PAID_THEMES[key].src + '.webp' : ''; }
  var FRAME = 46; // 外周フレームの内側の余白（px）
  var NAME_RIGHT = 1270; // v2：名前の右端（右上の紋章と称号を避ける）
  function freeV2(theme, key) { return theme === 'night' && !!NIGHT_FREE_V2[key]; }

  function layoutFor(theme, v2) {
    if (theme === 'silver' && v2) {
      // 白銀 v2：左に文字、右の楕円の窓に人物（画像の矩形は従来と同じ＝利用者が合わせた位置は変わらない）。文字は縦に揃える
      var SW = SILVER_WINDOW;
      return {
        v2: true, light: true,
        photo: { x: 780, y: 0, w: 820, h: H },
        clip: function (ctx) { ctx.beginPath(); ctx.ellipse(SW.cx, SW.cy, SW.rx, SW.ry, 0, 0, Math.PI * 2); },
        slant: function () { return 96; }, right: 724, bioRight: 724, nameRight: 724, clampY: 0,
        text: { x: 96, w: 628 }, badgeX: 790, bottomBand: false,
      };
    }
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
    var night = {
      photo: { x: 0, y: 0, w: NIGHT_TOP, h: H },
      clip: function (ctx) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(NIGHT_TOP, 0); ctx.lineTo(NIGHT_BOTTOM, H); ctx.lineTo(0, H); ctx.closePath(); },
      split: nightSplit,
      // 文字の左端：分割線から一定の距離（モックでは見出し・名前・情報・タグ・ひとことが斜めに揃う）
      slant: function (y) { return Math.round(nightSplit(y) + 108); },
      right: 1522,
      text: { x: 820, w: 702 }, badgeX: 1540, bottomBand: false,
    };
    if (!v2) return night;
    // v2：人物はフレームの内側で切る（画像の矩形は同じ＝利用者が合わせた位置は変わらない）。文字は斜線に近づけ、右上は大型紋章に空ける
    var f = FRAME;
    night.v2 = true;
    night.clip = function (ctx) { ctx.beginPath(); ctx.moveTo(f, f); ctx.lineTo(nightSplit(f), f); ctx.lineTo(nightSplit(H - f), H - f); ctx.lineTo(f, H - f); ctx.closePath(); };
    night.slant = function (y) { return Math.round(nightSplit(y) + 60); };
    night.right = 1515;   // 右上は小さな紋章と称号だけ（名前は NAME_RIGHT まで）
    night.bioRight = 1490;
    return night;
  }

  // 夜の背景の色：元の青緑（風）を土台に、元素ごとの色へ少しだけ寄せる（明暗は残し、色相と彩度だけを NIGHT_BG_TINT_MIX の割合で混ぜる）
  var NIGHT_BG_TINT = {
    // 'color' 合成は色相と彩度だけを使う（明るさは元の画像のまま）。元の青緑と同じくらいの淡い彩度にそろえる
    // 元の画像の平均（明度約11%・彩度約37%）と同じ色の濃さ。合成では絶対的な彩度が乗るため、暗い色で指定する
    pyro: 'hsl(4, 42%, 11%)', hydro: 'hsl(216, 46%, 12%)', electro: 'hsl(266, 34%, 12%)', dendro: 'hsl(92, 30%, 10%)',
    cryo: 'hsl(198, 32%, 13%)', geo: 'hsl(36, 40%, 11%)',
  };
  var NIGHT_BG_TINT_MIX = 0.55;
  function drawBackground(ctx, theme, pal, accent, bg, elKey) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, pal.bg0); g.addColorStop(1, pal.bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (theme === 'night' && bg && (bg.naturalWidth || bg.width)) {
      // 夜：斜線入りの紙の質感（依頼者の生成画像）。斜線の位置は NIGHT_TOP / NIGHT_BOTTOM と同じ
      ctx.drawImage(bg, 0, 0, W, H);
      var tint = NIGHT_BG_TINT[elKey];
      if (tint) {
        ctx.save();
        ctx.globalCompositeOperation = 'color';
        // 元の青緑を土台に、元素の色へ少しだけ寄せる（置き換えない）
        ctx.globalAlpha = NIGHT_BG_TINT_MIX;
        ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    } else if (theme === 'night') {
      ctx.fillStyle = pal.bg0; ctx.fillRect(0, 0, W, H);
      // 文字の面の中央をわずかに明るく、右端と下端を沈める（面に奥行き。色は付けない）
      var lift = ctx.createRadialGradient(1080, 330, 40, 1080, 330, 760);
      lift.addColorStop(0, 'rgba(255,255,255,.035)'); lift.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lift; ctx.fillRect(0, 0, W, H);
      var edge = ctx.createLinearGradient(1180, 0, W, 0);
      edge.addColorStop(0, 'rgba(6,9,14,0)'); edge.addColorStop(1, 'rgba(6,9,14,.22)');
      ctx.fillStyle = edge; ctx.fillRect(0, 0, W, H);
      var foot = ctx.createLinearGradient(0, 640, 0, H);
      foot.addColorStop(0, 'rgba(6,9,14,0)'); foot.addColorStop(1, 'rgba(6,9,14,.18)');
      ctx.fillStyle = foot; ctx.fillRect(0, 0, W, H);
    } else if (theme === 'silver') {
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

  function nightConstellation(ctx) {
    var pts = [[150, 610], [250, 470], [205, 330], [330, 238], [470, 300], [520, 165]];
    var glow = ctx.createRadialGradient(330, 360, 20, 330, 360, 480);
    glow.addColorStop(0, 'rgba(170,205,214,.13)'); glow.addColorStop(1, 'rgba(170,205,214,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, NIGHT_TOP, H);
    ctx.strokeStyle = 'rgba(200,220,226,.34)'; ctx.lineWidth = 1.3; ctx.setLineDash([3, 7]);
    ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
    ctx.setLineDash([]);
    pts.forEach(function (p) {
      ctx.strokeStyle = 'rgba(222,234,238,.7)'; ctx.lineWidth = 1.4;
      sparkle(ctx, p[0], p[1], 15, false);
      ctx.fillStyle = 'rgba(236,242,244,.8)'; ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, Math.PI * 2); ctx.fill();
    });
    var r = rng(17);
    ctx.fillStyle = 'rgba(230,238,240,.42)';
    for (var k = 0; k < 60; k++) { var sx = 20 + 700 * r(), sy = 20 + 860 * r(); if (sx < nightSplit(sy) - 12) { ctx.beginPath(); ctx.arc(sx, sy, 0.6 + 1.1 * r(), 0, Math.PI * 2); ctx.fill(); } }
  }

  // 段階3以上（Preview の比較見本）：元素の帯 assets/traveler/night/edge-*.webp（依頼者の生成画像・透過）
  //   3/6 下辺の右に細く一筋／5/6 縦に伸ばして幅を出す／6/6 さらに、同じ帯を反転・傾けて人物の肩の手前を横切らせる
  //   岩の層・氷の霧は面が大きいので伸ばさず、手前の帯も淡く
  var NIGHT_EDGE_TUNE = { geo: { stretch: false, front: 0.35 }, cryo: { stretch: false, front: 0.4 }, dendro: { stretch: true, front: 0.6 } };
  function edgeTune(key) { return NIGHT_EDGE_TUNE[key] || { stretch: true, front: 1 }; }
  function imgReady(img) { return !!(img && (img.naturalWidth || img.width)); }
  function nightEdge(ctx, edge, tier, key) {
    if (!imgReady(edge) || tier < 3) return;
    ctx.save();
    if (tier >= 5 && edgeTune(key).stretch) {
      var k = tier >= 6 ? 1.35 : 1.25;
      ctx.globalAlpha = tier >= 6 ? 0.95 : 0.85;
      ctx.translate(0, H); ctx.scale(1, k); ctx.translate(0, -H);
    } else ctx.globalAlpha = tier >= 5 ? 0.85 : 0.7;
    ctx.drawImage(edge, 0, 0, W, H);
    ctx.restore();
  }
  function nightFrontBand(ctx, lay, edge, key) {
    if (!imgReady(edge)) return;
    var fa = edgeTune(key).front;
    ctx.save();
    lay.clip(ctx); ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(0, -70);
    ctx.translate(0, 820); ctx.rotate(-0.22); ctx.translate(0, -820);
    ctx.translate(W, 0); ctx.scale(-1, 1);
    ctx.globalAlpha = fa;
    ctx.drawImage(edge, 0, 0, W, H);
    if (fa >= 1) { ctx.globalAlpha = 0.55; ctx.drawImage(edge, 0, 0, W, H); }
    ctx.restore();
  }

  // 四方に伸びる星（rx：横の半径、ry：縦の半径）
  function star4(ctx, x, y, rx, ry) {
    var k = 0.16;
    ctx.beginPath();
    ctx.moveTo(x, y - ry);
    ctx.quadraticCurveTo(x + rx * k, y - ry * k, x + rx, y);
    ctx.quadraticCurveTo(x + rx * k, y + ry * k, x, y + ry);
    ctx.quadraticCurveTo(x - rx * k, y + ry * k, x - rx, y);
    ctx.quadraticCurveTo(x - rx * k, y - ry * k, x, y - ry);
    ctx.closePath(); ctx.fill();
  }
  // v2 の銀色（淡い銀に元素色を少し）
  function silverOf(base, a) { return rgba(mix(base, '#d6dee6', 0.92), a); } // 中性〜青みの白銀（元素色は 8% だけ）

  // 既存の段階（0/3/5/6）→ カードの 4 段階（1〜4）。購入権限の判定は従来のまま（ここは表示だけ）
  function cardStage(tier) { return tier >= 6 ? 4 : tier >= 5 ? 3 : tier >= 3 ? 2 : 1; }
  // 第33回：紋章は「形＝診断の元素」「色＝カードの元素」「四方の菱形と背景＝解放段階」を別々に決める。
  //   diag：{ code（ETI の正式コード）, tier（持っている段階 3/5/6） } または null（未診断）。
  //   未診断：未明の星（plain）・タイプ名なし・1/4。診断済みでカードの元素が診断の元素と違う時は、
  //   形とタイプ名は診断のまま、色はカードの元素、背景と点灯は 1/4（持っている段階は owned に残す）
  var MARK_ELEMENTS = ['pyro', 'geo', 'hydro', 'dendro', 'cryo', 'anemo', 'electro'];
  function crestState(cardKey, diag, data) {
    var type = diag && data && data.TYPES && Object.prototype.hasOwnProperty.call(data.TYPES, diag.code) ? data.TYPES[diag.code] : null;
    if (!type && diag && diag.bg && typeof diag.bg === 'object') {
      // 未診断でも購入特典の背景は使える（紋章はプレーン・点灯1）
      var bt = TIERS.indexOf(diag.bg[cardKey]) >= 0 ? diag.bg[cardKey] : 0;
      if (TIERS.indexOf(diag.want) >= 0 && diag.want <= bt) bt = diag.want;
      return { type: null, shape: 'plain', color: cardKey, markKey: 'plain', tier: bt, owned: 0, lit: 0, matched: false };
    }
    var owned = type ? (diag.tier === 5 || diag.tier === 6 ? diag.tier : 3) : 0;   // 診断済みは最低 2/4（tier 3）
    var matched = !!type && type.element === cardKey;
    // 第36回：点灯数（lit）は常に本人の段階。背景の段階（tier）は元素ごとの上限（diag.bg＝{元素:段階tier}）から。
    //   上限が渡されない時は従来どおり「同じ元素なら本人の段階・違えば1/4」。未診断は本人段階 1/4（点灯1）
    var bgMap = diag && diag.bg && typeof diag.bg === 'object' ? diag.bg : null;
    var bgTier = bgMap ? (TIERS.indexOf(bgMap[cardKey]) >= 0 ? bgMap[cardKey] : 0) : matched ? owned : 0;
    if (bgMap && diag && TIERS.indexOf(diag.want) >= 0 && diag.want <= bgTier) bgTier = diag.want;
    return { type: type, shape: type ? type.element : 'plain', color: cardKey, markKey: type && MARK_ELEMENTS.indexOf(cardKey) >= 0 ? type.element + '-' + cardKey : 'plain', tier: bgTier, owned: owned, lit: bgMap ? owned : (matched ? owned : 0), matched: matched };
  }
  function markSrc(key) { return '/assets/traveler/marks/' + key + '.webp'; }
  function tierValue(map, tier, dflt) {
    if (!map) return dflt;
    for (var t = tier; t >= 0; t--) if (map[t] != null) return map[t];
    return dflt;
  }
  function makeCanvas(w, h) {
    if (typeof document !== 'undefined' && document.createElement) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    return null;
  }
  // 気流の素材を見せる範囲だけ残した写し（corner＝右下、edge＝右端と下辺。文字の範囲へは入れない）。一度作って使い回す
  function maskedLayer(img, mask) {
    var key = '_mask_' + mask;
    if (img[key]) return img[key];
    var c = makeCanvas(W, H), m = makeCanvas(W, H);
    if (!c || !m) return img;
    var mx = m.getContext('2d');
    var gx = mx.createLinearGradient(mask === 'corner' ? 1180 : 1290, 0, mask === 'corner' ? 1420 : 1450, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
    mx.fillStyle = gx; mx.fillRect(0, 0, W, H);
    var gy = mx.createLinearGradient(0, mask === 'corner' ? 700 : 735, 0, mask === 'corner' ? 860 : 845);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(0,0,0,1)');
    mx.globalCompositeOperation = mask === 'corner' ? 'destination-in' : 'lighter';
    mx.fillStyle = gy; mx.fillRect(0, 0, W, H);
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0, W, H);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(m, 0, 0);
    img[key] = c;
    return c;
  }
  // v2：段階ごとの気流（人物より奥。同時に重ねない）
  function freeLayers(ctx, key, set, tier) {
    var cfg = NIGHT_FREE_V2[key];
    if (!cfg || !set || !set.layers) return;
    // 段階ごとのごく薄い色調（人物より奥。氷の 3/4 など）
    var ta = cfg.tint ? tierValue(cfg.tint.alpha, tier, 0) : 0;
    if (ta > 0) { ctx.save(); ctx.globalAlpha = ta; ctx.fillStyle = cfg.tint.color; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    cfg.layers.forEach(function (ly) {
      if (tier < ly.from) return;
      var img = set.layers[ly.src];
      if (!imgReady(img)) return;
      var a = tierValue(ly.alpha, tier, 0);
      if (a <= 0) return;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.drawImage(ly.mask ? maskedLayer(img, ly.mask) : img, 0, 0, W, H);
      ctx.restore();
    });
  }
  // v2：4/4 専用の遠景（遺跡・雲・気流）。全体を少し沈め、文字の背後はさらに暗くして右端の風景と気流を控えめにする
  function freeBackdrop(ctx, cfg, img) {
    ctx.drawImage(img, 0, 0, W, H);
    var bd = cfg.backdrop || {};
    ctx.save();
    ctx.fillStyle = 'rgba(5,9,13,' + (bd.dim || 0) + ')'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(1000, 420, 120, 1000, 420, 720);
    g.addColorStop(0, 'rgba(5,9,13,' + (bd.text || 0) + ')'); g.addColorStop(0.7, 'rgba(5,9,13,' + ((bd.text || 0) * 0.5) + ')'); g.addColorStop(1, 'rgba(5,9,13,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 気流を控えめに：下辺と右上の気流の帯を沈める（右の遠景都市は残す）
    if (bd.flow) {
      var gb = ctx.createLinearGradient(0, 560, 0, H);
      gb.addColorStop(0, 'rgba(5,9,13,0)'); gb.addColorStop(1, 'rgba(5,9,13,' + bd.flow + ')');
      ctx.fillStyle = gb; ctx.fillRect(0, 560, W, H - 560);
      var gt = ctx.createLinearGradient(0, 0, 0, 330);
      gt.addColorStop(0, 'rgba(5,9,13,' + bd.flow * 0.8 + ')'); gt.addColorStop(1, 'rgba(5,9,13,0)');
      ctx.fillStyle = gt; ctx.fillRect(0, 0, W, 330);
    }
    ctx.restore();
  }

  // 第45回：有償テーマの完成画像（画像の色・装飾は加工しない）。第53回：一律の遮光をやめ、文字の背後だけの局所補正（paidShade）に置き換え
  function paidBackdrop(ctx, img, left, tone) {
    if (imgReady(img)) ctx.drawImage(img, 0, 0, W, H);
    else { var g0 = ctx.createLinearGradient(0, 0, W, H); g0.addColorStop(0, mix(tone, '#0b1118', 0.8)); g0.addColorStop(1, '#0b1118'); ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H); }
  }
  // 第53回：有償テーマの文字影（本文：下1・ぼかし2・65％、名前：下2・ぼかし4・45％。設計値 800 幅の 2 倍）
  function paidShadow(ctx, P, kind) {
    if (!P) return;
    if (kind === 'name') { ctx.shadowColor = rgba(P.shadow, 0.45); ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; }
    else { ctx.shadowColor = rgba(P.shadow, 0.65); ctx.shadowBlur = 4; ctx.shadowOffsetY = 2; }
    ctx.shadowOffsetX = 0;
  }
  function noShadow(ctx) { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowOffsetX = 0; }
  // 第53回：紋章の色をテーマの gem 色に揃える（明暗は素材のまま、色相と彩度だけ置き換える）
  var recolorCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function recolorKeepShade(img, color) {
    if (typeof document === 'undefined' || !imgReady(img)) return img;
    var m = recolorCache && recolorCache.get(img);
    if (!m) { m = {}; if (recolorCache) recolorCache.set(img, m); }
    if (m[color]) return m[color];
    var c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'color'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(img, 0, 0);
    return (m[color] = c);
  }
  // 描画中の canvas を写し取り、戻す（局所補正を文字の下に入れるため、文字の位置を一度測ってから描き直す）
  function snapCanvas(ctx) {
    var cv = ctx && ctx.canvas;
    if (!cv || !cv.width || typeof document === 'undefined' || typeof ctx.getImageData !== 'function') return null;
    var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    c.getContext('2d').drawImage(cv, 0, 0);
    return c;
  }
  function restoreCanvas(ctx, c) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; noShadow(ctx);
    ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(c, 0, 0);
    ctx.restore();
  }
  // 局所補正：文字の外接矩形＋左右8・上下5（設計値）の範囲は指定の濃さ、そこから横30・縦16で透明へ滑らかに減衰。重なりは最大値
  //   低解像度（1/4）の濃度図を作って拡大するので、矩形の境界・黒帯・全面の暗幕にならない
  function paidShade(ctx, key, boxes, bg) {
    var rule = PAID_SHADE[key], P = PAID_TEXT[key], used = [];
    if (!rule || !P || typeof document === 'undefined') return used;
    var D = 4, mw = W / D, mh = H / D, a = new Float32Array(mw * mh), boost = PAID_SHADE_BOOST[key] || {};
    // 背景の明るさ（1/4 の解像度）。明るい所ほど効かせ、元から暗い所はさらに暗くしない（矩形の帯に見せない）
    var lumW = null;
    if (bg) {
      try {
        var lc = document.createElement('canvas'); lc.width = mw; lc.height = mh;
        var lx = lc.getContext('2d'); lx.drawImage(bg, 0, 0, mw, mh);
        var ld = lx.getImageData(0, 0, mw, mh).data; lumW = new Float32Array(mw * mh);
        for (var q = 0; q < lumW.length; q++) { var t = (relLum(ld[q * 4], ld[q * 4 + 1], ld[q * 4 + 2]) - 0.04) / 0.22; t = t < 0 ? 0 : t > 1 ? 1 : t; lumW[q] = t * t * (3 - 2 * t); }
      } catch (e) { lumW = null; }
    }
    var smooth = function (t) { return t * t * (3 - 2 * t); };
    boxes.forEach(function (b) {
      var s = Math.min(0.85, rule(b) + (boost[b.role] || 0));
      if (!(s > 0)) return;
      used.push({ role: b.role, s: Math.round(s * 100) / 100, box: [Math.round(b.x0), Math.round(b.y0), Math.round(b.x1), Math.round(b.y1)] });
      var x0 = b.x0 - 16, x1 = b.x1 + 16, y0 = b.y0 - 10, y1 = b.y1 + 10, fx = 60, fy = 32;
      var i0 = Math.max(0, Math.floor((x0 - fx) / D)), i1 = Math.min(mw - 1, Math.ceil((x1 + fx) / D));
      var j0 = Math.max(0, Math.floor((y0 - fy) / D)), j1 = Math.min(mh - 1, Math.ceil((y1 + fy) / D));
      for (var j = j0; j <= j1; j++) {
        var py = j * D + D / 2, dy = py < y0 ? (y0 - py) / fy : py > y1 ? (py - y1) / fy : 0;
        if (dy >= 1) continue;
        var wy = 1 - smooth(dy);
        for (var i = i0; i <= i1; i++) {
          var px = i * D + D / 2, dx = px < x0 ? (x0 - px) / fx : px > x1 ? (px - x1) / fx : 0;
          if (dx >= 1) continue;
          var idx = j * mw + i, v = s * wy * (1 - smooth(dx)) * (lumW ? lumW[idx] : 1);
          if (v > a[idx]) a[idx] = v;
        }
      }
    });
    if (!used.length) return used;
    var c = document.createElement('canvas'); c.width = mw; c.height = mh;
    var x = c.getContext('2d'), im = x.createImageData(mw, mh), rgb = hexRgb(P.shadow);
    for (var n = 0; n < a.length; n++) { im.data[n * 4] = rgb[0]; im.data[n * 4 + 1] = rgb[1]; im.data[n * 4 + 2] = rgb[2]; im.data[n * 4 + 3] = Math.round(a[n] * 255); }
    x.putImageData(im, 0, 0);
    ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(c, 0, 0, W, H);
    ctx.restore();
    return used;
  }
  function hexRgb(h) {
    var m = /^#([0-9a-f]{6})$/i.exec(String(h || '').trim());
    return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null;
  }
  function relLum(r, g, b) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  // 計測（制作・テスト時だけ。opts.measure === true）：文字なしの背景（局所補正込み）と、文字の実グリフの内部（文字色とほぼ同じ画素）で輝度比。
  //   役割ごとに、グリフ内部の画素の下位 10％ の値を最小値として返す（半透明の縁・文字影は前景として数えない）
  function measureContrast(ctx, bg, boxes) {
    var cv = ctx.canvas, k = cv.width / W, bx = bg.getContext('2d'), out = {};
    boxes.forEach(function (b) {
      var T = hexRgb(b.color);
      if (!T) return;
      var x0 = Math.max(0, Math.floor(b.x0 * k)), y0 = Math.max(0, Math.floor(b.y0 * k));
      var w = Math.min(cv.width - x0, Math.ceil((b.x1 - b.x0) * k)), h = Math.min(cv.height - y0, Math.ceil((b.y1 - b.y0) * k));
      if (w < 1 || h < 1) return;
      var F = ctx.getImageData(x0, y0, w, h).data, B = bx.getImageData(x0, y0, w, h).data, lt = relLum(T[0], T[1], T[2]), rs = [];
      for (var q = 0; q < F.length; q += 4) {
        if (Math.max(Math.abs(F[q] - T[0]), Math.abs(F[q + 1] - T[1]), Math.abs(F[q + 2] - T[2])) > 24) continue;
        var lb = relLum(B[q], B[q + 1], B[q + 2]);
        rs.push((Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05));
      }
      if (rs.length < 6) return;
      rs.sort(function (p, q2) { return p - q2; });
      var v = Math.round(rs[Math.floor(rs.length * 0.1)] * 100) / 100;
      if (!out[b.role] || v < out[b.role].ratio) out[b.role] = { ratio: v, px: rs.length, box: [Math.round(b.x0), Math.round(b.y0), Math.round(b.x1), Math.round(b.y1)] };
    });
    return out;
  }
  // 金属の装飾は冷たい白銀（中性〜青みの銀）で統一する
  function silverBright(a) { return 'rgba(232,238,243,' + a + ')'; }
  // 白銀 v2（明るい背景）では、同じ役割の線・文字を銀灰色で描く（夜はこれまでどおり）
  function v2Silver(pal, a) { return pal.light ? rgba(mix(pal.base, '#5f6b75', 0.9), a) : silverOf(pal.base, a); }
  function v2Bright(pal, a) { return pal.light ? 'rgba(104,116,126,' + a + ')' : silverBright(a); }
  // v2：外周フレーム。1〜3/4 は極細の白銀線一本、4/4 は二重の極細白銀枠（装飾は足さない）
  function freeFrame(ctx, pal, tier) {
    var f = FRAME;
    ctx.save();
    ctx.fillStyle = 'rgba(4,7,10,.66)';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(f, H - f, W - 2 * f, -(H - 2 * f)); ctx.fill('evenodd');
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = silverBright(cardStage(tier) >= 4 ? 0.78 : 0.55);
    ctx.strokeRect(f + 0.5, f + 0.5, W - 2 * f - 1, H - 2 * f - 1);
    if (cardStage(tier) >= 4) {
      var g = f - 7;
      ctx.lineWidth = 1;
      ctx.strokeStyle = silverBright(0.5);
      ctx.strokeRect(g + 0.5, g + 0.5, W - 2 * g - 1, H - 2 * g - 1);
    }
    ctx.restore();
  }

  // v2：右上の紋章（既存の元素アイコン＋天球儀・精密な腕時計を思わせる円環＋四方の白銀の四芒星。中心・半径・星の位置は全段階で同じ）
  //   四芒星は上 → 右 → 下 → 左の順に 1〜4 個解放（上下は縦長、左右は横長）。未解放＝細い銀灰色の輪郭と暗い内部、解放＝白銀の面と稜線・ごく局所の光
  //   銀細工は段階ごとに象限（上→右、右→下、下→左、左→上）の目盛り・外周の円弧・斜めの小さな星が加わり、4/4 で円環の造形が完成する
  // 白銀 v2：紋章は見出し「旅人の記録」の右（左の文字の列の上端・画像にかからない位置）に小さく置き、称号はその右に左揃えで添える
  var SILVER_CREST = { x: 548, y: 104, s: 0.64, tx: 616, maxW: 190 };
  var EMBLEM = { x: 1400, y: 146, r: 46, R: 54, d: 63, star: [29, 21, 7], side: [25, 17, 6.4] };
  function freeEmblem(ctx, icon, pal, tier, glowColor, P) {
    var E = EMBLEM, cx = E.x, cy = E.y, n = cardStage(tier), PI = Math.PI;
    var ang = [-PI / 2, 0, PI / 2, PI]; // 上・右・下・左
    var light = !!pal.light, SB = light ? function (a) { return v2Bright(pal, Math.min(1, a * 1.15)); } : silverBright;
    ctx.save();
    if (!light) {
    // 円環の内側をわずかに沈める
    var dim = ctx.createRadialGradient(cx, cy, 0, cx, cy, E.R + 12);
    dim.addColorStop(0, 'rgba(5,9,13,.5)'); dim.addColorStop(0.75, 'rgba(5,9,13,.28)'); dim.addColorStop(1, 'rgba(5,9,13,0)');
    ctx.fillStyle = dim; ctx.beginPath(); ctx.arc(cx, cy, E.R + 12, 0, PI * 2); ctx.fill();
    }
    var ring = function (r, a, lw) { ctx.strokeStyle = SB(a); ctx.lineWidth = lw || 1; ctx.beginPath(); ctx.arc(cx, cy, r, 0, PI * 2); ctx.stroke(); };
    var arc = function (r, a0, a1, a) { ctx.strokeStyle = SB(a); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke(); };
    var ticks = function (r0, a0, a1, step, major, a) {
      ctx.strokeStyle = SB(a); ctx.lineWidth = 1; ctx.beginPath();
      for (var t = a0; t <= a1 + 1e-6; t += step) {
        var deg = Math.round(t * 180 / PI), l = deg % major === 0 ? 4.5 : 2.2;
        ctx.moveTo(cx + Math.cos(t) * r0, cy + Math.sin(t) * r0); ctx.lineTo(cx + Math.cos(t) * (r0 + l), cy + Math.sin(t) * (r0 + l));
      }
      ctx.stroke();
    };
    // 基本の円環（全段階）：外側の縁と内側の円環、方位の短い刻み、斜めの小さな粒
    ring(E.R, 0.66, 1.1);
    ring(E.r, 0.3);
    ctx.strokeStyle = SB(0.55); ctx.lineWidth = 1; ctx.beginPath();
    ang.forEach(function (t) { ctx.moveTo(cx + Math.cos(t) * E.r, cy + Math.sin(t) * E.r); ctx.lineTo(cx + Math.cos(t) * (E.r - 5), cy + Math.sin(t) * (E.r - 5)); });
    ctx.stroke();
    // 解放した象限の銀細工：目盛り・外周の円弧・斜めの小さな星（4/4 で一周がつながる）
    var outer = E.R + 9, gapT = (E.star[2] + 4) / (E.R + 4), gapO = (E.star[2] + 5) / outer;
    for (var q = 0; q < 4; q++) {
      var done = n >= 4 || q < n - 1;
      var a0 = ang[q], a1 = ang[q] + PI / 2, am = a0 + PI / 4;
      var mx = cx + Math.cos(am) * E.R, my = cy + Math.sin(am) * E.R;
      if (!done) {
        // 未完成の象限：斜めの位置に小さな粒だけ（造形の骨格は保つ）
        ctx.fillStyle = SB(0.42); ctx.beginPath(); ctx.arc(mx, my, 1.2, 0, PI * 2); ctx.fill();
        continue;
      }
      ticks(E.R + 2, a0 + gapT, a1 - gapT, PI / 60, 15, 0.46);
      arc(outer, a0 + gapO, a1 - gapO, 0.42);
      var sx = cx + Math.cos(am) * outer, sy = cy + Math.sin(am) * outer;
      if (!light) { ctx.fillStyle = 'rgba(5,9,13,.9)'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, PI * 2); ctx.fill(); }
      ctx.fillStyle = SB(0.9); star4(ctx, sx, sy, 4, 4);
    }
    if (n >= 3) ring(E.r - 4, 0.2); // 3/4：内側の円環が二重に
    if (n >= 4) {
      // 4/4：内側の円環に連続した細かな刻印
      ctx.strokeStyle = SB(0.34); ctx.lineWidth = 1; ctx.beginPath();
      for (var d = 0; d < 72; d++) {
        if (d % 18 === 0) continue;
        var t = d * PI / 36, l = d % 6 === 0 ? 3.2 : 1.6, r0 = E.r - 4;
        ctx.moveTo(cx + Math.cos(t) * r0, cy + Math.sin(t) * r0); ctx.lineTo(cx + Math.cos(t) * (r0 - l), cy + Math.sin(t) * (r0 - l));
      }
      ctx.stroke();
    }
    // 紋章（256px の素材の中に約 200px の図柄。白銀では同じ系統の濃い色に沈めて読ませる）
    if (imgReady(icon)) {
      var dd = 74, src = icon;
      if (light) src = darkenMark(icon);
      ctx.drawImage(src, cx - dd / 2, cy - dd / 2, dd, dd);
    }
    // 四方の四芒星（上下は縦長、左右は横長）
    for (var k = 0; k < 4; k++) {
      var sp = k % 2 === 0 ? E.star : E.side;
      emblemStar(ctx, cx + Math.cos(ang[k]) * E.d, cy + Math.sin(ang[k]) * E.d, ang[k], sp[0], sp[1], sp[2], k < n, glowColor, light, P);
    }
    ctx.restore();
  }
  var darkCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function darkenMark(im) {
    if (darkCache && darkCache.has(im)) return darkCache.get(im);
    if (typeof document === 'undefined') return im;
    var c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height;
    var g = c.getContext('2d'); g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(24,34,44,.42)'; g.fillRect(0, 0, c.width, c.height);
    if (darkCache) darkCache.set(im, c);
    return c;
  }
  // 紋章を押せる範囲（カードの座標。Web の作成画面で紋章の上に押せる面を置くため）
  function crestBox(state, data) {
    var el = accentElement(state, data) || { key: 'anemo' };
    if (state.cardTheme && PAID_THEMES[state.cardTheme]) return { x: EMBLEM.x, y: EMBLEM.y, r: 100 };   // 第53回：有償は右上に固定
    if (silverV2(state.theme, el.key)) return { x: SILVER_CREST.x, y: SILVER_CREST.y, r: 100 * SILVER_CREST.s };
    if (freeV2(state.theme, el.key)) return { x: EMBLEM.x, y: EMBLEM.y, r: 100 };
    return null;
  }
  // 先端の鋭い四芒星。ang の方向（外向き）に L、内向きに Li、横に w だけ伸びる
  function emblemStar(ctx, x, y, ang, L, Li, w, lit, color, light, P) {
    var k = 0.1;
    var path = function () {
      ctx.beginPath();
      ctx.moveTo(L, 0);
      ctx.quadraticCurveTo(w * k * 2, w * k, 0, w);
      ctx.quadraticCurveTo(-Li * k, w * k, -Li, 0);
      ctx.quadraticCurveTo(-Li * k, -w * k, 0, -w);
      ctx.quadraticCurveTo(w * k * 2, -w * k, L, 0);
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    if (P) {
      // 第53回・有償：未点灯は輪郭だけ、点灯は gem の塗り＋name 色の小さな光
      if (!lit) { path(); ctx.strokeStyle = rgba(P.label, 0.62); ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); return; }
      var pg = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 2.4);
      pg.addColorStop(0, rgba(P.name, 0.42)); pg.addColorStop(1, rgba(P.name, 0));
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, w * 2.4, 0, Math.PI * 2); ctx.fill();
      path(); ctx.fillStyle = P.gem; ctx.fill();
      ctx.strokeStyle = rgba(P.name, 0.85); ctx.lineWidth = 0.7; ctx.stroke();
      ctx.restore();
      return;
    }
    if (!lit) {
      path();
      if (!light) { ctx.fillStyle = 'rgba(8,12,16,.86)'; ctx.fill(); } // 白銀は塗らず輪郭だけ（白い面を貼らない）
      ctx.strokeStyle = light ? 'rgba(112,124,134,.62)' : 'rgba(150,162,172,.55)'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.restore();
      return;
    }
    if (light) {
      // 白銀：銀灰の輪郭と陰影、点灯した面に元素色を適度に（発光はさせない）
      var lg = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 2.4);
      lg.addColorStop(0, rgba(color, 0.22)); lg.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(0, 0, w * 2.4, 0, Math.PI * 2); ctx.fill();
      path();
      var lgf = ctx.createLinearGradient(-Li, 0, L, 0);
      lgf.addColorStop(0, mix(color, '#b8c2ca', 0.5)); lgf.addColorStop(0.45, mix(color, '#f4f6f7', 0.55)); lgf.addColorStop(0.6, mix(color, '#ffffff', 0.62)); lgf.addColorStop(1, mix(color, '#cdd5db', 0.45));
      ctx.shadowColor = 'rgba(70,82,92,.35)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
      ctx.fillStyle = lgf; ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(70,82,92,.28)'; ctx.fillRect(-Li, 0, L + Li, w);
      ctx.restore();
      ctx.strokeStyle = 'rgba(96,108,118,.75)'; ctx.lineWidth = 0.8; path(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(-Li, 0); ctx.lineTo(L, 0); ctx.stroke();
      ctx.restore();
      return;
    }
    // 先端からさらに細く伸びる針（精密な計器の指標）
    var ng = ctx.createLinearGradient(L, 0, L + 6, 0);
    ng.addColorStop(0, 'rgba(236,242,246,.7)'); ng.addColorStop(1, 'rgba(236,242,246,0)');
    ctx.fillStyle = ng; ctx.fillRect(L - 1, -0.5, 7, 1);
    // ごく局所の光（中心に元素色をわずかに）
    var gl = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 2.6);
    gl.addColorStop(0, rgba(mix(color, '#ffffff', 0.5), 0.38)); gl.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, w * 2.6, 0, Math.PI * 2); ctx.fill();
    // 白銀の面：先端ほど明るく
    path();
    var g = ctx.createLinearGradient(-Li, 0, L, 0);
    g.addColorStop(0, '#c9d3db'); g.addColorStop(0.42, '#f7f9fa'); g.addColorStop(0.58, '#ffffff'); g.addColorStop(1, '#dfe6eb');
    ctx.shadowColor = 'rgba(225,238,244,.6)'; ctx.shadowBlur = 5;
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowBlur = 0;
    // 稜線：片側の面を一段沈めて立体に
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(96,112,126,.42)'; ctx.fillRect(-Li, 0, L + Li, w);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-Li, 0); ctx.lineTo(L, 0); ctx.stroke();
    ctx.restore();
  }
  // v2：紋章の下の正式な診断称号（2/4 以降。名前の約 4 割の文字の高さ・明朝・広めの字間）
  function freeTitle(ctx, type, pal, at) {
    if (!type || !type.name) return;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    if (pal.pt && !at) {
      // 第53回・有償：正式タイプ名＝明朝 42・600・字間 0.10em・title 色（幅 252 に 1 行。入らなければ字間を 0 まで詰めてから縮める）
      var P = pal.pt, ts = 42, tsp = ts * 0.1, tw;
      var widthAt = function () { ctx.font = '600 ' + ts + 'px ' + JP; return graphemes(type.name).reduce(function (a, c) { return a + ctx.measureText(c).width + tsp; }, -tsp); };
      tw = widthAt();
      if (tw > 252) { tsp = 0; tw = widthAt(); }
      while (tw > 252 && ts > 24) { ts -= 1; tw = widthAt(); }
      paidShadow(ctx, P, 'body'); REC_ROLE = 'title'; ctx.fillStyle = P.title;
      fillTrackedCenter(ctx, type.name, EMBLEM.x, 268 + ts * 0.36, tsp);
      if (type.code) {
        // コード：欧文 22・600・字間 0.14em・label 色（中心 Y310）
        ctx.font = '600 22px "Cormorant Garamond", ' + FONT_JP; REC_ROLE = 'code'; ctx.fillStyle = P.label;
        fillTrackedCenter(ctx, type.code, EMBLEM.x, 318, 22 * 0.14);
      }
      ctx.restore();
      return;
    }
    var size = at ? 32 : 40;
    ctx.font = '600 ' + size + 'px ' + JP;
    // 長い称号は縮めて紋章の幅に収める
    var maxW = at ? at.maxW : 230, sp = size * 0.24;
    var w = graphemes(type.name).reduce(function (a, c) { return a + ctx.measureText(c).width + sp; }, -sp);
    if (w > maxW) { size = Math.max(24, Math.floor(size * maxW / w)); sp = size * 0.24; ctx.font = '600 ' + size + 'px ' + JP; }
    if (at) {
      // 白銀 v2：紋章の右に左揃え（淡い面は敷かない。背景が無地に近い位置なので）
      w = graphemes(type.name).reduce(function (a, c) { return a + ctx.measureText(c).width + sp; }, -sp);
      var ty = at.y + 6, tg = ctx.createLinearGradient(0, ty - size, 0, ty);
      if (pal.dark) { tg.addColorStop(0, '#f6f8fa'); tg.addColorStop(1, '#cdd6dd'); }   // 第45回：有償テーマの左上配置（暗い背景）
      else { tg.addColorStop(0, '#2c353c'); tg.addColorStop(1, '#4b5760'); }
      ctx.fillStyle = tg; fillTracked(ctx, type.name, at.tx, ty, sp);
      if (type.code) {
        ctx.font = 'italic 500 16px "Cormorant Garamond", ' + FONT_JP;
        ctx.fillStyle = pal.dark ? 'rgba(214,224,232,.85)' : 'rgba(80,92,102,.9)';
        fillTracked(ctx, type.code, at.tx + 1, ty + 26, 16 * 0.5);
      }
      ctx.restore();
      return;
    }
    var g = ctx.createLinearGradient(0, 276 - size, 0, 276);
    if (pal.light) {
      // 白銀：明るい画像の上でも読めるよう、称号の後ろに淡い白銀の面
      var pg = ctx.createRadialGradient(EMBLEM.x, 286, 10, EMBLEM.x, 286, 150);
      pg.addColorStop(0, 'rgba(247,248,249,.8)'); pg.addColorStop(0.6, 'rgba(247,248,249,.55)'); pg.addColorStop(1, 'rgba(247,248,249,0)');
      ctx.save(); ctx.translate(EMBLEM.x, 286); ctx.scale(1, 0.42); ctx.translate(-EMBLEM.x, -286);
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(EMBLEM.x, 286, 150, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      g.addColorStop(0, '#2c353c'); g.addColorStop(1, '#4b5760');
    } else { g.addColorStop(0, '#f4f7f8'); g.addColorStop(1, '#c9d3da'); }
    ctx.fillStyle = g;
    fillTrackedCenter(ctx, type.name, EMBLEM.x, 282, sp);
    // ETI の 4 文字のコード（診断結果から自動で入る。本人の入力はない）
    if (type.code) {
      ctx.font = 'italic 500 17px "Cormorant Garamond", ' + FONT_JP;
      ctx.fillStyle = pal.light ? 'rgba(80,92,102,.9)' : silverBright(0.72);
      fillTrackedCenter(ctx, type.code, EMBLEM.x, 309, 17 * 0.5);
    }
    ctx.restore();
  }
  function fillTrackedCenter(ctx, text, cx, y, sp) {
    var g = graphemes(text), w = 0;
    ctx.textAlign = 'left';
    g.forEach(function (c) { w += ctx.measureText(c).width + sp; }); w -= sp;
    fillTracked(ctx, text, cx - w / 2, y, sp);
  }

  // v2：右下の MONDAY（小さく・字間広め）
  function freeBrand(ctx, pal, lay) {
    ctx.save();
    if (pal.pt) {
      // 第53回・有償：MONDAY＝欧文 20・500・字間 0.16em・signature 色。右端 1520・中心 Y812
      ctx.font = '500 20px "Cormorant Garamond", ' + FONT_JP; ctx.textBaseline = 'alphabetic';
      var pw = graphemes('MONDAY').reduce(function (a, c) { return a + ctx.measureText(c).width + 3.2; }, -3.2);
      paidShadow(ctx, pal.pt, 'body'); REC_ROLE = 'sig'; ctx.fillStyle = pal.pt.signature;
      fillTracked(ctx, 'MONDAY', (PAID_SIG_RIGHT[pal.pt.key] || 1520) - pw, 819, 3.2);
      ctx.restore();
      return;
    }
    ctx.font = '500 15px "Cormorant Garamond", ' + FONT_JP;
    ctx.textBaseline = 'alphabetic';
    var text = 'MONDAY', sp = 15 * 0.42;
    var w = graphemes(text).reduce(function (a, c) { return a + ctx.measureText(c).width + sp; }, -sp);
    ctx.fillStyle = v2Silver(pal, 0.62);
    // 白銀：右下は人物の窓なので、文字の列の右下へ
    if (lay && lay.light) fillTracked(ctx, text, lay.right - w, 858, sp);
    else fillTracked(ctx, text, 1520 - w, 818, sp);
    ctx.restore();
  }

  // v2：区切り線（両端は淡く消え、中央に小さな菱形の星）
  function freeDivider(ctx, x0, x1, y, pal, gem) {
    var g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, v2Silver(pal, 0)); g.addColorStop(0.18, v2Silver(pal, 0.42));
    g.addColorStop(0.82, v2Silver(pal, 0.42)); g.addColorStop(1, v2Silver(pal, 0));
    ctx.save();
    ctx.fillStyle = g; ctx.fillRect(x0, Math.round(y), x1 - x0, 1);
    if (gem) {
      var cx = (x0 + x1) / 2;
      ctx.fillStyle = pal.light ? 'rgba(244,245,246,.95)' : 'rgba(8,14,18,.9)'; ctx.fillRect(cx - 14, y - 4, 28, 9);
      ctx.fillStyle = v2Silver(pal, 0.85); star4(ctx, cx, y + 0.5, 6, 8);
      ctx.fillStyle = v2Silver(pal, 0.5); star4(ctx, cx - 13, y + 0.5, 2, 2); star4(ctx, cx + 13, y + 0.5, 2, 2);
    }
    ctx.restore();
  }

  function drawPlaceholder(ctx, lay, pal, accentHex, assets, accentKey, name, theme) {
    var b = lay.photo;
    if (theme === 'silver' && lay.v2) {
      // 白銀 v2：画像が無い時は大型の紋章を置かず、背景の珊瑚色の窓をそのまま見せる（中央にごく小さな四芒星だけ）
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; star4(ctx, 1222, 470, 7, 11);
      ctx.fillStyle = 'rgba(255,255,255,.32)'; star4(ctx, 1196, 470, 2.2, 2.2); star4(ctx, 1248, 470, 2.2, 2.2);
      ctx.restore();
      return;
    }
    if (theme === 'night') {
      ctx.save();
      lay.clip(ctx); ctx.clip();
      // 画像が無い時：人物の位置を空けず、旅の記録を表す星座（0/6 は灯らない星）を描く。配置は固定
      nightConstellation(ctx);
      ctx.restore();
      return;
    }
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
    // 文字側へなじませる薄い影（夜・EDGE）
    if (state.theme === 'night') {
      bandAlongSplit(ctx, -46, 0, 'rgba(8,12,18,0)', 'rgba(8,12,18,.32)');
      var foot = ctx.createLinearGradient(0, 700, 0, H);
      foot.addColorStop(0, 'rgba(8,12,18,0)'); foot.addColorStop(1, 'rgba(8,12,18,.22)');
      ctx.fillStyle = foot; ctx.fillRect(0, 0, NIGHT_TOP, H);
    } else if (state.theme === 'silver' && lay.v2) {
      // 白銀 v2：楕円の内側の縁を白銀へ柔らかく溶かす（縁の銀の曲線は背景の画像のまま）
      lay.clip(ctx);
      // Safari の Canvas は filter が使えないため、幅の違う線を重ねてぼかす
      [64, 44, 28, 14].forEach(function (lw) { ctx.strokeStyle = 'rgba(246,247,248,.13)'; ctx.lineWidth = lw; ctx.stroke(); });
    } else if (state.theme === 'silver') {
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

  // 夜の分割線に平行な帯を、線に垂直な向きのグラデーションで塗る（from→to：線からの距離）
  function bandAlongSplit(ctx, from, to, c0, c1) {
    var dx = NIGHT_BOTTOM - NIGHT_TOP, len = Math.sqrt(dx * dx + H * H);
    var nx = H / len, ny = -dx / len; // 文字側を向く法線
    var mx = (NIGHT_TOP + NIGHT_BOTTOM) / 2, my = H / 2;
    var g = ctx.createLinearGradient(mx + nx * from, my + ny * from, mx + nx * to, my + ny * to);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(NIGHT_TOP + nx * from - dx * 0.1, -H * 0.1 + ny * from);
    ctx.lineTo(NIGHT_TOP + nx * to - dx * 0.1, -H * 0.1 + ny * to);
    ctx.lineTo(NIGHT_BOTTOM + nx * to + dx * 0.1, H * 1.1 + ny * to);
    ctx.lineTo(NIGHT_BOTTOM + nx * from + dx * 0.1, H * 1.1 + ny * from);
    ctx.closePath(); ctx.fill();
  }

  function drawFrameLines(ctx, theme, pal, accent, tier, v2) {
    ctx.save();
    if (theme === 'night' && v2) {
      // 境界：極細の白銀線（フレームの内側だけ。発光はごく弱く）
      bandAlongSplit(ctx, 0, 30, 'rgba(5,8,12,.3)', 'rgba(5,8,12,0)');
      ctx.strokeStyle = silverBright(0.82); ctx.lineWidth = 1.4;
      ctx.shadowColor = 'rgba(220,232,240,.35)'; ctx.shadowBlur = 4;
      ctx.beginPath(); ctx.moveTo(nightSplit(FRAME), FRAME); ctx.lineTo(nightSplit(H - FRAME), H - FRAME); ctx.stroke();
    } else if (theme === 'night') {
      bandAlongSplit(ctx, 0, 34, 'rgba(5,8,12,.34)', 'rgba(5,8,12,0)');
      ctx.strokeStyle = pal.line; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
      // 段階3以上：斜線に元素色の光を帯びさせる（承認見本の 3/6〜6/6）
      if (tier >= 3) { ctx.shadowColor = accent; ctx.shadowBlur = tier >= 6 ? 18 : 12; ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.moveTo(NIGHT_TOP, -2); ctx.lineTo(NIGHT_BOTTOM, H + 2); ctx.stroke();
    } else if (theme === 'silver') {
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

  // ---------- 本体 ----------
  // state：normalizeState の結果。assets：{ photo, emblems: {key: img}, emblemsGray: {key: canvas} }
  // opts：{ tier（0/3/5/6）, compare（Preview の比較見本）, data（TravelerData） }
  function draw(ctx, state, assets, opts) {
    opts = opts || {};
    var data = opts.data;
    var el = accentElement(state, data) || { key: 'anemo', color: '#3a8a60', ja: '風' };
    // 診断と段階は、確かめた値（opts.verified）か Preview の比較見本（opts.compare）の時だけ受け取る。
    //   それ以外（保存・共有の PNG を含む）は未診断として描く（未診断で上位の素材を出さない）
    var diag = opts.diag && (opts.compare === true || opts.verified === true) ? opts.diag : null;
    if (!diag && opts.compare === true && TIERS.indexOf(opts.tier) >= 2 && data) {
      // 従来の比較見本（段階だけの指定）：カードの元素の類型で診断済みとして描く
      for (var tc0 in data.TYPES) if (data.TYPES[tc0].element === el.key) { diag = { code: tc0, tier: opts.tier }; break; }
    }
    // 第45回：有償テーマは opts.paidTheme === true の時だけ描く（所有を確かめた保存・公開、または画面上の試着）。それ以外は無料のデザイン
    var paid = opts.paidTheme === true && state.cardTheme && PAID_THEMES[state.cardTheme] ? state.cardTheme : '';
    var crest = crestState(paid || el.key, diag, data);
    if (paid) { crest.tier = crest.owned; crest.lit = crest.owned; }   // 背景は段階で変えない。点灯と ETI の表示は本人の段階
    var tier = crest.tier, litTier = crest.lit;
    var report = { truncated: [], tier: tier, overflowY: false, paid: paid, crest: { mark: crest.markKey, tier: tier, owned: crest.owned, lit: litTier, matched: crest.matched, type: crest.type ? crest.type.code : '' } };
    // 第53回：有償は左寄せ（夜の配置・紋章は右上）に固定。保存している夜／白銀の選択は変えず、描く時だけ夜として扱う
    if (paid) state = Object.assign({}, state, { theme: 'night' });
    var paidLeft = false;
    var nv2 = paid ? !paidLeft : freeV2(state.theme, el.key), sv2 = paid ? paidLeft : silverV2(state.theme, el.key);
    var v2 = nv2 || sv2;
    var pal = paid ? palette('night', NIGHT_FREE_V2[paid].tone) : palette(state.theme, nv2 ? NIGHT_FREE_V2[el.key].tone : sv2 ? SILVER_FREE_V2[el.key].tone : el.color);
    if (sv2 && !paid) pal.light = true;
    if (paid) pal.pt = Object.assign({ key: paid }, PAID_TEXT[paid]);   // 第53回：文字の役割別の色（有償だけ。通常版の色には波及させない）
    var lay = layoutFor(paid ? (paidLeft ? 'silver' : 'night') : state.theme, v2);
    var type = crest.type;
    var typeEl = type ? data.ELEMENTS.filter(function (e) { return e.key === type.element; })[0] : null;
    var typeW = type ? data.WEAPONS.filter(function (w) { return w.key === type.weapon; })[0] : null;
    var hasPhoto = !!(assets && assets.photo && (assets.photo.naturalWidth || assets.photo.width));

    ctx.save();
    // 文字の組み方を日本語に固定する（画面上の canvas はページの lang=ja を受け継ぎ、保存用の canvas は受け継がないため、
    // 指定しないとプレビューと保存 PNG で空白の幅などが変わる）
    if ('lang' in ctx) ctx.lang = 'ja';
    ctx.clearRect(0, 0, W, H);
    var v2set = nv2 && !paid && assets && assets.v2 ? assets.v2[el.key] : null;
    var sset = sv2 && !paid && assets && assets.silver ? assets.silver[el.key] : null;
    var sbg = sset ? sset[silverStageKey(SILVER_FREE_V2[el.key], tier)] : null;
    var pbg = paid && assets && assets.paid ? assets.paid[paid] : null;
    // v2：1〜3/4 は従来の落ち着いた夜紺の紙の質感、4/4 だけ専用の遠景（都市・遺跡は 4/4 だけ）
    if (paid) paidBackdrop(ctx, pbg, paidLeft, NIGHT_FREE_V2[paid].tone); // 有償：完成画像（全段階で同じ）
    else if (sv2 && imgReady(sbg)) ctx.drawImage(sbg, 0, 0, W, H); // 白銀 v2：段階の背景（加工しない）
    else if (v2set && tier >= 6 && imgReady(v2set.background)) freeBackdrop(ctx, NIGHT_FREE_V2[el.key], v2set.background);
    // それ以外は元素ごとの夜の背景（bg-<元素>.jpg。元素の色の紙の質感なので色を寄せる処理はしない）。
    // 風は共通の背景をそのまま使う。元素の背景が読めない時は共通の背景を元素の色へ少し寄せる
    else if (assets && assets.bases && imgReady(assets.bases[el.key])) drawBackground(ctx, state.theme, pal, pal.accent, assets.bases[el.key], null);
    else drawBackground(ctx, state.theme, pal, pal.accent, assets && assets.background, el.key);

    // 段階3以上：元素の効果（文字側に薄く）
    var edgeKey = type ? type.element : el.key;
    var edge = assets && assets.edges && assets.edges[edgeKey];
    var v2layers = !!(v2set && v2set.layers);
    if (sv2 || paid) { /* 白銀 v2・有償：元素エフェクトは使わない（有償は段階で背景を変えない） */ }
    else if (v2set) {
      // 段階の気流（人物より奥。2/4 と 3/4 で切り替え、4/4 は専用の遠景が主体）
      if (v2layers) freeLayers(ctx, el.key, v2set, tier);
    } else if (tier >= 3 && state.theme === 'night') nightEdge(ctx, edge, tier, edgeKey);
    else if (tier >= 3) elementEffect(ctx, el.key, { x: 0, y: 0, w: 900, h: H }, pal.accent, tier >= 6 ? 0.2 : 0.12, 11);

    var layTheme = paid ? (paidLeft ? 'silver' : 'night') : state.theme;
    if (hasPhoto) drawPhoto(ctx, lay, paid ? Object.assign({}, state, { theme: layTheme }) : state, assets, pal);
    else drawPlaceholder(ctx, lay, pal, el.color, assets, el.key, state.name, layTheme);

    // 段階5以上：残像（半透明の多層画像）
    // v2 は残像を使わない（右上の紋章と重なって濁るため。奥行きは元素の重ね素材で出す）
    if (tier >= 5 && hasPhoto && !v2) drawGhost(ctx, state, assets.photo, pal);
    // 段階6：人物と背景の融合（画像の上にも元素の効果）
    if (v2) { /* 人物の顔と文字の上には装飾を被せない */ }
    else if (tier >= 6 && state.theme === 'night') nightFrontBand(ctx, lay, edge, edgeKey);
    else if (tier >= 6) {
      ctx.save();
      ctx.globalCompositeOperation = pal.dark ? 'screen' : 'multiply';
      elementEffect(ctx, el.key, lay.photo, pal.dark ? pal.accent : mix(el.color, '#ffffff', 0.25), 0.35, 23);
      ctx.restore();
    }

    if (paid) { if (!paidLeft) drawFrameLines(ctx, 'night', pal, pal.accent, tier, true); } // 有償：枠は画像に含まれる（夜の配置は人物との境の線だけ）
    else if (!(sv2 && imgReady(sbg))) drawFrameLines(ctx, state.theme, pal, pal.accent, tier, v2); // 白銀 v2 の曲線は背景の画像に含まれる（二重に描かない）

    // EDGE：下の黒帯（ひとこと）
    var tx = lay.text.x, tw = lay.text.w;
    var bottomLimit = lay.bottomBand ? 780 : lay.v2 ? (H - 153) : (H - 60);

    // ---- 文字の流し込み（入らなければ全体を縮める） ----
    var badgeW = tier >= 3 && type && !v2 ? 260 : 0;
    var plan = null;
    for (var sc = 1; sc >= 0.7; sc -= 0.05) {
      plan = state.theme === 'night' || sv2
        ? planNight(ctx, state, data, type, typeEl, typeW, lay, badgeW, sc, tier, pal, assets)
        : planText(ctx, state, data, type, typeEl, typeW, tx, tw, badgeW, sc, tier, pal);
      // v2：縦に入っても、情報の列が「…」で切れるなら一段縮める（3/6 は類型の列が増えて横が詰まる）
      if (plan.bottom <= bottomLimit && !(v2 && plan.truncated.length)) break;
    }
    if (plan.bottom > bottomLimit) { report.overflowY = true; report.over = Math.round(plan.bottom - bottomLimit); }
    plan.truncated.forEach(function (t) { report.truncated.push(t); });
    // 文字と記号（第53回：有償は一度描いて文字の位置を測り、背景に戻して局所補正を入れてから描き直す）
    var fgDraw = function () {
    plan.ops.forEach(function (op) { op(); });

    // 好きな元素の7記章（夜：点灯＝正式記章の色、未点灯＝同じ記章の灰色。ETI の判定元素は下に「ETI」の印。二つは別の入力）
    if ((state.theme === 'night' || sv2) && data) {
      drawNightEmblems(ctx, state, data, assets, pal, plan, tier, type);
    }
    var ey = plan.emblemY;
    var es = Math.round(58 * plan.scale), egap = Math.round(16 * plan.scale);
    var starsW = 6 * 32 + 96;
    if (tier >= 3) {
      var per = Math.floor((tw - starsW - 20) / 7);
      if (per < es + egap) { es = Math.max(40, Math.round(per * 0.78)); egap = Math.max(6, per - es); }
    }
    if (data && state.theme !== 'night' && !sv2) {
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
    if (state.theme === 'night' || sv2) { tx = plan.emblemX; es = plan.es; egap = plan.egap; }
    if (tier >= 3 && !v2) {
      var sx = tx + 7 * (es + egap) + 4, sy = ey + es / 2;
      var onBioRow = state.theme === 'night' && plan.starRowY;
      if (onBioRow) { sx = plan.starR - (30 + 5 * 32 + 22 + 64); sy = plan.starRowY; }
      ctx.save();
      ctx.strokeStyle = pal.rule; ctx.lineWidth = 1.5;
      if (!onBioRow) { ctx.beginPath(); ctx.moveTo(sx, ey + 4); ctx.lineTo(sx, ey + es - 4); ctx.stroke(); }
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

    // v2：フレーム・右上の大型紋章（段階3以上は診断の紋章＝バッジに譲る）・MONDAY
    if (v2) {
      if (!sv2 && !paid) freeFrame(ctx, pal, tier); // 白銀・有償は外周の暗い枠を使わない（有償の枠は画像に含まれる）
      // 紋章：形は診断の元素（未診断は未明の星）、色はカードの元素（49＋1 の素材）。菱形の点灯色もカードの元素（有償はテーマの元素）
      var crestKey = paid || el.key;
      var crestEl = data ? data.ELEMENTS.filter(function (e) { return e.key === crestKey; })[0] : null;
      var crestTone = sv2 && !paid ? (crestEl ? crestEl.color : pal.base) : NIGHT_FREE_V2[crestKey] ? NIGHT_FREE_V2[crestKey].tone : crestEl ? crestEl.color : pal.base;
      var crestIcon = assets && assets.marks && assets.marks[crest.markKey];
      if (paid && crest.markKey === 'plain' && imgReady(crestIcon)) crestIcon = tintCached(crestIcon, mix(crestTone, '#ffffff', 0.12)) || crestIcon;   // 有償：未診断の未明の星もテーマの色
      else if (paid && imgReady(crestIcon)) crestIcon = recolorKeepShade(crestIcon, pal.pt.gem);   // 第53回：中央の元素形をテーマの gem 色に（明暗は素材のまま）
      if (sv2) {
        // 白銀：見出しの右に縮めて置く（夜と同じ紋章・同じ点灯の決まり）
        var SC = SILVER_CREST;
        ctx.save(); ctx.translate(SC.x, SC.y); ctx.scale(SC.s, SC.s); ctx.translate(-EMBLEM.x, -EMBLEM.y);
        freeEmblem(ctx, crestIcon, pal, litTier, crestTone);
        ctx.restore();
        if (type) freeTitle(ctx, type, pal, SC);
      } else {
        freeEmblem(ctx, crestIcon, pal, litTier, crestTone, paid ? pal.pt : null);
        if (type) freeTitle(ctx, type, pal);
      }
      freeBrand(ctx, pal, lay);
    }
    // 記章のバッジ（段階3以上・正式タイプ名・コード・記章。v2 は紋章の下に刻む）
    if (tier >= 3 && type && !v2) drawBadge(ctx, state.theme, lay, pal, type, typeEl, tier, assets);
    };
    var snap = paid ? snapCanvas(ctx) : null;
    if (snap) {
      REC = []; REC_ROLE = '';
      try { fgDraw(); } finally { var boxes = REC; REC = null; }
      restoreCanvas(ctx, snap);
      report.shade = paidShade(ctx, paid, boxes, snap);
      report.boxes = boxes.length;
      if (opts.measure === true) {
        var snap2 = snapCanvas(ctx);
        REC = [];
        try { fgDraw(); } finally { var boxes2 = REC; REC = null; }
        report.contrast = measureContrast(ctx, snap2, boxes2);
      } else fgDraw();
    } else fgDraw();

    // 見本・比較の印
    var markSide = sv2 && !paid ? 'silver-v2' : paid ? 'night' : state.theme;
    if (state.sample) drawMark(ctx, 'SAMPLE · 見本', pal, markSide);
    if (opts.compare === true && (tier > 0 || crest.type)) drawMark(ctx, 'PREVIEW 比較見本 · 実際の権利とは無関係', pal, markSide, true);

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
    if (theme === 'silver-v2') { x = W - w - 24; y = second ? H - 56 : H - 98; } // 白銀 v2：左上は見出し、右上は紋章なので右下へ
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
    var icon = theme === 'night' && assets && assets.icons && assets.icons[type.element];
    var em = imgReady(icon) ? icon : assets && assets.emblems && assets.emblems[type.element];
    weaponFrame(ctx, type.weapon, cx, cy, s * 1.25, pal.accent);
    if (imgReady(icon)) {
      if (pal.dark) { ctx.shadowColor = rgba(typeEl.color, 0.7); ctx.shadowBlur = 16; }
      ctx.drawImage(icon, cx - s * 0.56, cy - s * 0.56, s * 1.12, s * 1.12);
      ctx.shadowBlur = 0;
    } else if (em && (em.naturalWidth || em.width)) {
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

  function drawNightEmblems(ctx, state, data, assets, pal, plan, tier, type) {
    var es = plan.es, egap = plan.egap, ey = plan.emblemY, x0 = plan.emblemX;
    var byKey = {};
    data.ELEMENTS.forEach(function (e) { byKey[e.key] = e; });
    var etiKey = type ? type.element : '';
    NIGHT_EMBLEM_ORDER.forEach(function (key, k) {
      var e = byKey[key];
      if (!e) return;
      var x = x0 + k * (es + egap);
      var fav = state.favorites.indexOf(key) >= 0;
      // v2：本人の診断元素は好みとして選んでいなくても固有色で最も明るく（保存値は変えない）。好きな元素はその一段下、未選択は銀灰色
      // 第53回・有償：中央の列は「好きな元素」の選択だけを示す（未選択で点灯させない）
      var P = pal.pt;
      var diag = plan.v2 && key === etiKey && !P;
      var lit = fav || diag;
      var icon = lit ? assets && assets.icons && assets.icons[key] : assets && assets.iconsGray && assets.iconsGray[key];
      if (P && !lit && imgReady(icon)) icon = tintCached(icon, P.label) || icon;   // 非選択は label 色（約 65％）
      if (REC) REC.push({ x0: x, x1: x + es, y0: ey, y1: ey + es, role: 'icon', color: '' });
      var img = lit ? assets && assets.emblems && assets.emblems[key] : assets && assets.emblemsGray && assets.emblemsGray[key];
      ctx.save();
      if (imgReady(icon)) {
        // 元素アイコン（依頼者提供）：点灯は元の色に淡い光、未点灯は淡い灰色で控えめに
        var di = es * 1.02;
        ctx.globalAlpha = P ? (lit ? 1 : 0.65) : !plan.v2 ? (lit ? 1 : 0.5) : diag ? 1 : fav ? (etiKey ? 0.66 : 0.95) : 0.56; // v2：未選択は読める銀灰色
        if (P) { if (lit) { ctx.shadowColor = rgba(e.color, 0.55); ctx.shadowBlur = Math.round(es * 0.28); } }
        else if (lit && pal.light) { if (!(etiKey && !diag)) { ctx.shadowColor = rgba(e.color, diag ? 0.32 : 0.2); ctx.shadowBlur = Math.round(es * 0.16); } }
        else if (lit && !(plan.v2 && etiKey && !diag)) { ctx.shadowColor = rgba(e.color, plan.v2 ? (diag ? 0.7 : 0.4) : 0.55); ctx.shadowBlur = Math.round(es * (plan.v2 ? (diag ? 0.34 : 0.22) : 0.3)); }
        ctx.drawImage(icon, x + es / 2 - di / 2, ey + es / 2 - di / 2, di, di);
      } else if (img && (img.naturalWidth || img.width)) {
        // 記章の絵は枠いっぱいに菱形があるので、行の高さより少し大きく描いて図形の大きさを揃える
        var d = es * 1.18;
        ctx.globalAlpha = lit ? 1 : pal.unlit;
        if (lit) { ctx.shadowColor = rgba(e.color, 0.4); ctx.shadowBlur = Math.round(es * 0.14); }
        ctx.drawImage(img, x + es / 2 - d / 2, ey + es / 2 - d / 2, d, d);
      } else {
        ctx.strokeStyle = lit ? e.color : pal.faint; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + es / 2, ey); ctx.lineTo(x + es, ey + es / 2); ctx.lineTo(x + es / 2, ey + es); ctx.lineTo(x, ey + es / 2); ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
      if (P ? fav : key === etiKey && plan.v2) {
        // v2：本人の診断元素は、淡い局所光と細い円環で示す（好きな元素の保存値は変えない。未選択でも示す）
        var ccx = x + es / 2, ccy = ey + es / 2, rr = es * 0.74;
        ctx.save();
        var hg = ctx.createRadialGradient(ccx, ccy, es * 0.2, ccx, ccy, rr * 1.25);
        hg.addColorStop(0, rgba(e.color, 0.26)); hg.addColorStop(1, rgba(e.color, 0));
        if (!pal.light) ctx.globalCompositeOperation = 'screen'; else ctx.globalAlpha = 0.6;
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(ccx, ccy, rr * 1.25, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.strokeStyle = P ? rgba(P.title, 0.9) : pal.light ? rgba(mix(e.color, '#5c6670', 0.35), 0.8) : rgba(mix(e.color, '#e8eef2', 0.55), 0.85); ctx.lineWidth = P ? 1.4 : 1.1;   // 有償：細い外周だけ title 色
        ctx.beginPath(); ctx.arc(ccx, ccy, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (key === etiKey) {
        // ETI の判定元素：記章の下に小さな「ETI」と細い線（点灯＝好きな元素とは別の意味）
        var cy = ey + es + Math.round(es * 0.36);
        ctx.save();
        ctx.fillStyle = pal.line; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.font = 'italic 600 ' + Math.round(es * 0.28) + 'px ' + FONT_EN;
        var label = 'ETI';
        var lw = ctx.measureText(label).width + 2 * Math.round(es * 0.06);
        var sp = es * 0.06, gx = x + es / 2 - lw / 2;
        ctx.textAlign = 'left';
        fillTracked(ctx, label, gx, cy, sp);
        ctx.fillRect(x + es / 2 - es * 0.26, cy + Math.round(es * 0.1), es * 0.52, 1.5);
        ctx.restore();
      }
    });
  }

  // 夜の文字組み。左端は分割線に沿って斜めに揃え（lay.slant）、右端は lay.right。sc で全体を縮める
  function planNight(ctx, state, data, type, typeEl, typeW, lay, badgeW, sc, tier, pal, assets) {
    var ops = [], truncated = [];
    var S = function (n) { return Math.round(n * sc); };
    var X = lay.slant, R = lay.right, v2 = !!lay.v2;
    var y = S(v2 ? 122 : 108);
    var P = pal.pt || null;   // 第53回：有償テーマの役割別の色（有償の時だけ）
    // 見出し「旅人の記録 ——」
    (function (yy) {
      var hf = P ? { style: 'normal', weight: '500', family: JP, size: S(30), track: 0.18 } : { style: 'normal', weight: '500', family: JP, size: S(v2 ? 28 : 32), track: v2 ? 0.5 : 0.42 };
      ops.push(function () {
        var x = X(yy - S(30));
        if (P) {
          // 有償：label 色・明朝 30・字間 0.18em。右の罫は文字の末尾から 28 空けて X1216 まで
          ctx.save(); paidShadow(ctx, P, 'body'); REC_ROLE = 'head';
          drawLines(ctx, { lines: ['旅人の記録'], font: hf }, x, yy, 0, P.label);
          ctx.restore();
          var hw = measure(ctx, '旅人の記録', hf), hx = x + hw + S(28);
          ctx.fillStyle = rgba(P.label, 0.5); ctx.fillRect(hx, yy - S(11), Math.max(0, Math.min(1216, R - badgeW - S(20)) - hx), 1.5);
          return;
        }
        drawLines(ctx, { lines: ['旅人の記録'], font: hf }, x, yy, 0, v2 ? (pal.light ? '#3b464f' : silverOf(pal.base, 0.92)) : pal.dark ? pal.accent : pal.fg);
        var w = measure(ctx, '旅人の記録', hf);
        var lineEnd = lay.light ? SILVER_CREST.x - 92 * SILVER_CREST.s - S(18) : R - badgeW - S(20); // 白銀：紋章の手前で止める
        var len = Math.max(0, Math.min(S(220), lineEnd - (x + w + S(30))));
        ctx.fillStyle = pal.ruleStrong; ctx.fillRect(x + w + S(30), yy - S(15), len, 1.5);
      });
    })(y);
    // 名前（欧文は Cormorant の斜体、和文は明朝の太字。色は灰みの青緑）
    var name = state.name || '旅人';
    var latin = isLatin(name);
    var nf = latin ? { style: 'italic', weight: v2 ? '500' : '600', family: EN, size: S(v2 ? 232 : 178), track: v2 ? 0.01 : 0 } : { style: 'normal', weight: v2 ? '600' : '700', family: JP, size: S(v2 ? (P ? 128 : 136) : 116), track: v2 ? (P ? 0.04 : 0.06) : 0.04 };
    var nameTop = y + S(v2 ? (latin ? -8 : 24) : 26);
    var nx = X(nameTop + S(40));
    // v2：右上の紋章と称号にかからない幅（名前は最大の文字要素）
    var NR = v2 && !badgeW ? (lay.nameRight || NAME_RIGHT) : R - badgeW;
    // 有償：長い名前は字間を 0 まで詰めてから、既存の縮小・折り返し
    if (P && measure(ctx, name, nf) > NR - nx) nf = Object.assign({}, nf, { track: 0 });
    var nfit = fit(ctx, name, nf, NR - nx, S(latin ? 60 : 48), 3);
    if (nfit.truncated) truncated.push('name');
    var nlh = nfit.font.size * (latin ? 0.98 : 1.12);
    var headY = y;
    y = nameTop + nfit.font.size * (latin ? 0.74 : 0.88);
    if (v2) {
      // 長い名前（縮んで複数行）でも「旅人の記録」との間を空ける：一行目の実際の字の高さから位置を決める
      setFont(ctx, nfit.font);
      var asc = ctx.measureText(nfit.lines[0] || name).actualBoundingBoxAscent || nfit.font.size * 0.7;
      y = Math.max(y, headY + S(26) + asc);
    }
    (function (yy, f, xx) {
      ops.push(function () {
        // 名前：上はほぼ白、下へ向かって元素の色に染まる縦のグラデーション＋淡い元素色の光
        var top = yy - f.font.size * (latin ? 0.72 : 0.86), bot = yy + (f.lines.length - 1) * nlh + f.font.size * 0.08;
        if (v2) {
          // v2：白銀が主体の控えめな濃淡（上は白に近い銀、下はわずかに青みの銀。元素色はごく淡く）
          var gv = ctx.createLinearGradient(0, top, 0, bot);
          if (pal.light) {
            // 白銀：墨に近い銀灰から、下へわずかに元素色を含む深い灰へ（光らせない）
            gv.addColorStop(0, '#2a3339'); gv.addColorStop(0.55, '#3b464e'); gv.addColorStop(1, mix(pal.base, '#46525a', 0.8));
          } else {
            gv.addColorStop(0, '#f6f8f9');
            gv.addColorStop(0.55, '#dde4e9');
            gv.addColorStop(1, mix(pal.base, '#b9c6cf', 0.86));
          }
          ctx.save();
          if (P) { paidShadow(ctx, P, 'name'); REC_ROLE = 'name'; drawLines(ctx, f, xx - (latin ? 6 : 0), yy, nlh, P.name); ctx.restore(); return; }   // 有償：name 色 100％
          if (pal.light) { ctx.shadowColor = 'rgba(255,255,255,.75)'; ctx.shadowBlur = S(4); ctx.shadowOffsetY = S(1); }
          else { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = S(10); ctx.shadowOffsetY = S(2); }
          drawLines(ctx, f, xx - (latin ? 6 : 0), yy, nlh, gv);
          ctx.restore();
          return;
        }
        var g = ctx.createLinearGradient(0, top, 0, bot);
        g.addColorStop(0, '#f7fafc');
        g.addColorStop(0.45, mix(pal.base, '#ffffff', 0.72));
        g.addColorStop(1, mix(pal.base, '#ffffff', 0.28));
        ctx.save();
        ctx.shadowColor = rgba(pal.base, 0.45); ctx.shadowBlur = S(28);
        drawLines(ctx, f, xx - (latin ? 6 : 0), yy, nlh, g);
        ctx.restore();
      });
    })(y, nfit, nx);
    y += (nfit.lines.length - 1) * nlh + S(v2 ? (latin ? 40 : 48) : (latin ? 66 : 60));
    if (v2) {
      // 情報は右上の紋章（2/4 以降は称号も）より下から始める（短い名前・縮んだ長い名前でも重ならない）
      // 紋章・称号の高さより上の行は、名前と同じ右端までにする（長い名前で縮んだ時も上の余白を詰める）
      var clampY = lay.light ? 0 : tier >= 3 && type ? 322 : 250;
      var rightAt = function (yy) { return yy < clampY ? (lay.nameRight || NAME_RIGHT) : R; };
      // 名前の下の極細の区切り線
      (function (dy) { ops.push(function () { freeDivider(ctx, X(dy) - S(30), rightAt(dy), dy, pal, false); }); })(y);
      y += S(30);
    }

    // v2：キャラクタープロフィール風の文字組み（小さな欧文ラベル＋読みやすい値。セルの間に極細の縦線、行の間に極細の横線）
    if (v2) {
      var cells = [];
      if (state.oshi.length) cells.push({ label: 'OSHI', value: state.oshi.join('・'), wide: true, parts: state.oshi, sep: '・' });
      if (ageText(state)) cells.push({ label: 'AGE', value: ageText(state) });
      if (state.gender !== 'hidden') cells.push({ label: 'GENDER', value: GENDER_LABEL[state.gender] });
      if (state.mbti) cells.push({ label: 'MBTI', value: state.mbti });
      if (state.ar) cells.push({ label: 'AR', value: state.ar });
      if (state.vc !== 'hidden') cells.push({ label: 'VC', value: VC_LABEL[state.vc] });
      if (state.timeShow) cells.push({ label: 'ACTIVE HOURS', value: formatActiveTime(state.timeStart, state.timeEnd) });
      if (state.devices.length) cells.push({ label: 'PLATFORM', value: state.devices.join(' / '), wide: true, parts: state.devices, sep: ' / ' });
      if (cells.length) {
        var lf = P ? { style: 'normal', weight: '500', family: SANS, size: S(22), track: 0.12 } : { style: 'normal', weight: '600', family: SANS, size: S(14), track: 0.24 };
        var vf0 = { style: 'normal', weight: '500', family: SANS, size: S(P ? 32 : 28), track: P ? 0.02 : 0.04 };
        var pad = S(26), maxPer = 4;
        var rowsG = [], cur = [], curW = 0;
        // 行ごとの使える幅（紋章・称号の横の行は名前と同じ右端まで、その下は右端まで）。行の高さは目安 76px
        var availAt = function (ri) { var ty = y + ri * S(76); return rightAt(ty) - X(ty + S(60)); };
        var availG = availAt(0);
        cells.forEach(function (c) {
          availG = availAt(rowsG.length);
          // 長い推し・プラットフォームは幅を半分弱までにして二行で折り返す（他の項目と同じ行に並べる）
          var longest = c.parts ? Math.max.apply(null, c.parts.map(function (t) { return measure(ctx, t, vf0); })) : 0;
          c.need = Math.max(measure(ctx, c.label, lf), Math.min(measure(ctx, c.value, vf0), c.wide ? Math.min(availG * 0.6, Math.max(availG * 0.44, longest)) : availG - S(10)), S(54));
          var w = c.need + (cur.length ? pad * 2 : 0);
          if (cur.length && (cur.length >= maxPer || curW + w > availG)) {
            rowsG.push(cur); cur = []; curW = 0;
            availG = availAt(rowsG.length);
            c.need = Math.max(measure(ctx, c.label, lf), Math.min(measure(ctx, c.value, vf0), c.wide ? Math.min(availG * 0.6, Math.max(availG * 0.44, longest)) : availG - S(10)), S(54));
            w = c.need;
          }
          cur.push(c); curW += w;
        });
        if (cur.length) rowsG.push(cur);
        rowsG.forEach(function (row, ri) {
          var top = y, RR = rightAt(top - S(14)), rx0 = X(top + S(40)), avail = RR - rx0;
          var sum = row.reduce(function (a, c) { return a + c.need; }, 0) + pad * 2 * (row.length - 1);
          var k = sum > avail ? avail / sum : 1;
          var spread = Math.min(Math.max(0, avail - sum), S(48) * row.length);
          var cxp = rx0, maxLines = 1, items = [];
          // 行の中の値は同じ大きさにそろえる（入らない時は行ごと縮める）
          var vfr = { style: vf0.style, weight: vf0.weight, family: vf0.family, size: Math.max(S(21), Math.floor(vf0.size * Math.min(1, k))), track: vf0.track };
          row.forEach(function (c, ci) {
            var cw = c.need * k + spread / row.length;
            var vf = fit(ctx, c.value, vfr, cw, vfr.size, 1);
            // 二行にする時は区切り（・や /）の位置で折り返す（名前の途中で切らない）。入らなければ字を縮める
            var sepWrap = function (f) {
              // 二行の長さが釣り合う区切りを選ぶ
              var best = null, bw = Infinity;
              for (var kk = 1; kk < c.parts.length; kk++) {
                var l1 = c.parts.slice(0, kk).join(c.sep), l2 = c.parts.slice(kk).join(c.sep);
                var mw = Math.max(measure(ctx, l1, f), measure(ctx, l2, f));
                if (mw <= cw && mw < bw) { bw = mw; best = { lines: [l1, l2], font: f, truncated: false }; }
              }
              return best;
            };
            if (vf.truncated && c.wide) {
              var wr = null;
              for (var fsz = vfr.size; !wr && fsz >= S(19); fsz -= 1) {
                var ff = { style: vfr.style, weight: vfr.weight, family: vfr.family, size: fsz, track: vfr.track };
                wr = c.parts.length > 1 ? sepWrap(ff) : null;
                if (!wr && fsz <= vfr.size - S(3)) { var f2 = fit(ctx, c.value, ff, cw, fsz, 2); if (!f2.truncated) wr = f2; }
              }
              vf = wr || fit(ctx, c.value, vfr, cw, S(19), 2);
            } else if (vf.truncated) vf = fit(ctx, c.value, vfr, cw, S(20), 1);
            if (vf.truncated) truncated.push('info');
            maxLines = Math.max(maxLines, vf.lines.length);
            items.push({ x: cxp, c: c, vf: vf, div: ci ? cxp - pad : 0 });
            cxp += cw + pad * 2;
          });
          var ly = top + S(P ? 20 : 14), vy = ly + S(14) + vfr.size * 0.92, vlh = vfr.size * 1.3;
          var bottom = vy + (maxLines - 1) * vlh + S(10);
          (function (its, t, b, lyy, vyy, first, RR2) {
            ops.push(function () {
              its.forEach(function (it) {
                if (P) {
                  ctx.save(); paidShadow(ctx, P, 'body');
                  REC_ROLE = 'label'; drawLines(ctx, { lines: [it.c.label], font: lf }, it.x, lyy, 0, P.label);
                  REC_ROLE = 'value'; drawLines(ctx, it.vf, it.x, vyy, vlh, P.body);
                  ctx.restore();
                } else {
                drawLines(ctx, { lines: [it.c.label], font: lf }, it.x, lyy, 0, pal.light ? v2Silver(pal, 0.9) : silverOf(pal.base, 0.58));
                drawLines(ctx, it.vf, it.x, vyy, vlh, pal.light ? '#27323a' : '#e4eaee');
                }
                if (it.div) { ctx.fillStyle = v2Bright(pal, pal.light ? 0.32 : 0.24); ctx.fillRect(Math.round(it.div), t - S(2), 1, b - t + S(2)); }
              });
              if (!first) { var x0r = its[0].x; ctx.fillStyle = v2Bright(pal, pal.light ? 0.2 : 0.14); ctx.fillRect(Math.round(x0r), Math.round(t - S(14)), Math.round(RR2 - x0r), 1); }
            });
          })(items, top, bottom, ly, vy, ri === 0, RR);
          y = bottom + S(28);
        });
        y = Math.max(y, clampY);
        (function (dy) { ops.push(function () { freeDivider(ctx, X(dy) - S(30), R, dy, pal, false); }); })(y - S(4));
        y += S(26);
      }
      y = Math.max(y, clampY);
    }
    // 3列の情報（列の間に細い縦線）
    // 1列目：推し（名前のすぐ下に置く）→ 性別（本人が公開を選んだ時だけ）
    var colRows = [[], [], []];
    if (v2) colRows = null;
    if (!v2) {
    var oshiText = state.oshi.length ? '推し：' + state.oshi.join('・') : '';
    var oshiWide = false;
    var info = function (size) { return { style: 'normal', weight: '400', family: SANS, size: size, track: 0.04 }; };
    if (oshiText) {
      if (measure(ctx, oshiText, info(S(32))) > S(290) * 2) oshiWide = true;
      else colRows[0].push({ text: oshiText, lines: 2 });
    }
    if (ageText(state)) colRows[0].push('年齢：' + ageText(state));
    if (state.gender !== 'hidden') colRows[0].push('性別：' + GENDER_LABEL[state.gender]);
    if (state.mbti) colRows[0].push('MBTI：' + state.mbti);
    if (state.ar) colRows[1].push('AR ' + state.ar);
    if (state.timeShow) colRows[1].push(formatActiveTime(state.timeStart, state.timeEnd));
    if (state.devices.length) colRows[1].push({ text: state.devices.join(' / '), lines: 2 });
    if (state.vc !== 'hidden') colRows[2].push('VC：' + VC_LABEL[state.vc]);
    // v2：武器・国家・属性の羅列と ETI の段階ラベルはカードに出さない（診断の詳細は既存の導線から）
    if (type && !v2) {
      colRows[2].push(typeEl.ja + ' × ' + typeW.ja);
      if (tier >= 3) colRows[2].push('ETI ' + (tier >= 6 ? '完全解析' : tier >= 5 ? '解析' : '診断連携'));
    }
    // 長い推しは、表の上（名前のすぐ下）に全幅で置く
    if (oshiWide) {
      var ox = X(y);
      var of = fit(ctx, oshiText, info(S(31)), R - ox, S(22), 2);
      if (of.truncated) truncated.push('oshi');
      var olh = of.font.size * 1.42;
      (function (yy, f, xx) { ops.push(function () { drawInfoLines(ctx, f, xx, yy, olh, pal.body, pal.faint); }); })(y + of.font.size - S(6), of, ox);
      y += of.font.size + (of.lines.length - 1) * olh + S(30);
    }
    var cols = colRows.map(function (r, k) { return { rows: r, k: k }; }).filter(function (c) { return c.rows.length; });
    if (cols.length) {
      var gap = S(v2 ? 40 : 30);
      var top = y;
      var x0 = X(top);
      var avail = R - x0 - gap * 2 * (cols.length - 1);
      var fs0 = S(v2 ? 27 : 33), fs = fs0;
      cols.forEach(function (c) {
        c.need = S(100);
        c.rows.forEach(function (row) {
          var w = typeof row === 'string' ? measure(ctx, row, info(fs0)) : Math.min(measure(ctx, row.text, info(fs0)), S(290));
          c.need = Math.max(c.need, w);
        });
      });
      var needSum = cols.reduce(function (a, c) { return a + c.need; }, 0);
      if (needSum > avail) fs = Math.max(S(22), Math.floor(fs0 * avail / needSum));
      var extra = Math.max(0, avail - needSum * fs / fs0);
      // 余りは列の間ではなく右側に残す（モックは情報の塊が左に締まっている）。ただし最大 60px までは列に配る
      var spread = Math.min(extra, S(60) * cols.length);
      cols.forEach(function (c) { c.w = c.need * fs / fs0 + spread / cols.length; });
      cols.forEach(function (c) {
        c.rows.forEach(function (row) {
          if (typeof row !== 'string') return;
          fs = Math.min(fs, fit(ctx, row, info(fs), c.w, S(22), 1).font.size);
        });
      });
      var lh = Math.round(fs * (v2 ? 1.45 : 1.62));
      var maxBottom = top;
      var cx = x0;
      var dividers = [];
      cols.forEach(function (c, ci) {
        var cy = top + fs;
        c.rows.forEach(function (row) {
          var text = typeof row === 'string' ? row : row.text;
          var ml = typeof row === 'string' ? 1 : row.lines;
          var f = fit(ctx, text, info(fs), c.w, ml > 1 ? fs : S(22), ml);
          // 二行でも入らなければ、字を縮めてから二行に収める
          if (f.truncated && ml > 1) f = fit(ctx, text, info(fs), c.w, S(20), ml);
          if (f.truncated) truncated.push('info');
          (function (yy, ff, xx) { ops.push(function () { drawInfoLines(ctx, ff, xx, yy, ff.font.size * 1.36, pal.body, pal.faint); }); })(cy, f, cx);
          cy += lh + (f.lines.length - 1) * f.font.size * 1.36;
        });
        maxBottom = Math.max(maxBottom, cy - lh + S(14));
        if (ci < cols.length - 1) dividers.push(cx + c.w + gap);
        cx += c.w + gap * 2;
      });
      (function (t, b) {
        ops.push(function () {
          ctx.fillStyle = pal.ruleStrong;
          dividers.forEach(function (dx) { ctx.globalAlpha = 0.45; ctx.fillRect(Math.round(dx), t - S(6), 1, b - t + S(6)); });
          ctx.globalAlpha = 1;
        });
      })(top, maxBottom);
      if (v2) {
        // 情報と記章の間：中央に菱形の星を置いた区切り線
        (function (dy) { ops.push(function () { freeDivider(ctx, X(dy) - S(30), R, dy, pal, false); }); })(maxBottom + S(22));
        y = maxBottom + S(52);
      } else y = maxBottom + S(48);
    }
    }
    // 段階3：性格傾向の短文。段階5以上：本人同意の個別紹介（Preview 比較では見本の文）。段階0 は承認モックどおり出さない
    // v2（統合改修指示書の解放仕様）：3/6 は性格紹介を出さない（類型名とコードは紋章の下に刻む）
    if (type && tier === 3 && state.eti.keywords && !v2) {
      (function (yy, xx) {
        var f = fit(ctx, type.keywords, info(S(27)), R - xx, S(18), 1);
        if (f.truncated) truncated.push('keywords');
        ops.push(function () { drawLines(ctx, f, xx, yy, S(30), pal.muted); });
      })(y + S(24), X(y));
      y += S(54);
    }
    if (tier >= 5 && !v2) {
      (function (yy, xx) {
        ops.push(function () {
          var t = '自由な発想と柔軟な視点';
          if (v2) {
            // 5/6 の専用装飾：一文の両脇に、星から細く消えていく線
            ctx.font = '500 ' + S(30) + 'px ' + JP; ctx.textBaseline = 'alphabetic';
            var tw2 = measure(ctx, t, { style: 'normal', weight: '500', family: JP, size: S(30), track: 0.12 });
            var lx = xx + S(84);
            ctx.fillStyle = tier >= 6 ? '#eef6f2' : mix(pal.base, '#f2f6f2', 0.6);
            fillTracked(ctx, t, lx, yy, S(30) * 0.12);
            [[lx - S(18), -1], [lx + tw2 + S(18), 1]].forEach(function (e) {
              var g = ctx.createLinearGradient(e[0], 0, e[0] + e[1] * S(70), 0);
              g.addColorStop(0, silverOf(pal.base, 0.7)); g.addColorStop(1, silverOf(pal.base, 0));
              ctx.fillStyle = g; ctx.fillRect(Math.min(e[0], e[0] + e[1] * S(70)), yy - S(10), S(70), 1);
              ctx.fillStyle = rgba(mix(pal.base, '#ffffff', 0.5), 0.9); star4(ctx, e[0], yy - S(10), 4, 7);
            });
            return;
          }
          ctx.font = '500 ' + S(30) + 'px ' + JP; ctx.fillStyle = pal.accent;
          var w = ctx.measureText(t).width;
          ctx.fillText(t, xx + S(70), yy);
          ctx.globalAlpha = 0.6;
          ctx.fillRect(xx, yy - S(10), S(54), 2); ctx.fillRect(xx + S(86) + w, yy - S(10), S(54), 2);
          ctx.globalAlpha = 1;
        });
      })(y + S(28), X(y));
      y += S(54);
    }
    // 記章の行（7つ。行の幅は残りの幅に合わせる）
    var emblemY = y;
    var emblemX = X(y);
    var es = S(v2 ? 58 : 82), egap = S(v2 ? 36 : 24);
    var rowW = R - emblemX - (tier >= 3 && !v2 ? 6 * 32 + 96 + 20 : 0);
    if (v2) egap = Math.max(S(24), Math.min(S(62), Math.floor((rowW - 7 * es) / 6)));
    if (7 * es + 6 * egap > rowW) { var per = rowW / 7; es = Math.max(40, Math.round(per * 0.72)); egap = Math.max(6, Math.round(per - es)); }
    y += es + (v2 ? S(36) : (type ? S(60) : S(40)));
    // v2・3/4 以降：本人同意済みの性格紹介（7元素とタグの間。両脇に極細の縦線。Preview 比較では見本の文）
    if (v2 && tier >= 5 && P) {
      // 第53回・有償：明朝 38・600・字間 0.055em・body 色。細い縦線は文字から 20 離し、全体を X1480 までに収める。
      //   入らなければ意味の切れ目で 2 行まで（縦線は左だけ）
      (function (yy, xx) {
        var pt = '自由な発想と柔軟な視点';
        var tx0 = xx + S(30), maxW = Math.min(1480, R) - S(20) - tx0;
        var pf = fit(ctx, pt, { style: 'normal', weight: '600', family: JP, size: S(38), track: 0.055 }, maxW, S(38), 1);
        if (pf.truncated) pf = fit(ctx, pt, { style: 'normal', weight: '600', family: JP, size: S(38), track: 0.055 }, maxW, S(30), 2);
        if (pf.truncated) truncated.push('intro');
        var plh = pf.font.size * 1.4, two = pf.lines.length > 1;
        ops.push(function () {
          var w = measure(ctx, pf.lines[0], pf.font);
          ctx.save(); paidShadow(ctx, P, 'body'); REC_ROLE = 'body';
          drawLines(ctx, pf, tx0, yy, plh, P.body);
          ctx.restore();
          ctx.fillStyle = rgba(P.label, 0.6);
          var bh = pf.font.size * 0.9 + (two ? plh : 0);
          ctx.fillRect(Math.round(tx0 - S(20)), yy - pf.font.size * 0.82, 1, bh);
          if (!two) ctx.fillRect(Math.round(tx0 + w + S(20)), yy - pf.font.size * 0.82, 1, bh);
        });
        y += pf.font.size + (two ? plh : 0) + S(24);
      })(y + S(34), X(y));
    } else if (v2 && tier >= 5) {
      (function (yy, xx) {
        var pt = '自由な発想と柔軟な視点';
        var pf = fit(ctx, pt, { style: 'normal', weight: '500', family: JP, size: S(30), track: 0.3 }, R - xx - S(60), S(20), 1);
        if (pf.truncated) truncated.push('intro');
        ops.push(function () {
          var w = measure(ctx, pf.lines[0], pf.font);
          var ic = pal.light ? '#2c373f' : '#e6ecef';
          ctx.fillStyle = ic;
          drawLines(ctx, pf, xx + S(30), yy, 0, ic);
          ctx.fillStyle = v2Bright(pal, 0.55);
          ctx.fillRect(Math.round(xx + S(8)), yy - pf.font.size * 0.82, 1, pf.font.size * 0.9);
          ctx.fillRect(Math.round(xx + S(30) + w + S(22)), yy - pf.font.size * 0.82, 1, pf.font.size * 0.9);
        });
        y += pf.font.size + S(24);
      })(y + S(30), X(y));
    }
    // タグ（間隔を広く。色は本文より一段控えめ）
    if (state.tags.length) {
      var tx2 = X(y);
      var tsep = P ? '\u3000' : '　 ';
      var tagText = state.tags.map(function (t) { return '#' + t; }).join(tsep);
      var tfont = P ? { style: 'normal', weight: '600', family: SANS, size: S(32), track: 0.02, sep: tsep } : { style: 'normal', weight: '400', family: SANS, size: S(v2 ? 25 : 29), track: v2 ? 0.08 : 0.06, sep: '　 ' };
      var tf = P ? fit(ctx, tagText, tfont, R - tx2, S(32), 2) : null;   // 有償：字を縮める前に 2 行まで（タグの途中では切らない）
      if (!tf || tf.truncated) tf = fit(ctx, tagText, tfont, R - tx2, S(20), 2);
      if (tf.truncated) truncated.push('tags');
      (function (yy, f, xx) { ops.push(function () {
        if (P) { ctx.save(); paidShadow(ctx, P, 'body'); REC_ROLE = 'tag'; drawLines(ctx, f, xx, yy, f.font.size * 1.45, P.tag); ctx.restore(); return; }   // 有償：tag 色
        drawLines(ctx, f, xx, yy, f.font.size * 1.45, pal.muted);
      }); })(y + tf.font.size, tf, tx2);
      y += tf.font.size + (tf.lines.length - 1) * tf.font.size * 1.45 + S(24);
    }
    // 第35回：戦闘スタイルは通常タグとは別枠（3つまで）。紋章付きの細い枠のチップを一列に
    var bts = (state.battle || []).filter(function (b) { return BATTLE_INFO[b]; }).slice(0, BATTLE_MAX);
    if (bts.length) {
      (function () {
        var bx = X(y + S(20)), avail = R - bx, size = S(v2 ? 21 : 24), ic = Math.round(size * 1.25), pad = Math.round(size * 0.62), gap = Math.round(size * 0.55), hgt = Math.round(size * 2.05);
        var font = { style: 'normal', weight: '500', family: JP, size: size, track: 0.06 };
        var widths = function (f) { return bts.map(function (b) { return pad + ic + Math.round(f.size * 0.4) + measure(ctx, BATTLE_INFO[b][0], f) + pad; }); };
        var ws = widths(font), total = function () { return ws.reduce(function (a, w) { return a + w; }, 0) + gap * (ws.length - 1); };
        while (total() > avail && font.size > S(16)) { font = Object.assign({}, font, { size: font.size - 1 }); ws = widths(font); }
        if (total() > avail) truncated.push('battle');
        var yy = y, xx = bx;
        ops.push(function () {
          var x0 = xx;
          bts.forEach(function (b, n) {
            var info = BATTLE_INFO[b], col = pal.light ? info[2] : info[1], w = ws[n];
            if (x0 + w > R + 1) return;
            ctx.save();
            ctx.globalAlpha = pal.light ? 0.85 : 0.75; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, S(1.4));
            roundRectPath(ctx, x0 + 0.5, yy + 0.5, w - 1, hgt - 1, hgt / 2); ctx.stroke();
            if (P) { ctx.globalAlpha = 0.62; ctx.fillStyle = P.shadow; ctx.fill(); }   // 有償：チップの内側だけ影の色で沈める（明るい背景でも文字が読める）
            ctx.globalAlpha = pal.light ? 0.07 : 0.1; ctx.fillStyle = col; ctx.fill();
            ctx.restore();
            var img = assets && assets.battle && assets.battle[b], tint = img && imgReady(img) ? tintCached(img, col) : null;
            if (tint) ctx.drawImage(tint, x0 + pad, yy + (hgt - ic) / 2, ic, ic);
            else { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 + pad + ic / 2, yy + hgt / 2, ic * 0.22, 0, Math.PI * 2); ctx.fill(); }
            REC_ROLE = 'battle';
            drawLines(ctx, { lines: [info[0]], font: font }, x0 + pad + ic + Math.round(font.size * 0.4), yy + hgt / 2 + font.size * 0.36, 0, P ? P.body : pal.light ? '#2f3a42' : '#dfe7ec');
            x0 += w + gap;
          });
        });
        y += hgt + S(8);   // 最後の列なので下の余白は小さく
      })();
    }
    var textBottom = y;
    // ひとこと（下端に固定。全幅の細い罫線と、分割線と同じ傾きの斜線）
    if (state.bio) {
      var bioText = state.bio.split('\n').join(' ');
      var baseY = H - S(v2 ? 155 : 62);
      var slashX = X(baseY - S(20));
      var bx = slashX + S(v2 ? 56 : 46);
      var BR = v2 ? lay.bioRight : R;
      // 段階5以上は、ひとことの行の右端に星座を置く（承認見本の 5/6・6/6）
      var starW = tier >= 5 && !v2 ? S(300) : 0;
      var bfont = P ? { style: 'normal', weight: '500', family: SANS, size: S(34), track: 0.025 } : { style: 'normal', weight: '500', family: JP, size: S(v2 ? 34 : 42), track: v2 ? 0.18 : 0.1 };
      var bf = P ? fit(ctx, bioText, bfont, BR - bx - starW, S(34), 3) : null;   // 有償：字を縮める前に 3 行まで折り返す
      if (!bf || bf.truncated) bf = fit(ctx, bioText, bfont, BR - bx - starW, S(24), 3);
      if (bf.truncated) truncated.push('bio');
      var blh = P ? bf.font.size * 52 / 34 : bf.font.size * 1.4;
      var bh = bf.font.size + (bf.lines.length - 1) * blh;
      var by = baseY - (bf.lines.length - 1) * blh;
      var ruleY = by - bf.font.size - S(34);
      ops.push(function () {
        var rx = X(ruleY) - S(30);
        if (v2) freeDivider(ctx, rx, BR + S(40), ruleY, pal, false);
        else { ctx.fillStyle = pal.rule; ctx.fillRect(rx, ruleY, R - rx, 1.5); }
        var h = bf.font.size * 1.02, slope = (NIGHT_TOP - NIGHT_BOTTOM) / H, top = by - bf.font.size * 0.86;
        ctx.fillStyle = pal.line;
        ctx.beginPath();
        ctx.moveTo(slashX + h * slope, top); ctx.lineTo(slashX + h * slope + S(7), top);
        ctx.lineTo(slashX + S(7), top + h); ctx.lineTo(slashX, top + h); ctx.closePath(); ctx.fill();
        if (P) { ctx.save(); paidShadow(ctx, P, 'body'); REC_ROLE = 'bio'; drawLines(ctx, bf, bx, by, blh, P.body); ctx.restore(); }   // 有償：body 色
        else drawLines(ctx, bf, bx, by, blh, pal.body);
      });
      return { ops: ops, truncated: truncated, bottom: textBottom + bh + S(58), emblemY: emblemY, emblemX: emblemX, es: es, egap: egap, scale: sc, starRowY: tier >= 5 ? baseY - bf.font.size * 0.36 : 0, starR: BR, v2: v2 };
    }
    return { ops: ops, truncated: truncated, bottom: textBottom, emblemY: emblemY, emblemX: emblemX, es: es, egap: egap, scale: sc, v2: v2 };
  }

  // 文字の配置を計画する（描く関数の列と、使った高さ）。sc で全体を縮める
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
    if (ageText(state)) colRows[0].push('年齢：' + ageText(state));
    if (state.gender !== 'hidden') colRows[0].push('性別：' + GENDER_LABEL[state.gender]);
    if (state.mbti) colRows[0].push('MBTI：' + state.mbti);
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
      if (tier >= 3) colRows[2].push('ETI ' + (tier >= 6 ? '完全解析' : tier >= 5 ? '解析' : '診断連携'));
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
  // 単色のアイコンを、形はそのままで別の色に塗り替える（夜の未点灯の元素）
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, h / 2, w / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  var tintCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function tintCached(img, color) {
    if (!tintCache) return tintIcon(img, color);
    var m = tintCache.get(img); if (!m) { m = {}; tintCache.set(img, m); }
    return m[color] || (m[color] = tintIcon(img, color));
  }
  function tintIcon(img, color) {
    if (typeof document === 'undefined' || !img) return null;
    var c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    return c;
  }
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
    W: W, H: H, THEMES: THEMES, THEME_LABEL: THEME_LABEL, GENDER_LABEL: GENDER_LABEL, MBTI_TYPES: MBTI_TYPES, AGE_DECADES: AGE_DECADES, AGE_MIN: AGE_MIN, AGE_MAX: AGE_MAX, ageText: ageText, VC_LABEL: VC_LABEL, DEVICES: DEVICES, TIERS: TIERS, crestState: crestState, crestBox: crestBox, markSrc: markSrc, MARK_ELEMENTS: MARK_ELEMENTS,
    graphemes: graphemes, cleanText: cleanText, textLength: textLength, formatActiveTime: formatActiveTime, parseTime: parseTime,
    defaultState: defaultState, sampleState: sampleState, normalizeState: normalizeState, shareText: shareText, visibleItems: visibleItems,
    BATTLE_IDS: BATTLE_IDS, BATTLE_MAX: BATTLE_MAX, BATTLE_KEEP: BATTLE_KEEP, BATTLE_INFO: BATTLE_INFO, ETI_SELF_SELECT: ETI_SELF_SELECT, NIGHT_FREE_V2: NIGHT_FREE_V2, freeV2: freeV2, SILVER_FREE_V2: SILVER_FREE_V2, SILVER_WINDOW: SILVER_WINDOW, SILVER_CREST: SILVER_CREST, silverV2: silverV2, silverStageKey: silverStageKey, cardStage: cardStage, tintIcon: tintIcon, accentElement: accentElement, palette: palette, imageRect: imageRect, layoutFor: layoutFor, mix: mix,
    draw: draw, grayEmblem: grayEmblem, PAID_THEMES: PAID_THEMES, PAID_ORDER: PAID_ORDER, paidSrc: paidSrc, PAID_TEXT: PAID_TEXT, PAID_SHADE: PAID_SHADE, PAID_SHADE_BOOST: PAID_SHADE_BOOST, PAID_SIG_RIGHT: PAID_SIG_RIGHT,
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.TravelerCard = API;
})(typeof window !== 'undefined' ? window : globalThis);
