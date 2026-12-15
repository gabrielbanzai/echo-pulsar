import type { ProviderSetting } from '../../shared/types.js';

export interface AppConfig {
  host: string;
  port: number;
  /** Default replay destination shown in the UI. */
  target: string;
  secret: string | null;
  provider: ProviderSetting;
  signatureHeader: string;
  demo: boolean;
  /** Directory for persisted history; null keeps everything in memory. */
  dataDir: string | null;
  /** History size; on a demo this is the limit of each visitor. */
  maxEvents: number;
  /** Demo only: events kept across all visitors. */
  demoTotalEvents: number;
  /** Demo only: requests per minute accepted from one address. */
  demoRateLimit: number;
  /** Largest accepted webhook body, in bytes. */
  maxBodyBytes: number;
  /** Largest total size of stored request and response bodies, in bytes. */
  maxStoreBytes: number;
  replayTimeoutMs: number;
  /** Extra Host names allowed to reach the dashboard and API. */
  allowedHosts: string[];
  /** Public origin used in link-preview tags; when null it is derived from the request. */
  publicUrl: string | null;
  /** Directory with the built web UI; null serves the API only. */
  webDir: string | null;
}

export const DEMO_SECRET = 'echo-pulsar-demo-secret';
export const DEMO_MAX_EVENTS = 50;
export const DEMO_MAX_BODY_BYTES = 64 * 1024;
export const DEMO_MAX_STORE_BYTES = 30 * 1024 * 1024;

export const DEFAULT_CONFIG: AppConfig = {
  host: '127.0.0.1',
  port: 4040,
  target: 'http://localhost:3000/webhook',
  secret: null,
  provider: 'auto',
  signatureHeader: 'x-signature',
  demo: false,
  dataDir: '.echo-pulsar',
  maxEvents: 500,
  demoTotalEvents: 1000,
  demoRateLimit: 120,
  maxBodyBytes: 5 * 1024 * 1024,
  maxStoreBytes: 100 * 1024 * 1024,
  replayTimeoutMs: 15_000,
  allowedHosts: [],
  publicUrl: null,
  webDir: null,
};

export function resolveConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const config = { ...DEFAULT_CONFIG, ...overrides };
  if (!config.demo) return config;
  return {
    ...config,
    target: '/demo-target',
    secret: config.secret ?? DEMO_SECRET,
    dataDir: null,
    maxEvents: Math.min(config.maxEvents, DEMO_MAX_EVENTS),
    maxBodyBytes: Math.min(config.maxBodyBytes, DEMO_MAX_BODY_BYTES),
    maxStoreBytes: Math.min(config.maxStoreBytes, DEMO_MAX_STORE_BYTES),
  };
}
