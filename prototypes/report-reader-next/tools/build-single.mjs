// 一枚の HTML に固める（端末で直接開いて見るため）。 node tools/build-single.mjs <出力先.html>
// 外へ配るためのものではありません。画面を開く鍵の再現は、本物のアクセス制御の代わりにはなりません
import fs from 'node:fs'; import path from 'node:path';
const R = path.resolve(import.meta.dirname, '..'), rd = (f) => fs.readFileSync(path.join(R, f), 'utf8'), b64 = (f) => fs.readFileSync(path.join(R, f)).toString('base64');
const files = (d) => fs.readdirSync(path.join(R, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(d + '/' + e.name) : [d + '/' + e.name]);
const inline = {}; for (const f of files('assets').filter((f) => f.endsWith('.webp'))) inline[f] = 'data:image/webp;base64,' + b64(f);
const css = (rd('styles/app.css') + rd('styles/v6.css')).replace(/url\(\.\.\/assets\/([^)]+)\)/g, (_, f) => `url(data:${f.endsWith('woff2') ? 'font/woff2' : 'image/webp'};base64,${b64('assets/' + f)})`);
const js = (s) => s.replace(/<\/script/gi, '<\\/script'), tag = (s) => '<script>' + js(s) + '</script>';
const books = fs.readdirSync(path.join(R, 'fixtures')).filter((f) => f.endsWith('.js') && f !== 'common.js');
let h = rd('index.html').replace("script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'", "script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:")
  .replace('<link rel="stylesheet" href="styles/app.css">', () => '<style>' + css + '</style>').replace('<link rel="stylesheet" href="styles/v6.css">', '')
  .replace('<script src="ui/store.js"></script>', () => tag(rd('ui/store.js') + ';window.RRN_INLINE=' + JSON.stringify(inline)))
  .replace('<script src="fixtures/common.js"></script>', () => tag(rd('fixtures/common.js')) + books.map((f) => tag(rd('fixtures/' + f))).join('\n'))
  .replace(/<script src="(ui\/[a-z]+\.js)"><\/script>/g, (_, f) => tag(rd(f)));
if (/(src|href)="(?!data:|#)[^"]+"/.test(h.replace(/<script>[\s\S]*?<\/script>/g, ''))) throw new Error('外の参照が残っています');
fs.writeFileSync(process.argv[2], h); console.log(process.argv[2], Math.round(fs.statSync(process.argv[2]).size / 1024) + 'KB');
