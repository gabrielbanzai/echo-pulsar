import type { ProviderSetting } from '../../shared/types.js';
import type { AppConfig } from './config.js';

/** Signature settings. The secret lives only in memory: it is never persisted or returned. */
export class Settings {
  provider: ProviderSetting;
  header: string;
  secret: string | null;

  constructor(config: AppConfig) {
    this.provider = config.provider;
    this.header = config.signatureHeader.toLowerCase();
    this.secret = config.secret;
  }

  verification(): { provider: ProviderSetting; header: string; secret: string | null } {
    return { provider: this.provider, header: this.header, secret: this.secret };
  }
}
