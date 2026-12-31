// The two engines NS Design can work with: Claude Code and Codex. This file finds them on this computer,
// checks they are signed in, and opens the person's own terminal when they are not.
// NS Design never holds a key or a password: it starts the tool the person already uses, under their own sign-in.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { CACHE_DIR, HOME, IS_MAC, THIS_COMPUTER, readSettings, childEnv } from './config.mjs';
import { HttpError } from './store.mjs';

export const exec = (cmd, args, opts = {}) => new Promise((resolve) => {
  execFile(cmd, args, { timeout: 15000, env: childEnv(), ...opts }, (error, stdout, stderr) => resolve({ error, stdout: String(stdout), stderr: String(stderr) }));
});
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const firstLine = (text) => text.trim().split('\n')[0] || '';
const newestFirst = (a, b) => b.localeCompare(a, undefined, { numeric: true });

export const ENGINES = {
  claude: {
    id: 'claude', name: 'Claude', product: 'Claude Code', command: 'claude', login: 'auth login', env: 'NSD_CLAUDE', setting: 'claudePath',
    getIt: 'https://code.claude.com/docs/en/overview',
    /** Places Claude Code lives when it is not on the PATH. */
    places() {
      if (!IS_MAC) return [];
      // The Claude desktop app keeps its own copy of Claude Code. Older apps kept it at claude-code/<version>/claude;
      // newer ones wrap it one folder deeper, at claude-code/<version>/<build>/claude.app/Contents/MacOS/claude.
      const base = path.join(HOME, 'Library', 'Application Support', 'Claude', 'claude-code');
      const list = [];
      try {
        for (const v of fs.readdirSync(base).sort(newestFirst)) {
          list.push(path.join(base, v, 'claude'));
          try {
            for (const build of fs.readdirSync(path.join(base, v))) list.push(path.join(base, v, build, 'claude.app', 'Contents', 'MacOS', 'claude'));
          } catch { /* a file, not a version folder */ }
        }
      } catch { /* not installed that way */ }
      return list;
    },
    async inspect(bin) {
      const [help, auth] = await Promise.all([exec(bin, ['--help']), exec(bin, ['auth', 'status'])]);
      const has = (flag) => help.stdout.includes(flag);
      // "claude auth status" prints JSON with loggedIn. Anything else (an older Claude Code) leaves it unknown.
      let signedIn = null;
      let authMethod = '';
      try {
        const status = JSON.parse(auth.stdout.slice(auth.stdout.indexOf('{'), auth.stdout.lastIndexOf('}') + 1));
        if (typeof status.loggedIn === 'boolean') signedIn = status.loggedIn;
        authMethod = String(status.authMethod || '');
      } catch { /* unknown */ }
      return {
        signedIn, authMethod,
        flags: {
          effort: has('--effort'), safeMode: has('--safe-mode'), tools: has('--tools <'),
          permissionPrompts: has('--permission-prompts'), strictMcp: has('--strict-mcp-config'),
          disableSlash: has('--disable-slash-commands'), subagents: has('--tools <'), attach: true,
        },
      };
    },
  },
  codex: {
    id: 'codex', name: 'Codex', product: 'Codex', command: 'codex', login: 'login', env: 'NSD_CODEX', setting: 'codexPath',
    getIt: 'https://developers.openai.com/codex/cli',
    /** The Codex desktop app carries its own copy of the command-line tool. */
    places() {
      if (!IS_MAC) return [];
      return ['/Applications', path.join(HOME, 'Applications')].flatMap((base) => ['ChatGPT.app', 'Codex.app'].flatMap((app) => [
        path.join(base, app, 'Contents', 'Resources', 'codex-cli', 'bin', 'codex'),
        path.join(base, app, 'Contents', 'Resources', 'codex'),
      ]));
    },
    async inspect(bin) {
      const [help, auth] = await Promise.all([exec(bin, ['exec', '--help']), exec(bin, ['login', 'status'])]);
      const has = (flag) => help.stdout.includes(flag);
      // "codex login status" answers in words, on stderr, and with its exit code.
      const words = `${auth.stdout}\n${auth.stderr}`;
      const signedIn = process.env.CODEX_API_KEY ? true : /not logged in/i.test(words) ? false : /logged in/i.test(words) ? true : null;
      return {
        signedIn, authMethod: (words.match(/Logged in using ([^\n]+)/i) || [])[1]?.trim().slice(0, 40) || '',
        flags: {
          effort: has('--effort'), config: has('--config'), userConfig: has('--ignore-user-config'), rules: has('--ignore-rules'),
          webSearch: has('--web-search'), subagents: has('--subagents'), noSubagents: has('--no-subagents'), attach: has('--config'),
        },
      };
    },
  },
};

const known = new Map(); // id -> { at, info }
const forget = (id) => known.delete(id);

