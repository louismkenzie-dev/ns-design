// Runs one step at a time on the engine the person picked (Claude Code or Codex), headless, in the brand's own folder.
// It uses the tool they are already signed in to. No API key is held here, and nothing is sent anywhere else.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PACK_DIR, WORKBENCH_DIR, readSettings, childEnv } from './config.mjs';
import * as store from './store.mjs';
import { STAGES, buildPrompt, notesFor, piecesFor, writesReact, systemPrompt } from './stages.mjs';
import { cameraState, cameraCommand, detectCamera } from './camera.mjs';
import { SOURCES, activeSources, fontpoolMcpConfig, fontpoolServer, FONTPOOL_TOOLS, bundleCommand, sideCommand } from './sources.mjs';
import { detectEngines, friendlyError, engineName } from './engines.mjs';
import { codexArgs, readCodexLine, picturesFor, openDoor, clearDoor, CODEX_NOTES } from './codex.mjs';

// Steps that choose or change typefaces get the Fontpool tools.
const FONT_STAGES = new Set(['read-board', 'takes', 'take-refine', 'tokens', 'tokens-adjust']);

// The engine reports the real path of each file it touches. On a Mac a folder can sit behind a link (/var is really
// /private/var), so a run uses the real path too; otherwise its file events and "Reading ..." lines are not recognised.
const realDir = (p) => { try { return fs.realpathSync(p); } catch { return p; } };

// ---------- runs ----------

const runs = new Map(); // id -> run
const busy = new Map(); // brandId -> runId
export const bus = new EventEmitter();
bus.setMaxListeners(100);

const publicRun = (r) => ({
  id: r.id, brandId: r.brandId, stage: r.stage, label: r.label, target: r.target || null, status: r.status,
  startedAt: r.startedAt, endedAt: r.endedAt || null, note: r.note || '', problems: r.problems || [], cost: r.cost ?? null,
  cook: r.cook || null, react: !!r.plan?.react, engine: r.engine ? { id: r.engine.id, name: r.engine.name } : null,
});

export const getRun = (id) => runs.get(id);
export const activeRun = (brandId) => (busy.has(brandId) ? publicRun(runs.get(busy.get(brandId))) : null);
export const listRuns = () => [...runs.values()].map(publicRun);

function emit(run, event) {
  const e = { ...event, at: Date.now() };
  run.events.push(e);
  if (run.events.length > 600) run.events.splice(0, run.events.length - 600);
  bus.emit(`run:${run.id}`, e);
  try { fs.appendFileSync(run.logFile, JSON.stringify(e) + '\n'); } catch { /* best effort */ }
}

