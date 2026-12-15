import { parseArgs } from 'node:util';
import type { AppConfig } from '../../server/src/config.js';
import { PROVIDER_SETTINGS } from '../../server/src/rules.js';
import type { ProviderSetting } from '../../shared/types.js';

export const HELP = `EchoPulsar - capture, inspect, verify and replay webhooks locally.

Usage
  echo-pulsar [options]

Options
  -p, --port <number>       Port to listen on (default 4040, env PORT)
      --host <address>      Interface to bind (default 127.0.0.1)
  -t, --target <url>        Default replay destination (default http://localhost:3000/webhook)
  -s, --secret <value>      Signing secret; prefer env ECHO_PULSAR_SECRET
      --provider <name>     auto | generic | github | stripe | slack | shopify |
                            standard | token (default auto)
      --signature-header <name>
                            Header used by the generic provider (default x-signature)
      --data-dir <path>     History directory (default .echo-pulsar)
      --no-persist          Keep history in memory only
      --max-events <n>      History size (default 500)
      --max-body <mb>       Largest accepted body in MiB (default 5)
      --allowed-host <name> Extra Host name allowed to open the dashboard (repeatable)
      --demo                Public demo mode: in memory, replay only to /demo-target
  -h, --help                Show this help

Environment
  ECHO_PULSAR_PUBLIC_URL    Public https address used in link previews (e.g. https://echopulsar.example.com)
  -v, --version             Show the version
`;

export type CliCommand = { action: 'help' } | { action: 'version' } | { action: 'start'; config: Partial<AppConfig> };

function positiveInteger(name: string, value: string, max = Number.MAX_SAFE_INTEGER): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) {
    throw new Error(`--${name} must be a whole number between 1 and ${max}, got "${value}".`);
  }
  return number;
}

export function parseCli(argv: string[], env: NodeJS.ProcessEnv = {}): CliCommand {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: 'string', short: 'p' },
      host: { type: 'string' },
      target: { type: 'string', short: 't' },
      secret: { type: 'string', short: 's' },
      provider: { type: 'string' },
      'signature-header': { type: 'string' },
      'data-dir': { type: 'string' },
      'no-persist': { type: 'boolean' },
      'max-events': { type: 'string' },
      'max-body': { type: 'string' },
      'allowed-host': { type: 'string', multiple: true },
      demo: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });

  if (values.help) return { action: 'help' };
  if (values.version) return { action: 'version' };

  const config: Partial<AppConfig> = {};
  const port = values.port ?? env.PORT;
  if (port) config.port = positiveInteger('port', port, 65_535);
  if (values.host) config.host = values.host;
  if (values.target) config.target = values.target;
  const secret = values.secret ?? env.ECHO_PULSAR_SECRET;
  if (secret) config.secret = secret;
  if (values.provider) {
    if (!(PROVIDER_SETTINGS as readonly string[]).includes(values.provider)) {
      throw new Error(`Unknown provider "${values.provider}". Use one of: ${PROVIDER_SETTINGS.join(', ')}.`);
    }
    config.provider = values.provider as ProviderSetting;
  }
  if (values['signature-header']) config.signatureHeader = values['signature-header'];
  if (values['data-dir']) config.dataDir = values['data-dir'];
  if (values['no-persist']) config.dataDir = null;
  if (values['max-events']) config.maxEvents = positiveInteger('max-events', values['max-events']);
  if (values['max-body']) config.maxBodyBytes = positiveInteger('max-body', values['max-body'], 100) * 1024 * 1024;
  if (values['allowed-host']) config.allowedHosts = values['allowed-host'];
  if (values.demo) config.demo = true;
  if (env.ECHO_PULSAR_PUBLIC_URL) config.publicUrl = env.ECHO_PULSAR_PUBLIC_URL;

  return { action: 'start', config };
}
