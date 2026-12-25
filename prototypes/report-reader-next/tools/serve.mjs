// この試作だけの静的サーバー。 node tools/serve.mjs [port]  停止は Ctrl+C
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), PORT = Number(process.argv[2] || 4917), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2' };
http.createServer((q, r) => { let f; try { f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400).end(); return; } if (f.endsWith(path.sep)) f += 'index.html';
  const rel = path.relative(ROOT, f), ok = /^(index\.html|ui\/|styles\/|fixtures\/[\w-]+\.js|assets\/)/.test(rel);
  if (!ok || q.method !== 'GET' || !T[path.extname(f)] || !fs.existsSync(f)) { r.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('ありません'); return; }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)], 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }); fs.createReadStream(f).pipe(r); }).listen(PORT, '127.0.0.1', () => console.log('http://127.0.0.1:' + PORT + '/'));
