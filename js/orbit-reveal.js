// js/orbit-reveal.js（EdOrbitReveal）— 診断を終えた直後に1回だけ重ねる、結果を開く演出（元素診断・邪眼診断で共通）。
//   ・確定した結果の人物だけを受け取って描く。計算・保存・購入・計測には触れない。結果のページは、重ねる前に出来上がっている
//   ・終わり方はどれも同じ1回の end()：3.9 秒の終わり／スキップ／Esc／画像の失敗（読み込みは2秒まで）／タブを離れる／戻る／6.2 秒の上限
//   ・動きを減らす設定・表にない人物・背面のタブでは重ねない（false を返す）
(function (g) {
  'use strict';
  var d = document, HERO = { eti: '/assets/eti/top-emblem.webp', dti: '/assets/jagan/top-emblem.webp' }, LAKE = '/assets/eti/night-lake.webp';
  var LIMIT = 6200, GUARD = 450; // 「結果を見る」の連打が、そのままスキップにならないようにする
  var PHASE = { ANX: '不安', SEP: '依存', SUS: '猜疑', WDR: '撤退', IMP: '衝動', RSK: '危険志向', PSV: '固執', PRF: '完璧', HOS: '敵意', ATT: '顕示', MAN: '操作', CAL: '冷淡' };
  var warm = [], active = null;
  function table(mode) { return (g.ORBIT_CHARACTERS || {})[mode] || {}; }
  function find(mode, key) {
    var t = table(mode);
    if (Object.prototype.hasOwnProperty.call(t, key)) return key;
    for (var id in t) if (t[id].name === key) return id;
    return null;
  }
  function calm() { return !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function icon(id) { return '/assets/orbit/motifs/' + id + '.webp'; }
  function phaseSrc(k) { return '/assets/jagan/aspects/' + k + '.webp'; }
  function preload(mode, key) {
    if (calm()) return;
    var id = key ? find(mode, key) : null, list = [HERO[mode], LAKE];
    if (id) { list.push(icon(id)); (table(mode)[id].phases || []).forEach(function (k) { list.push(phaseSrc(k)); }); }
    warm = list.map(function (s) { var i = new Image(); i.src = s; return i; });
  }
  function el(tag, cls, text) { var n = d.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

  function play(mode, key, onEnd) {
    var id = find(mode, key), E = g.DiagnosisOrbit;
    if (active || !id || !E || calm() || d.hidden) return false;
    var rec = table(mode)[id], eti = mode === 'eti', t0 = performance.now(), done = false;
    var box = el('div', 'ob ob-' + mode); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '結果を開いています');
    var inner = el('div', 'ob-in'); inner.setAttribute('aria-hidden', 'true');
    var cv = el('canvas', 'ob-scene'); cv.width = cv.height = 887;
    var state = el('p', 'ob-state', eti ? '星を辿る' : '二つの光を辿る'), name = el('p', 'ob-name', 'あなたに響く星座'), lights = el('div', 'ob-lights');
    inner.append(el('p', 'ob-brand', eti ? 'ELEMENT / ETI' : 'DELUSION / DTI'), cv, state, name, lights);
    var skip = el('button', 'ob-skip', 'スキップ'); skip.type = 'button';
    box.append(inner, skip);
    function end() {
      if (done) return; done = true; active = null;
      clearTimeout(timer); E.cancel(cv);
      d.removeEventListener('keydown', keys, true); d.removeEventListener('visibilitychange', end); g.removeEventListener('pagehide', end); g.removeEventListener('popstate', end);
      d.documentElement.classList.remove('ob-lock'); box.remove();
      if (onEnd) onEnd();
    }
    function tap() {
      if (done || performance.now() - t0 <= GUARD) return;
      // 続けて押した分が、下の結果ページのボタンに届かないようにする
      var eat = function (e) { e.preventDefault(); e.stopPropagation(); };
      d.addEventListener('click', eat, true); setTimeout(function () { d.removeEventListener('click', eat, true); }, 400);
      end();
    }
    function keys(e) {
      if (e.key === 'Tab') { e.preventDefault(); return; } // 押せるのはスキップだけ
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); return; }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) tap(); }
    }
    function chip(mark, label) { var n = el('span', 'ob-chip'); n.append(mark, el('span', '', label)); lights.append(n); }
    function onState(s) {
      if (done) return;
      if (s.reveal > 0.15 && name.textContent !== rec.name) { name.textContent = rec.name; state.textContent = eti ? '最も近いキャラクター' : 'あなたのファトゥス'; }
      if (lights.childElementCount) return;
      if (eti) s.targets.forEach(function (p) { if (p.lit > 0.8) { var i = el('i', 'ob-dot'); i.style.setProperty('--c', p.color); chip(i, p.label); } });
      else if (s.reveal > 0.45) rec.phases.forEach(function (k) { var i = el('img'); i.alt = ''; i.src = phaseSrc(k); chip(i, PHASE[k]); });
    }
    active = { end: end };
    box.addEventListener('click', tap); d.addEventListener('keydown', keys, true); d.addEventListener('visibilitychange', end);
    g.addEventListener('pagehide', end); g.addEventListener('popstate', end);
    d.documentElement.classList.add('ob-lock');
    d.body.append(box); skip.focus({ preventScroll: true });
    var timer = setTimeout(end, LIMIT);
    E.play(cv, { mode: mode, record: rec, heroSrc: HERO[mode], iconSrc: icon(id), onState: onState, onComplete: end, reducedMotion: false }).catch(end);
    return true;
  }
  g.EdOrbitReveal = { play: play, preload: preload, find: find, stop: function () { if (active) active.end(); } };
})(window);
