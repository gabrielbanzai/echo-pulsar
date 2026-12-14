import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'cli/src/index.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  // dist/web is produced by Vite just before this step, so the folder is not wiped.
  clean: false,
});
