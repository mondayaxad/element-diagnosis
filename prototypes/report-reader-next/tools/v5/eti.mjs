import { maker } from './kit.mjs'; import { a } from './eti-a.mjs'; import { b } from './eti-b.mjs';
export function ec(book, SC) { const pg = maker('eti-complete', book, SC); a(pg, SC.eti); b(pg, SC.eti, book); pg.end(); }
