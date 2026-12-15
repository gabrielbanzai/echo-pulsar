// Records product screenshots and animation frames of the dashboard with FICTIONAL data only
// ("Loja Aurora": example.com addresses, a made-up signing secret, a throwaway local receiver).
// Usage: node scripts/capture-screens.mjs <outDir>      (needs `pnpm build` and a Chromium browser)
// Output: <outDir>/shots/*.png (2x) and <outDir>/frames/NN.png (for the animated demo).
import { spawn, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = process.argv[2];
if (!out) throw new Error('Usage: node scripts/capture-screens.mjs <outDir>');
const root = fileURLToPath(new URL('..', import.meta.url));
const shots = join(out, 'shots');
const frames = join(out, 'frames');
mkdirSync(shots, { recursive: true });
mkdirSync(frames, { recursive: true });

const APP_PORT = 4141;
const RECEIVER_PORT = 4142;
const CDP_PORT = 9333;
const SECRET = 'whsec_demo_aurora_fictional';
const hook = (path) => `http://127.0.0.1:${APP_PORT}/hook/${path}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((path) => path && existsSync(path));
if (!browser) throw new Error('No Chromium-based browser found. Set CHROME_PATH.');

// ------------------------------------------------------------------ the "customer app" that receives replays
const receiver = http.createServer((request, response) => {
  let raw = '';
  request.on('data', (chunk) => (raw += chunk));
  request.on('end', () => {
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch {
      /* not JSON */
    }
    const object = body?.data?.object ?? {};
    const refunded = object.status === 'refunded';
    const reply = refunded
      ? { received: true, order: object.metadata?.pedido ?? 'n/a', status: 'refunded', refund: { amount: object.amount, reason: 'customer_request' }, notified: ['email'], handledBy: 'aurora-api@2.4.1' }
      : { received: true, order: object.metadata?.pedido ?? 'n/a', status: 'processed', invoice: 'NF-20418', notified: ['email', 'whatsapp'], handledBy: 'aurora-api@2.4.1' };
    response.writeHead(200, { 'content-type': 'application/json', 'x-request-id': 'req_8f31a2' });
    response.end(JSON.stringify(reply));
  });
});
await new Promise((resolve) => receiver.listen(RECEIVER_PORT, '127.0.0.1', resolve));

// ------------------------------------------------------------------ EchoPulsar itself
const app = spawn(process.execPath, [join(root, 'dist/cli.js'), '--port', String(APP_PORT), '--no-persist', '--secret', SECRET, '--target', `http://127.0.0.1:${RECEIVER_PORT}/webhook`], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'echo-pulsar-shots-'));
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--lang=pt-BR', '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

function stop() {
  for (const child of [chrome, app]) {
    if (child.pid && process.platform === 'win32') {
      try {
        execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        /* already gone */
      }
    } else child.kill();
  }
  receiver.close();
}
process.on('exit', stop);

async function until(task, label) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const value = await task();
      if (value) return value;
    } catch {
      /* retry */
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

await until(async () => (await fetch(`http://127.0.0.1:${APP_PORT}/api/settings`)).ok, 'EchoPulsar');
const target = await until(async () => (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((page) => page.type === 'page'), 'Chrome');

// ------------------------------------------------------------------ minimal DevTools protocol client
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = reject;
});
let counter = 0;
const pending = new Map();
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  const entry = pending.get(message.id);
  if (!entry) return;
  pending.delete(message.id);
  if (message.error) entry.reject(new Error(message.error.message));
  else entry.resolve(message.result);
};
const cdp = (method, params = {}) =>
  new Promise((resolve, reject) => {
    counter += 1;
    pending.set(counter, { resolve, reject });
    socket.send(JSON.stringify({ id: counter, method, params }));
  });
const run = async (expression) => {
  const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
};

const WIDTH = 1440;
const HEIGHT = 900;
await cdp('Page.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });

async function save(file, scale = 2, size = [WIDTH, HEIGHT]) {
  await sleep(450);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size[0], height: size[1], scale } });
  writeFileSync(file, Buffer.from(data, 'base64'));
}
let frame = 0;
const record = async () => {
  frame += 1;
  await save(join(frames, `${String(frame).padStart(2, '0')}.png`), 960 / WIDTH);
};

const click = (selector, text) =>
  run(`(() => { const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})];
    const node = ${text ? `nodes.find((item) => item.textContent.includes(${JSON.stringify(text)}))` : 'nodes[0]'};
    if (!node) throw new Error('Not found: ' + ${JSON.stringify(selector + ' ' + (text ?? ''))}); node.click(); return true; })()`);
