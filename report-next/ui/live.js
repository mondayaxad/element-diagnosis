/* 実際の診断記録で読む時の土台：store（しおり・位置）と、記録・本・目次を渡す。購入の判定はサーバーが済ませている（ここでは判定しない）。
   window.__REPORT_NEXT__ = { book（lib/report-next が作った本文）, id, back, backLabel, title } を、呼び出す側のページが先に置く */
var RRN = (function () {
  'use strict';
  var L = window.__REPORT_NEXT__, B = L.book, mem = {}, id = String(L.id || 'r').slice(0, 24), pre = 'rrn:' + id + ':';
  function get(k, d) { try { var v = sessionStorage.getItem((k === 'theme' ? 'rrn:' : pre) + k); if (v !== null) return JSON.parse(v); } catch (e) { /* 使えない環境 */ } return k in mem ? mem[k] : d; }
  function set(k, v) { mem[k] = v; try { sessionStorage.setItem((k === 'theme' ? 'rrn:' : pre) + k, JSON.stringify(v)); } catch (e) { /* メモリに残す */ } }
  var D = {}, REC = Object.assign({ id: 'me', sys: 'eti', body: true }, B.record);
  var P = { 'eti-standard': { sys: 'eti', kind: 'standard', name: '解析レポート', unit: '章', count: 6 } };
  var key = function (r, p) { return r + ':' + p; }, pos = function (k) { return get('pos', {})[k] || null; }, marks = function () { return get('marks', []); };
  var markAt = function (k, sec, who, f) { return marks().findIndex(function (x) { return x.k === k && x.sec === sec && ((x.u && x.u.id) || null) === (who || null) && (x.f || null) === (f || null); }); };
  var toc = B.pages.map(function (p) { return { n: p.n, id: p.id, group: p.group, label: p.label, sub: p.sub, tone: p.tone, faces: p.faces.map(function (f) { return { s: f.s, t: f.t }; }) }; });
  var at = pos(key('me', B.product)), first = '#/read/' + B.product + '/' + (at ? at.sec + (at.f ? '~' + at.f : '') : toc[0].id) + '/me' + (at ? '/keep' : '');
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var R = {
    WHO: B.who ? esc(B.who) : '',
    D: D, PRODUCTS: P, get: get, set: set, key: key, pos: pos, marks: marks, markAt: markAt,
    data: function (k, v) { D[k] = v; }, load: function () { return Promise.resolve(D['book:' + B.product]); },
    scen: function () { return 'owned'; }, records: function () { return [REC]; }, record: function () { return REC; }, current: function () { return REC; }, owned: function () { return [key('me', B.product)]; }, owns: function (r, p) { return p === B.product; },
    savePos: function (k, sec, y, t, u, f, a) { var p = get('pos', {}); p[k] = { sec: sec, y: y, t: t, u: u || null, f: f || null, a: a || null }; set('pos', p); },
    mark: function (k, sec, y, title, u, f, a) { var m = marks(), i = markAt(k, sec, u && u.id, f); if (i >= 0) m.splice(i, 1); else m.unshift({ k: k, sec: sec, y: y, title: title, u: u, f: f || null, a: a || null }); set('marks', m); return i < 0; },
    seed: function () { }, buy: function () { }, clear: function () { },
    LIVE: { start: first, back: L.back || '/mypage', backLabel: L.backLabel || 'マイページへ', end: function (last) { var e = document.getElementById('rn-end'); if (e) e.hidden = !last; } }
  };
  R.boot = function () { D['book:' + B.product] = { pages: B.pages, people: B.people || {} }; var t = {}; t[B.product] = toc; D.toc = t; D.scores = { eti: B.scores, dti: {} }; R.asset = function (p) { return '/report-next/' + p; }; };
  return R;
})();
