// api/og-image.mjs
// 診断コードから、その人専用の結果サムネイル画像を動的に生成する。
// 例: /api/og-image?el=氷&w=法器&nat=モンド&char=放浪者&match=73
//
// 注：@vercel/og の ImageResponse は、公式ドキュメントに明記されている通り
//     「Edge Runtimeでのみ動作し、Node.jsランタイムでは動作しない」ため、
//     このファイルだけは .mjs 拡張子（ESモジュール）＋ Edge Runtime を使用する。
//     （他のAPIファイルはCommonJS形式・Node.jsランタイムのまま）
//
// 見た目（2026-12-25 の改修）：本番の背景・円・コードのグラデーションに、人物の紋章と MIRROR の欄を重ねる。組み立ては lib/orbit-ogp.mjs（邪眼診断と共通）。
//   ・背景・円・見出し・コード・タイプ名の下地（35枚）と紋章は scripts/build-orbit-ogp.mjs で事前に描いておき（assets/ogp/orbit/）、実行時は人ごとの文字と印だけを重ねる。
//   ・書体は使う文字だけの部分集合（api/_orbit-og-font.mjs）を同梱し、実行時に取りに行かない。
//   ・同じ診断結果は同じ URL（p の正規形）にそろえ、CDN に長期キャッシュさせる。v はデザインの版（新しい共有で新しい画像を取らせる）。
//   ・p の人物番号は api/_og-data.mjs の凍結した表で人物 ID に直す。過去の URL の人物は変わらない。
import { ImageResponse } from '@vercel/og';
import { renderOrbit, orbitFonts, ELEMENT_LIGHT, LONG_CACHE as CACHE_HEADERS, ORBIT_OG_VERSION } from '../lib/orbit-ogp.mjs';
import * as FONT from './_orbit-og-font.mjs';
import { ELEMENT_CODE, WEAPON_CODE, TYPE_NAME, ELEMENT_NAME, WEAPON_NAME, NATION_NAME, CHAR_NAMES, CHAR_IDS, unpackShareParams, canonicalShareP, packShareParams } from './_og-data.mjs';

export const config = { runtime: 'edge' };

const EL = { 炎: 'pyro', 水: 'hydro', 氷: 'cryo', 雷: 'electro', 風: 'anemo', 岩: 'geo', 草: 'dendro' };
const WP = { 片手剣: 'sword', 両手剣: 'claymore', 長柄: 'polearm', 法器: 'catalyst', 弓: 'bow' };
const RG = { モンド: 'mondstadt', 璃月: 'liyue', 稲妻: 'inazuma', スメール: 'sumeru', フォンテーヌ: 'fontaine', ナタ: 'natlan', スネージナヤ: 'snezhnaya', ナドクライ: 'nod-krai' };

export default async function handler(req) {
  const reqUrl = new URL(req.url);
  const { searchParams } = reqUrl;
  const origin = reqUrl.origin;
  let el, w, nat, charIdx, match;
  const packed = searchParams.get('p');
  if (packed !== null) {
    // 正規形でない p・余分なパラメータは、正規形の URL へ転送する（同じ結果の画像を別の URL で作り直さない）
    const canon = canonicalShareP(packed);
    if (!canon) return new Response('invalid', { status: 400, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' } });
    const ver = searchParams.get('v'); // 版の無い以前の URL も、そのまま同じ結果の画像を返す
    if (canon !== packed || (ver !== null && ver !== ORBIT_OG_VERSION) || [...searchParams.keys()].some((k) => k !== 'p' && k !== 'v')) {
      return new Response(null, { status: 308, headers: { Location: `${origin}/api/og-image?p=${canon}&v=${ORBIT_OG_VERSION}`, ...CACHE_HEADERS } });
    }
    const unpacked = unpackShareParams(packed);
    el = unpacked.el; w = unpacked.w; nat = unpacked.nat; charIdx = unpacked.charIdx; match = unpacked.match;
  } else {
    // 旧形式（後方互換）
    const elCode = searchParams.get('el') || 'AN';
    const wCode = searchParams.get('w') || 'CT';
    const natCode = searchParams.get('nat') || 'M';
    charIdx = searchParams.get('c');
    match = searchParams.get('m') || '';
    el = ELEMENT_NAME[elCode] || '風';
    w = WEAPON_NAME[wCode] || '法器';
    nat = NATION_NAME[natCode] || 'モンド';
    // 描く内容が p で表せる時（一致度が 0〜127 の整数）は、同じ画像の p の正規形へ転送する
    // （パラメータの順序・余分なパラメータの違いで同じ画像を作り直さない）。表せない旧リンクはそのまま描く
    if (/^(0|[1-9]\d{0,2})$/.test(match) && Number(match) <= 127) {
      const name = (charIdx !== null && CHAR_NAMES[Number(charIdx)]) ? CHAR_NAMES[Number(charIdx)] : '';
      const canon = packShareParams(el, w, nat, name ? CHAR_NAMES.indexOf(name) : 0x7F, Number(match));
      return new Response(null, { status: 308, headers: { Location: `${origin}/api/og-image?p=${canon}&v=${ORBIT_OG_VERSION}`, ...CACHE_HEADERS } });
    }
  }
  const idx = charIdx === null || charIdx === '' ? -1 : Number(charIdx);
  const m = /^\d{1,3}$/.test(String(match)) && Number(match) <= 100 ? Number(match) : null; // 範囲外の一致度は出さない
  return renderOrbit({
    v: {
      mode: 'eti', element: EL[el], typeName: TYPE_NAME[el][w], code: ELEMENT_CODE[el] + WEAPON_CODE[w],
      attrs: [{ icon: 'el-' + EL[el], label: el, color: ELEMENT_LIGHT[EL[el]] }, { icon: 'wp-' + WP[w], label: w, color: '#d3d9e2' }, { icon: 'rg-' + RG[nat], label: nat, color: '#e0c890' }],
      characterId: CHAR_IDS[idx] || null, match: m,
    },
    req, ImageResponse, fonts: orbitFonts(FONT),
  });
}
