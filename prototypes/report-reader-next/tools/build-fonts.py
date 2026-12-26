# 書体だけを作り直す（本文と画面の文字に必要な字だけを残す）。 使い方: build-fonts.py <fonts展開先> <新版のルート>
import sys,os,glob,subprocess
from concurrent.futures import ProcessPoolExecutor
fonts,root=sys.argv[1:3]; A=root+'/assets/'
chars=set(map(chr,range(0x20,0x7f)))
for f in glob.glob(root+'/fixtures/*.js')+glob.glob(root+'/ui/*.js')+[root+'/index.html']: chars|=set(open(f,encoding='utf-8').read())
import tempfile; t=tempfile.mkstemp(suffix='.txt')[1]; open(t,'w',encoding='utf-8').write(''.join(sorted(c for c in chars if c>=' ')))
def font(a):
    p=glob.glob(fonts+'/**/'+a[0]+'.ttf',recursive=True)[0]; os.makedirs(A+'fonts',exist_ok=True)
    subprocess.run([sys.executable,'-m','fontTools.subset',p,'--text-file='+t,'--flavor=woff2','--output-file='+A+'fonts/'+a[1]+'.woff2','--layout-features=kern,palt,liga'],check=True)
with ProcessPoolExecutor(3) as ex: list(ex.map(font,(('NotoSerifJP_600SemiBold','serif-600'),('NotoSansJP_400Regular','sans-400'),('NotoSansJP_700Bold','sans-700'))))
