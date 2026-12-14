// Installs the Git hooks for contributors. Skipped in CI and outside a Git checkout.
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

if (!process.env.CI && existsSync('.git')) {
  execSync('lefthook install', { stdio: 'inherit' });
}
