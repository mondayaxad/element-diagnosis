// js/traveler-data.js（scripts/build-traveler-data.mjs で生成。手で編集しない）
// 旅人の記録（仮称）β1 カードメーカーの正式データ。
//   ・TYPES[code].name は js/type-report-texts.js の TYPE_NAME と同じ（タイプ名を新しく作らない）。
//   ・TYPES[code].keywords はタイプ解説ページの「性格傾向」の三語（類型共通。本人固有の分析ではない）。
//   ・TAG_GROUPS・LIMITS は仕様書の提案値（要確認）。
(function (root) {
  'use strict';
  var DATA = {
 "ELEMENTS": [
  {
   "key": "pyro",
   "ja": "炎",
   "code": "PY",
   "color": "#c84a20"
  },
  {
   "key": "hydro",
   "ja": "水",
   "code": "HY",
   "color": "#2a7aaa"
  },
  {
   "key": "cryo",
   "ja": "氷",
   "code": "CR",
   "color": "#4a80c0"
  },
  {
   "key": "electro",
   "ja": "雷",
   "code": "EL",
   "color": "#9040d0"
  },
  {
   "key": "anemo",
   "ja": "風",
   "code": "AN",
   "color": "#3a8a60"
  },
  {
   "key": "geo",
   "ja": "岩",
   "code": "GE",
   "color": "#a07830"
  },
  {
   "key": "dendro",
   "ja": "草",
   "code": "DE",
   "color": "#4a8020"
  }
 ],
 "WEAPONS": [
  {
   "key": "sword",
   "ja": "片手剣",
   "code": "SW"
  },
  {
   "key": "claymore",
   "ja": "両手剣",
   "code": "CM"
  },
  {
   "key": "polearm",
   "ja": "長柄",
   "code": "PL"
  },
  {
   "key": "catalyst",
   "ja": "法器",
   "code": "CT"
  },
  {
   "key": "bow",
   "ja": "弓",
   "code": "BW"
  }
 ],
 "TYPES": {
  "PYSW": {
   "code": "PYSW",
   "element": "pyro",
   "weapon": "sword",
   "name": "殉愛者",
   "keywords": "義務感・推進力・相手に応じた柔軟さ"
  },
  "PYCM": {
   "code": "PYCM",
   "element": "pyro",
   "weapon": "claymore",
   "name": "猛進者",
   "keywords": "義務感・推進力・牽引力"
  },
  "PYPL": {
   "code": "PYPL",
   "element": "pyro",
   "weapon": "polearm",
   "name": "殉衛者",
   "keywords": "義務感・推進力・誠実な役目遂行"
  },
  "PYCT": {
   "code": "PYCT",
   "element": "pyro",
   "weapon": "catalyst",
   "name": "信奉者",
   "keywords": "義務感・推進力・独自性"
  },
  "PYBW": {
   "code": "PYBW",
   "element": "pyro",
   "weapon": "bow",
   "name": "貫徹者",
   "keywords": "義務感・推進力・精密な集中力"
  },
  "HYSW": {
   "code": "HYSW",
   "element": "hydro",
   "weapon": "sword",
   "name": "同調者",
   "keywords": "柔軟さ・静かな緊張・相手に応じた柔軟さ"
  },
  "HYCM": {
   "code": "HYCM",
   "element": "hydro",
   "weapon": "claymore",
   "name": "孤淵者",
   "keywords": "柔軟さ・静かな緊張・牽引力"
  },
  "HYPL": {
   "code": "HYPL",
   "element": "hydro",
   "weapon": "polearm",
   "name": "静衛者",
   "keywords": "柔軟さ・静かな緊張・誠実な役目遂行"
  },
  "HYCT": {
   "code": "HYCT",
   "element": "hydro",
   "weapon": "catalyst",
   "name": "深識者",
   "keywords": "柔軟さ・静かな緊張・独自性"
  },
  "HYBW": {
   "code": "HYBW",
   "element": "hydro",
   "weapon": "bow",
   "name": "静観者",
   "keywords": "柔軟さ・静かな緊張・精密な集中力"
  },
  "CRSW": {
   "code": "CRSW",
   "element": "cryo",
   "weapon": "sword",
   "name": "宿縁者",
   "keywords": "観察力・少数精鋭の繋がり・相手に応じた柔軟さ"
  },
  "CRCM": {
   "code": "CRCM",
   "element": "cryo",
   "weapon": "claymore",
   "name": "破氷者",
   "keywords": "観察力・少数精鋭の繋がり・牽引力"
  },
  "CRPL": {
   "code": "CRPL",
   "element": "cryo",
   "weapon": "polearm",
   "name": "氷壁者",
   "keywords": "観察力・少数精鋭の繋がり・誠実な役目遂行"
  },
  "CRCT": {
   "code": "CRCT",
   "element": "cryo",
   "weapon": "catalyst",
   "name": "透徹者",
   "keywords": "観察力・少数精鋭の繋がり・独自性"
  },
  "CRBW": {
   "code": "CRBW",
   "element": "cryo",
   "weapon": "bow",
   "name": "凍眼者",
   "keywords": "観察力・少数精鋭の繋がり・精密な集中力"
  },
  "ELSW": {
   "code": "ELSW",
   "element": "electro",
   "weapon": "sword",
   "name": "共鳴者",
   "keywords": "信念・型破り・相手に応じた柔軟さ"
  },
  "ELCM": {
   "code": "ELCM",
   "element": "electro",
   "weapon": "claymore",
   "name": "破天者",
   "keywords": "信念・型破り・牽引力"
  },
  "ELPL": {
   "code": "ELPL",
   "element": "electro",
   "weapon": "polearm",
   "name": "雷衛者",
   "keywords": "信念・型破り・誠実な役目遂行"
  },
  "ELCT": {
   "code": "ELCT",
   "element": "electro",
   "weapon": "catalyst",
   "name": "電導者",
   "keywords": "信念・型破り・独自性"
  },
  "ELBW": {
   "code": "ELBW",
   "element": "electro",
   "weapon": "bow",
   "name": "疾光者",
   "keywords": "信念・型破り・精密な集中力"
  },
  "ANSW": {
   "code": "ANSW",
   "element": "anemo",
   "weapon": "sword",
   "name": "随風者",
   "keywords": "自由さ・軽やかさ・相手に応じた柔軟さ"
  },
  "ANCM": {
   "code": "ANCM",
   "element": "anemo",
   "weapon": "claymore",
   "name": "疾風者",
   "keywords": "自由さ・軽やかさ・牽引力"
  },
  "ANPL": {
   "code": "ANPL",
   "element": "anemo",
   "weapon": "polearm",
   "name": "客衛者",
   "keywords": "自由さ・軽やかさ・誠実な役目遂行"
  },
  "ANCT": {
   "code": "ANCT",
   "element": "anemo",
   "weapon": "catalyst",
   "name": "漂識者",
   "keywords": "自由さ・軽やかさ・独自性"
  },
  "ANBW": {
   "code": "ANBW",
   "element": "anemo",
   "weapon": "bow",
   "name": "追風者",
   "keywords": "自由さ・軽やかさ・精密な集中力"
  },
  "GESW": {
   "code": "GESW",
   "element": "geo",
   "weapon": "sword",
   "name": "包容者",
   "keywords": "誠実さ・安定志向・相手に応じた柔軟さ"
  },
  "GECM": {
   "code": "GECM",
   "element": "geo",
   "weapon": "claymore",
   "name": "破岩者",
   "keywords": "誠実さ・安定志向・牽引力"
  },
  "GEPL": {
   "code": "GEPL",
   "element": "geo",
   "weapon": "polearm",
   "name": "護衛者",
   "keywords": "誠実さ・安定志向・誠実な役目遂行"
  },
  "GECT": {
   "code": "GECT",
   "element": "geo",
   "weapon": "catalyst",
   "name": "礎識者",
   "keywords": "誠実さ・安定志向・独自性"
  },
  "GEBW": {
   "code": "GEBW",
   "element": "geo",
   "weapon": "bow",
   "name": "遠護者",
   "keywords": "誠実さ・安定志向・精密な集中力"
  },
  "DESW": {
   "code": "DESW",
   "element": "dendro",
   "weapon": "sword",
   "name": "縁結者",
   "keywords": "探究心・共有意欲・相手に応じた柔軟さ"
  },
  "DECM": {
   "code": "DECM",
   "element": "dendro",
   "weapon": "claymore",
   "name": "芽吹者",
   "keywords": "探究心・共有意欲・牽引力"
  },
  "DEPL": {
   "code": "DEPL",
   "element": "dendro",
   "weapon": "polearm",
   "name": "育衛者",
   "keywords": "探究心・共有意欲・誠実な役目遂行"
  },
  "DECT": {
   "code": "DECT",
   "element": "dendro",
   "weapon": "catalyst",
   "name": "叡結者",
   "keywords": "探究心・共有意欲・独自性"
  },
  "DEBW": {
   "code": "DEBW",
   "element": "dendro",
   "weapon": "bow",
   "name": "見守者",
   "keywords": "探究心・共有意欲・精密な集中力"
  }
 },
 "TAG_GROUPS": [
  {
   "key": "game",
   "label": "原神で好きなこと",
   "tags": [
    "世界探索",
    "ゲーム内撮影",
    "ストーリー鑑賞",
    "世界観考察",
    "キャラ育成・厳選",
    "高難度攻略",
    "のんびりマルチ",
    "塵歌壺づくり",
    "推し活"
   ]
  },
  {
   "key": "hobby",
   "label": "ゲーム以外の趣味",
   "tags": [
    "読書",
    "映画・アニメ",
    "音楽",
    "写真",
    "カフェ巡り",
    "料理",
    "旅行",
    "散歩"
   ]
  },
  {
   "key": "create",
   "label": "創作・活動",
   "tags": [
    "イラスト",
    "文章",
    "動画編集",
    "配信",
    "音楽制作"
   ]
  },
  {
   "key": "relate",
   "label": "私との付き合い方",
   "tags": [
    "少人数だと話しやすい",
    "まずは聞き役",
    "自分のペースで仲良くなりたい",
    "一緒に達成したい"
   ]
  },
  {
   "key": "mind",
   "label": "心理",
   "tags": [
    "聞き上手",
    "人見知り",
    "マイペース",
    "好奇心旺盛",
    "慎重派",
    "直感派",
    "凝り性"
   ]
  },
  {
   "key": "values",
   "label": "価値観",
   "tags": [
    "推しを極める",
    "誠実第一",
    "自由が好き",
    "仲間思い",
    "コツコツ型",
    "挑戦したい"
   ]
  },
  {
   "key": "gourmet",
   "label": "グルメ",
   "tags": [
    "甘いもの好き",
    "辛党",
    "ラーメン好き",
    "パン好き"
   ]
  },
  {
   "key": "life",
   "label": "生活",
   "tags": [
    "猫好き",
    "犬好き",
    "インドア派",
    "アウトドア派"
   ]
  }
 ],
 "TIME_TAGS": [
  "朝型",
  "夜型"
 ],
 "TAG_ALIAS": {
  "ボス戦・腕試し": "高難度攻略",
  "探索好き": "世界探索",
  "探索派": "世界探索",
  "育成派": "キャラ育成・厳選",
  "螺旋挑戦": "高難度攻略",
  "高難度挑戦": "高難度攻略",
  "景色を撮る": "ゲーム内撮影",
  "ストーリー重視": "ストーリー鑑賞",
  "まったり協力": "のんびりマルチ",
  "料理好き": "料理",
  "映画": "映画・アニメ"
 },
 "LEGACY_TAGS": [
  "手芸"
 ],
 "LIMITS": {
  "name": 24,
  "oshi": 3,
  "oshiItem": 16,
  "bio": 70,
  "tags": 6,
  "play": 3,
  "battle": 3,
  "arMin": 1,
  "arMax": 60,
  "imageMB": 20,
  "cardW": 1600,
  "cardH": 900
 }
};
  function freeze(o) { Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') freeze(o[k]); }); return Object.freeze(o); }
  freeze(DATA);
  if (typeof module === 'object' && module.exports) module.exports = DATA;
  else root.TravelerData = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
