// lib/starconnect-public-id.mjs — 公開 URL の短い ID（/t/ の後ろの6文字。docs/sql/starconnect_09）。
//   ・内部の slug と旧 URL は変えない。短い ID は同じプロフィールの別名で、公開・非公開の判定はいつも sc_profiles 側で行う
//   ・ID は秘密ではない（知っていても、非公開のページは開けない）
//   ・表が無い・発行できない時は空のまま返す：画面は今の有効な URL（slug）を使い続ける
export const CODE_RE = /^[a-hjkmnp-z2-9]{6}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// 行に pid（短い ID。無ければ空）を付ける。select は (問い合わせ) => 行の配列
export async function withPublicIds(select, rows) {
  const ids = [...new Set((rows || []).map((r) => r && r.id).filter((x) => UUID_RE.test(x || '')))];
  let got = [];
  if (ids.length) try { got = await select(`sc_public_ids?profile_id=in.(${ids.map((x) => `"${x}"`).join(',')})&select=code,profile_id`); } catch { got = []; }
  const by = new Map((got || []).map((x) => [x.profile_id, x.code]));
  (rows || []).forEach((r) => { if (r) r.pid = CODE_RE.test(by.get(r.id) || '') ? by.get(r.id) : ''; });
  return rows;
}
// URL の値（短い ID か旧 slug）→ sc_profiles の絞り込み。見つからない短い ID は、同じ形の旧 slug として探す
export async function profileFilter(select, key) {
  if (CODE_RE.test(key)) {
    let r = []; try { r = await select(`sc_public_ids?code=eq.${key}&select=profile_id`); } catch { r = []; }
    if (r[0]) return UUID_RE.test(r[0].profile_id || '') ? `id=eq.${r[0].profile_id}` : null;   // 消えた人の ID：だれのページも出さない
  }
  return `slug=eq.${key}`;
}
// 公開中の人に1つだけ発行する（すでにあれば同じものが返る。DB の関数が一意に決める）
export async function issuePublicId({ url, headers, fetchImpl, id }) {
  try {
    const res = await fetchImpl(`${url}/rest/v1/rpc/sc_issue_public_id`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_profile: id }) });
    const v = res.ok ? await res.json() : null;
    return typeof v === 'string' && CODE_RE.test(v) ? v : '';
  } catch { return ''; }
}
