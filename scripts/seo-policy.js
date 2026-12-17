// 検索エンジン向けのインデックス方針（一か所で管理する一覧）。
//   ・公開する HTML（scripts/build-public.js が dist に出すもの）と、rewrite・API が返す HTML の全ルートについて、
//     「index（検索に出す）」「allow（出してもよい・sitemap には載せない）」「noindex（出さない）」を決める。
//   ・tests/seo_indexing.test.js がこの一覧と dist・vercel.json・sitemap.xml を突き合わせる。
//     一覧に無い HTML や rewrite が増えると失敗する（新しいページを足した時に、方針を決め忘れないため）。
//   ・新しいページを足す時は：①build-public.js の公開リスト ②ここに方針 ③index なら canonical・title・description・sitemap、
//     noindex なら vercel.json の X-Robots-Tag（source は末尾スラッシュも含む「/path{/}?」）とページ内の meta robots。
'use strict';

const ORIGIN = 'https://element-diagnosis-five.vercel.app';

// 公開 HTML（dist のファイル → 正規の URL パスと方針）
const PAGES = {
  'index.html':                 { path: '/',                       policy: 'index' },
  'jagan/index.html':           { path: '/jagan/',                 policy: 'index' },
  'jagan/about.html':           { path: '/jagan/about',            policy: 'index' },
  // type/*.html（35件）は下の TYPE_CODES から作る（index）
  'privacy.html':               { path: '/privacy',                policy: 'allow' },
  'terms.html':                 { path: '/terms',                  policy: 'allow' },
  'tokushoho.html':             { path: '/tokushoho',              policy: 'allow' },
  'google4a667902d1176c3c.html':{ path: '/google4a667902d1176c3c', policy: 'allow', plain: true }, // Search Console の所有権確認（HTML ではない1行）
  'mypage.html':                { path: '/mypage',                 policy: 'noindex' },
  'report.html':                { path: '/report',                 policy: 'noindex' },
  'report-link.html':           { path: '/report-link',            policy: 'noindex' },
  'type-report.html':           { path: '/type-report',            policy: 'noindex' }, // タイプ別レポートの固有リンクの入口（#t=。noindex・no-referrer）
  'purchase-complete.html':     { path: '/purchase-complete',      policy: 'noindex' },
  'complete-sample.html':       { path: '/complete-sample',        policy: 'noindex' },
  'report_sample.html':         { path: '/report_sample',          policy: 'noindex' },
  'jagan/sample.html':          { path: '/jagan/sample',           policy: 'noindex' },
  'jagan/complete-sample.html': { path: '/jagan/complete-sample',  policy: 'noindex' },
  'jagan/dipper.html':          { path: '/jagan/dipper',           policy: 'noindex' },
  'jagan/report.html':          { path: '/jagan/report',           policy: 'noindex' },
  'seien.html':                 { path: '/seien',                  policy: 'noindex' }, // 星縁（仮）交流デモ（Preview 限定）
  'traveler.html':              { path: '/traveler',               policy: 'noindex' }, // 旅人の記録 β1（Preview 限定のカードメーカー）
};
const ELEMENTS = ['py', 'hy', 'cr', 'el', 'an', 'ge', 'de'];
const WEAPONS = ['sw', 'cm', 'pl', 'ct', 'bw'];
const TYPE_CODES = ELEMENTS.flatMap((e) => WEAPONS.map((w) => e + w));
for (const c of TYPE_CODES) PAGES[`type/${c}.html`] = { path: `/type/${c}`, policy: 'index' };
// 総合ポータル（portal/ から build-public が合流させる静的ページ。当面は検索に出さない：meta robots と vercel.json の X-Robots-Tag）
//   書庫の記事・棚のページ（archive/<slug>/・archive/category/<key>/）は、記事を承認して公開する時にここへ足す（今は記事0件）
const PORTAL_DIRS = ['portal', 'starconnect', 'diagnosis', 'archive', 'service', 'about', 'contact'];
for (const d of PORTAL_DIRS) PAGES[`${d}/index.html`] = { path: `/${d}/`, policy: 'noindex', portal: true };
// 書庫の記事と棚のページ：portal/content/archive の承認済み（status: approved）の記事から決まる（本番のビルドに出るものと同じ）
function portalArchivePages() {
  const fs = require('fs'); const path = require('path');
  const dir = path.join(__dirname, '..', 'portal', 'content', 'archive');
  const out = []; const cats = {};
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.md')).sort() : []) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    if (!/^status:\s*"approved"/m.test(t)) continue;
    const slug = (t.match(/^slug:\s*"([a-z0-9-]+)"/m) || [])[1];
    const cat = (t.match(/^category:\s*"([A-Z]+)"/m) || [])[1];
    if (slug) out.push(`archive/${slug}`);
    if (cat) cats[cat.toLowerCase()] = (cats[cat.toLowerCase()] || 0) + 1;
  }
  for (const [c, n] of Object.entries(cats)) {
    out.push(`archive/category/${c}`);
    for (let k = 2; k <= Math.ceil(n / 24); k++) out.push(`archive/category/${c}/page/${k}`);
  }
  return out;
}
for (const d of portalArchivePages()) PAGES[`${d}/index.html`] = { path: `/${d}/`, policy: 'noindex', portal: true };
// 検索に出す切り替え（scripts/portal-release.json の index）。true にする時は sitemap.xml への追加と、vercel.json の noindex ヘッダーを
// お問い合わせだけにする変更が要る（テストが3つの一致を確かめる）。お問い合わせは受付の準備中のため、どちらでも noindex
const PORTAL_INDEX = (() => { try { return JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'portal-release.json'), 'utf8')).index === true; } catch (e) { return false; } })();
if (PORTAL_INDEX) for (const [f, v] of Object.entries(PAGES)) if (v.portal && f !== 'contact/index.html') v.policy = 'index';

