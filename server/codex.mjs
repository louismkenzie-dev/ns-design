// Running a step on Codex: what it is started with, what it is told about its surroundings, and how the
// events it prints become the same kind of progress Claude Code reports.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { APP_DIR, CACHE_DIR, NODE, WORKBENCH_DIR, childEnv } from './config.mjs';
import { DOOR } from '../bin/door.mjs';

const toml = (v) => JSON.stringify(String(v)); // a JSON string is also a valid TOML string

/** Pictures worth handing over at the start, so the first thing Codex does is look. */
export function picturesFor(stage, ctx) {
  const list = [];
  if (['read-board', 'takes'].includes(stage)) list.push('board/contact-sheet.jpg');
  if (['component', 'component-refine'].includes(stage)) {
    const part = ctx.parts?.find((p) => p.id === ctx.params.part);
    for (const c of ctx.board.clips.filter((x) => (part?.clips || []).includes(x.id))) list.push(c.file);
  }
  return list.map((rel) => path.join(ctx.dir, rel)).filter((p) => fs.existsSync(p)).slice(0, 4);
}

export function codexArgs(run, engine, settings, { resume } = {}) {
  const f = engine.flags;
  const plan = run.plan;
  const args = ['exec'];
  if (!resume) for (const p of plan.pictures || []) args.push('--image', p);
  args.push('--json', '--color', 'never', '--skip-git-repo-check', '--cd', run.dir, '--sandbox', 'workspace-write');
  // The bundler needs one scratch folder in the workbench. Nothing else outside the brand folder can be written.
  if (plan.react) { const tmp = path.join(WORKBENCH_DIR, '.tmp'); fs.mkdirSync(tmp, { recursive: true }); args.push('--add-dir', tmp); }
  if (settings.codexModel) args.push('--model', settings.codexModel);
  if (settings.codexEffort) { if (f.effort) args.push('--effort', settings.codexEffort); else if (f.config) args.push('--config', `model_reasoning_effort=${toml(settings.codexEffort)}`); }
  if (f.webSearch) args.push('--web-search', 'disabled'); else if (f.config) args.push('--config', 'web_search="disabled"');
  if (settings.isolate) {
    if (f.userConfig) args.push('--ignore-user-config');
    if (f.rules) args.push('--ignore-rules');
    if (f.config) args.push('--config', 'project_doc_max_bytes=0');
  }
  if (!resume) { if (plan.agents) args.push('--subagents'); else if (f.noSubagents) args.push('--no-subagents'); }
  if (plan.mcpServer && f.config) {
    const s = plan.mcpServer;
    args.push('--config', `mcp_servers.${s.name}={command=${toml(s.command)},args=[${s.args.map(toml).join(',')}],cwd=${toml(run.dir)},default_tools_approval_mode="approve"}`);
  }
  if (resume) args.push('resume', resume);
  args.push('-');
  return args;
}

/** The method was written with Claude Code's tools in mind. This says what to use instead. */
export const CODEX_NOTES = `## Your tools in this run

- Read text files with your shell. Where the method says "open it with the Read tool" and the file is a picture, open it with your image viewing tool (\`view_image\`) and really look at it. Never describe or score a picture you have not opened.
- Write files by patching them, and only inside the brand folder, which is your working folder. The pack and the workbench are there to read, not to change.
- The picture commands a task names are carried out for you by NS Design, because a browser cannot start inside your sandbox. Run them exactly as written, from the brand folder. One can take up to a minute.
- Where the method mentions the Agent tool, use your own subagent tool if this run has one.`;

// ---------- the door ----------

const TOOLS = new Set(['shot', 'side']);

