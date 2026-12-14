// Plays the role of the external provider: sends a GitHub-style signed webhook to EchoPulsar.
import { createHmac } from 'node:crypto';

const url = process.argv[2] ?? 'http://localhost:4040/hook/orders';
const secret = process.env.WEBHOOK_SECRET ?? 'dev-secret';
const body = JSON.stringify({ event: 'order.paid', order: 'A-1001', amount: 4200 });

const response = await fetch(url, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
  },
  body,
});

console.log(`${url} -> ${response.status} ${await response.text()}`);
