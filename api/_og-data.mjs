// api/_og-data.mjs
// シェアカード（api/og-image.mjs）とその下地を作るスクリプト（scripts/build-ogp-bases.mjs）が共有する表。
// 先頭が _ のファイルは Vercel の API ルートにならない。
// ---- 最低限必要なデータ（index.html/report.htmlと同一の定義） ----
export const ELEMENT_CODE = { "炎":"PY", "水":"HY", "氷":"CR", "雷":"EL", "風":"AN", "岩":"GE", "草":"DE" };
export const WEAPON_CODE = { "片手剣":"SW", "両手剣":"CM", "長柄":"PL", "法器":"CT", "弓":"BW" };
export const TYPE_NAME = {
  "炎": { "片手剣":"殉愛者", "両手剣":"猛進者", "長柄":"殉衛者", "法器":"信奉者", "弓":"貫徹者" },
  "水": { "片手剣":"同調者", "両手剣":"孤淵者", "長柄":"静衛者", "法器":"深識者", "弓":"静観者" },
  "氷": { "片手剣":"宿縁者", "両手剣":"破氷者", "長柄":"氷壁者", "法器":"透徹者", "弓":"凍眼者" },
  "雷": { "片手剣":"共鳴者", "両手剣":"破天者", "長柄":"雷衛者", "法器":"電導者", "弓":"疾光者" },
  "風": { "片手剣":"随風者", "両手剣":"疾風者", "長柄":"客衛者", "法器":"漂識者", "弓":"追風者" },
  "岩": { "片手剣":"包容者", "両手剣":"破岩者", "長柄":"護衛者", "法器":"礎識者", "弓":"遠護者" },
  "草": { "片手剣":"縁結者", "両手剣":"芽吹者", "長柄":"育衛者", "法器":"叡結者", "弓":"見守者" },
};
// URL短縮のため、シェア元（index.html）からはコード・インデックスで渡される。ここで日本語に復元する。
export const ELEMENT_NAME = { PY:"炎", HY:"水", CR:"氷", EL:"雷", AN:"風", GE:"岩", DE:"草" };
export const WEAPON_NAME = { SW:"片手剣", CM:"両手剣", PL:"長柄", CT:"法器", BW:"弓" };
export const NATION_NAME = { M:"モンド", L:"璃月", I:"稲妻", S:"スメール", F:"フォンテーヌ", N:"ナタ", Z:"スネージナヤ", D:"ナドクライ" };
// 並びは js/characters124_v2_2.js（ETI-CHAR-2.2.0）と同じ。先頭118名は ETI-CHAR-2.1.0 と同じ番号（発行済みのシェアの番号を変えない）
export const CHAR_NAMES = ["ディルック","マーヴィカ","嘉明","ディシア","辛炎","ベネット","胡桃","香菱","トーマ","シュヴルーズ","アルレッキーノ","ニコ","煙緋","クレー","リネ","アンバー","宵宮","ドゥリン","フリーナ","ニィロウ","神里綾人","行秋","タルタリヤ","夜蘭","シグウィン","モナ","珊瑚宮心海","ヌヴィレット","コロンビーナ","ムアラニ","バーバラ","アイノ","ダリア","キャンディス","オデット","神里綾華","スカーク","七七","レイラ","ガイア","申鶴","ロサリア","ミカ","エスコフィエ","ローエン","甘雨","ディオナ","アーロイ","リオセスリ","シャルロット","シトラリ","アリョーシャ","刻晴","クロリンデ","久岐忍","雷電将軍","セノ","イアンサ","フィッシュル","九条裟羅","オロルン","セトス","八重神子","リサ","ヴァレサ","レザー","北斗","ドリー","楓原万葉","ジン","リネット","ファルカ","早柚","ウェンティ","チャスカ","ファルザン","ヤフォダ","スクロース","放浪者","閑雲","藍硯","鹿野院平蔵","夢見月瑞希","イファ","プルーネ","鍾離","イルーガ","カチーナ","雲菫","ナヴィア","荒瀧一斗","ノエル","アルベド","茲白","千織","シロネン","ゴロー","リンネア","凝光","ナヒーダ","白朮","ラウマ","ネフェル","ティナリ","コレイ","アルハイゼン","綺良々","カーヴェ","キィニチ","エミリエ","ヨォーヨ","サンドローネ","魈","エウルア","重雲","フレミネ","フリンズ","イネファ","ヴェスナ","ヴォジャニーツァ","バレリー","ミティヤ","ダニカ","アナスターシャ"];