/** Answer picture commands from inside the sandbox for as long as this run lasts. Returns a function that closes the door. */
export function openDoor(dir) {
  const door = path.join(dir, DOOR);
  fs.rmSync(door, { recursive: true, force: true });
  fs.mkdirSync(door, { recursive: true });
  fs.writeFileSync(path.join(door, 'open.json'), JSON.stringify({ pid: process.pid }));
  const taken = new Set();
  const answer = (id, body) => {
    try {
      fs.writeFileSync(path.join(door, `${id}.answer.part`), JSON.stringify(body));
      fs.renameSync(path.join(door, `${id}.answer.part`), path.join(door, `${id}.answer.json`));
    } catch { /* the run has ended */ }
  };
  const look = () => {
    let names = [];
    try { names = fs.readdirSync(door); } catch { return; }
    for (const name of names) {
      const id = (name.match(/^([a-z0-9]{6,40})\.ask\.json$/) || [])[1];
      if (!id || taken.has(id) || taken.size > 2000) continue;
      taken.add(id);
      let ask = null;
      try { ask = JSON.parse(fs.readFileSync(path.join(door, name), 'utf8')); } catch { /* not one of ours */ }
      try { fs.unlinkSync(path.join(door, name)); } catch { /* fine */ }
      const args = Array.isArray(ask?.args) ? ask.args.slice(0, 12).map((a) => String(a).slice(0, 400)) : null;
      if (!ask || !TOOLS.has(ask.tool) || !args) { answer(id, { code: 1, stderr: 'That is not something NS Design can do here.\n' }); continue; }
      execFile(NODE, [path.join(APP_DIR, 'bin', `${ask.tool}.mjs`), ...args], { cwd: dir, timeout: 100000, env: { ...childEnv(), NSD_CACHE: CACHE_DIR, NSD_DIRECT: '1' } }, (error, stdout, stderr) => {
        answer(id, { code: error ? (Number.isInteger(error.code) ? error.code : 2) : 0, stdout: String(stdout), stderr: String(stderr) });
      });
    }
  };
  const timer = setInterval(look, 150);
  return () => { clearInterval(timer); try { fs.rmSync(door, { recursive: true, force: true }); } catch { /* best effort */ } };
}
export const clearDoor = (dir) => { try { fs.rmSync(path.join(dir, DOOR), { recursive: true, force: true }); } catch { /* none */ } };

// ---------- reading what it prints ----------

/** The command itself, without the shell that carries it: /bin/zsh -lc 'cat a.md' becomes cat a.md. */
export function plainCommand(command) {
  const text = Array.isArray(command) ? command.join(' ') : String(command || '');
  const m = text.match(/^\S*\b(?:bash|zsh|sh)\s+-\w*c\s+([\s\S]+)$/);
  return (m ? m[1] : text).trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
}

const WATCHED = ['board', 'brief', 'tokens', 'system', 'directions', 'components', 'screens', 'fonts'];
/** Files in the brand that changed since the last look. Codex can write through its shell, which reports no file names. */
export function changedFiles(run) {
  const since = run.sweptAt || run.startedAt;
  const found = [];
  let newest = since;
  const walk = (rel, depth) => {
    let list = [];
    try { list = fs.readdirSync(path.join(run.dir, rel), { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const at = `${rel}/${e.name}`;
      if (e.isDirectory()) { if (depth < 3) walk(at, depth + 1); continue; }
      if (!/\.(html|css|json|tsx|md|png)$/.test(e.name) || /\.(bundle|side)\./.test(e.name)) continue;
      try { const t = fs.statSync(path.join(run.dir, at)).mtimeMs; if (t > since) { found.push(at); newest = Math.max(newest, t); } } catch { /* gone again */ }
    }
  };
  for (const dir of WATCHED) walk(dir, 0);
  try { const t = fs.statSync(path.join(run.dir, 'DESIGN.md')).mtimeMs; if (t > since) { found.push('DESIGN.md'); newest = Math.max(newest, t); } } catch { /* not written */ }
  run.sweptAt = newest;
  return found.slice(0, 40);
}

/**
 * One line of "codex exec --json". Calls back with what the rest of the app understands:
 * started(id), say(text), tool(name, input), files(list), ended({ ok, text }).
 */
export function readCodexLine(run, line, on) {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const item = msg.item || {};
  if (msg.type === 'thread.started') { on.started(msg.thread_id || ''); return; }
  if (msg.type === 'item.started') {
    if (item.type === 'command_execution') on.tool('Shell', { command: plainCommand(item.command) });
    else if (item.type === 'mcp_tool_call') on.tool(`mcp__${item.server}__${item.tool}`, typeof item.arguments === 'object' && item.arguments ? item.arguments : {});
    return;
  }
  if (msg.type === 'item.completed') {
    if (item.type === 'agent_message' && String(item.text || '').trim()) on.say(String(item.text).trim());
    else if (item.type === 'file_change') { for (const c of item.changes || []) on.tool(c.kind === 'add' ? 'Write' : 'Edit', { file_path: c.path }); on.files(changedFiles(run)); }
    else if (item.type === 'command_execution' || item.type === 'mcp_tool_call') on.files(changedFiles(run));
    return;
  }
  // A plain "error" can be a passing hiccup it recovers from, so it only counts if the turn never completes.
  if (msg.type === 'error') { run.lastError = String(msg.message || msg.error?.message || ''); return; }
  if (msg.type === 'turn.failed') { on.ended({ ok: false, text: String(msg.error?.message || run.lastError || 'Codex could not finish.') }); return; }
  if (msg.type === 'turn.completed') { on.ended({ ok: true, usage: msg.usage || null }); }
}
