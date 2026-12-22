import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const SITE = 'https://blackdisk.hammantlabs.com/';
const read = (name, encoding) => readFile(new URL(`../public/${name}`, import.meta.url), encoding);

test('the head has the share tags, with full addresses on the live site', async () => {
  const html = await read('index.html', 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));

  const tags = Object.fromEntries(
    [...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)].map((m) => [m[1], m[2]]),
  );

  assert.equal(tags['og:url'], SITE);
  assert.equal(tags['og:image'], `${SITE}og.png`);
  assert.equal(tags['og:image:width'], '1200');
  assert.equal(tags['og:image:height'], '630');
  assert.ok(tags['og:image:alt'].length > 20);
  assert.equal(tags['twitter:card'], 'summary_large_image');
});

test('the share picture is a PNG of 1200 by 630', async () => {
  const png = await read('og.png');

  const size = [png.readUInt32BE(16), png.readUInt32BE(20)];

  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual(size, [1200, 630]);
});

test('robots.txt and sitemap.xml point at the live site', async () => {
  const [robots, sitemap] = await Promise.all([read('robots.txt', 'utf8'), read('sitemap.xml', 'utf8')]);

  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${SITE}sitemap.xml`));
  assert.ok(sitemap.includes(`<loc>${SITE}</loc>`));
});

test('.wrap sets side space only, so sections and the footer keep their own above and below', async () => {
  const css = await read('style.css', 'utf8');

  const rule = css.match(/^\.wrap \{([^}]*)\}/m)[1];

  assert.doesNotMatch(rule, /(?:padding|margin)(?:-top|-bottom|-block[a-z-]*)?:/);
});
