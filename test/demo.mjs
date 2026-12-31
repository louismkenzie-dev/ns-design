#!/usr/bin/env node
// Try the whole app without Claude or Codex: NS Design with stand-ins for both, and brands kept in a throwaway folder.
//
//   npm run demo            then open the address it prints
//
// Every step runs and writes small, valid files, so the screens can be worked on without using anyone's allowance.
// What it "designs" is always the same sample. For the real thing, use npm start.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const home = process.env.NSD_DEMO_HOME || path.join(os.tmpdir(), 'ns-design-demo');
fs.mkdirSync(path.join(home, 'brands'), { recursive: true });
const defaults = {
  NSD_BRANDS: path.join(home, 'brands'), NSD_CACHE: path.join(home, 'cache'), NSD_SETTINGS: path.join(home, 'settings.json'),
  NSD_CLAUDE: path.join(HERE, 'fake-claude.mjs'), NSD_CODEX: path.join(HERE, 'fake-codex.mjs'),
  NSD_FAKE_FLAGS: path.join(home, 'flags.json'), NSD_FAKE_DELAY: '350',
};
for (const [k, v] of Object.entries(defaults)) process.env[k] ||= v;
const { start } = await import('../server/app.mjs');
const at = process.argv.indexOf('--port');
await start({ port: at > 0 ? Number(process.argv[at + 1]) : 4848, open: !process.argv.includes('--no-open') });
console.log(`  Demo mode: stand-ins for Claude and Codex, brands in ${home}\n`);
