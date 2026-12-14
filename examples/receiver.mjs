// Example app: the kind of webhook consumer you would be developing.
// It listens on http://localhost:3000/webhook, which is EchoPulsar's default replay target.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 3000);
const SECRET = process.env.WEBHOOK_SECRET ?? 'dev-secret';

function isSignatureValid(headers, rawBody) {
  const received = String(headers['x-hub-signature-256'] ?? '');
  const expected = `sha256=${createHmac('sha256', SECRET).update(rawBody).digest('hex')}`;
  return received.length === expected.length && timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

function handle(headers, rawBody) {
  if (!isSignatureValid(headers, rawBody)) return [401, { error: 'invalid signature' }];
  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return [400, { error: 'invalid JSON' }];
  }
  if (typeof event.amount !== 'number') return [422, { error: '"amount" must be a number' }];
  return [200, { processed: true, order: event.order, total: (event.amount / 100).toFixed(2) }];
}

createServer((request, response) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    const [status, payload] =
      request.method === 'POST' && request.url === '/webhook'
        ? handle(request.headers, Buffer.concat(chunks))
        : [404, { error: 'not found' }];
    console.log(`${request.method} ${request.url} -> ${status}`);
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(payload));
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Example app listening on http://localhost:${PORT}/webhook (secret: ${SECRET})`);
});