const missing = (e, problem, bin = '') => ({ id: e.id, name: e.name, product: e.product, getIt: e.getIt, ok: false, path: bin, version: '', flags: {}, signedIn: null, authMethod: '', problem });

async function detect(id, { force = false } = {}) {
  const e = ENGINES[id];
  const had = known.get(id);
  if (!force && had && Date.now() - had.at < 60000) return had.info;
  const settings = readSettings();
  const save = (info) => { known.set(id, { at: Date.now(), info }); return info; };
  const only = process.env[e.env]; // set by the tests: that one, or none
  const list = only ? [only] : [settings[e.setting], ...childEnv().PATH.split(path.delimiter).map((dir) => path.join(dir, e.command)), ...e.places()];
  let bin = [...new Set(list.filter(Boolean))].find(isFile);
  if (!bin && !only && IS_MAC) {
    // Last try: ask the person's own shell, which knows about nvm and friends.
    const r = await exec('/bin/zsh', ['-lic', `command -v ${e.command}`], { timeout: 8000 });
    const line = r.stdout.split('\n').map((s) => s.trim()).filter((s) => s.startsWith('/')).pop();
    if (line && isFile(line)) bin = line;
  }
  if (!bin) return save(missing(e, `${e.product} was not found on this computer.`));
  const ver = await exec(bin, ['--version']);
  if (ver.error) return save(missing(e, `${e.product} was found but did not start.`, bin));
  const facts = await e.inspect(bin);
  return save({ id, name: e.name, product: e.product, getIt: e.getIt, ok: true, path: bin, version: firstLine(ver.stdout), problem: '', ...facts });
}
export const detectClaude = (opts) => detect('claude', opts);
export const detectCodex = (opts) => detect('codex', opts);

let current = ENGINES.claude;
/** The name to use when talking about whoever is doing the work. */
export const engineName = () => current.name;

/**
 * The engine this copy of NS Design uses: the one picked in Settings or, until one is picked,
 * whichever is on this computer (Claude Code first when both are).
 */
export async function detectEngines({ force = false } = {}) {
  const [claude, codex] = await Promise.all([detectClaude({ force }), detectCodex({ force })]);
  const picked = readSettings().engine;
  const active = picked === 'codex' ? codex : picked === 'claude' ? claude : (claude.ok || !codex.ok ? claude : codex);
  current = ENGINES[active.id];
  return { claude, codex, active };
}

export const signInHelp = (e) => `${e.product} is not signed in on ${THIS_COMPUTER}. Open Settings and press "Sign in to ${e.name}", then try again.`;

/**
 * Sign-in happens in the person's own Terminal window, never inside NS Design: this only writes a small
 * double-clickable file that starts the tool's own sign-in and opens it in Terminal. Nothing it prints is read here.
 */
export async function openSignIn(id) {
  const e = ENGINES[id];
  if (!e) throw new HttpError(400, 'That engine does not exist.');
  const found = await detect(id, { force: true });
  if (!found.path) throw new HttpError(424, found.problem);
  const command = `'${found.path.replace(/'/g, `'\\''`)}' ${e.login}`;
  forget(id);
  if (!IS_MAC) return { opened: false, command };
  const file = path.join(CACHE_DIR, `Sign in to ${e.name}.command`);
  const body = [
    '#!/bin/sh',
    'clear',
    `echo "Signing in the ${e.product} that NS Design uses."`,
    'echo "A browser page will open. Sign in there, then come back to NS Design."',
    'echo',
    command,
    'echo',
    'echo "You can close this window now."',
    '',
  ].join('\n');
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(file, body, { mode: 0o755 });
  fs.chmodSync(file, 0o755);
  const r = await exec('/usr/bin/open', ['-a', 'Terminal', file]);
  if (r.error) throw new HttpError(500, 'Terminal could not be opened. Open Terminal yourself and paste the line shown.');
  return { opened: true, command };
}

/** Turn whatever the tool said when it gave up into something a person can act on. */
export function friendlyError(e, text) {
  const short = text.slice(0, 160);
  if (/model/i.test(text) && /not (found|available|exist|supported)|does not exist|invalid/i.test(text)) return `That model is not available on this account. Pick another in Settings. (${short})`;
  if (/reasoning|effort/i.test(text) && /not supported|unsupported|invalid/i.test(text)) return `That model does not offer this effort level. Pick another in Settings. (${short})`;
  if (/sign(ed)? in|authenticat|log(ged)? ?in|oauth|api key|unauthorized|\b401\b/i.test(text)) { forget(e.id); return signInHelp(e); }
  if (/usage limit|rate limit|quota|overloaded|at capacity|\b429\b/i.test(text)) return `${e.name} is at its usage limit or busy right now. Try again in a little while. (${short})`;
  return text.slice(0, 500);
}
