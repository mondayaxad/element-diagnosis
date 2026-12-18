// 交流A案（2026-12-18 指示書 §6）：4つのまとまり・7行の編集・カードの VC との統合・旧設定の推し・保存の差分
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = read('js/seien-app.js');
const share = read('lib/starconnect-share.mjs');
const slice = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, a); return app.slice(i, j); };
const set = (s, x) => { const r = C.setInteraction(s, 'B', 'B', x); assert.equal(r.ok, true, JSON.stringify(x)); return r.state; };
const groupsOf = (s, viewer) => C.interactionGroups(C.publicProfile(s, 'B', viewer));
const flat = (ig) => ig.groups.map((g) => g.k + ':' + g.chips.join('|'));
const EXAMPLE = { welcome: { follow: 'yes', multi: 'yes', same: 'yes', tame: 'yes', dm: 'later', vc: 'no' }, care: ['ネタバレ', 'リーク情報', '無理な誘い'] };

test('IA-01 画像の左の例：4つのまとまり（気軽にどうぞ・条件・希望あり・控えてほしいこと・配慮してほしいこと）。文章では出さない', () => {
  const ig = C.interactionGroups(EXAMPLE);
  assert.deepEqual(ig.groups.map((g) => g.title), ['気軽にどうぞ', '条件・希望あり', '控えてほしいこと', '配慮してほしいこと']);
  assert.deepEqual(flat(ig), ['open:無言フォロー|タメ口|マルチ|同担', 'cond:DM：仲良くなってから', 'avoid:VCなし', 'care:ネタバレ|リーク情報|無理な誘い']);
  // 文章の形（「DMは仲良くなってから。」など）は表示に使わない
  assert.doesNotMatch(share, /w\.notes|vcLine|welcomeGroups/);
  assert.doesNotMatch(slice('  SEC.welcome = function', '  function readWel('), /welcomeGroups|welcomeSummary|wg-notes/);
});

test('IA-02 編集シート：すべて任意・7行は閉じた状態・押した行だけ開く・1回押すと選んで閉じる・未設定で外せる', () => {
  assert.deepEqual(C.WELCOME_EDIT_KEYS, ['follow', 'dm', 'tame', 'multi', 'vc', 'same', 'other']);
  assert.deepEqual(C.WELCOME_EDIT_KEYS.map((k) => C.WELCOME_OPTS[k].label), ['無言フォロー', 'DM', 'タメ口', 'マルチ', 'VC', '同担', '他担']);
  assert.deepEqual(C.WELCOME_OPTS.vc.opts, { yes: '歓迎', later: '仲良くなってから', listen: '聞き専', no: 'なし' });
  assert.deepEqual(C.WELCOME_OPTS.same.opts, { yes: '歓迎', care: '配慮希望' });
  const ed = slice('  function interactionEditor() {', '  function welPayload() {');
  assert.match(ed, /交流を編集/); assert.match(ed, /すべて任意です。/); assert.match(ed, /UI\.welOpen = ''/);
  assert.match(ed, /concat\(\[''\]\)/); assert.match(ed, /'未設定'/); assert.match(ed, /aria-expanded/); assert.match(ed, /role="radio"/);
  assert.match(ed, /配慮してほしいこと/); assert.match(ed, /その他・表示の設定/); assert.match(ed, /表示する見出し/); assert.match(ed, /交流したい相手/); assert.match(ed, /交流についての補足/);
  assert.match(app, /a === 'wel-pick'\) \{[^\n]*UI\.welOpen = '';/);   // 選んだら閉じる
  assert.match(app, /a === 'wel-row'\) \{[^\n]*UI\.welOpen = UI\.welOpen === wk2 \? '' : wk2;/);   // 一度に開くのは1行だけ
  // 変えていなければ通信しない・二重送信を防ぐ・失敗したら下書きを残す
  const sub = slice("} else if (f.id === 'welForm') {", "} else if (f.id === 'sharedForm') {");
  assert.match(sub, /if \(UI\.welBusy \|\| !UI\.welDraft\) return;/);
  assert.match(sub, /!Object\.keys\(wpl\.x\)\.length && wpl\.genderPref === null\) \{[^}]*変更はありません/);
  assert.match(sub, /else \{ welPaint\(\); toast\(errText\(rw\.error\)\); \}/);
});

