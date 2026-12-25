# 素材を新しいフォルダへ縮小コピーする（元の素材は変更しない）。 使い方: build-assets.py <kit> <fonts展開先> <新版のルート>
import sys,os,glob,json,subprocess
from PIL import Image
kit,fonts,root=sys.argv[1:4]; A=root+'/assets/'
jobs=[]
def put(*a): jobs.append(a)
def do(a):
    src,dst,size=a; q=86
    os.makedirs(os.path.dirname(A+dst),exist_ok=True); im=Image.open(src).convert('RGBA'); im.thumbnail((size,size),Image.LANCZOS); im.save(A+dst,'WEBP',quality=q,method=4)
for f in glob.glob(kit+'/assets/motifs/ETI/*/*.webp'): put(f,'eti/'+os.path.basename(f),300)
for f in glob.glob(kit+'/assets/motifs/DTI/*.webp'): put(f,'dti/'+os.path.basename(f),300)
st=lambda f:os.path.basename(f).rsplit('.',1)[0].split('-',1)[-1] if os.path.basename(f)[0].isdigit() else os.path.basename(f).rsplit('.',1)[0]
for f in glob.glob(kit+'/assets/elements/*.png'): put(f,'el/'+st(f)+'.webp',360)
for f in glob.glob(kit+'/assets/dti-crystal/*.png'): put(f,'cr/'+st(f)+'.webp',360)
for f in glob.glob(kit+'/assets/weapons/dark/*.png'): put(f,'wp/'+st(f)+'.webp',300)
for f in glob.glob(kit+'/assets/regions/dark/*.png'): put(f,'rg/'+st(f)+'.webp',300)
for f in glob.glob(kit+'/assets/phases/*.png'): put(f,'phase/'+st(f)+'.webp',240)
for f in glob.glob(kit+'/assets/traits/*/*.png'): put(f,'trait/'+st(f)+'.webp',120)
from concurrent.futures import ProcessPoolExecutor
with ProcessPoolExecutor(4) as ex: list(ex.map(do,jobs))
im=Image.open(kit+'/assets/night-lake.webp').convert('RGB'); im.save(A+'night-lake.webp','WEBP',quality=82,method=6)
chars=set(map(chr,range(0x20,0x7f)))
for f in glob.glob(root+'/fixtures/*.js')+glob.glob(root+'/ui/*.js')+[root+'/index.html']: chars|=set(open(f,encoding='utf-8').read())
import tempfile; t=tempfile.mkstemp(suffix='.txt')[1]; open(t,'w',encoding='utf-8').write(''.join(sorted(c for c in chars if c>=' ')))
def font(a):
    p=glob.glob(fonts+'/**/'+a[0]+'.ttf',recursive=True)[0]; os.makedirs(A+'fonts',exist_ok=True)
    subprocess.run([sys.executable,'-m','fontTools.subset',p,'--text-file='+t,'--flavor=woff2','--output-file='+A+'fonts/'+a[1]+'.woff2','--layout-features=kern,palt,liga'],check=True)
with ProcessPoolExecutor(3) as ex: list(ex.map(font,(('NotoSerifJP_600SemiBold','serif-600'),('NotoSansJP_400Regular','sans-400'),('NotoSansJP_700Bold','sans-700'))))
print(sum(os.path.getsize(f) for f in glob.glob(A+'**/*',recursive=True) if os.path.isfile(f))//1024,'KB')
