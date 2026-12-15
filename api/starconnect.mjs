// api/starconnect.mjs — 星縁スターコネクト（マイページのプロフィール・つながり・相性解析）。
//   POST ?op=me | save | people | person | heart | star | withdraw | block | unblock | report |
//            pair-quote | pair-buy | pair-confirm | pair-list | pair-view | pair-refuse（lib/starconnect.mjs）
//   STARCONNECT_ENABLED=true の時だけ動く（未設定なら 404）。
import { createRequire } from 'node:module';
import { createHandler } from '../lib/starconnect.mjs';

const require = createRequire(import.meta.url);
const handle = createHandler({
  env: process.env,
  fetchImpl: (...args) => fetch(...args),
  stripeFactory: (key) => require('stripe')(key, { maxNetworkRetries: 1, timeout: 10000 }),
});

export default async function handler(req, res) {
  let op = null;
  try { op = new URL(req.url || '/', 'http://x').searchParams.get('op'); } catch { op = null; }
  return handle(req, res, /^[a-z-]{2,32}$/.test(op || '') ? op : '');
}