test('IA-03 すべての選択肢が保存→表示まで往復する。未設定は出ない。同担と他担は同時に選べる。配慮8件・見出し4つ', () => {
  let s = fresh(); s.people.B.vc = ''; s.people.B.genderPref = '';
  s = set(s, { welcome: Object.fromEntries(C.WELCOME_KEYS.map((k) => [k, ''])), care: [], careNote: '', note: '' });
  assert.equal(groupsOf(s, 'A').groups.length, 0);   // 未設定は何も言わない
  for (const k of C.WELCOME_EDIT_KEYS) {
    for (const v of Object.keys(C.WELCOME_OPTS[k].opts)) {
      const s2 = set(s, { welcome: { [k]: v } });
      assert.equal(s2.people.B.welcome[k], v);
      const ig = groupsOf(s2, 'A');
      assert.equal(ig.groups.reduce((n, g) => n + g.chips.length, 0), 1, k + '=' + v);
      assert.ok(!flat(ig).join().includes('未設定'));
    }
  }
  const both = groupsOf(set(s, { welcome: { same: 'yes', other: 'care' } }), 'A');
  assert.deepEqual(flat(both), ['open:同担', 'cond:他担：配慮希望']);
  const all = set(s, { care: C.CARE_OPTS.slice() });
  assert.deepEqual(groupsOf(all, 'A').groups[0].chips, C.CARE_OPTS);
  for (const c of C.CARE_OPTS) assert.deepEqual(groupsOf(set(s, { care: [c] }), 'A').groups[0].chips, [c]);
  assert.equal(groupsOf(set(all, { care: [] }), 'A').groups.length, 0);
  assert.equal(C.setInteraction(s, 'B', 'B', { care: ['いたずら'] }).error, 'care');
  assert.deepEqual(C.CARE_TITLES, ['配慮してほしいこと', '苦手なこと', '苦手なこと・配慮してほしいこと', '地雷']);
  for (const t of C.CARE_TITLES) assert.equal(groupsOf(set(all, { careTitle: t }), 'A').groups[0].title, t);
  assert.equal(C.setInteraction(s, 'B', 'B', { careTitle: 'NG' }).error, 'care');
  assert.equal(C.setInteraction(s, 'A', 'B', { welcome: { dm: 'yes' } }).error, 'forbidden');
});

