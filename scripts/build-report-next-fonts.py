# 新しい紙面の書体（本文の資料と画面の文字に必要な字だけを残す）。 使い方: python3 scripts/build-report-next-fonts.py <Noto の ttf を展開した場所>
import glob,subprocess,sys,tempfile
c=set(map(chr,range(0x20,0x7f)))
for g in ('lib/report-next/*','report-next/ui/*.js','api/_complete/rc1/src/content/*.json','api/_complete/rc1/src/build-claims.js','js/characters124_v2_2.js','lib/starconnect.mjs','report.html'):
    for f in glob.glob(g): c|=set(open(f,encoding='utf-8').read())
t=tempfile.mkstemp(suffix='.txt')[1]; open(t,'w',encoding='utf-8').write(''.join(sorted(x for x in c if x>=' ')))
for a,b in (('NotoSerifJP_600SemiBold','serif-600'),('NotoSansJP_400Regular','sans-400'),('NotoSansJP_700Bold','sans-700')):
    p=glob.glob(sys.argv[1]+'/**/'+a+'.ttf',recursive=True)[0]
    subprocess.run([sys.executable,'-m','fontTools.subset',p,'--text-file='+t,'--flavor=woff2','--output-file=report-next/assets/fonts/'+b+'.woff2','--layout-features=kern,palt,liga'],check=True)
print(len(c),'字')
