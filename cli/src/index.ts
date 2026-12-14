#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { buildApp } from '../../server/src/app.js';
import { resolveConfig } from '../../server/src/config.js';
import { VERSION } from '../../server/src/version.js';
import { HELP, parseCli } from './args.js';

async function main(): Promise<void> {
  const command = parseCli(process.argv.slice(2), process.env);
  if (command.action === 'help') {
    console.log(HELP);
    return;
  }
  if (command.action === 'version') {
    console.log(VERSION);
    return;
  }

  const overrides = { ...command.config, webDir: fileURLToPath(new URL('./web', import.meta.url)) };
  const config = resolveConfig(overrides);
  const app = await buildApp(overrides);
  await app.listen({ port: config.port, host: config.host });

  const shown = ['0.0.0.0', '::', '127.0.0.1'].includes(config.host) ? 'localhost' : config.host;
  const base = `http://${shown.includes(':') ? `[${shown}]` : shown}:${config.port}`;
  console.log(`
  EchoPulsar v${VERSION}${config.demo ? '  [demo mode]' : ''}

  Dashboard   ${base}
  Webhooks    ${config.demo ? 'a personal address per visitor, shown in the dashboard' : `${base}/hook/<anything>`}
  Replay to   ${config.target}
  History     ${config.dataDir ?? 'in memory only'}
`);

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      app.close().then(
        () => process.exit(0),
        () => process.exit(1),
      );
    });
  }
}

main().catch((error: unknown) => {
  const failure = error as NodeJS.ErrnoException;
  console.error(
    failure.code === 'EADDRINUSE'
      ? 'echo-pulsar: that port is already in use. Choose another with --port.'
      : `echo-pulsar: ${failure.message}`,
  );
  process.exit(1);
});