test('IA-04 VC：カードの設定と交流の設定を合わせて1つだけ。矛盾する時は控えめな方。歓迎とは言わない', () => {
  const T = {
    '': { '': null, yes: ['open', 'VC'], later: ['cond', 'VC：仲良くなってから'], listen: ['cond', 'VC：聞き専'], no: ['avoid', 'VCなし'] },
    'VC 可': { '': ['cond', 'VC可'], yes: ['open', 'VC'], later: ['cond', 'VC：仲良くなってから'], listen: ['cond', 'VC：聞き専'], no: ['avoid', 'VCなし'] },
    'VC 時々': { '': ['cond', 'VC：時々'], yes: ['cond', 'VC：時々'], later: ['cond', 'VC：時々・仲良くなってから'], listen: ['cond', 'VC：聞き専'], no: ['avoid', 'VCなし'] },
    'VC 聞き専': { '': ['cond', 'VC：聞き専'], yes: ['cond', 'VC：聞き専'], later: ['cond', 'VC：聞き専・仲良くなってから'], listen: ['cond', 'VC：聞き専'], no: ['avoid', 'VCなし'] },
    'VC なし': { '': ['avoid', 'VCなし'], yes: ['avoid', 'VCなし'], later: ['avoid', 'VCなし'], listen: ['avoid', 'VCなし'], no: ['avoid', 'VCなし'] },
  };
  for (const card of Object.keys(T)) for (const wv of Object.keys(T[card])) {
    assert.deepEqual(C.vcMerged(card, wv), T[card][wv], card + '×' + wv);
    const ig = C.interactionGroups({ vc: card, welcome: { vc: wv } });
    const vcChips = ig.groups.flatMap((g) => g.chips.filter((c) => /^VC/.test(c)));
    assert.ok(vcChips.length <= 1, card + '×' + wv);   // 二重に出さない
    if (card && card !== 'VC 可') assert.ok(!ig.groups.some((g) => g.k === 'open' && g.chips.includes('VC')));   // 矛盾に歓迎のタグを付けない
  }
  // 本人だけの案内（入力は変えない）。矛盾しない時は出さない
  assert.match(C.vcConflict('VC なし', 'yes'), /旅のVC設定：なし/);
  assert.equal(C.vcConflict('VC 可', 'yes'), ''); assert.equal(C.vcConflict('', 'yes'), ''); assert.equal(C.vcConflict('VC なし', 'no'), '');
  assert.match(slice('  SEC.welcome = function', '  function readWel('), /if \(o\.own && !UI\.previewAs\) \{ var hint = C\.vcConflict/);
  assert.doesNotMatch(share, /vcConflict/);   // 公開ページには出さない
});

test('IA-05 旧設定（推し）・混在・補足と自己紹介・保存済みの見出し・交流したい相手：変えていない値は失わない', () => {
  assert.deepEqual(flat(C.interactionGroups({ welcome: { oshi: 'same' } })), ['open:同担']);
  assert.deepEqual(flat(C.interactionGroups({ welcome: { oshi: 'other' } })), ['open:他担']);
  assert.deepEqual(flat(C.interactionGroups({ welcome: { oshi: 'care' } })), ['cond:推しの話：配慮希望']);
  // 新しい値と旧設定が混ざっても二重に出さない
  assert.deepEqual(flat(C.interactionGroups({ welcome: { oshi: 'same', same: 'care' } })), ['cond:同担：配慮希望']);
  assert.deepEqual(flat(C.interactionGroups({ welcome: { oshi: 'care', other: 'yes' } })), ['open:他担']);
  // 補足は名前の下の自己紹介と同じなら二度出さない。交流したい相手は小さな1行
  assert.equal(C.interactionGroups({ welcomeNote: '気軽にどうぞ', headline: '気軽にどうぞ' }).extra, '');
  assert.equal(C.interactionGroups({ welcomeNote: 'ゆっくりめが安心です', headline: '旅が好き' }).extra, 'ゆっくりめが安心です');
  assert.equal(C.interactionGroups({ genderPref: 'same' }).pref, '同性の方を希望');
  // 1項目だけ変えても、ほかの設定・旧設定・見出し・補足は残る
  let s = fresh();
  s = set(s, { welcome: { oshi: 'care', dm: 'later', vc: 'later' }, care: ['ネタバレ'], careTitle: '地雷', careNote: '長文の考察は控えめに', note: 'よろしく' });
  const before = JSON.stringify(s.people.B);
  const s2 = set(s, { welcome: { tame: 'yes' } });
  const b = s2.people.B;
  assert.equal(b.welcome.tame, 'yes'); assert.equal(b.welcome.oshi, 'care'); assert.equal(b.welcome.dm, 'later'); assert.equal(b.careTitle, '地雷');
  assert.deepEqual(b.care, ['ネタバレ']); assert.equal(b.careNote, '長文の考察は控えめに'); assert.equal(b.welcomeNote, 'よろしく');
  const same = Object.assign({}, set(s, {}).people.B, { publicVersion: JSON.parse(before).publicVersion });
  assert.equal(JSON.stringify(same), before);   // 何も変えなければ内容は変わらない（編集シートはそもそも送らない）
  // 保存済みの見出しは読み込みで変えない。空の時だけ新しい初期値
  assert.match(read('js/seien-core.js'), /q\.careTitle = CARE_TITLES\.indexOf\(q\.careTitle\) >= 0 \? q\.careTitle : CARE_TITLES\[0\];/);
  assert.equal(C.interactionGroups({ care: ['ネタバレ'], careTitle: '' }).groups[0].title, '配慮してほしいこと');
  // 編集で同担・他担を変えた時だけ旧設定を移す（他方の旧設定は明示の値として残す）
  const pl = slice('  function welPayload() {', '  function welList(p) {');
  assert.match(pl, /\('same' in wd \|\| 'other' in wd\) && \(ow\.oshi === 'same' \|\| ow\.oshi === 'other'\)/);
  assert.match(pl, /if \(ow\.oshi === 'same' && !\('same' in wd\) && !ow\.same\) wd\.same = 'yes';/);
  assert.match(pl, /if \(d\.careTitle !== o\.careTitle\) x\.careTitle = d\.careTitle;/);   // 見出しは変えた時だけ送る
});

test('IA-06 本人・公開確認・相手・未ログイン（/t/）で同じまとまり・同じ言葉・同じ順', async () => {
  let s = fresh();
  s = set(s, EXAMPLE);
  const own = C.interactionGroups(C.publicProfile(s, 'B', 'B'));
  for (const v of ['A', null]) assert.deepEqual(groupsOf(s, v), own, String(v));
  const { publicView, renderPublicProfile } = await import('../lib/starconnect-share.mjs');
  const pp = C.publicProfile(s, 'B', null);
  const v = publicView(Object.assign({}, pp, { blocks: (pp.blocks || []).concat(['welcome']) }), { slug: 'sc-test0000', public_version: 1 });
  assert.deepEqual(v.interaction, C.interactionGroups(Object.assign({}, pp)));
  const html = renderPublicProfile(Object.assign(v, { reactions: {}, reactVis: C.reactVisOf({}) }), 'https://example.com');
  const order = ['気軽にどうぞ', '条件・希望あり', '控えてほしいこと', '配慮してほしいこと'].map((t) => html.indexOf('<span>' + t + '</span>'));
  assert.ok(order.every((i) => i > 0)); assert.deepEqual(order, [...order].sort((a, b) => a - b));
  for (const c of ['DM：仲良くなってから', 'VCなし', 'リーク情報']) assert.ok(html.includes('<li>' + c + '</li>'), c);
  // 交流の内容は X の投稿文・OGP の説明には入れない
  const og = (html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '';
  assert.doesNotMatch(og, /DM|VC|ネタバレ/);
});