// rewrite・API が返す HTML（ルートのパターン → 方針と、テストで使う具体例）
const DYNAMIC = [
  { pattern: '/result',            policy: 'noindex', samples: ['/result'] },                         // index.html への rewrite（結果画面）
  { pattern: '/jagan/s/:id',       policy: 'noindex', samples: ['/jagan/s/AUDIT0000'] },              // 邪眼の共有ページ（rewrite → /api/jagan-share-page）
  { pattern: '/jagan/share',       policy: 'noindex', samples: ['/jagan/share'] },
  { pattern: '/j/:k',              policy: 'noindex', samples: ['/j/AUDIT000'] },
  { pattern: '/t/:slug',          policy: 'noindex', samples: ['/t/aster'], header: 'function' },
  { pattern: '/t/:slug/card',     policy: 'noindex', samples: ['/t/aster/card'], header: 'function' },  // 公開中の人のプロフィールカードの画像（X のプレビュー用。公開していなければ 404）     // 星縁の公開プロフィール（rewrite → /api/seien-share。X-Robots-Tag は関数が返す）
  { pattern: '/api/seien-share',   policy: 'noindex', samples: ['/api/seien-share'], header: 'function' },
  { pattern: '/api/share',         policy: 'noindex', samples: ['/api/share'], header: 'function' },  // 元素診断の共有ページ（api/share.js が X-Robots-Tag を返す）
  { pattern: '/api/jagan-share-page', policy: 'noindex', samples: ['/api/jagan-share-page'], header: 'function' }, // lib/jagan-api.mjs が返す
];

const indexUrls = () => Object.values(PAGES).filter((p) => p.policy === 'index').map((p) => ORIGIN + p.path);

module.exports = {
  PORTAL_DIRS, PORTAL_INDEX, ORIGIN, PAGES, DYNAMIC, TYPE_CODES, indexUrls };