/** Turn a tool call into a line a non-coder would understand. */
function describeTool(run, name, input = {}) {
  const dir = run.dir;
  const rel = (p) => (p && path.isAbsolute(p) ? path.relative(dir, p) : String(p || '')).replace(/\\/g, '/');
  const file = rel(input.file_path || input.path || '');
  const base = path.basename(file);
  if (name === 'Read') {
    let m = file.match(/^inspiration\/([a-z0-9]+)\./i);
    if (m) {
      const item = run.board?.items.find((i) => i.id === m[1]);
      return { text: item ? `Looking closely at reference ${item.n}` : 'Looking at a reference', ref: item?.n };
    }
    m = file.match(/^clips\/(c[a-z0-9]+)\.png$/i);
    if (m) {
      const clip = run.board?.clips.find((c) => c.id === m[1]);
      return { text: clip ? `Studying your clip of the ${clip.part}` : 'Studying a clipped part' };
    }
    if (file === 'board/contact-sheet.jpg') return { text: 'Taking in the whole board' };
    if (file === 'board/board.md') return { text: 'Reading your notes on each reference' };
    if (/cook\/compare\//.test(file) || /compare\.png$/.test(file)) return { text: 'Looking at it beside your reference' };
    if (file.includes('/skills/cook/') || (input.file_path || '').includes('/skills/cook/')) return { text: 'Reading the Cook skill' };
    m = (input.file_path || '').replace(/\\/g, '/').match(/\/skills\/([a-z]+)\/([\w-]+)\.(md|tsx|mjs|css)$/);
    const source = m && SOURCES.find((s) => s.id === m[1]);
    if (source) return { text: `${m[3] === 'md' ? 'Reading' : 'Studying a piece from'} ${source.name}${m[2] === 'SKILL' ? '' : `: ${m[2].replace(/^\d+-/, '').replace(/-/g, ' ')}`}` };
    m = (input.file_path || '').replace(/\\/g, '/').match(/\/libraries\/([a-z]+)\.json$/);
    if (m) return { text: `Looking through ${SOURCES.find((s) => s.id === m[1])?.name || 'a library'} for something close` };
    if ((input.file_path || '').startsWith(WORKBENCH_DIR)) return { text: (input.file_path || '').includes('@animate-ui') ? `Reading how Animate UI builds its ${path.basename(path.dirname(input.file_path))}` : `Reading the shadcn/ui ${base.replace(/\.(tsx|ts|d\.ts)$/, '')}` };
    if (/render[^/]*\.png$/i.test(file) || /\.png$/i.test(file)) return { text: 'Looking at the picture of what it built' };
    if (file.includes('/method/') || (input.file_path || '').startsWith(PACK_DIR)) return { text: `Reading the ${base.replace(/\.md$/, '').replace(/-/g, ' ')} rules` };
    if (file.startsWith('tokens/')) return { text: 'Reading the design tokens' };
    if (file.startsWith('brief/')) return { text: 'Reading the brand character' };
    return { text: `Reading ${base}` };
  }
  if (name === 'Write' || name === 'Edit' || name === 'MultiEdit') {
    let text = `Writing ${base}`;
    if (file === 'board/reading.json') text = 'Writing up what the board is saying';
    else if (file === 'brief/questions.json') text = 'Writing your questions';
    else if (file === 'brief/brief.json') text = 'Writing the brand character';
    else if (file === 'tokens/tokens.json') text = name === 'Write' ? 'Writing the design tokens' : 'Adding dials to the design tokens';
    else if (file === 'components/plan.json') text = 'Writing the list of parts';
    else if (/^directions\/[abc]\/board\.html$/.test(file)) text = `Building take ${file.split('/')[1].toUpperCase()}`;
    else if (/^directions\/[abc]\/direction\.json$/.test(file)) text = `Describing take ${file.split('/')[1].toUpperCase()}`;
    else if (/spec\.md$/.test(file)) text = 'Measuring the reference and writing the spec';
    else if (/review\.md$/.test(file)) text = 'Writing an honest review of the result';
    else if (/^components\/[^/]+\/(index\.html|demo\.tsx)$/.test(file)) text = 'Building the demo page';
    else if (/cook\/ROUNDS\.md$/.test(file)) text = 'Logging the round';
    else if (/cook\/(BRIEF|SHOTS)\.md$/.test(file)) text = 'Setting the target and the bar';
    else if (/^components\/.+\.tsx$/.test(file)) text = name === 'Write' ? 'Building the part' : 'Refining the part';
    else if (/^screens\/.+\.(tsx|css)$/.test(file)) text = name === 'Write' ? 'Composing the screen' : 'Refining the screen';
    else if (/^components\/.+\.css$/.test(file)) text = name === 'Write' ? 'Building the part' : 'Refining the part';
    else if (/^screens\/.+\.html$/.test(file)) text = name === 'Write' ? 'Composing the screen' : 'Refining the screen';
    else if (file === 'DESIGN.md') text = 'Writing DESIGN.md';
    return { text, file };
  }
  if (name === 'Bash' || name === 'Shell') {
    const cmd = String(input.command || '');
    if (/(^|\/|\.nsd-)bundle(\.mjs)?\s/.test(cmd)) {
      const entry = (cmd.match(/\s((?:components|screens)\/[^\s'"]+\.tsx)/) || [])[1] || '';
      const page = entry.startsWith('components/') ? entry.replace(/demo\.tsx$/, 'index.html') : entry.replace(/\.tsx$/, '.html');
      return { text: 'Putting it together so it can be seen', file: page || undefined };
    }
    if (/(^|\/|\.nsd-)side(\.mjs)?\s/.test(cmd)) return { text: 'Putting it beside your reference' };
    if (/(^|\/|\.nsd-)shot(\.mjs)?\s/.test(cmd)) return { text: 'Taking a picture of it to compare with your reference' };
    if (name === 'Shell') {
      // Codex reads files through its shell, so the file it opened is found in the command.
      const opened = cmd.split(/[\s'"|;&<>()]+/).filter((w) => /\.(md|json|css|tsx?|html|js|png|jpe?g|webp)$/i.test(w));
      if (/^(cat|sed|head|tail|nl|less|bat)\b/.test(cmd) && opened.length) return describeTool(run, 'Read', { file_path: opened.at(-1) });
      if (/^(ls|find|rg|grep|tree|pwd|wc|file)\b/.test(cmd)) return { text: 'Looking through the brand folder' };
    }
    return { text: 'Running a check' };
  }
  if (name === 'mcp__fontpool__list_fonts') {
    const f = [input.category, input.tag, input.filter, input.hasAxis && `${input.hasAxis} axis`].filter(Boolean).join(', ');
    return { text: f ? `Searching the typeface catalogue: ${f}` : 'Looking over the typeface catalogue' };
  }
  if (name === 'mcp__fontpool__font_properties') return { text: `Reading about ${input.family || 'a typeface'}` };
  if (name === 'mcp__fontpool__install_font') return { text: `Saving ${input.family || 'a typeface'} into the brand`, file: 'fonts/fonts.css' };
  if (name === 'Agent' || name === 'Task') return { text: 'Asking a fresh pair of eyes to score it' };
  if (name === 'Glob' || name === 'Grep' || name === 'LS') return { text: 'Looking through the brand folder' };
  return { text: `Using ${name}` };
}

function handleLine(run, line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.type === 'system' && msg.subtype === 'init') {
    run.sessionId = msg.session_id || run.sessionId;
    emit(run, { t: 'status', text: 'Claude has started' });
    return;
  }
  if (msg.type === 'assistant' && msg.message?.content) {
    for (const block of msg.message.content) {
      if (block.type === 'text' && block.text?.trim()) {
        run.lastText = block.text.trim();
        emit(run, { t: 'say', text: block.text.trim().slice(0, 1200) });
      } else if (block.type === 'tool_use') {
        const d = describeTool(run, block.name, block.input || {});
        if (d.file) run.pendingFiles.set(block.id, d.file);
        emit(run, { t: 'tool', text: d.text, ref: d.ref ?? null });
      }
    }
    return;
  }
  if (msg.type === 'user' && Array.isArray(msg.message?.content)) {
    for (const block of msg.message.content) {
      if (block.type === 'tool_result' && run.pendingFiles.has(block.tool_use_id)) {
        const file = run.pendingFiles.get(block.tool_use_id);
        run.pendingFiles.delete(block.tool_use_id);
        if (!block.is_error) {
          if (file === 'tokens/tokens.json' || file === 'fonts/fonts.css') { try { store.regenerateTokens(run.brandId); } catch { /* validated at the end */ } }
          emit(run, { t: 'file', file });
        }
      }
    }
    return;
  }
  if (msg.type === 'result') {
    run.result = msg;
    run.sessionId = msg.session_id || run.sessionId;
  }
}

/** The same for one line of Codex's output. */
function handleCodexLine(run, line) {
  readCodexLine(run, line, {
    started: (id) => { run.sessionId = id || run.sessionId; emit(run, { t: 'status', text: 'Codex has started' }); },
    say: (text) => { run.lastText = text; emit(run, { t: 'say', text: text.slice(0, 1200) }); },
    tool: (name, input) => { const d = describeTool(run, name, input); emit(run, { t: 'tool', text: d.text, ref: d.ref ?? null }); },
    files: (list) => {
      if (list.includes('tokens/tokens.json') || list.includes('fonts/fonts.css')) { try { store.regenerateTokens(run.brandId); } catch { /* validated at the end */ } }
      for (const file of list) emit(run, { t: 'file', file });
    },
    ended: ({ ok, text }) => { run.result = { is_error: !ok, result: text || '' }; },
  });
}

/** What this run may use: which tools, which folders, which outside sources. Worked out once per run. */
export function runPlan(stage, ctx, engine) {
  const def = STAGES[stage];
  const src = ctx.sources;
  const camera = ctx.camera.kind !== 'none';
  const react = writesReact(stage, ctx);
  const cook = !!ctx.params.cook && camera;
  const fonts = src.fontpool && FONT_STAGES.has(stage);
  const tools = ['Read', 'Write', 'Edit', 'Glob', 'Grep'];
  const allowed = [...tools];
  const dirs = [PACK_DIR];
  if (camera) allowed.push(`Bash(${cameraCommand()} *)`);
  if (react) { allowed.push(`Bash(${bundleCommand()} *)`); dirs.push(WORKBENCH_DIR); }
  if (cook) {
    allowed.push(`Bash(${sideCommand()} *)`);
    if (src.cookDir && !dirs.includes(WORKBENCH_DIR)) dirs.push(src.cookDir);
  }
  if (!dirs.includes(WORKBENCH_DIR)) dirs.push(...new Set([...notesFor(stage, src, react), ...piecesFor(stage, src, react)].map((n) => n.dir)));
  if (camera || react) tools.push('Bash');
  const agents = cook && !!engine?.flags?.subagents;
  if (agents) { tools.push('Agent'); allowed.push('Agent'); }
  const mcp = fonts ? fontpoolMcpConfig() : null;
  if (mcp) allowed.push(...FONTPOOL_TOOLS);
  const minutes = cook ? Math.min(Math.max(Number(ctx.params.cook.minutes) || 45, 10), 240) + 15 : 45;
  const codex = engine?.id === 'codex';
  return { tools, allowed, dirs, mcp, react, cook, agents, minutes, mcpServer: codex && fonts ? fontpoolServer() : null, pictures: codex ? picturesFor(stage, ctx) : [] };
}

function claudeArgs(run, claude, settings, { resume } = {}) {
  const plan = run.plan;
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', settings.model];
  if (claude.flags.effort) args.push('--effort', settings.effort);
  args.push('--permission-mode', 'acceptEdits');
  if (claude.flags.permissionPrompts) args.push('--permission-prompts', 'none');
  if (claude.flags.tools) args.push('--tools', plan.tools.join(','));
  args.push('--allowedTools', plan.allowed.join(','));
  args.push('--disallowedTools', 'WebFetch,WebSearch,NotebookEdit');
  for (const dir of plan.dirs) args.push('--add-dir', dir);
  if (plan.mcp) args.push('--mcp-config', plan.mcp);
  if (settings.isolate) {
    // Safe mode also switches off outside tools, so a run that needs Fontpool is isolated the other way.
    if (claude.flags.safeMode && !plan.mcp) args.push('--safe-mode');
    else {
      if (claude.flags.strictMcp) args.push('--strict-mcp-config');
      if (claude.flags.disableSlash) args.push('--disable-slash-commands');
    }
  }
  if (resume) args.push('--resume', resume);
  else args.push('--append-system-prompt', systemPrompt());
  return args;
}

function spawnEngine(run, engine, settings, prompt, opts = {}) {
  return new Promise((resolve) => {
    const codex = engine.id === 'codex';
    const args = codex ? codexArgs(run, engine, settings, opts) : claudeArgs(run, engine, settings, opts);
    const handle = codex ? handleCodexLine : handleLine;
    run.result = null;
    run.lastError = '';
    let child;
    try {
      child = spawn(engine.path, args, { cwd: run.dir, env: childEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (err) {
      resolve({ ok: false, why: `${engine.name} could not be started: ${err.message}` });
      return;
    }
    run.child = child;
    let buffer = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      let i;
      while ((i = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        if (line) handle(run, line);
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (c) => { stderr = (stderr + c).slice(-4000); });
    child.on('error', (err) => resolve({ ok: false, why: `${engine.name} could not be started: ${err.message}` }));
    child.on('close', (code) => {
      if (buffer.trim()) handle(run, buffer.trim());
      run.child = null;
      if (run.stopped) return resolve({ ok: false, why: 'Stopped.', stopped: true });
      const res = run.result;
      if (res && !res.is_error) return resolve({ ok: true, text: String(res.result || run.lastText || '') });
      const noise = /^(WARNING: proceeding|Reading (additional input|prompt) from stdin)/;
      const why = res?.result || run.lastError || stderr.trim().split('\n').filter((l) => !noise.test(l)).slice(-3).join(' ') || `${engine.name} stopped unexpectedly (code ${code}).`;
      resolve({ ok: false, why: friendlyError(engine, String(why)) });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
    run.timer = setTimeout(() => { run.stopped = true; run.timedOut = true; try { child.kill('SIGTERM'); } catch { /* gone */ } }, (run.plan?.minutes || 45) * 60 * 1000);
    child.on('close', () => clearTimeout(run.timer));
  });
}

/**
 * Start a step. Returns the run id straight away; progress arrives as events.
 */
export async function startRun(brandId, stage, params = {}) {
  const def = STAGES[stage];
  if (!def) throw new store.HttpError(400, 'That step does not exist.');
  if (busy.has(brandId)) throw new store.HttpError(409, `${engineName()} is already working on this brand. Wait for it to finish, or stop it.`);
  const settings = readSettings();
  const { active: engine } = await detectEngines();
  if (!engine.ok) throw new store.HttpError(424, `${engine.problem} Use "Copy the prompt" instead, or set the path in Settings.`);
  await detectCamera();

  const dir = realDir(store.brandDir(brandId));
  const ctx = makeContext(brandId, params);
  // An engine that cannot be handed an outside tool for one run does without Fontpool, and the prompt says so.
  if (!engine.flags.attach) ctx.sources = { ...ctx.sources, fontpool: false };
  const ready = def.ready ? def.ready(ctx) : null;
  if (ready) throw new store.HttpError(409, ready);
  if (def.before) await def.before(ctx);
  const plan = runPlan(stage, ctx, engine);
  ctx.cookAgents = plan.agents;

  const id = store.newId('r');
  const run = {
    id, brandId, stage, dir, label: def.label(ctx), target: def.target ? def.target(ctx) : null,
    status: 'running', startedAt: Date.now(), events: [], pendingFiles: new Map(),
    board: ctx.board, logFile: path.join(dir, 'runs', `${id}.jsonl`), sessionId: null, plan, engine,
    cook: plan.cook ? { bar: Number(params.cook?.bar) || 92, minutes: plan.minutes - 15 } : null,
  };
  fs.mkdirSync(path.join(dir, 'runs'), { recursive: true });
  runs.set(id, run);
  busy.set(brandId, id);
  bus.emit('runs', publicRun(run));
  emit(run, { t: 'status', text: `Starting ${engine.name}` });

  (async () => {
    // Codex has no separate place for the app's own rules, so they lead the prompt instead.
    const prompt = engine.id === 'codex' ? [systemPrompt(), CODEX_NOTES, '---', buildPrompt(stage, ctx)].join('\n\n') : buildPrompt(stage, ctx);
    if (engine.id === 'codex') run.closeDoor = openDoor(dir); else clearDoor(dir);
    let outcome = await spawnEngine(run, engine, settings, prompt);
    let problems = [];
    if (outcome.ok) {
      problems = safeValidate(def, makeContext(brandId, params));
      if (problems.length && run.sessionId && !run.stopped) {
        emit(run, { t: 'status', text: 'Checking the files and asking for a fix' });
        const fix = `The app checked the files you wrote and found problems. Fix them now, changing as little as possible, then give your short note again.\n\n${problems.map((p) => `- ${p}`).join('\n')}`;
        const second = await spawnEngine(run, engine, settings, fix, { resume: run.sessionId });
        if (second.ok) { outcome = second; problems = safeValidate(def, makeContext(brandId, params)); }
      }
    }
    await finish(run, def, makeContext(brandId, params), outcome, problems);
  })().catch((err) => finish(run, def, ctx, { ok: false, why: err.message }, []));

  return publicRun(run);
}

function safeValidate(def, ctx) {
  try { return def.validate ? def.validate(ctx) : []; } catch (err) { return [`The files could not be checked: ${err.message}`]; }
}

async function finish(run, def, ctx, outcome, problems) {
  if (run.status !== 'running') return;
  run.closeDoor?.();
  const ok = outcome.ok && problems.length === 0;
  run.endedAt = Date.now();
  run.note = outcome.ok ? outcome.text : '';
  run.problems = outcome.ok ? problems : [run.timedOut ? 'This took too long and was stopped.' : outcome.why];
  run.cost = run.result?.total_cost_usd ?? null;
  run.status = run.stopped && !run.timedOut ? 'stopped' : ok ? 'done' : outcome.ok ? 'partial' : 'failed';
  try {
    if (store.exists(path.join(run.dir, 'fonts', 'fonts.css')) && store.exists(path.join(run.dir, 'tokens', 'tokens.json'))) { try { store.regenerateTokens(run.brandId); } catch { /* checked elsewhere */ } }
    if (outcome.ok && def.after) await def.after(ctx, { ok });
    store.touchBrand(run.brandId, {
      note: { key: def.noteKey ? def.noteKey(ctx) : run.stage, value: { text: run.note, at: run.endedAt, status: run.status, problems: run.problems, by: run.engine.id } },
      ...(run.sessionId ? { session: { key: def.noteKey ? def.noteKey(ctx) : run.stage, value: run.sessionId } } : {}),
    });
  } catch (err) {
    run.problems.push(`Finishing up failed: ${err.message}`);
    if (run.status === 'done') run.status = 'partial';
  }
  busy.delete(run.brandId);
  emit(run, { t: 'done', status: run.status, note: run.note, problems: run.problems });
  bus.emit('runs', publicRun(run));
}

export function stopRun(id) {
  const run = runs.get(id);
  if (!run || run.status !== 'running') return false;
  run.stopped = true;
  try { run.child?.kill('SIGTERM'); } catch { /* already gone */ }
  setTimeout(() => { try { run.child?.kill('SIGKILL'); } catch { /* gone */ } }, 4000);
  return true;
}

export function stopAll() {
  for (const run of runs.values()) if (run.status === 'running') { run.stopped = true; run.closeDoor?.(); try { run.child?.kill('SIGTERM'); } catch { /* gone */ } }
}

export function makeContext(brandId, params) {
  const state = store.readBrand(brandId);
  return { brandId, params: params || {}, dir: state.dir, ...state, camera: cameraState(), cameraBin: cameraCommand(), sources: activeSources(), cookAgents: false };
}

/** For "copy the prompt": the same prompt the app would send, with what to do afterwards. */
export function handoffPrompt(brandId, stage, params = {}) {
  const def = STAGES[stage];
  if (!def) throw new store.HttpError(400, 'That step does not exist.');
  const ctx = makeContext(brandId, params);
  const ready = def.ready ? def.ready(ctx) : null;
  if (ready) throw new store.HttpError(409, ready);
  if (def.before) def.before(ctx);
  const plan = runPlan(stage, ctx, null);
  return [
    `Work in this folder: ${ctx.dir}`,
    ...(plan.mcp ? ['', 'This step uses the Fontpool tools (list_fonts, font_properties, install_font). If your session does not have them, add them once with: claude mcp add fontpool -- npx -y fontpool (or, in Codex: codex mcp add fontpool -- npx -y fontpool)'] : []),
    '',
    systemPrompt(),
    '',
    '---',
    '',
    buildPrompt(stage, ctx),
  ].join('\n');
}

/** After a hand-run step: check the files and do the same tidy-up a normal run would. */
export async function settleHandoff(brandId, stage, params = {}) {
  const def = STAGES[stage];
  if (!def) throw new store.HttpError(400, 'That step does not exist.');
  const ctx = makeContext(brandId, params);
  const problems = safeValidate(def, ctx);
  if (!problems.length && def.after) await def.after(makeContext(brandId, params), { ok: true });
  store.touchBrand(brandId, { note: { key: def.noteKey ? def.noteKey(ctx) : stage, value: { text: '', at: Date.now(), status: problems.length ? 'partial' : 'done', problems } } });
  return { ok: problems.length === 0, problems };
}
