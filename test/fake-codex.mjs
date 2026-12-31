#!/usr/bin/env node
// A stand-in for Codex, used only by the tests. It answers the same commands and prints the same kind of JSON lines
// the real one does. The work itself is done by the stand-in for Claude, and its output is translated.
// Like the real sandbox, it cannot reach the camera: pictures only work if NS Design takes them for it.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const SIGNED_OUT = !!process.env.NSD_FAKE_SIGNED_OUT;
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);

if (args[0] === '--version') { console.error('WARNING: proceeding, even though we could not create PATH aliases'); console.log('codex-cli 9.9.9 (Fake Codex for tests)'); process.exit(0); }
if (args[0] === 'login' && args[1] === 'status') { console.error(SIGNED_OUT ? 'Not logged in' : 'Logged in using ChatGPT'); process.exit(SIGNED_OUT ? 1 : 0); }
if (args[0] === 'exec' && args.includes('--help')) {
  console.log(['--config <key=value>', '--web-search <MODE>', '--subagents', '--no-subagents', '--effort <LEVEL>', '--image <FILE>...', '--model <MODEL>', '--sandbox <SANDBOX_MODE>', '--cd <DIR>', '--add-dir <DIR>', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--json'].map((l) => `      ${l}`).join('\n'));
  process.exit(0);
}
if (args[0] !== 'exec') { console.error('unknown command'); process.exit(2); }

const prompt = fs.readFileSync(0, 'utf8');
const stage = (prompt.match(/^NSD-STAGE: ([a-z-]+)/m) || [])[1] || '';
if (process.env.NSD_FAKE_LOG) fs.appendFileSync(process.env.NSD_FAKE_LOG, `${JSON.stringify({ engine: 'codex', stage, args, cwd: process.cwd(), promptHead: prompt.slice(0, 200), prompt })}\n`);

out({ type: 'thread.started', thread_id: 'fake-thread-0001' });
out({ type: 'turn.started' });
if (SIGNED_OUT) {
  out({ type: 'error', message: 'unexpected status 401 Unauthorized: Missing bearer authentication' });
  out({ type: 'turn.failed', error: { message: 'unexpected status 401 Unauthorized: Missing bearer authentication' } });
  process.exit(1);
}

const resume = args.includes('resume');
const child = spawn(process.execPath, [path.join(HERE, 'fake-claude.mjs'), '-p', ...(args.includes('--subagents') ? ['--tools', 'Agent'] : []), ...(resume ? ['--resume', args[args.indexOf('resume') + 1]] : [])], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: { ...process.env, NSD_FAKE_LOG: '', NSD_CACHE: path.join(process.cwd(), 'no-camera-in-here') },
});
child.stdin.end(prompt);

const open = new Map();
let n = 0;
const shell = (cmd) => `/bin/zsh -lc ${cmd.includes("'") ? JSON.stringify(cmd) : `'${cmd}'`}`;
const line = (msg) => {
  for (const b of msg.message?.content || []) {
    if (b.type === 'text') out({ type: 'item.completed', item: { id: `item_${n++}`, type: 'agent_message', text: b.text } });
    if (b.type === 'tool_use') {
      const id = `item_${n++}`;
      const i = b.input || {};
      const [, server, tool] = b.name.match(/^mcp__(\w+?)__(\w+)$/) || [];
      const item = server ? { id, type: 'mcp_tool_call', server, tool, arguments: i }
        : b.name === 'Write' || b.name === 'Edit' ? { id, type: 'file_change', changes: [{ path: i.file_path, kind: b.name === 'Write' ? 'add' : 'update' }] }
          : { id, type: 'command_execution', command: shell(b.name === 'Bash' ? i.command : `cat ${path.relative(process.cwd(), i.file_path || '.')}`), aggregated_output: '' };
      open.set(b.id, item);
      out({ type: 'item.started', item: { ...item, status: 'in_progress' } });
    }
    if (b.type === 'tool_result') {
      const item = open.get(b.tool_use_id);
      if (item) out({ type: 'item.completed', item: { ...item, status: b.is_error ? 'failed' : 'completed', ...(item.type === 'command_execution' ? { exit_code: b.is_error ? 1 : 0, aggregated_output: b.content } : {}) } });
    }
  }
  if (msg.type === 'result') {
    if (msg.is_error) { out({ type: 'turn.failed', error: { message: msg.result } }); return; }
    out({ type: 'item.completed', item: { id: `item_${n++}`, type: 'agent_message', text: msg.result } });
    out({ type: 'turn.completed', usage: { input_tokens: 1200, cached_input_tokens: 0, output_tokens: 340 } });
  }
};
let buffer = '';
child.stdout.setEncoding('utf8');
child.stdout.on('data', (c) => {
  buffer += c;
  let i;
  while ((i = buffer.indexOf('\n')) >= 0) { const l = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); if (l) line(JSON.parse(l)); }
});
process.on('SIGTERM', () => { child.kill('SIGTERM'); process.exit(143); });
child.on('close', (code) => process.exit(code || 0));