const setValue = (selector, value) =>
  run(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value').set;
    setter.call(node, ${JSON.stringify(value)}); node.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);

// ------------------------------------------------------------------ fictional webhooks
const stripeBody = (id, status, pedido, amount) =>
  JSON.stringify({ id: `evt_1Qx${id}`, object: 'event', type: 'payment_intent.succeeded', data: { object: { id: `pi_3Pz${id}`, amount, currency: 'brl', status, customer: 'cus_demo_01', receipt_email: 'marina.souza@example.com', metadata: { pedido } } } });
const stripeHeaders = (body, secret = SECRET) => {
  const t = Math.floor(Date.now() / 1000);
  return { 'content-type': 'application/json', 'user-agent': 'Stripe/1.0 (+https://stripe.com/docs/webhooks)', 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}` };
};
const send = (path, body, headers) => fetch(hook(path), { method: 'POST', body, headers });

const events = [
  () => {
    const body = stripeBody('AuroraA1', 'succeeded', 'AUR-10482', 18990);
    return send('stripe', body, stripeHeaders(body));
  },
  () => {
    const body = JSON.stringify({ ref: 'refs/heads/main', repository: { full_name: 'loja-aurora/storefront' }, pusher: { name: 'ana-dev' }, head_commit: { id: '7c1e9b2', message: 'fix: arredonda o frete' } });
    return send('github', body, { 'content-type': 'application/json', 'x-github-event': 'push', 'user-agent': 'GitHub-Hookshot/aurora', 'x-hub-signature-256': `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}` });
  },
  () => {
    const body = JSON.stringify({ id: 820981, name: '#1042', email: 'rafael.lima@example.com', total_price: '259.90', currency: 'BRL', financial_status: 'paid' });
    return send('shopify', body, { 'content-type': 'application/json', 'x-shopify-topic': 'orders/create', 'x-shopify-hmac-sha256': createHmac('sha256', SECRET).update(body).digest('base64') });
  },
  () => {
    const body = stripeBody('AuroraB2', 'succeeded', 'AUR-10483', 4590);
    return send('stripe', body, stripeHeaders(body, 'whsec_outro_segredo_errado'));
  },
];

// ------------------------------------------------------------------ the recording
await cdp('Page.navigate', { url: `http://127.0.0.1:${APP_PORT}/` });
await until(() => run(`document.querySelector('h1')?.textContent.includes('EchoPulsar')`), 'the dashboard');
await run(`localStorage.setItem('echo-pulsar:lang', 'pt')`);
await cdp('Page.reload');
await until(() => run(`document.querySelector('h1')?.textContent.includes('EchoPulsar')`), 'the dashboard');

await save(join(shots, 'empty.png'));
await record();
await record();
for (const emit of events) {
  await emit();
  await sleep(500);
  await record();
}
await record();

await run(`document.querySelectorAll('aside ul > li > button:first-child')[3].click()`);
await sleep(500);
await save(join(shots, 'dashboard.png'));
await record();
await record();

await click('[role=tab]', 'Assinatura');
await save(join(shots, 'signature.png'));
await record();
await record();

// the rejected event is the most recent one, so it is the first in the list
await run(`document.querySelectorAll('aside ul > li > button:first-child')[0].click()`);
await sleep(300);
await save(join(shots, 'invalid.png'));
await run(`document.querySelectorAll('aside ul > li > button:first-child')[3].click()`);
await sleep(600);
await click('[role=tab]', 'Reenviar');
await sleep(300);
await record();
await click('.btn-echo', '');
await sleep(900);
await record();
await save(join(shots, 'replay.png'));

// edit the payload, re-sign it and send again: the diff shows what changed in the answer
const body = stripeBody('AuroraA1', 'refunded', 'AUR-10482', 18990);
await setValue('textarea[aria-label]', JSON.stringify(JSON.parse(body), null, 2));
await sleep(300);
await record();
await click('.btn-echo', '');
await sleep(1000);
await run(`document.querySelector('#panel-replay .btn-echo')?.scrollIntoView({ block: 'start' })`);
await sleep(400);
await save(join(shots, 'diff.png'));
await record();
await record();
await record();

await click('header button', 'Configurar');
await sleep(500);
await save(join(shots, 'receiver.png'));
await click('header button', 'Voltar');
await click('header button', 'Como usar');
await sleep(500);
await save(join(shots, 'guide.png'));

await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await click('header button', 'Voltar');
await sleep(500);
await save(join(shots, 'mobile.png'), 1, [390, 844]);

console.log(`done: ${shots} and ${frames}`);
socket.close();
stop();
process.exit(0);
