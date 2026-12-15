// api/public-config.js
// ブラウザ用の公開設定（Supabase の URL・公開キー・環境名・Project Ref）を返す。
//
//   GET /api/public-config            → JSON
//   GET /api/public-config?format=js  → window.__ED_PUBLIC_CONFIG__ = Object.freeze({...});
//     画面からは <script src="/api/public-config?format=js"> として同期で読む
//     （diagnosis-save.js が読み込み時に supabaseClient を作り、OAuth の戻りを取り込む順序を変えないため）
//
// 返してよいのは appEnv・supabaseUrl・supabaseAnonKey・projectRef の4項目だけ。
// サーバー専用キーはこのファイルでは読まない（参照もしない）。公開キーが秘密キーの形式なら返さない。
// 環境不明・期待 Ref 未設定・URL と Ref の不一致・Preview で本番 Ref・本番で Preview Ref のときは 503。
// 失敗時に別の接続先へ切り替えることはしない（ブラウザ側は Supabase の処理を止める）。

const { checkSupabaseEnv, checkAnonKey, requestHost, logEnvDenied } = require('../lib/server-env');

function wantsJs(req) {
  const q = req.query || {};
  if (q.format === 'js') return true;
  try {
    return new URL(req.url || '/', 'http://x').searchParams.get('format') === 'js';
  } catch {
    return false;
  }
}

// </script> 等で JS が途中で閉じられないよう、< > & と行区切り文字をエスケープする。
function toJsLiteral(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildPublicConfig(env, { host } = {}) {
  const sb = checkSupabaseEnv(env, { host });
  const reasons = [...sb.reasons];
  if (sb.ok) reasons.push(...checkAnonKey(env.SUPABASE_ANON_KEY, sb.projectRef));
  if (reasons.length) return { ok: false, result: { ...sb, reasons } };
  return {
    ok: true,
    config: {
      appEnv: sb.appEnv,
      supabaseUrl: sb.supabaseUrl,
      supabaseAnonKey: env.SUPABASE_ANON_KEY,
      projectRef: sb.projectRef,
      // 解析レポート・完全解析の販売（サーバーの COMPLETE_SALES_OPEN と同じ値。Checkout API も同じ値で止める）
      completeSalesOpen: env.COMPLETE_SALES_OPEN === 'true',
      // 記録単位の権利 API（/api/my-entitlements の records）がある
      completeApiReady: true,
      // 邪眼解析レポート（¥1,000）・完全解析（¥3,000）の販売。購入 API（lib/jagan-purchase.mjs の salesOpen・jaganEnabled）と同じ条件：
      //   Preview は JAGAN_SALES_OPEN=true、本番は JAGAN_PRODUCTION_ENABLED=true かつ JAGAN_SALES_OPEN=true のときだけ（開ける操作は環境変数で行う）
      // 邪眼診断が動く環境か（lib/jagan-api.mjs の jaganEnabled と同じ条件：Preview は常に、本番は JAGAN_PRODUCTION_ENABLED=true のとき）。
      //   マイページの邪眼の記録・購入したレポートの登録・保存待ちの保存は、これを見て動く
      jaganEnabled: sb.appEnv === 'preview' || (sb.appEnv === 'production' && env.JAGAN_PRODUCTION_ENABLED === 'true'),
      jaganSalesOpen: env.JAGAN_SALES_OPEN === 'true'
        && (sb.appEnv === 'preview' || (sb.appEnv === 'production' && env.JAGAN_PRODUCTION_ENABLED === 'true')),
      // 元素診断のタイプ別レポート（¥1,000）の販売。購入 API（lib/type-report-purchase.mjs の salesOpen）と同じ条件：
      //   TYPE_REPORT_SALES_OPEN=true（Preview・本番）。タイプ解説ページは、本番ドメインではこれが true の時だけレポートの欄を出す
      typeReportSalesOpen: env.TYPE_REPORT_SALES_OPEN === 'true' && (sb.appEnv === 'preview' || sb.appEnv === 'production'),
      // GA4 の purchase をサーバー（Stripe の Webhook）から送っているか（lib/ga4-mp.js の enabled と同じ条件：本番で GA4_API_SECRET がある）。
      //   true の間、ブラウザは purchase を送らず、照合用の purchase_client を送る（同じ購入を二重に数えない）
      // 星縁スターコネクト：マイページをプロフィール・私の記録・つながり…の構成にする（/api/starconnect と同じ旗）。未設定なら今のマイページのまま
      starconnectEnabled: env.STARCONNECT_ENABLED === 'true',
      starconnectPairSalesOpen: env.STARCONNECT_ENABLED === 'true' && env.STARCONNECT_PAIR_SALES_OPEN === 'true',
      ga4ServerPurchase: sb.appEnv === 'production' && typeof env.GA4_API_SECRET === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(env.GA4_API_SECRET),
    },
  };
}

function createHandler({ env }) {
  return function handler(req, res) {
    const js = wantsJs(req);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', js ? 'application/javascript; charset=utf-8' : 'application/json; charset=utf-8');

    if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      res.status(405);
      res.end(js ? 'window.__ED_PUBLIC_CONFIG__ = null;\n' : '{"error":"method_not_allowed"}');
      return;
    }

    const built = buildPublicConfig(env, { host: requestHost(req) });
    if (!built.ok) {
      const incidentId = logEnvDenied('public-config', built.result);
      res.status(503);
      res.end(js
        ? 'window.__ED_PUBLIC_CONFIG__ = null;\n'
        : JSON.stringify({ error: 'config_unavailable', incident_id: incidentId }));
      return;
    }

    res.status(200);
    res.end(js
      ? `window.__ED_PUBLIC_CONFIG__ = Object.freeze(${toJsLiteral(built.config)});\n`
      : JSON.stringify(built.config));
  };
}

module.exports = createHandler({ env: process.env });
module.exports.createHandler = createHandler;
module.exports.buildPublicConfig = buildPublicConfig;
