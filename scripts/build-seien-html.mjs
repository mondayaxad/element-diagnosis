// seien.html を lib/seien-page.mjs から作る（/t/:slug と同じ外枠）。node scripts/build-seien-html.mjs
import { writeFileSync } from 'node:fs';
import { renderSeienShell } from '../lib/seien-page.mjs';
writeFileSync(new URL('../seien.html', import.meta.url), renderSeienShell());
