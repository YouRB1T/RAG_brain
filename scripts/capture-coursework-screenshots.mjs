import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const outputDir = path.resolve('docs/coursework/screenshots');
const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const projectId = process.env.COURSEWORK_SCREENSHOT_PROJECT_ID ?? 'project_a88b67dc-b67c-46a9-b9c8-a1b882d7fc6d';
const profileDir = path.resolve('tmp/coursework-chrome-profile');

if (!fs.existsSync(chromePath)) {
  throw new Error(`Chrome executable was not found: ${chromePath}`);
}

fs.mkdirSync(outputDir, { recursive: true });
fs.mkdirSync(profileDir, { recursive: true });

await capture({
  output: path.join(outputDir, 'platform-dashboard.png'),
  url: pageUrl({ projectId, autoLoad: '1' }),
});

await capture({
  output: path.join(outputDir, 'platform-query-report.png'),
  url: pageUrl({ projectId, autoLoad: '1', autoQuery: '1', autoReport: '1', query: 'context' }),
});

console.log(`Saved ${path.join(outputDir, 'platform-dashboard.png')}`);
console.log(`Saved ${path.join(outputDir, 'platform-query-report.png')}`);

function pageUrl(params) {
  const url = new URL('http://localhost:3000/');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

function capture({ output, url }) {
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--disable-web-security',
    '--no-first-run',
    '--disable-extensions',
    '--hide-scrollbars',
    `--user-data-dir=${profileDir}`,
    '--window-size=1440,1000',
    '--virtual-time-budget=15000',
    `--screenshot=${output}`,
    url,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(chromePath, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`Chrome screenshot failed with exit code ${code}`));
    });
  });
}
