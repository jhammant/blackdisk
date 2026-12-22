// Renders tools/og.html to public/og.png (1200 by 630) in a headless Chrome.
// No packages needed: Node 22+ has the WebSocket used to talk to the browser.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILES = ['/tools/og.html', '/public/style.css', '/public/lens.js', '/public/ember.js'];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const chrome = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome not found. Set CHROME to its path.');

const server = createServer(async (req, res) => {
  if (!FILES.includes(req.url)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(req.url)] });
  res.end(await readFile(join(ROOT, req.url)));
});
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });

const profile = await mkdtemp(join(tmpdir(), 'og-'));
const browser = spawn(chrome, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const closed = new Promise((ok) => { browser.once('close', ok); });

try {
  const port = await new Promise((ok, fail) => {
    let log = '';
    browser.stderr.on('data', (d) => {
      log += d;
      const m = log.match(/ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) ok(m[1]);
    });
    browser.once('error', fail);
    browser.once('exit', () => fail(new Error(`Chrome stopped early:\n${log}`)));
    setTimeout(() => fail(new Error(`Chrome did not start:\n${log}`)), 30_000).unref();
  });
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  const waiting = new Map();
  let id = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const w = waiting.get(msg.id);
    if (!w) return;
    waiting.delete(msg.id);
    if (msg.error) w.fail(new Error(msg.error.message)); else w.ok(msg.result);
  };
  const send = (method, params = {}) => new Promise((ok, fail) => {
    waiting.set(++id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/tools/og.html` });
  const deadline = Date.now() + 30_000;
  for (;;) {
    const { result } = await send('Runtime.evaluate', { expression: 'document.documentElement.dataset.ready' });
    if (result.value === 'yes') break;
    if (Date.now() > deadline) throw new Error('The picture was not drawn within 30 seconds.');
    await new Promise((ok) => { setTimeout(ok, 100); });
  }
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(ROOT, 'public/og.png'), Buffer.from(shot.data, 'base64'));
  ws.close();
  console.log('Wrote public/og.png');
} finally {
  browser.kill();
  await closed;
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
