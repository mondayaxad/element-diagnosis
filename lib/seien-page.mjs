// lib/seien-page.mjs — 星縁（仮）交流デモの HTML の外枠。seien.html（静的）と /t/:slug（api/seien-share.mjs）が同じ物を使う。
//   本文は js/seien-app.js が描く。/t/:slug は固有の OGP（公開プロフィールから作る）と、最初に開く相手（data-start）を入れる。
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderSeienShell({ title = '星縁（デモ）', description = '自分らしさが、旅の縁になる。旅人カードを作り、自分のページを育て、気の合う旅人とつながる。', og = null, start = '' } = {}) {
  const ogTags = og ? [
    `<meta property="og:type" content="profile">`,
    `<meta property="og:title" content="${esc(og.title)}">`,
    `<meta property="og:description" content="${esc(og.description)}">`,
    `<meta property="og:url" content="${esc(og.url)}">`,
    `<meta property="og:image" content="${esc(og.image)}">`,
    `<meta property="og:image:width" content="1600">`,
    `<meta property="og:image:height" content="900">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(og.title)}">`,
    `<meta name="twitter:description" content="${esc(og.description)}">`,
    `<meta name="twitter:image" content="${esc(og.image)}">`,
  ].join('\n') : '';
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<!-- 星縁（仮）交流デモ。Preview 限定（本番ドメインでは準備中だけ）。検索に出さない -->
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0b141c">
${ogTags}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&family=Noto+Serif+JP:wght@400;500;600;700&family=Cormorant+Garamond:wght@500;600&family=IM+Fell+English:ital@0;1&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/seien/seien.css">
<link rel="stylesheet" href="/assets/seien/mirror.css">
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/dist/umd/supabase.js" integrity="sha384-BWcjm9OdFth9TbhCxZPdm+gAOUMAzQy9nmTs12ioXdCcbVnJaPMn+fMUoQCLt60R" crossorigin="anonymous"></script>
<script src="/api/public-config?format=js"></script>
</head>
<body>
<main id="app" data-start="${esc(start)}"><div class="closed">読み込み中…</div></main>
<script src="/js/traveler-data.js"></script>
<script src="/js/seien-type-report.js"></script>
<script src="/js/sc-type-voice.js"></script>
<script src="/js/sc-elements.js"></script>
<script src="/js/seien-characters.js"></script>
<script src="/js/seien-char-traits.js"></script>
<script src="/js/seien-pair.js"></script>
<script src="/js/seien-pair-report.js"></script>
<script src="/js/sc-product-covers.js"></script>
<script src="/js/sc-motifs.js"></script>
<script src="/js/sc-mirror.js"></script>
<script src="/js/eti-share.js"></script>
<script src="/js/seien-core.js"></script>
<script src="/js/seien-app.js"></script>
</body>
</html>
`;
}
