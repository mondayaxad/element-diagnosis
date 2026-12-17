// lib/starconnect-media.mjs — 星縁スターコネクトの画像（プロフィール画像・表紙・プロフィールカード）。
//   ・置き場所は非公開の Storage（バケット sc-media）。サーバー用キーだけで読み書きする。
//   ・パスは「<プロフィールID>/<種類>-<乱数>.<拡張子>」。DB には "sc:" を付けたパスだけを残す（画像そのものは DB に入れない）。
//   ・画面へは、見てよい人にだけ、期限つきの署名付き URL を渡す（1時間）。公開ページの X のプレビューは /t/:slug/card が公開中の人だけ返す。
//   ・受け付けるのは JPEG と WebP だけ（先頭のバイトで確かめる）。PNG・SVG・GIF は受け付けない。
import crypto from 'node:crypto';

export const MEDIA_BUCKET = 'sc-media';
export const MEDIA_KINDS = { avatar: 100, banner: 200, card: 400 };   // KB の上限（avatar・banner は js/seien-core.js の MEDIA_LIMITS と同じ）
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const MEDIA_PATH_RE = new RegExp(`^(${UUID})/(avatar|banner|card)-[0-9a-f]{24}\\.(jpg|webp)$`);
export const MEDIA_REF_RE = new RegExp(`^sc:(${UUID})/(avatar|banner|card)-[0-9a-f]{24}\\.(jpg|webp)$`);
export const SIGN_SECONDS = 3600;

// data:image/jpeg|webp;base64,... → { buf, ext, mime }。形式・先頭のバイト・大きさが合わなければ null
export function decodeImage(data, maxKB) {
  const m = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > maxKB * 1024) return null;
  const jpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const webp = buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
  if (m[1] === 'jpeg' && !jpeg) return null;
  if (m[1] === 'webp' && !webp) return null;
  return { buf, ext: m[1] === 'jpeg' ? 'jpg' : 'webp', mime: `image/${m[1]}` };
}
export function newMediaPath(profileId, kind, ext) { return `${profileId}/${kind}-${crypto.randomBytes(12).toString('hex')}.${ext}`; }

export function mediaStore(conn, fetchImpl) {
  const base = `${conn.supabaseUrl}/storage/v1`;
  const enc = (key) => key.split('/').map(encodeURIComponent).join('/');
  const call = async (url, opts) => { try { return await fetchImpl(url, opts); } catch { const e = new Error('storage_unavailable'); e.transient = true; e.code = 'storage_unavailable'; throw e; } };
  const fail = (res) => { const e = new Error('storage_error'); e.code = res.status >= 500 || res.status === 429 ? 'storage_unavailable' : 'storage_rejected'; e.transient = res.status >= 500 || res.status === 429; return e; };
  return {
    async put(path, img) {
      if (!MEDIA_PATH_RE.test(path)) throw new Error('bad_path');
      const res = await call(`${base}/object/${MEDIA_BUCKET}/${enc(path)}`, {
        method: 'POST', headers: Object.assign({}, conn.adminHeaders(), { 'Content-Type': img.mime, 'x-upsert': 'false', 'cache-control': 'max-age=3600' }), body: img.buf,
      });
      if (!res.ok) throw fail(res);
    },
    async remove(paths) {
      const ok = paths.filter((p) => MEDIA_PATH_RE.test(p || ''));
      if (!ok.length) return;
      try {
        await call(`${base}/object/${MEDIA_BUCKET}`, { method: 'DELETE', headers: Object.assign({}, conn.adminHeaders(), { 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: ok }) });
      } catch { /* 消せなくても表示には使われない（DB から外している） */ }
    },
    // パス → 署名付き URL。読めなかったものは入れない（画面は画像なしで出す）
    async sign(paths) {
      const ok = [...new Set(paths.filter((p) => MEDIA_PATH_RE.test(p || '')))];
      const out = {};
      if (!ok.length) return out;
      try {
        const res = await call(`${base}/object/sign/${MEDIA_BUCKET}`, { method: 'POST', headers: Object.assign({}, conn.adminHeaders(), { 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: SIGN_SECONDS, paths: ok }) });
        if (!res.ok) return out;
        const rows = await res.json().catch(() => null);
        (Array.isArray(rows) ? rows : []).forEach((r) => { if (r && !r.error && typeof r.signedURL === 'string' && ok.includes(r.path) && /^\/object\/sign\//.test(r.signedURL)) out[r.path] = base + r.signedURL; });
      } catch { /* 画像なしで続ける */ }
      return out;
    },
    async get(path) {
      if (!MEDIA_PATH_RE.test(path || '')) return null;
      const res = await call(`${base}/object/authenticated/${MEDIA_BUCKET}/${enc(path)}`, { headers: conn.adminHeaders() });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length || buf.length > MEDIA_KINDS.card * 1024) return null;
      return { buf, mime: path.endsWith('.webp') ? 'image/webp' : 'image/jpeg' };
    },
  };
}

// 本人の行に残す画像の参照：自分のフォルダの "sc:" パスだけ（データ URI・他人のパス・見本以外の URL は落とす）
export function cleanMedia(person) {
  const out = {};
  const media = person && person.media && typeof person.media === 'object' ? person.media : {};
  Object.keys(media).slice(0, 12).forEach((mid) => {
    const src = media[mid] && media[mid].src;
    const m = MEDIA_REF_RE.exec(String(src || ''));
    if (/^[A-Za-z0-9_-]{1,24}$/.test(mid) && m && m[1] === person.id && m[2] !== 'card') out[mid] = { src };
  });
  return out;
}
