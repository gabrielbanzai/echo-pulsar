import type { ProviderSetting } from '../../shared/types';

/** Provider-specific signature presets, listed by the names people know them by. */
export const PRESETS: [ProviderSetting, string][] = [
  ['github', 'GitHub / Meta'],
  ['stripe', 'Stripe'],
  ['slack', 'Slack'],
  ['shopify', 'Shopify'],
  ['standard', 'Standard Webhooks (Svix, Clerk…)'],
  ['token', 'Token (GitLab, Asaas…)'],
];

/** A real request from outside the app. "curl.exe" also works in PowerShell, unlike its "curl" alias. */
export function sampleCommand(url: string): string {
  const program = navigator.userAgent.includes('Windows') ? 'curl.exe' : 'curl';
  return `${program} -X POST ${url} -d "pedido=123&status=pago"`;
}
