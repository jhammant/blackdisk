import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crc32, inflateSync } from 'node:zlib';

const SITE = 'https://blackdisk.hammantlabs.com/';
const read = (name, encoding) => readFile(new URL(`../public/${name}`, import.meta.url), encoding);

test('the head has the share tags, with full addresses on the live site', async () => {
  const html = await read('index.html', 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));

  const tags = Object.fromEntries(
    [...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)].map((m) => [m[1], m[2]]),
  );

  assert.ok(tags['og:title']);
  assert.ok(tags['og:description']);
  assert.equal(tags['og:type'], 'website');
  assert.equal(tags['og:url'], SITE);
  assert.equal(tags['og:image'], `${SITE}og.png`);
  assert.equal(tags['og:image:width'], '1200');
  assert.equal(tags['og:image:height'], '630');
  assert.ok(tags['og:image:alt'].length > 20);
  assert.equal(tags['twitter:card'], 'summary_large_image');
});

test('the share picture is a whole PNG of 1200 by 630', async () => {
  const png = await read('og.png');

  const chunks = [];
  for (let at = 8; at < png.length;) {
    const end = at + 8 + png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    assert.equal(png.readUInt32BE(end), crc32(png.subarray(at + 4, end)), `${type} is damaged`);
    chunks.push({ type, data: png.subarray(at + 8, end) });
    at = end + 4;
  }
  const header = chunks[0].data;
  const pixels = inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const bytesPerPixel = { 2: 3, 6: 4 }[header[9]];

  assert.equal(png.toString('latin1', 0, 8), '\x89PNG\r\n\x1a\n');
  assert.equal(chunks[0].type, 'IHDR');
  assert.equal(chunks.at(-1).type, 'IEND');
  assert.deepEqual([header.readUInt32BE(0), header.readUInt32BE(4)], [1200, 630]);
  assert.equal(pixels.length, 630 * (1 + 1200 * bytesPerPixel));
});

test('robots.txt and sitemap.xml point at the live site', async () => {
  const [robots, sitemap] = await Promise.all([read('robots.txt', 'utf8'), read('sitemap.xml', 'utf8')]);

  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${SITE}sitemap.xml`));
  assert.ok(sitemap.includes(`<loc>${SITE}</loc>`));
});

test('no .wrap rule sets space above or below, so sections and the footer keep their own', async () => {
  const css = (await read('style.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');

  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
  const wraps = rules.filter((r) => /\.wrap(?![\w-])/.test(r.selector));
  const bodies = (selector) => rules.filter((r) => r.selector === selector).map((r) => r.body);

  assert.ok(wraps.length > 0);
  for (const { body } of wraps) assert.doesNotMatch(body, /(?:padding|margin)(?:-top|-bottom|-block[a-z-]*)?\s*:/);
  assert.deepEqual(bodies('section').map((b) => b.match(/padding: ([^;]+)/)?.[1]), ['88px 0 32px']);
  assert.deepEqual(bodies('footer').map((b) => b.match(/padding: ([^;]+)/)?.[1]), ['40px 24px 80px']);
});
