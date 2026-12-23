import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const claims = [...app.matchAll(/\['(\w+)', '(.+?)', '(.+?)'\]/g)];

for (const [headline, verdict, reference, evidence] of [
  ['425,000 Suns', 'ok', /Table 1/, /425,000 ± 21,000.*UD\+PM/],
  ['nicknamed V', 'ok', /Methods.*Data/, /detection V/],
  ['23 explanations', 'soft', /Tables 1 and 2/, /23 models.*disk/i],
  ['8 to 17 sigma', 'soft', /Supplement.*p\. 16/, /only if.*7\.25.*3\.90/i],
  ['800 cm² per gram', 'soft', /Supplement.*p\. 17/, /lower limit.*796/i],
]) {
  test(`the paper check for ${headline} gives the verdict, source and evidence`, () => {
    const claim = claims.find(([, , quote]) => quote.includes(headline));
    assert.ok(claim, 'missing claim');
    const [, tag, , note] = claim;
    assert.equal(tag, verdict);
    assert.match(note, reference);
    assert.match(note, evidence);
  });
}

test('the claims link to the full paper and each filter has results', async () => {
  const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('https://arxiv.org/pdf/2601.02466'));
  for (const [, key] of page.matchAll(/data-f="(\w+)"/g)) {
    if (key !== 'all') assert.ok(claims.some(([, tag]) => tag === key), key);
  }
});