// 共有 URL の人物番号 → 変わらない人物 ID（js/orbit-characters.js・js/sc-motifs.js と同じ）。
// 発行済みの URL が別の人物を指さないように凍結した表。並べ替え・削除をしない。新しい人物は末尾に足す（番号は 0〜126。127 は「人物なし」）
export const CHAR_IDS = Object.freeze(["pyro-01", "pyro-02", "pyro-03", "pyro-04", "pyro-05", "pyro-06", "pyro-07", "pyro-08", "pyro-09", "pyro-10", "pyro-11", "pyro-12", "pyro-13", "pyro-14", "pyro-15", "pyro-16", "pyro-17", "pyro-18", "hydro-01", "hydro-02", "hydro-03", "hydro-04", "hydro-05", "hydro-06", "hydro-07", "hydro-08", "hydro-09", "hydro-10", "hydro-11", "hydro-12", "hydro-13", "hydro-14", "hydro-15", "hydro-16", "cryo-01", "cryo-02", "cryo-03", "cryo-04", "cryo-05", "cryo-06", "cryo-07", "cryo-08", "cryo-09", "cryo-10", "cryo-11", "cryo-12", "cryo-13", "cryo-14", "cryo-15", "cryo-16", "cryo-17", "electro-01", "electro-02", "electro-03", "electro-04", "electro-05", "electro-06", "electro-07", "electro-08", "electro-09", "electro-10", "electro-11", "electro-12", "electro-13", "electro-14", "electro-15", "electro-16", "electro-17", "anemo-01", "anemo-02", "anemo-03", "anemo-04", "anemo-05", "anemo-06", "anemo-07", "anemo-08", "anemo-09", "anemo-10", "anemo-11", "anemo-12", "anemo-13", "anemo-14", "anemo-15", "anemo-16", "anemo-17", "geo-01", "geo-02", "geo-03", "geo-04", "geo-05", "geo-06", "geo-07", "geo-08", "geo-09", "geo-10", "geo-11", "geo-12", "geo-13", "geo-14", "dendro-01", "dendro-02", "dendro-03", "dendro-04", "dendro-05", "dendro-06", "dendro-07", "dendro-08", "dendro-09", "dendro-10", "dendro-11", "dendro-12", "cryo-18", "anemo-18", "cryo-19", "cryo-20", "cryo-21", "electro-18", "electro-19", "anemo-19", "hydro-17", "electro-20", "electro-21", "electro-22", "cryo-22"]);

// URL短縮版：5値を1つの整数にビット単位で詰め込んだ「p」パラメータのデコード
export const PACK_ELEMENTS = ["炎","水","氷","雷","風","岩","草"];
export const PACK_WEAPONS = ["片手剣","両手剣","長柄","法器","弓"];
export const PACK_NATIONS = ["モンド","璃月","稲妻","スメール","フォンテーヌ","ナタ","スネージナヤ","ナドクライ"];
export function unpackShareParams(p) {
  const n = parseInt(p, 36);
  if (isNaN(n)) return null;
  const elI = (n >> 20) & 0x7;
  const wI = (n >> 17) & 0x7;
  const natI = (n >> 14) & 0x7;
  const cI = (n >> 7) & 0x7F;
  const mI = n & 0x7F;
  return {
    el: PACK_ELEMENTS[elI] || '風',
    w: PACK_WEAPONS[wI] || '法器',
    nat: PACK_NATIONS[natI] || 'モンド',
    charIdx: cI,
    match: mI,
  };
}

// 「p」を、描かれる内容が同じなら必ず同じ文字列になる形（正規形）にそろえる。
// 範囲外の値は unpackShareParams と同じ既定（風・法器・モンド・キャラクターなし）に読み替えるので、見た目は変わらない。
// 同じ診断結果の画像が URL の書き方の違いで作り直されないように使う（正規形でなければ正規形へ転送する）。
export function canonicalShareP(p) {
  if (typeof p !== 'string' || !/^[0-9a-zA-Z]{1,12}$/.test(p)) return null;
  const u = unpackShareParams(p);
  if (!u) return null;
  const cI = CHAR_NAMES[u.charIdx] ? u.charIdx : 0x7F; // 名簿にない番号は「キャラクターなし」
  return packShareParams(u.el, u.w, u.nat, cI, u.match);
}
// 描く値（日本語の元素・武器・国家、キャラクター番号〔なしは 127〕、一致度 0〜127）から p を作る
export function packShareParams(el, w, nat, charIdx, match) {
  return ((PACK_ELEMENTS.indexOf(el) << 20) | (PACK_WEAPONS.indexOf(w) << 17) | (PACK_NATIONS.indexOf(nat) << 14) | (charIdx << 7) | match).toString(36);
}
