// Renders scripts/og-card.html to web/public/og-image.png (1200x630) with a local Chromium browser.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = browsers.find((path) => existsSync(path));
if (!browser) throw new Error('No Chromium-based browser found. Set CHROME_PATH.');

const html = pathToFileURL(fileURLToPath(new URL('./og-card.html', import.meta.url))).href;
const out = fileURLToPath(new URL('../web/public/og-image.png', import.meta.url));
execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1200,630', `--screenshot=${out}`, html], { stdio: 'inherit' });
console.log('wrote', out);
