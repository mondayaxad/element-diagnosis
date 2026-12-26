// 改修 v5：指示書「Claude_Reader」の反映。v4 の後に一度だけ通す。
import { calm, moves } from './v5/kit.mjs'; import { es, ds } from './v5/standard.mjs';
import { ec } from './v5/eti.mjs'; import { dc } from './v5/dipper.mjs';
export function revise5(B, SC) {
  const m = B['eti-complete'].find((p) => p.id === 'p07').blocks.find((b) => b.t === 'chars').items[4];
  es(B['eti-standard'], SC, { fifth: { name: m.name, v: m.v } }); ds(B['dti-standard'], SC); ec(B['eti-complete'], SC); dc(B['dti-complete'], SC);
  let cut = 0; for (const b of Object.values(B)) cut += calm(b); return { moves, cut };
}
