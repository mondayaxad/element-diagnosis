/* 状態と保存。保存先はこの試作だけの sessionStorage（rrn: で始まるキー）。使えない環境ではメモリだけで動く */
var RRN = (function () {
  'use strict';
  var D = {}, mem = {}, wait = {};
  function get(k, d) { try { var v = sessionStorage.getItem('rrn:' + k); if (v !== null) return JSON.parse(v); } catch (e) { /* 使えない環境 */ } return k in mem ? mem[k] : d; }
  function set(k, v) { mem[k] = v; try { sessionStorage.setItem('rrn:' + k, JSON.stringify(v)); } catch (e) { /* メモリに残す */ } }
  function clear() { mem = {}; try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('rrn:') === 0) sessionStorage.removeItem(k); }); } catch (e) { /* なし */ } }
  var RECORDS = [
    { id: 'r1', sys: 'eti', name: '同調者', code: 'HYSW-F', parts: '水 × 片手剣', full: '水 × 片手剣 × フォンテーヌ', date: '2026.12.25', body: true, icon: 'el:hydro', mate: 'eti:anemo-16' },
    { id: 'd1', sys: 'dti', name: '縋望者', code: 'HYDP', parts: '水 × 依存', full: '水 × 依存　／　カピターノ', date: '2026.12.25', body: true, icon: 'cr:hydro', mate: 'dti:capitano' },
    { id: 'r2', sys: 'eti', name: '随風者', code: 'ANSW-M', parts: '風 × 片手剣', date: '2026.12.25', body: false, extra: true, icon: 'el:anemo' },
    { id: 'r3', sys: 'eti', name: '同調者', code: 'HYSW-F', parts: '水 × 片手剣', date: '2026.11.30', body: false, extra: true, icon: 'el:hydro' },
    { id: 'd2', sys: 'dti', name: '縋望者', code: 'HYDP', parts: '水 × 依存', date: '2026.11.30', body: false, extra: true, icon: 'cr:hydro' }
  ];
  var PRODUCTS = {
    'eti-standard': { sys: 'eti', kind: 'standard', name: '解析レポート', unit: '章', count: 6, price: '1,000', sample: 'sample-eti' },
    'eti-complete': { sys: 'eti', kind: 'complete', name: '完全解析', unit: '項目', count: 46, price: '3,000', sample: 'sample-eti-complete' },
    'dti-standard': { sys: 'dti', kind: 'standard', name: '解析レポート', unit: '章', count: 6, price: '1,000', sample: 'sample-dti' },
    'dti-complete': { sys: 'dti', kind: 'complete', name: '完全解析 DIPPER', unit: '項目', count: 23, price: '3,000', sample: 'sample-dti-complete' }
  };
  var ED = 'v1';
  function data(k, v) { D[k] = v; if (wait[k]) { wait[k].forEach(function (f) { f(v); }); delete wait[k]; } }
  // 本文は、開く権利を確かめたあとに、そのファイルだけを読み込む
  function load(key) {
    var k = 'book:' + key; if (D[k]) return Promise.resolve(D[k]);
    return new Promise(function (ok, ng) {
      if (wait[k]) { wait[k].push(ok); return; } wait[k] = [ok];
      var s = document.createElement('script'); s.src = 'fixtures/' + key + '.js'; s.onerror = function () { delete wait[k]; s.remove(); ng(new Error('load')); }; document.head.appendChild(s);
    });
  }
  var scen = function () { return get('scen', 'diagnosed'); };
  var records = function (sys) { if (scen() === 'none') return []; var many = get('many', false); return RECORDS.filter(function (r) { return (!sys || r.sys === sys) && (many || !r.extra); }); };
  var record = function (id) { return RECORDS.filter(function (r) { return r.id === id; })[0]; };
  // いま選んでいる記録。複数あって未選択なら null
  var current = function (sys) { var rs = records(sys), s = get('rec:' + sys, null); return rs.filter(function (r) { return r.id === s; })[0] || (rs.length === 1 ? rs[0] : null); };
  var key = function (rec, prod) { return rec + ':' + prod + ':' + ED; };
  var owned = function () { return scen() === 'none' ? [] : get('own', []); };
  var owns = function (rec, prod) { return owned().indexOf(key(rec, prod)) >= 0; };
  function buy(rec, prod) { var o = owned(), k = key(rec, prod); if (o.indexOf(k) < 0) { o = o.concat(k); set('own', o); } return o.length; }
  var pos = function (k) { return get('pos', {})[k] || null; };
  function savePos(k, sec, y, t, u, f, a) { var p = get('pos', {}); p[k] = { sec: sec, y: y, t: t, u: u || null, f: f || null, a: a || null }; set('pos', p); }
  var marks = function () { return get('marks', []); };
  // しおりは、記録・商品・頁・人物の組で一つ。人物のない以前のしおりは、別のものとして残す
  var markAt = function (k, sec, id, f) { return marks().findIndex(function (x) { return x.k === k && x.sec === sec && ((x.u && x.u.id) || null) === (id || null) && (x.f || null) === (f || null); }); };
  function mark(k, sec, y, title, u, f, a) { var m = marks(), i = markAt(k, sec, u && u.id, f); if (i >= 0) m.splice(i, 1); else m.unshift({ k: k, sec: sec, y: y, title: title, u: u, f: f || null, a: a || null }); set('marks', m); return i < 0; }
  function seed(s, own) {
    set('scen', s); set('own', (own || []).map(function (p) { return key(PRODUCTS[p].sys === 'eti' ? 'r1' : 'd1', p); })); set('pos', {}); set('marks', []); set('fail', s === 'error' || s === 'payfail'); set('scroll', {});
    if (s === 'owned' && !own) { set('own', [key('r1', 'eti-complete'), key('d1', 'dti-complete')]); savePos(key('r1', 'eti-complete'), 'p26', 0, 'MIRROR上位3名との交わり　イファ'); savePos(key('d1', 'dti-complete'), 'p19', 0, '付録｜反応の記録'); set('marks', [{ k: key('r1', 'eti-complete'), sec: 'p26', y: 0, title: 'MIRROR上位3名との交わり　イファ' }, { k: key('d1', 'dti-complete'), sec: 'p13', y: 0, title: '不安｜先行きへの心配' }]); }
  }
  return { D: D, data: data, load: load, get: get, set: set, clear: clear, PRODUCTS: PRODUCTS, scen: scen, records: records, record: record, current: current, key: key, owned: owned, owns: owns, buy: buy, pos: pos, savePos: savePos, marks: marks, markAt: markAt, mark: mark, seed: seed };
})();
