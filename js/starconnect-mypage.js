// js/starconnect-mypage.js — 星縁スターコネクト：マイページをプロフィール・私の記録・自己紹介カード・ショップ・つながり・設定のページに分ける。
//   ・旗（/api/public-config の starconnectEnabled）が true の時だけ動く。false なら今のマイページのまま（mypage.html は何も変えない）。
//   ・「私の記録」と「設定」には、今のマイページが作った HTML（記録・購入・納品・ゲスト引き継ぎ・ログイン方法）をそのまま置く。
//     ページの切り替えは hidden の付け外しだけで、要素とイベントの結線は今と同じ（docs/starconnect/PLAN.md §0・§2）。
//   ・プロフィール・つながり・相性解析は /api/starconnect（本人の access token で確かめる）。権限・規則はサーバーが決める。
//   ・GA4 などへ名前・本文・相手の ID を送らない（ページの種類だけ）。
(function () {
  'use strict';
  var CFG = window.__ED_PUBLIC_CONFIG__ || null;
  var PAGES = [
    { id: 'profile', ja: 'プロフィール', hash: '#/' },
    { id: 'records', ja: '私の記録', hash: '#/records' },
    { id: 'card', ja: 'カード', hash: '#/card' },
    { id: 'shop', ja: 'ショップ', hash: '#/shop' },
    { id: 'connections', ja: 'つながり', hash: '#/connections' },
    { id: 'settings', ja: '設定', hash: '#/settings' },
  ];
  var EL = ['炎', '水', '氷', '雷', '風', '岩', '草'];
  var PAIR_VIS_JA = { private: '非公開（初期）', companions: '旅の仲間（相互スター）だけに許可', members: 'ログインしている全会員に許可' };
  var REASON_JA = {
    private: 'この方は相性解析を公開していません。', companions_only: 'この方は、旅の仲間（相互スター）にだけ相性解析を許可しています。', unpublished: 'この方のページは公開されていません。',
    blocked: 'この方とは相性解析を行えません。', self_no_diag: '相性解析には、あなたの元素診断（最新版の100問）の記録が必要です。', subject_no_diag: 'この方の診断記録を確かめられないため、相性解析を作れません。',
    version_mismatch: '二人の診断の版が違うため、比べられません。', profile_required: '先にプロフィールを作ってください。', sales_closed: '相性解析の販売は準備中です。', owned: 'この二人の相性解析は、すでにお手元にあります。',
    not_found: '見つかりませんでした。', attempt_conflict: '処理中です。少し待ってから、もう一度お試しください。',
  };
  var ERR_JA = { limit: '今日のハートは上限に達しました（1日10人まで）。', star_limit: '今日の新しいスターは上限に達しました（1日3人まで）。', blocked: 'この方には送れません。',
    unpublished: 'この方のページは公開されていません。', mutual: '旅の仲間になったスターは取り消せません。', name: '名前を入れてください。', x_url: 'X のプロフィールは @ユーザー名 か https://x.com/… の形で入れてください。',
    consent_required: '公開範囲を変えるには、同意にチェックしてください。', no_diagnosis: '表示できる元素診断の記録がありません。', profile_required: '先にプロフィールを作ってください。' };

  function enabled() { return !!(CFG && CFG.starconnectEnabled === true); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function track(name) { try { if (typeof window.trackEvent === 'function') window.trackEvent(name, {}); } catch (e) { /* 計測できなくても続ける */ } }

  var CTX = { token: null, root: null };
  async function api(op, body) {
    var tok = CTX.token ? await CTX.token() : null;
    if (!tok) return { status: 401, j: { error: 'login_required' } };
    try {
      var res = await fetch('/api/starconnect?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body || {}) });
      var j = null; try { j = await res.json(); } catch (e) { j = null; }
      return { status: res.status, j: j || {} };
    } catch (e) { return { status: 0, j: { error: 'network' } }; }
  }
  function errText(j) { var c = j && j.error; return ERR_JA[c] || REASON_JA[c] || '保存できませんでした。時間をおいて、もう一度お試しください。'; }

  // ---------- 外枠 ----------
  var STYLE = '.sc-nav{position:sticky;top:0;z-index:20;display:flex;gap:4px;overflow-x:auto;padding:8px 0;margin:0 0 12px;background:var(--bg,#0b141c);scrollbar-width:none}' +
    '.sc-nav::-webkit-scrollbar{display:none}.sc-nav a{flex:0 0 auto;padding:8px 12px;border:1px solid rgba(255,255,255,.14);border-radius:999px;color:inherit;text-decoration:none;font-size:13px;white-space:nowrap}' +
    '.sc-nav a[aria-current="page"]{border-color:var(--accent,#c0a860);color:var(--accent,#c0a860)}' +
    '.sc-card{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;margin:0 0 12px}.sc-card h3{margin:0 0 8px;font-size:15px}' +
    '.sc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.sc-muted{opacity:.75;font-size:13px}.sc-tag{display:inline-block;padding:2px 8px;margin:2px;border:1px solid rgba(255,255,255,.2);border-radius:999px;font-size:12px}' +
    '.sc-form label{display:block;margin:10px 0 4px;font-size:13px}.sc-form input[type=text],.sc-form input[type=url],.sc-form textarea,.sc-form select{width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.04);color:inherit;font:inherit}' +
    '.sc-form .sc-checks label{display:inline-flex;gap:4px;margin:4px 10px 4px 0}.sc-dl{display:grid;grid-template-columns:7em 1fr;gap:6px 10px;margin:0}.sc-dl dt{opacity:.7;font-size:13px}.sc-dl dd{margin:0;overflow-wrap:anywhere}' +
    '.sc-msg{margin:8px 0;font-size:13px}.sc-person{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 0;border-top:1px solid rgba(255,255,255,.08)}.sc-person:first-child{border-top:0}' +
    '.sc-person b{overflow-wrap:anywhere}.sc-btn-s{padding:6px 10px;font-size:13px}';

  function navHtml() {
    return '<nav class="sc-nav" aria-label="マイページのページ">' + PAGES.map(function (p) { return '<a href="' + p.hash + '" data-sc-nav="' + p.id + '">' + p.ja + '</a>'; }).join('') + '</nav>';
  }
  // parts：mypage.html が今と同じ関数で作った HTML
  function shell(parts) {
    var P = parts || {};
    var sec = function (id, title, inner) { return '<section data-sc-page="' + id + '" hidden aria-label="' + esc(title) + '">' + inner + '</section>'; };
    return '<style>' + STYLE + '</style>' + navHtml() +
      sec('profile', 'プロフィール', '<div id="sc-profile"><p class="empty">読み込み中…</p></div>') +
      sec('records', '私の記録', (P.notes || '') + (P.archive || '') + (P.latest || '') + (P.collection || '') + titlesHtml() + (P.records || '') + '<div id="sc-pair-records"></div>' + (P.rediag || '')) +
      sec('card', '自己紹介カード', '<div id="sc-card"></div>' + (P.traveler || '')) +
      sec('shop', 'ショップ', shopHtml(P.shop || '')) +
      sec('connections', 'つながり', '<div id="sc-connections"><p class="empty">読み込み中…</p></div>') +
      sec('settings', '設定', '<div id="sc-settings"></div>' + (P.account || '')) +
      (P.sheet || '');
  }
  function titlesHtml() {
    // 仮の決定（PLAN.md §4-5）：称号の欄だけ作る。付与の規則は運営者の判断の後
    return '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">TITLES</span><span class="mp-sec-ja">称号</span></div><p class="mp-rediag-note">称号は、これからここに集まります。</p></section>';
  }
  function shopHtml(recordRows) {
    var item = function (name, price, desc, action) { return '<div class="sc-card"><h3>' + esc(name) + '　<span class="sc-muted">' + esc(price) + '</span></h3><p class="sc-muted">' + esc(desc) + '</p>' + action + '</div>'; };
    return '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">SHOP</span><span class="mp-sec-ja">ショップ</span></div>' +
      (recordRows ? '<div class="sc-card"><h3>最新の記録のレポート</h3>' + recordRows + '</div>' : '<p class="mp-rediag-note">解析レポート・完全解析は、診断の記録ごとに購入できます（私の記録）。</p>') +
      item('相性解析レポート', '¥1,000', '相手のページから購入できます。相手には、相手の視点のレポートが無料で届きます。同じ二人は一度だけ。', '<a class="mp-btn full" href="#/connections">つながりで相手を選ぶ ›</a>') +
      item('タイプ別レポート', '¥1,000', '35タイプそれぞれの読み物。', '<a class="mp-btn full" href="/type/">タイプ解説から選ぶ ›</a>') +
      item('カードテーマ', '有償7種', '自己紹介カードの背景テーマ。', '<a class="mp-btn full" href="/traveler?from=mypage">カードを開いて選ぶ ›</a>') +
      '</section>';
  }

  // ---------- ページの切り替え ----------
  function pageOf(hash) {
    var m = /^#\/([a-z]*)/.exec(hash || '');
    if (!m) return null;
    var id = m[1] || 'profile';
    return PAGES.some(function (p) { return p.id === id; }) ? id : 'profile';
  }
  var loaded = {};
  function show(id) {
    var root = CTX.root; if (!root) return;
    root.querySelectorAll('[data-sc-page]').forEach(function (s) { s.hidden = s.getAttribute('data-sc-page') !== id; });
    root.querySelectorAll('[data-sc-nav]').forEach(function (a) { if (a.getAttribute('data-sc-nav') === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    track('starconnect_page_' + id);
    if (id === 'profile' || id === 'card' || id === 'settings') loadMe();
    if (id === 'connections') loadConnections();
    // 相性解析は相手の購入で届くことがあるので、「私の記録」を開くたびに読み直す
    if (id === 'records') loadPairList();
  }
  function route() {
    var id = pageOf(location.hash);
    // #buy・#recover・#reg=・決済からの戻りは、今の処理のあと「私の記録」を開く
    if (!id) id = /^#(buy|recover|reg=)/.test(location.hash || '') || /[?&](checkout|session_id|complete|analysis)=/.test(location.search) ? 'records' : 'profile';
    show(id);
  }

  // ---------- プロフィール ----------
  var ME = null;
  async function loadMe(force) {
    if (ME && !force) { renderMe(); return; }
    var r = await api('me');
    if (r.status !== 200) { setHtml('sc-profile', '<p class="err">' + esc(errText(r.j)) + '</p>'); return; }
    ME = r.j; renderMe();
  }
  function setHtml(id, h) { var el = document.getElementById(id); if (el) el.innerHTML = h; }
  function list(a) { return (a || []).filter(Boolean).map(function (x) { return '<span class="sc-tag">' + esc(x) + '</span>'; }).join(''); }
  function renderMe() {
    var p = ME && ME.profile;
    if (!p) {
      setHtml('sc-profile', '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">STAR CONNECT</span><span class="mp-sec-ja">プロフィールを作る</span></div>' +
        '<p class="mp-rediag-copy">名前とひとことから始められます。公開するかどうかは、あとで設定で選べます（初期は非公開）。</p>' +
        '<form class="sc-form" id="sc-create"><label for="sc-c-name">名前（24文字まで）</label><input type="text" id="sc-c-name" maxlength="24" required>' +
        '<label for="sc-c-head">ひとこと（40文字まで・任意）</label><input type="text" id="sc-c-head" maxlength="40"><p class="sc-msg" id="sc-c-msg" role="status"></p>' +
        '<button type="submit" class="mp-btn full">プロフィールを作る</button></form></section>');
      setHtml('sc-card', ''); setHtml('sc-settings', '');
      var f = document.getElementById('sc-create');
      if (f) f.addEventListener('submit', async function (e) {
        e.preventDefault();
        var r = await api('save', { shared: { name: document.getElementById('sc-c-name').value, headline: document.getElementById('sc-c-head').value } });
        if (r.status === 200) { track('starconnect_profile_created'); await loadMe(true); } else setHtml('sc-c-msg', esc(errText(r.j)));
      });
      return;
    }
    var v = p.preview || {}, b = p.profile || {};
    var dl = function (k, val) { return val ? '<dt>' + esc(k) + '</dt><dd>' + val + '</dd>' : ''; };
    var links = (b.links || []).map(function (l) { return l && l.url ? '<a href="' + esc(l.url) + '" rel="noopener nofollow ugc" target="_blank">' + esc(l.label || l.url) + '</a>' : ''; }).filter(Boolean).join('<br>');
    var h = '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">PROFILE</span><span class="mp-sec-ja">' + esc(p.name) + '</span></div>' +
      (b.headline ? '<p class="mp-rediag-copy">' + esc(b.headline) + '</p>' : '') +
      '<p class="sc-muted">' + (p.published ? '公開中' + (p.listed ? '（つながりの一覧に掲載）' : '（URL を知っている人だけ）') : '非公開（あなただけが見ています）') + '</p>' +
      '<div class="sc-card"><h3>私について</h3>' + (b.about ? '<p style="white-space:pre-wrap">' + esc(b.about) + '</p>' : '<p class="sc-muted">自己紹介はまだありません。</p>') + '</div>' +
      '<div class="sc-card"><h3>原神での私</h3><dl class="sc-dl">' + dl('好きな元素', esc(b.element || '')) + dl('推し', list(b.oshi)) + dl('サーバー', esc(b.server || '')) + dl('冒険ランク', esc(b.ar || '')) +
        dl('遊び方', list(b.playstyle)) + dl('活動時間', esc(b.hours || '')) + dl('プレイ環境', esc(b.platform || '')) + dl('VC', esc(b.vc || '')) + '</dl></div>' +
      '<div class="sc-card"><h3>付き合い方</h3><dl class="sc-dl">' + dl('探している', list(b.lookingFor)) + dl('最初の連絡', esc(b.firstContact || '')) + dl('性格', list(b.personality)) + '</dl></div>' +
      '<div class="sc-card"><h3>診断から分かる私</h3>' + (v.diagnosis && v.diagnosis.label ? '<p>' + esc(v.diagnosis.label) + '</p>' : '<p class="sc-muted">表示していません。下の「編集」で、最新の元素診断のタイプを表示できます。</p>') + '</div>' +
      '<div class="sc-card"><h3>作品とリンク</h3>' + (p.xUrl ? '<p><a href="' + esc(p.xUrl) + '" rel="noopener nofollow" target="_blank">X のプロフィール</a></p>' : '<p class="sc-muted">X のプロフィールは未登録です（未登録でもハート・スターは使えます）。</p>') + (links ? '<p>' + links + '</p>' : '') + '</div>' +
      '<button type="button" class="mp-btn full" id="sc-edit-open">プロフィールを編集する</button><div id="sc-edit"></div></section>';
    setHtml('sc-profile', h);
    var eo = document.getElementById('sc-edit-open'); if (eo) eo.addEventListener('click', function () { eo.hidden = true; renderEdit(); });
    renderCard(); renderSettings();
  }
  function checks(name, options, selected) {
    return '<div class="sc-checks">' + (options || []).map(function (o) { return '<label><input type="checkbox" name="' + name + '" value="' + esc(o) + '"' + ((selected || []).indexOf(o) >= 0 ? ' checked' : '') + '>' + esc(o) + '</label>'; }).join('') + '</div>';
  }
  function select(id, options, cur, blank) {
    return '<select id="' + id + '">' + (blank ? '<option value="">（未選択）</option>' : '') + (options || []).map(function (o) { return '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
  }
  function renderEdit() {
    var p = ME.profile, b = p.profile || {}, O = p.options || {};
    var link0 = (b.links || [])[0] || {}, link1 = (b.links || [])[1] || {};
    var h = '<form class="sc-form" id="sc-edit-form">' +
      '<label for="sc-e-name">名前（24文字まで）</label><input type="text" id="sc-e-name" maxlength="24" value="' + esc(p.name) + '" required>' +
      '<label for="sc-e-head">ひとこと（40文字まで）</label><input type="text" id="sc-e-head" maxlength="40" value="' + esc(b.headline || '') + '">' +
      '<label for="sc-e-about">自己紹介（400文字まで）</label><textarea id="sc-e-about" maxlength="400" rows="5">' + esc(b.about || '') + '</textarea>' +
      '<label for="sc-e-el">好きな元素</label>' + select('sc-e-el', EL, b.element, true) +
      '<label for="sc-e-oshi">推し（「、」で区切る・8人まで）</label><input type="text" id="sc-e-oshi" value="' + esc((b.oshi || []).join('、')) + '">' +
      '<label for="sc-e-server">サーバー</label>' + select('sc-e-server', O.server, b.server, true) +
      '<label for="sc-e-ar">冒険ランク</label><input type="text" id="sc-e-ar" maxlength="30" value="' + esc(b.ar || '') + '">' +
      '<label>遊び方</label>' + checks('playstyle', O.playstyle, b.playstyle) +
      '<label for="sc-e-hours">活動時間（例：21:00–24:00）</label><input type="text" id="sc-e-hours" maxlength="30" value="' + esc(b.hours || '') + '">' +
      '<label for="sc-e-platform">プレイ環境</label><input type="text" id="sc-e-platform" maxlength="30" value="' + esc(b.platform || '') + '">' +
      '<label for="sc-e-vc">VC</label><input type="text" id="sc-e-vc" maxlength="30" value="' + esc(b.vc || '') + '">' +
      '<label>探している</label>' + checks('lookingFor', O.lookingFor, b.lookingFor) +
      '<label for="sc-e-first">最初の連絡</label>' + select('sc-e-first', O.firstContact, b.firstContact, true) +
      '<label>性格</label>' + checks('personality', O.personality, b.personality) +
      '<label for="sc-e-x">X のプロフィール（@ユーザー名 または https://x.com/…）</label><input type="text" id="sc-e-x" maxlength="60" value="' + esc(p.xUrl ? p.xUrl.replace('https://x.com/', '@') : '') + '">' +
      '<label for="sc-e-l0">リンク1（https://…）</label><input type="url" id="sc-e-l0" maxlength="200" value="' + esc(link0.url || '') + '">' +
      '<label for="sc-e-l1">リンク2（https://…）</label><input type="url" id="sc-e-l1" maxlength="200" value="' + esc(link1.url || '') + '">' +
      '<label><input type="checkbox" id="sc-e-diag"' + (p.preview && p.preview.diagnosis ? ' checked' : '') + '> 最新の元素診断のタイプをプロフィールに表示する（数値や回答は出しません）</label>' +
      '<p class="sc-msg" id="sc-e-msg" role="status"></p><button type="submit" class="mp-btn full">保存する</button></form>';
    setHtml('sc-edit', h);
    document.getElementById('sc-edit-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var val = function (id) { return document.getElementById(id).value; };
      var multi = function (n) { return Array.prototype.slice.call(document.querySelectorAll('#sc-edit-form input[name="' + n + '"]:checked')).map(function (x) { return x.value; }); };
      var links = [val('sc-e-l0'), val('sc-e-l1')].filter(Boolean).map(function (u) { return { kind: 'other', label: '', url: u }; });
      var r = await api('save', {
        shared: { name: val('sc-e-name'), headline: val('sc-e-head'), element: val('sc-e-el'), oshi: val('sc-e-oshi').split(/[、,]/).map(function (x) { return x.trim(); }).filter(Boolean), ar: val('sc-e-ar'), hours: val('sc-e-hours'), platform: val('sc-e-platform'), vc: val('sc-e-vc') },
        profile: { about: val('sc-e-about'), server: val('sc-e-server'), playstyle: multi('playstyle'), lookingFor: multi('lookingFor'), firstContact: val('sc-e-first'), personality: multi('personality'), links: links },
        x: val('sc-e-x'), showDiagnosis: document.getElementById('sc-e-diag').checked,
      });
      if (r.status === 200) { track('starconnect_profile_saved'); await loadMe(true); } else setHtml('sc-e-msg', esc(errText(r.j)));
    });
  }

  // ---------- カード ----------
  function renderCard() {
    var p = ME && ME.profile;
    if (!p) return setHtml('sc-card', '');
    var url = location.origin + '/t/' + encodeURIComponent(p.slug);
    var h = '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">SHARE</span><span class="mp-sec-ja">プロフィールを共有する</span></div>' +
      (p.published ? '<p class="mp-rediag-copy">この URL を X に貼ると、あなたのページの案内が表示されます。</p><p style="overflow-wrap:anywhere"><a href="' + esc(url) + '">' + esc(url) + '</a></p>' +
        '<div class="sc-row"><button type="button" class="mp-btn" id="sc-copy">URL をコピー</button><a class="mp-btn" target="_blank" rel="noopener" href="https://x.com/intent/post?url=' + encodeURIComponent(url) + '">X で共有</a></div><p class="sc-msg" id="sc-copy-msg" role="status"></p>'
        : '<p class="mp-rediag-note">プロフィールを公開すると、共有用の URL ができます（設定）。</p><a class="mp-btn full" href="#/settings">設定へ ›</a>') + '</section>';
    setHtml('sc-card', h);
    var c = document.getElementById('sc-copy');
    if (c) c.addEventListener('click', function () { try { navigator.clipboard.writeText(url).then(function () { setHtml('sc-copy-msg', 'コピーしました。'); }); } catch (e) { setHtml('sc-copy-msg', 'コピーできませんでした。'); } });
  }

  // ---------- 設定 ----------
  function renderSettings() {
    var p = ME && ME.profile;
    if (!p) return setHtml('sc-settings', '<section class="mp-sec"><p class="mp-rediag-note">プロフィールを作ると、公開と相性解析の設定ができます。</p></section>');
    var radio = function (v) { return '<label><input type="radio" name="sc-pv" value="' + v + '"' + (p.pairVisibility === v ? ' checked' : '') + '> ' + esc(PAIR_VIS_JA[v]) + '</label>'; };
    var h = '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">STAR CONNECT</span><span class="mp-sec-ja">公開と相性解析</span></div><form class="sc-form" id="sc-set">' +
      '<label><input type="checkbox" id="sc-s-pub"' + (p.published ? ' checked' : '') + '> プロフィールを公開する（共有用の URL で見られるようになります）</label>' +
      '<label><input type="checkbox" id="sc-s-list"' + (p.listed ? ' checked' : '') + '> つながりの一覧に載せる（公開している時だけ）</label>' +
      '<h3 style="margin-top:16px;font-size:15px">相性解析レポートの公開範囲</h3>' +
      '<p class="sc-muted">相性解析は、あなたの元素診断の Big Five・行動スタイル・価値観（20項目）の値を、相手との比較に使います。購入した人と、あなた（逆視点のレポートが無料で届きます）の二人だけが読めます。設問への回答・邪眼診断・非公開の項目は使いません。相性の数値は、人としての優劣や関係がうまくいく確率ではありません。</p>' +
      '<p><a href="/seien.html#/pairsample" target="_blank" rel="noopener">見本のレポートを読む（架空の二人）</a></p>' +
      '<div class="sc-checks" style="display:block">' + radio('private') + '<br>' + radio('companions') + '<br>' + radio('members') + '</div>' +
      (p.pairConsent ? '<p class="sc-muted">同意済みです。非公開に戻すと、これまでの相性解析も二人とも読めなくなります。</p>' : '<label><input type="checkbox" id="sc-s-consent"> 上の内容に同意して、診断データを相性解析に使うことを許可します</label>') +
      '<p class="sc-msg" id="sc-s-msg" role="status"></p><button type="submit" class="mp-btn full">保存する</button></form></section>';
    setHtml('sc-settings', h);
    document.getElementById('sc-set').addEventListener('submit', async function (e) {
      e.preventDefault();
      var pv = (document.querySelector('#sc-set input[name="sc-pv"]:checked') || {}).value || 'private';
      var cs = document.getElementById('sc-s-consent');
      var body = { published: document.getElementById('sc-s-pub').checked, listed: document.getElementById('sc-s-list').checked, pairVisibility: pv };
      if (cs && cs.checked) body.pairConsent = true;
      var r = await api('save', body);
      if (r.status === 200) { await loadMe(true); setHtml('sc-s-msg', '保存しました。'); } else setHtml('sc-s-msg', esc(errText(r.j)));
    });
  }

  // ---------- つながり ----------
  async function loadConnections() {
    var r1 = await api('me'), r2 = await api('people');
    if (r1.status !== 200) return setHtml('sc-connections', '<p class="err">' + esc(errText(r1.j)) + '</p>');
    ME = r1.j;
    var m = ME, h = '';
    if (!m.profile) h += '<section class="mp-sec"><p class="mp-rediag-note">ハート・スター・相性解析を使うには、先にプロフィールを作ってください。</p><a class="mp-btn full" href="#/">プロフィールを作る ›</a></section>';
    else {
      var row = function (x, extra) { return '<div class="sc-person"><div><b>' + esc(x.name) + '</b><br><span class="sc-muted">' + esc(x.status || '') + (x.reason ? '・' + esc(x.reason) : '') + '</span></div><div class="sc-row">' +
        (x.xUrl ? '<a class="mp-btn sc-btn-s" href="' + esc(x.xUrl) + '" target="_blank" rel="noopener nofollow">X</a>' : '') + (x.slug ? '<button type="button" class="mp-btn sc-btn-s" data-sc-person="' + esc(x.slug) + '">ページ</button>' : '') + (extra || '') + '</div></div>'; };
      var block = function (title, arr, empty) { return '<div class="sc-card"><h3>' + esc(title) + '</h3>' + (arr.length ? arr.join('') : '<p class="sc-muted">' + esc(empty) + '</p>') + '</div>'; };
      var R = m.reactions || {};
      h += '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">CONNECTIONS</span><span class="mp-sec-ja">つながり</span></div>' +
        '<p class="sc-muted">今日あと送れる数：ハート ' + Math.max(0, m.limits.heartsLeft) + '・新しいスター ' + Math.max(0, m.limits.starsLeft) + '（返信のスターは数えません）</p>' +
        block('旅の仲間（相互スター）', (m.companions || []).map(function (c) { return row({ name: c.name, slug: c.slug, xUrl: c.xUrl, status: c.since ? c.since + ' から' : '' }); }), 'まだいません。') +
        block('届いたスター', (R.starsIn || []).map(function (x) { return row(x, x.canReply ? '<button type="button" class="mp-btn sc-btn-s" data-sc-star="' + esc(x.profileId) + '">スターを返す</button>' : ''); }), 'まだ届いていません。') +
        block('届いたハート', (R.heartsIn || []).map(function (x) { return row(x); }), 'まだ届いていません。') +
        block('送ったスター', (R.starsOut || []).map(function (x) { return row(x, x.canWithdraw ? '<button type="button" class="mp-btn sc-btn-s" data-sc-withdraw="star" data-to="' + esc(x.profileId) + '">取り消す</button>' : ''); }), 'まだ送っていません。') +
        block('送ったハート', (R.heartsOut || []).map(function (x) { return row(x, x.canWithdraw ? '<button type="button" class="mp-btn sc-btn-s" data-sc-withdraw="heart" data-to="' + esc(x.profileId) + '">取り消す</button>' : ''); }), 'まだ送っていません。') +
        '</section>';
    }
    var people = (r2.status === 200 && r2.j.people) || [];
    h += '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">TRAVELERS</span><span class="mp-sec-ja">公開している旅人</span></div>' +
      (people.length ? people.map(function (x) { return '<div class="sc-person"><div><b>' + esc(x.name) + '</b><br><span class="sc-muted">' + esc(x.headline || '') + '</span></div><button type="button" class="mp-btn sc-btn-s" data-sc-person="' + esc(x.slug) + '">ページ</button></div>'; }).join('')
        : '<p class="mp-rediag-note">まだ一覧に載っている旅人はいません。</p>') + '</section><div id="sc-person-view"></div>';
    setHtml('sc-connections', h);
    var pid = new URLSearchParams(location.search).get('sc_pair');
    if (pid && /^[0-9a-f-]{36}$/.test(pid)) confirmPair(pid);
  }
  async function confirmPair(orderId) {
    setHtml('sc-person-view', '<p class="sc-msg">お支払いを確かめています…</p>');
    var st = '';
    for (var i = 0; i < 6; i++) {
      var r = await api('pair-confirm', { orderId: orderId });
      st = r.j && r.j.state;
      if (st === 'paid' || st === 'duplicate' || r.status !== 200) break;
      await new Promise(function (ok) { setTimeout(ok, 1500); });
    }
    try { var here = location.href, u = new URL(here); u.searchParams.delete('sc_pair'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* そのまま */ }
    if (st === 'paid') { track('starconnect_pair_purchased'); setHtml('sc-person-view', '<div class="sc-card"><h3>相性解析レポートが届きました</h3><a class="mp-btn full" href="/seien.html#/realpair/' + esc(orderId) + '">レポートを読む ›</a><p class="sc-muted">相手にも、相手の視点のレポートが無料で届きます。</p></div>'); loaded.pairs = 0; }
    else if (st === 'duplicate') setHtml('sc-person-view', '<p class="err">同じ二人のレポートが同時に購入されました。重複したお支払いは返金の手続きをします。お問い合わせください。</p>');
    else setHtml('sc-person-view', '<p class="sc-msg">お支払いの確認が終わっていません。少し待ってから、このページを開き直してください。</p>');
  }
  async function openPerson(slug) {
    var r = await api('person', { slug: slug });
    if (r.status !== 200) return setHtml('sc-person-view', '<p class="err">' + esc(errText(r.j)) + '</p>');
    var x = r.j.person, q = await api('pair-quote', { slug: slug });
    var pair = '';
    if (q.status === 200) {
      if (q.j.reason === 'owned') pair = '<a class="mp-btn full" href="/seien.html#/realpair/' + esc(q.j.orderId) + '">二人の相性解析を読む ›</a>';
      else if (q.j.canBuy) pair = '<button type="button" class="mp-btn full" data-sc-pairbuy="' + esc(slug) + '">相性解析レポート　¥1,000</button><p class="sc-muted">' + esc(x.name) + 'さんには、' + esc(x.name) + 'さんの視点のレポートが無料で届きます。</p><a class="mp-rec-sample" href="/seien.html#/pairsample" target="_blank" rel="noopener">見本を読む</a>';
      else pair = '<p class="sc-muted">' + esc(REASON_JA[q.j.reason] || '') + '</p>';
    }
    var acts = r.j.self ? '' : '<div class="sc-row">' +
      '<button type="button" class="mp-btn sc-btn-s" data-sc-heart="' + esc(x.profileId) + '"' + (x.heartToday ? ' disabled' : '') + '>' + (x.heartToday ? '共感済み（今日）' : 'ハート（共感した）') + '</button>' +
      (x.starSent ? '<span class="sc-tag">' + (x.mutual ? '旅の仲間' : 'スター送信済み') + '</span>' : '<button type="button" class="mp-btn sc-btn-s" data-sc-star="' + esc(x.profileId) + '">スター（仲良くしたい）</button>') +
      (x.xUrl ? '<a class="mp-btn sc-btn-s" href="' + esc(x.xUrl) + '" target="_blank" rel="noopener nofollow">X へ</a>' : '') +
      '<button type="button" class="mp-btn sc-btn-s" data-sc-block="' + esc(x.profileId) + '">ブロック</button></div>';
    setHtml('sc-person-view', '<div class="sc-card"><h3>' + esc(x.name) + '</h3>' + (x.headline ? '<p>' + esc(x.headline) + '</p>' : '') + (x.about ? '<p style="white-space:pre-wrap">' + esc(x.about) + '</p>' : '') +
      '<dl class="sc-dl">' + (x.oshi && x.oshi.length ? '<dt>推し</dt><dd>' + list(x.oshi) + '</dd>' : '') + (x.playstyle && x.playstyle.length ? '<dt>遊び方</dt><dd>' + list(x.playstyle) + '</dd>' : '') + (x.hours ? '<dt>活動時間</dt><dd>' + esc(x.hours) + '</dd>' : '') + (x.diagnosis && x.diagnosis.label ? '<dt>診断</dt><dd>' + esc(x.diagnosis.label) + '</dd>' : '') + '</dl>' +
      acts + '<p class="sc-msg" id="sc-act-msg" role="status"></p>' + pair + '</div>');
    var v = document.getElementById('sc-person-view'); if (v && v.scrollIntoView) v.scrollIntoView({ block: 'start' });
  }
  async function loadPairList() {
    var r = await api('pair-list');
    var reps = (r.status === 200 && r.j.reports) || [];
    setHtml('sc-pair-records', '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">PAIR REPORTS</span><span class="mp-sec-ja">相性解析レポート</span></div>' +
      (reps.length ? reps.map(function (x) {
        return '<div class="sc-person"><div><b>' + esc(x.otherName) + 'さんとの相性解析</b><br><span class="sc-muted">' + esc(x.paidOn || '') + (x.perspective === 'subject' ? '・届いたレポート（無料）' : '・購入したレポート') + '</span></div><div class="sc-row"><a class="mp-btn sc-btn-s" href="/seien.html#/realpair/' + esc(x.orderId) + '">読む</a>' +
          (x.perspective === 'subject' ? '<button type="button" class="mp-btn sc-btn-s" data-sc-refuse="' + esc(x.orderId) + '">受け取らない</button>' : '') + '</div></div>';
      }).join('') : '<p class="mp-rediag-note">まだありません。相手のページ（つながり）から購入できます。</p>') + '</section>');
  }

  function wire(root) {
    root.addEventListener('click', async function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-sc-person],[data-sc-heart],[data-sc-star],[data-sc-withdraw],[data-sc-block],[data-sc-pairbuy],[data-sc-refuse]') : null;
      if (!t) return;
      e.preventDefault();
      var msg = function (s) { setHtml('sc-act-msg', esc(s)); };
      if (t.hasAttribute('data-sc-person')) return openPerson(t.getAttribute('data-sc-person'));
      t.disabled = true;
      if (t.hasAttribute('data-sc-heart')) { var r = await api('heart', { to: t.getAttribute('data-sc-heart') }); if (r.status === 200) { t.textContent = '共感済み（今日）'; track('starconnect_heart'); } else { msg(errText(r.j)); t.disabled = false; } return; }
      if (t.hasAttribute('data-sc-star')) { var r2 = await api('star', { to: t.getAttribute('data-sc-star') }); if (r2.status === 200) { t.textContent = r2.j.mutual ? '旅の仲間になりました' : 'スターを送りました'; track('starconnect_star'); } else { msg(errText(r2.j)); t.disabled = false; } return; }
      if (t.hasAttribute('data-sc-withdraw')) { var r3 = await api('withdraw', { to: t.getAttribute('data-to'), kind: t.getAttribute('data-sc-withdraw') }); if (r3.status === 200) loadConnections(); else t.disabled = false; return; }
      if (t.hasAttribute('data-sc-block')) {
        if (!window.confirm('この方をブロックしますか？ お互いのページ・ハート・スター・相性解析が使えなくなります。')) { t.disabled = false; return; }
        var r4 = await api('block', { to: t.getAttribute('data-sc-block') }); if (r4.status === 200) { setHtml('sc-person-view', '<p class="sc-msg">ブロックしました。</p>'); loadConnections(); } else t.disabled = false; return;
      }
      if (t.hasAttribute('data-sc-pairbuy')) {
        var r5 = await api('pair-buy', { slug: t.getAttribute('data-sc-pairbuy') });
        if (r5.status === 200 && r5.j.checkoutUrl && /^https:\/\/checkout\.stripe\.com\//.test(r5.j.checkoutUrl)) { track('starconnect_pair_checkout'); location.href = r5.j.checkoutUrl; return; }
        if (r5.j && r5.j.error === 'owned' && r5.j.orderId) { location.href = '/seien.html#/realpair/' + r5.j.orderId; return; }
        msg(errText(r5.j)); t.disabled = false; return;
      }
      if (t.hasAttribute('data-sc-refuse')) {
        if (!window.confirm('このレポートを受け取らないようにしますか？ 相手には知らせません。')) { t.disabled = false; return; }
        var r6 = await api('pair-refuse', { orderId: t.getAttribute('data-sc-refuse') }); if (r6.status === 200) loadPairList(); else t.disabled = false;
      }
    });
  }

  // mypage.html から：描画した後に呼ぶ
  function start(root, ctx) {
    CTX.root = root; CTX.token = ctx && ctx.token; ME = null; loaded = {};
    if (!root.__scWired) { root.__scWired = true; wire(root); }
    route();
  }
  window.addEventListener('hashchange', function () { if (CTX.root && document.body.contains(CTX.root)) route(); });

  window.StarConnect = { enabled: enabled, shell: shell, start: start, pageOf: pageOf, PAGES: PAGES };
})();
