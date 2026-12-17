#!/usr/bin/env python3
"""同梱フォントの軽量版（サイトで使う文字＋かな・英数・記号だけ）を作り直す。

記事や文言を増やして、node build.mjs が「同梱フォント（軽量版）に無い文字」を警告した時に使う。
手順（monday-portal で）：
  1) npm i --no-save @fontsource/shippori-mincho-b1@5 @fontsource/zen-kaku-gothic-new@5 @fontsource/cormorant-garamond@5 @fontsource/ibm-plex-mono@5
  2) node tools/fonts-full.mjs node_modules .fonts-full      … 完全版を .fonts-full/ に出す（src/fonts は変えない）
  3) node build.mjs                                          … site/ を最新にする（使う文字を site/ から集めるため）
  4) pip install fonttools brotli
  5) python3 tools/fonts-subset.py .fonts-full               … src/fonts/ の files・fonts.css・chars.txt を作り直す
  6) node build.mjs                                          … 警告が消えたことを確かめる
書体・太さごとに、使う文字を含む unicode-range の分割ファイルをまとめて1つにし、使う文字だけを残す（OFL 1.1 の範囲の改変）。
"""
import sys, os, re, glob, shutil, tempfile, collections
from fontTools.ttLib import TTFont
from fontTools.merge import Merger, Options
from fontTools import subset

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FULL = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.fonts-full'))
OUT = os.path.join(ROOT, 'src', 'fonts')
FAM = {'shippori-mincho-b1': 'Shippori Mincho B1', 'zen-kaku-gothic-new': 'Zen Kaku Gothic New', 'cormorant-garamond': 'Cormorant Garamond', 'ibm-plex-mono': 'IBM Plex Mono'}
if not os.path.exists(os.path.join(FULL, 'fonts.css')):
    sys.exit(f'{FULL}/fonts.css がありません。先に手順 1〜2（完全版を別のフォルダに出す）を実行してください。')

# ---- 使う文字：site/ の HTML・JS・JSON と、記事・データ・ビルドの元、決まった文字（ASCII・かな・記号） ----
parts = []
for pat in ['site/**/*.html', 'site/**/*.json', 'src/assets/*.js', 'content/archive/*.md', 'data/*.json', 'build.mjs']:
    for f in glob.glob(os.path.join(ROOT, pat), recursive=True):
        parts.append(open(f, encoding='utf-8').read())
base = ''.join(chr(c) for c in range(0x20, 0x7f)) + ''.join(chr(c) for c in range(0x3041, 0x3097)) + ''.join(chr(c) for c in range(0x30a1, 0x30fb))
base += 'ー・、。，．：；？！゛゜´｀¨＾￣＿ヽヾゝゞ〃仝々〆〇―‐／＼～∥｜…‥‘’“”（）〔〕［］｛｝〈〉《》「」『』【】＋－±×÷＝≠＜＞≦≧∞∴♂♀°′″℃￥＄￠￡％＃＆＊＠§☆★○●◎◇◆□■△▲▽▼※〒→←↑↓〓↗０１２３４５６７８９'
text = ''.join(sorted(set(''.join(parts) + base)))
cps = set(map(ord, text))

# ---- 必要な分割ファイル（unicode-range が使う文字を含むもの） ----
css = open(os.path.join(FULL, 'fonts.css'), encoding='utf-8').read()
groups = collections.OrderedDict()
for face in css.split('@font-face')[1:]:
    ur = re.search(r'unicode-range:\s*([^;]+);', face); url = re.search(r'url\((?:\./)?files/([^)]+\.woff2)\)', face)
    if not url: continue
    rs = []
    for r in (ur.group(1) if ur else 'U+0-10FFFF').split(','):
        r = r.strip().replace('U+', '')
        if '-' in r: a, b = r.split('-'); rs.append((int(a, 16), int(b, 16)))
        else: rs.append((int(r, 16),) * 2)
    if not any(a <= c <= b for c in cps for a, b in rs): continue
    m = re.match(r'(.+)-([0-9a-z]+(?:-ext)?)-(\d{3})-(normal|italic)\.woff2$', url.group(1))
    fam, _, w, st = m.groups()
    groups.setdefault((fam, w, st), []).append(os.path.join(FULL, 'files', url.group(1)))

# ---- まとめて、使う文字だけ残す ----
newfiles = os.path.join(OUT, 'files.new'); shutil.rmtree(newfiles, ignore_errors=True); os.makedirs(newfiles)
tmp = tempfile.mkdtemp()
out_css = ['/* 同梱フォント・軽量版（SIL Open Font License 1.1。@fontsource 5 の woff2 から、サイトで使う文字だけを残したもの。tools/fonts-subset.py で生成） */']
total = 0
for (fam, w, st), files in groups.items():
    ttfs = []
    for i, f in enumerate(files):
        t = TTFont(f); t.flavor = None; pth = os.path.join(tmp, f'{i}.ttf'); t.save(pth); ttfs.append(pth)
    merged = TTFont(ttfs[0]) if len(ttfs) == 1 else Merger(options=Options(drop_tables=['vhea', 'vmtx'])).merge(ttfs)
    mp = os.path.join(tmp, 'm.ttf'); merged.save(mp)
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']
    font = subset.load_font(mp, opts); sub = subset.Subsetter(opts); sub.populate(text=text); sub.subset(font)
    name = f'{fam}-{w}-{st}.woff2'; subset.save_font(font, os.path.join(newfiles, name), opts)
    total += os.path.getsize(os.path.join(newfiles, name))
    out_css.append(f"@font-face{{font-family:'{FAM[fam]}';font-style:{st};font-display:swap;font-weight:{w};src:url(files/{name}) format('woff2');}}")
    print(f'{name}  分割 {len(files)} → 1  {os.path.getsize(os.path.join(newfiles, name)) // 1024}KB')
shutil.rmtree(tmp)
shutil.rmtree(os.path.join(OUT, 'files'), ignore_errors=True); os.rename(newfiles, os.path.join(OUT, 'files'))
open(os.path.join(OUT, 'fonts.css'), 'w', encoding='utf-8').write('\n'.join(out_css) + '\n')
open(os.path.join(OUT, 'chars.txt'), 'w', encoding='utf-8').write(text)
for fam in FAM:
    lic = os.path.join(FULL, f'LICENSE-{fam}.txt')
    if os.path.exists(lic): shutil.copyfile(lic, os.path.join(OUT, f'LICENSE-{fam}.txt'))
print(f'軽量版：{len(groups)} ファイル・{total // 1024}KB・{len(text)} 字 → src/fonts/')
