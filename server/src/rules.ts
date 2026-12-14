import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  Pair,
  ProviderSetting,
  ReceiverInput,
  ReceiverView,
  Rejection,
  ResponseContentType,
} from '../../shared/types.js';
import type { AppConfig } from './config.js';
import { findHeader, verifySignature } from './hmac.js';

export const PROVIDER_SETTINGS = [
  'auto',
  'generic',
  'github',
  'stripe',
  'slack',
  'shopify',
  'standard',
  'token',
] as const satisfies readonly ProviderSetting[];

export const AUTH_TYPES = ['none', 'basic', 'bearer', 'header', 'query'] as const;
export const METHODS = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'] as const;
/** No HTML or SVG: an answer chosen by a visitor must never run as a page on this origin. */
export const CONTENT_TYPES: readonly ResponseContentType[] = [
  'application/json',
  'text/plain',
  'application/xml',
  'text/xml',
];
export const MAX_DELAY_MS = 30_000;
export const DEMO_MAX_DELAY_MS = 10_000;
export const MAX_RESPONSE_BODY = 4096;
const DEMO_MAX_INBOXES = 2000;

/** How one inbox receives webhooks. Secrets live only in memory: never persisted or returned. */
export interface Rules {
  methods: string[];
  auth: { type: (typeof AUTH_TYPES)[number]; name: string; value: string };
  signature: { provider: ProviderSetting; header: string; secret: string | null; required: boolean };
  response: { status: number; contentType: ResponseContentType; body: string; delayMs: number };
}

function defaultRules(config: AppConfig): Rules {
  return {
    methods: [],
    auth: { type: 'none', name: '', value: '' },
    signature: {
      provider: config.provider,
      header: config.signatureHeader.toLowerCase(),
      secret: config.secret,
      required: false,
    },
    response: { status: 200, contentType: 'application/json', body: '', delayMs: 0 },
  };
}

export class RuleBook {
  private readonly byOwner = new Map<string | undefined, Rules>();
  readonly defaults: Rules;

  constructor(private readonly config: AppConfig) {
    this.defaults = defaultRules(config);
  }

  get(owner: string | undefined): Rules {
    return this.byOwner.get(owner) ?? this.defaults;
  }

  reset(owner: string | undefined): void {
    this.byOwner.delete(owner);
  }

  /** Returns why the input cannot be applied, or null once it is stored. */
  set(owner: string | undefined, input: ReceiverInput): string | null {
    const current = this.get(owner);
    const { type } = input.auth;
    // A kept password only makes sense for the same kind of authentication.
    const value = input.auth.value || (type === current.auth.type ? current.auth.value : '');
    const name = type === 'header' ? input.auth.name.trim().toLowerCase() : input.auth.name.trim();
    if (type !== 'none' && !value) return 'Type the password or token for this authentication.';
    if ((type === 'header' || type === 'query') && !name) return 'Type the name of the header or parameter.';
    if (type === 'header' && !/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name)) return 'That is not a valid header name.';

    const { secret } = input.signature;
    const nextSecret = secret === undefined ? current.signature.secret : secret || null;
    if (input.signature.required && !nextSecret) return 'Set a signature secret before requiring signatures.';

    const maxDelay = this.config.demo ? DEMO_MAX_DELAY_MS : MAX_DELAY_MS;
    if (this.config.demo && !this.byOwner.has(owner) && this.byOwner.size >= DEMO_MAX_INBOXES) {
      this.byOwner.delete(this.byOwner.keys().next().value);
    }
    this.byOwner.set(owner, {
      methods: [...new Set(input.methods)],
      auth: type === 'none' ? { type, name: '', value: '' } : { type, name, value },
      signature: {
        provider: input.signature.provider,
        header: input.signature.header.toLowerCase(),
        secret: nextSecret,
        required: input.signature.required,
      },
      response: { ...input.response, delayMs: Math.min(input.response.delayMs, maxDelay) },
    });
    return null;
  }

  view(owner: string | undefined): ReceiverView {
    const { methods, auth, signature, response } = this.get(owner);
    return {
      methods,
      auth: { type: auth.type, name: auth.name, hasValue: auth.value !== '' },
      signature: {
        provider: signature.provider,
        header: signature.header,
        hasSecret: signature.secret !== null,
        required: signature.required,
      },
      response,
    };
  }
}

/** Compares digests, so neither content nor length leaks through timing. */
function sameText(a: string, b: string): boolean {
  const hash = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}

function authorized(auth: Rules['auth'], headers: Pair[], query: URLSearchParams): boolean {
  switch (auth.type) {
    case 'none':
      return true;
    case 'header':
      return sameText(findHeader(headers, auth.name) ?? '', auth.value);
    case 'query':
      return sameText(query.get(auth.name) ?? '', auth.value);
    case 'basic':
    case 'bearer': {
      const [scheme = '', credential = ''] = (findHeader(headers, 'authorization') ?? '').trim().split(/\s+/);
      if (scheme.toLowerCase() !== auth.type) return false;
      return auth.type === 'bearer'
        ? sameText(credential, auth.value)
        : sameText(Buffer.from(credential, 'base64').toString('utf8'), `${auth.name}:${auth.value}`);
    }
  }
}

/** Why a request is turned down under these rules, or null when it is accepted. */
export function rejectionOf(
  rules: Rules,
  request: { method: string; headers: Pair[]; query: URLSearchParams; body: Buffer },
): { status: number; rejected: Rejection; error: string } | null {
  if (rules.methods.length > 0 && !rules.methods.includes(request.method)) {
    return { status: 405, rejected: 'method', error: `This address only accepts ${rules.methods.join(', ')}.` };
  }
  if (!authorized(rules.auth, request.headers, request.query)) {
    return { status: 401, rejected: 'auth', error: 'Wrong or missing credentials.' };
  }
  if (rules.signature.required) {
    const result = verifySignature(request.headers, request.body, { ...rules.signature, receivedAt: new Date() });
    if (result.status !== 'valid') return { status: 401, rejected: 'signature', error: result.detail };
  }
  return null;
}
