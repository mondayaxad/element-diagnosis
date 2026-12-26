// api/jagan-og.mjs — 邪眼診断（DTI）の共有カード（OGP 1200×630）。
//   /api/jagan-og?e=HY&t=SEP&c=scaramouche&m=87&v=<呼び名の版>.<デザインの版>
//   値は公開要約から作った列挙値と整数だけ（共有ページが組み立てる）。回答・12特性の得点・結果ID は受け取らない。
//   名前・コード・呼び名は lib/jagan-og-params.mjs が許可された ID から解決する。未知の値は汎用カード（DTI の共通画像）。
//   フォントは同梱の部分集合（api/_jagan-og-font.mjs。scripts/build-jagan-og-font.mjs で作る）だけを使い、実行時に取りに行かない。
//   同じ URL は同じ画像（v に呼び名とデザインの版を含めるので、版を変えると別のキャッシュになる）。
import { ImageResponse } from '@vercel/og';
import { parseOg } from '../lib/jagan-og-params.mjs';
import { buildCardTree } from '../lib/jagan-og-card.mjs';
import { renderOrbit, orbitFonts, ELEMENT_LIGHT, PHASE_COLOR } from '../lib/orbit-ogp.mjs';
import { ELEMENT_NAME } from '../jagan/site-copy.mjs';
import * as FONT from './_orbit-og-font.mjs';
import { JAGAN_OG_SERIF_WOFF_BASE64, JAGAN_OG_SANS_WOFF_BASE64 } from './_jagan-og-font.mjs';

export const config = { runtime: 'edge' };

const EL = { PY: 'pyro', HY: 'hydro', CR: 'cryo', EL: 'electro', AN: 'anemo', GE: 'geo', DE: 'dendro' };
let fonts = null;
function loadFonts() {
  if (!fonts) {
    const dec = (b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
    fonts = [
      { name: 'JaganSerif', data: dec(JAGAN_OG_SERIF_WOFF_BASE64), weight: 700, style: 'normal' },
      { name: 'JaganSans', data: dec(JAGAN_OG_SANS_WOFF_BASE64), weight: 500, style: 'normal' },
    ];
  }
  return fonts;
}

export default async function handler(req) {
  const v = parseOg(new URL(req.url).searchParams);
  // 結果のカード（2026-12-25 の改修）：元素診断と共通の組み立て。人物を保留した結果は、右を円だけにし、FATUI の欄を省く
  if (v) {
    const el = EL[v.elementId];
    return renderOrbit({
      v: {
        mode: 'dti', element: el, typeName: v.name, code: v.code,
        note: ELEMENT_NAME[v.elementId], // 各邪眼の呼び名（結果ページと同じ）
        attrs: [{ icon: 'je-' + el, label: v.element, color: ELEMENT_LIGHT[el] }], isou: { icon: 'ph-' + v.isouId, label: v.isou, color: PHASE_COLOR[v.isouId] },
        characterId: v.character ? v.character.id : null, match: v.character ? v.character.match : null,
      },
      req, ImageResponse, fonts: orbitFonts(FONT),
    });
  }
  return new ImageResponse(buildCardTree(null), {
    width: 1200, height: 630, fonts: loadFonts(),
    headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' },
  });
}
