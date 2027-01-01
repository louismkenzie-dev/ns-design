// The whole workflow, start to finish, with a stand-in for Claude. Checks the app's own half of every step:
// the prompt it sends, what it lets Claude use, how it checks the files that come back, and the export.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer, seedBoard, hasWorkbench, APP } from './helpers.mjs';
import { libraryList, textFiles } from '../server/sources.mjs';
import { notesFor, piecesFor } from '../server/stages.mjs';
import { OUTSIDE } from '../server/notices.mjs';
import { toPlainTheme } from '../server/tokens.mjs';

let api;
let id;
const argOf = (call, flag) => call.args[call.args.indexOf(flag) + 1];
const last = () => api.fakeCalls().at(-1);
const file = (rel) => path.join(api.dirs.brands, id, rel);

before(async () => { api = await startServer(); });
after(async () => { await api?.stop(); });

test('the app starts, guards itself and reports its sources', async () => {
  const state = await api.get('/api/state');
  assert.equal(state.settings.model, 'claude-fable-5-2');
  assert.equal(state.settings.effort, 'xhigh');
  assert.deepEqual(state.settings.sources, { fontpool: true, shadcn: true, animate: true, cook: true, impeccable: true, taste: true, motion: true, uselayouts: true, brew: true, tactile: true, transitions: false, subframe: true });
  assert.deepEqual(state.sources.list.map((s) => s.id), ['fontpool', 'shadcn', 'animate', 'cook', 'impeccable', 'taste', 'motion', 'uselayouts', 'brew', 'tactile', 'transitions', 'subframe']);
  assert.equal(state.sources.stack, hasWorkbench ? 'react' : 'html');

  const noToken = await fetch(`${api.url}/api/state`);
  assert.equal(noToken.status, 403);
  const badOrigin = await fetch(`${api.url}/api/state`, { headers: { 'x-nsd-token': api.token, Origin: 'https://example.com' } });
  assert.equal(badOrigin.status, 403);
  assert.equal((await fetch(`${api.url}/%zz`)).status, 400, 'a badly formed address is answered');
  assert.equal((await fetch(api.url)).status, 200, 'and the app is still there afterwards');

  const doctor = await api.get('/api/doctor');
  assert.equal(doctor.engines.active, 'claude', 'Claude is used first when both are here and none was picked');
  assert.equal(doctor.engines.claude.ok, true);
  assert.match(doctor.engines.claude.version, /Fake Claude/);
  assert.equal(doctor.engines.claude.signedIn, true);
  assert.equal(doctor.engines.codex.ok, true);
  assert.equal(doctor.engines.codex.signedIn, true);
});

test('a brand is made and a board is saved', async () => {
  id = (await api.post('/api/brands', { name: 'Test Brand', oneLiner: 'A calm app', platform: 'ios' })).id;
  assert.equal(id, 'test-brand');
  const early = await api.run(id, 'read-board');
  assert.equal(early.status, 'refused');
  assert.match(early.problems[0], /at least three pictures/);

  const board = await seedBoard(api, id, 5, { clips: 2 });
  assert.equal(board.items.length, 5);
  assert.deepEqual(board.items.map((i) => i.n), [1, 2, 3, 4, 5]);
  assert.match(fs.readFileSync(file('board/board.md'), 'utf8'), /Favourites \(these carry the most weight\): 1, 2/);

  const escape = await api.call('PUT', `/api/brands/${id}/file?path=${encodeURIComponent('../x.png')}`, Buffer.from('nope'), { raw: true });
  assert.equal(escape.status, 400);
});

test('reading the board uses Fontpool and seeds the picks', async () => {
  const r = await api.run(id, 'read-board');
  assert.equal(r.status, 'done', r.problems.join('\n'));
  const call = last();
  assert.equal(call.stage, 'read-board');
  assert.equal(argOf(call, '--model'), 'claude-fable-5-2');
  assert.equal(argOf(call, '--effort'), 'xhigh');
  assert.ok(!argOf(call, '--allowedTools').includes('WebFetch'));
  if (hasWorkbench) {
    assert.match(call.prompt, /\*\*Fontpool is on\.\*\*/);
    assert.ok(call.args.includes('--mcp-config'), 'Fontpool should be attached to the run');
    assert.ok(!call.args.includes('--safe-mode'), 'safe mode would switch Fontpool off');
    assert.ok(call.args.includes('--strict-mcp-config'));
    assert.ok(argOf(call, '--allowedTools').includes('mcp__fontpool__install_font'));
    const mcp = JSON.parse(fs.readFileSync(argOf(call, '--mcp-config'), 'utf8'));
    assert.ok(fs.existsSync(mcp.mcpServers.fontpool.args[0]), 'the Fontpool server file should exist');
  }
  assert.ok(r.events.some((e) => e.t === 'tool' && /Taking in the whole board/.test(e.text)));

  const b = await api.brand(id);
  assert.equal(b.reading.headline.length > 10, true);
  assert.equal(b.pull.colours.length, 7);
  assert.ok(b.pull.colours.every((c) => c.keep && c.by === 'claude'));
  assert.equal(b.pull.shape.pick, 'round');
  assert.equal(b.pull.typefaces.length, 3);
  if (hasWorkbench) {
    assert.deepEqual(b.fonts.map((f) => f.family), ['Zodiak', 'Switzer', 'Gambarino']);
    assert.equal(b.pull.typefaces[0].source, 'fontpool');
  }
  assert.equal(b.progress.moodboard, 'done');
});

test('a second reading never overrides what the person decided', async () => {
  const b = await api.brand(id);
  b.pull.colours[0].keep = false;
  b.pull.shape = { ...b.pull.shape, pick: 'sharp', pinned: true };
  await api.doc(id, 'system/pull.json', b.pull);
  const r = await api.run(id, 'read-board');
  assert.equal(r.status, 'done');
  const again = await api.brand(id);
  assert.equal(again.pull.colours.length, 7);
  assert.equal(again.pull.colours[0].keep, false);
  assert.equal(again.pull.shape.pick, 'sharp');
});

test('character: questions, answers, brief', async () => {
  assert.equal((await api.run(id, 'character-questions')).status, 'done');
  const refused = await api.run(id, 'character-write');
  assert.equal(refused.status, 'refused');
  await api.doc(id, 'brief/answers.json', { answers: { essence: { picks: ['Warm stillness'], text: '' }, moments: { picks: ['Home', 'Session', 'Wind-down'], text: '' }, never: { picks: ['Clinical', 'Loud'], text: '' } } });
  const r = await api.run(id, 'character-write');
  assert.equal(r.status, 'done', r.problems.join('\n'));
  const b = await api.brand(id);
  assert.equal(b.brief.essence, 'Warm stillness');
  assert.deepEqual(b.screens.map((s) => s.id), ['home', 'session', 'wind-down']);
});

test('three takes, one chosen and refined', async () => {
  const r = await api.run(id, 'takes');
  assert.equal(r.status, 'done', r.problems.join('\n'));
  let b = await api.brand(id);
  assert.deepEqual(b.directions.map((d) => d.tier), ['classic', 'stretch', 'experiment']);
  const page = await fetch(`${api.url}/b/${id}/directions/a/board.html`);
  assert.match(page.headers.get('content-security-policy'), /sandbox allow-scripts/);
  assert.match(page.headers.get('content-security-policy'), /default-src http:\/\/127\.0\.0\.1:\d+ http:\/\/localhost:\d+ data: blob:;/, 'a page may only load what this app serves');
  assert.doesNotMatch(page.headers.get('content-security-policy'), /(default|script|img)-src[^;]*https:/);
  assert.match(await page.text(), /nsd-frame\.js/);

  assert.equal((await api.run(id, 'take-refine', { take: 'a' })).status, 'refused');
  await api.doc(id, 'directions/chosen.json', { id: 'a' });
  const refine = await api.run(id, 'take-refine', { take: 'a', note: 'Lighter gold.' });
  assert.equal(refine.status, 'done');
  assert.match(last().prompt, /> Lighter gold\./);
  b = await api.brand(id);
  assert.equal(b.chosen.id, 'a');
});

test('tokens are built, checked and written out in both sets of names', async () => {
  const r = await api.run(id, 'tokens');
  assert.equal(r.status, 'done', r.problems.join('\n'));
  assert.match(last().prompt, /directions\/a\/direction\.json/);
  const css = fs.readFileSync(file('tokens/tokens.css'), 'utf8');
  assert.match(css, /--color-accent:/);
  assert.match(css, /--primary:/);
  if (hasWorkbench) assert.match(css, /@import url\("\.\.\/fonts\/fonts\.css"\)/);
  assert.match(fs.readFileSync(file('tokens/tailwind.css'), 'utf8'), /@theme inline/);
  const b = await api.brand(id);
  assert.equal(b.tokenCheck.ok, true);
  assert.equal(b.brand.tokensFrom, 'a');
  assert.ok(b.tokenRows.length > 30);

  const adj = await api.run(id, 'tokens-adjust', { note: 'Cooler gold.' });
  assert.equal(adj.status, 'done');
  assert.equal((await api.brand(id)).tokens.palette['gold-500'], '#E6C27A');

  const bad = await api.call('PUT', `/api/brands/${id}/doc?path=tokens%2Ftokens.json`, { palette: {} });
  assert.equal(bad.status, 422);
});

test('a broken result gets one repair turn', async () => {
  api.setFlags({ break: 'kit-plan', corrupt: 'components/plan.json' });
  const r = await api.run(id, 'kit-plan');
  api.setFlags({});
  assert.equal(r.status, 'done', r.problems.join('\n'));
  assert.ok(r.events.some((e) => e.t === 'status' && /asking for a fix/.test(e.text)));
  const repair = last();
  assert.equal(repair.stage, '');
  assert.equal(argOf(repair, '--resume'), 'fake-session-0001');
  assert.match(repair.prompt, /not valid JSON/);
  const b = await api.brand(id);
  assert.deepEqual(b.parts.map((p) => p.id), ['button', 'slider', 'switch', 'card']);
  assert.deepEqual(b.parts[0].clips, ['c00clipped']);
});

test('Impeccable and Taste are read where they help, after the person and the brand, and can be switched off', async () => {
  const wb = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-notes-'));
  const own = await startServer({ env: { NSD_WORKBENCH: wb } });
  try {
    const lastPrompt = () => own.fakeCalls().at(-1);
    const b = (await own.post('/api/brands', { name: 'Notes', oneLiner: '', platform: 'ios' })).id;
    await seedBoard(own, b, 4);
    await own.run(b, 'read-board');
    assert.doesNotMatch(lastPrompt().prompt, /Design notes to read|DESIGN_NOTES/, 'nothing is named that is not there');
    assert.equal((await own.get('/api/sources')).list.find((s) => s.id === 'taste').installed, false);

    // Stand-ins for the fetched files. A set with one missing does not count.
    const put = (id, names) => { fs.mkdirSync(path.join(wb, 'skills', id), { recursive: true }); for (const n of names) fs.writeFileSync(path.join(wb, 'skills', id, n), 'notes'); };
    put('taste', ['LICENSE', 'SKILL.md', 'craft.md', 'writing.md']);
    assert.equal((await own.get('/api/sources')).list.find((s) => s.id === 'taste').installed, false);
    put('taste', ['copy-tells.md']);
    put('impeccable', ['LICENSE', 'NOTICE.md', ...['craft-floor', 'typeset', 'colorize', 'layout', 'animate', 'polish', 'bolder', 'quieter', 'distill', 'delight', 'clarify'].map((n) => `${n}.md`)]);

    await own.run(b, 'read-board');
    const read = lastPrompt();
    assert.match(read.prompt, /Design notes to read as well: Taste\./);
    assert.match(read.prompt, /read this person's taste/);
    assert.match(read.prompt, /The person's own pictures, clips, words and choices come first/);
    assert.ok(read.args.includes(path.join(wb, 'skills', 'taste')), 'the engine is given the folder');
    assert.ok(!read.args.includes(path.join(wb, 'skills', 'impeccable')), 'and not one this step does not read');

    await own.run(b, 'takes');
    assert.match(lastPrompt().prompt, /Design notes to read as well: Impeccable and Taste\./);
    // Every file a step names is one that is fetched.
    for (const m of lastPrompt().prompt.split('Design notes to read as well')[1].split('They sharpen')[0].matchAll(/`([\w-]+\.md)`/g)) {
      assert.ok(['impeccable', 'taste'].some((id) => fs.existsSync(path.join(wb, 'skills', id, m[1]))), m[1]);
    }

    await own.post('/api/settings', { sources: { taste: false } });
    await own.run(b, 'takes');
    assert.match(lastPrompt().prompt, /Design notes to read as well: Impeccable\./);
    assert.ok(!lastPrompt().args.includes(path.join(wb, 'skills', 'taste')));
  } finally { await own.stop(); fs.rmSync(wb, { recursive: true, force: true }); }
});

const READ = ['impeccable', 'taste', 'motion', 'uselayouts', 'brew', 'tactile', 'transitions', 'subframe'];
const ALL_STAGES = ['read-board', 'character-write', 'takes', 'take-refine', 'tokens', 'tokens-adjust', 'kit-plan', 'component', 'component-refine', 'screen', 'screen-refine', 'lock'];

test('steps only name files that are fetched, and every library says how to credit it', () => {
  const sources = { texts: Object.fromEntries(READ.map((id) => [id, `/x/${id}`])) };
  const named = new Set();
  for (const stage of ALL_STAGES) for (const n of notesFor(stage, sources, true)) {
    named.add(n.id);
    for (const m of n.read.matchAll(/`([\w-]+\.md)`/g)) assert.ok(textFiles(n.id).includes(m[1]), `${stage} names ${m[1]}, which ${n.name} does not have here`);
  }
  assert.deepEqual([...named].sort(), ['impeccable', 'motion', 'subframe', 'taste', 'transitions']);

  assert.deepEqual(piecesFor('component', sources, true).map((l) => l.id), ['uselayouts', 'brew', 'tactile', 'transitions']);
  assert.deepEqual(piecesFor('component', sources, false).map((l) => l.id), ['tactile', 'transitions'], 'the React ones are not offered to a part in plain HTML');
  assert.deepEqual(piecesFor('tokens', sources, true), []);
  assert.ok(!notesFor('component', sources, false).some((n) => n.id === 'motion'), 'nor are the notes on a library it cannot use');

  const method = fs.readFileSync(path.join(APP, 'pack', 'method', 'libraries.md'), 'utf8');
  for (const id of ['uselayouts', 'brew', 'tactile', 'transitions']) {
    const lib = libraryList(id);
    const line = method.split('\n').find((l) => l.startsWith(`/* Adapted from ${lib.name} by ${lib.by} (${lib.url})`));
    assert.ok(line, `libraries.md should give the credit line for ${lib.name}`);
    assert.ok(OUTSIDE.find((o) => o.name === lib.name).find.test(line), 'and the export should recognise it');
    for (const piece of Object.keys(lib.pieces)) for (const f of lib.file.replaceAll('<id>', piece).split(' and ')) assert.ok(textFiles(id).includes(f), `${lib.name}: ${f}`);
  }
});

test('the sources read as text can be fetched on their own', { skip: !process.env.NSD_TEST_NET && 'set NSD_TEST_NET=1 to use the internet' }, async () => {
  const wb = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-notes-'));
  const own = await startServer({ env: { NSD_WORKBENCH: wb } });
  try {
    let s = await own.post('/api/sources/install', { only: READ });
    for (let i = 0; i < 240 && s.job.status === 'running'; i++) { await new Promise((r) => setTimeout(r, 500)); s = await own.get('/api/sources'); }
    assert.equal(s.job.status, 'done', JSON.stringify(s.job.steps));
    for (const id of READ) {
      const x = s.list.find((y) => y.id === id);
      assert.equal(x.installed, true, id);
      assert.ok(x.version, id);
      const got = fs.readdirSync(path.join(wb, 'skills', id));
      assert.deepEqual(got.sort(), textFiles(id).sort(), 'what was asked for and nothing else');
      const licence = got.find((f) => f.startsWith('LICENSE'));
      if (licence) assert.match(fs.readFileSync(path.join(wb, 'skills', id, licence), 'utf8'), /Permission is (hereby )?granted|Apache License/);
    }
  } finally { await own.stop(); fs.rmSync(wb, { recursive: true, force: true }); }
});

test('a part is built on shadcn/ui and Animate UI, then cooked', { skip: !hasWorkbench && 'the workbench is not installed' }, async () => {
  const r = await api.run(id, 'component', { part: 'button' });
  assert.equal(r.status, 'done', r.problems.join('\n'));
  assert.equal(r.started.react, true);
  const call = api.fakeCalls().filter((c) => c.stage === 'component').at(-1);
  assert.match(call.prompt, /built in React, on shadcn\/ui and Animate UI/);
  assert.match(call.prompt, /clips\/c00clipped\.png/);
  assert.match(argOf(call, '--allowedTools'), /Bash\([^)]*bin\/bundle \*\)/);
  assert.match(argOf(call, '--allowedTools'), /Bash\([^)]*bin\/shot \*\)/);
  assert.ok(call.args.filter((a) => a === '--add-dir').length >= 2, 'the workbench should be readable');
  assert.ok(call.args.includes('--safe-mode'), 'no Fontpool in this step, so safe mode stays on');
  assert.ok(r.events.some((e) => e.t === 'file' && e.file === 'components/button/index.html'));

  let b = await api.brand(id);
  const part = b.parts.find((p) => p.id === 'button');
  assert.deepEqual({ built: part.status.built, stack: part.status.stack, render: part.status.render }, { built: true, stack: 'react', render: true });
  assert.ok(b.tokens.component.button, 'the part should have dials');
  assert.match(fs.readFileSync(file('tokens/tokens.css'), 'utf8'), /--button-radius:/);
  const html = await (await fetch(`${api.url}/b/${id}/components/button/index.html`)).text();
  assert.match(html, /demo\.bundle\.js/);

  const cook = await api.run(id, 'component-refine', { part: 'button', cook: { bar: 95, minutes: 30 } });
  assert.equal(cook.status, 'done', cook.problems.join('\n'));
  assert.deepEqual(cook.started.cook, { bar: 95, minutes: 30 });
  const cc = api.fakeCalls().filter((c) => c.stage === 'component-refine').at(-1);
  assert.match(cc.prompt, /pressed "Let it cook"/);
  assert.match(cc.prompt, /Bar: 95 out of 100/);
  assert.match(cc.prompt, /at least 10 minutes/);
  assert.ok(argOf(cc, '--tools').split(',').includes('Agent'));
  assert.match(argOf(cc, '--allowedTools'), /Bash\([^)]*bin\/side \*\)/);
  b = await api.brand(id);
  assert.equal(b.parts.find((p) => p.id === 'button').status.cooked, true);
  assert.match(b.parts.find((p) => p.id === 'button').rounds, /\| 3 \| 93/);
});

test('a screen is composed from the kit', { skip: !hasWorkbench && 'the workbench is not installed' }, async () => {
  const r = await api.run(id, 'screen', { screen: 'home' });
  assert.equal(r.status, 'done', r.problems.join('\n'));
  const b = await api.brand(id);
  const home = b.screens.find((s) => s.id === 'home');
  assert.deepEqual({ built: home.built, stack: home.stack }, { built: true, stack: 'react' });
  assert.match(last().prompt, /390 by 844/);
  const refine = await api.run(id, 'screen-refine', { screen: 'home', note: 'Say it again.' });
  assert.equal(refine.status, 'done', refine.problems.join('\n'));
});

test('with shadcn switched off, new parts are plain HTML and React parts are protected', async () => {
  const next = await api.post('/api/settings', { sources: { shadcn: false } });
  assert.equal(next.sources.shadcn, false);
  assert.equal((await api.get('/api/sources')).stack, 'html');
  const r = await api.run(id, 'component', { part: 'slider' });
  assert.equal(r.status, 'done', r.problems.join('\n'));
  const call = api.fakeCalls().filter((c) => c.stage === 'component').at(-1);
  assert.doesNotMatch(call.prompt, /built in React/);
  assert.doesNotMatch(argOf(call, '--allowedTools'), /bundle/);
  const b = await api.brand(id);
  assert.equal(b.parts.find((p) => p.id === 'slider').status.stack, 'html');
  if (hasWorkbench) {
    const blocked = await api.run(id, 'component-refine', { part: 'button', note: 'Bigger.' });
    assert.equal(blocked.status, 'refused');
    assert.match(blocked.problems[0], /Switch shadcn\/ui back on/);
  }
  await api.post('/api/settings', { sources: { shadcn: true } });
});

test('hand-tuned dials are saved and can be reset', async () => {
  const b = await api.brand(id);
  const t = structuredClone(b.tokens);
  const part = hasWorkbench ? 'button' : 'slider';
  t.component[part].radius = '6px';
  const saved = await api.doc(id, 'tokens/tokens.json', t);
  assert.equal(saved.ok, true);
  assert.match(fs.readFileSync(file('tokens/tokens.css'), 'utf8'), new RegExp(`--${part}-radius: 6px`));
  await api.post(`/api/brands/${id}/tokens-reset`, { part });
  assert.match(fs.readFileSync(file('tokens/tokens.css'), 'utf8'), new RegExp(`--${part}-radius: var\\(--radius-pill\\)`));
});

test('copy-the-prompt mode gives the same prompt and settles afterwards', async () => {
  const { prompt } = await api.post(`/api/brands/${id}/prompt`, { stage: 'lock' });
  assert.match(prompt, /^Work in this folder: /);
  assert.match(prompt, /NSD-STAGE: lock/);
  const before = await api.post(`/api/brands/${id}/settle`, { stage: 'lock' });
  assert.equal(before.ok, false);
});

test('locking writes DESIGN.md and builds the pack', async () => {
  const r = await api.run(id, 'lock');
  assert.equal(r.status, 'done', r.problems.join('\n'));
  const b = await api.brand(id);
  assert.match(b.designMd, /## The character/);
  assert.ok(b.exportReady, 'the pack should be built');
  const pack = file('export');
  const names = fs.readdirSync(pack, { recursive: true }).map(String);
  for (const need of ['manifest.json', 'DESIGN.md', path.join('tokens', 'tokens.css'), path.join('tokens', 'tailwind.css')]) {
    assert.ok(names.some((n) => n.endsWith(need)), `the pack should hold ${need}; it has ${names.slice(0, 40).join(', ')}`);
  }
  if (hasWorkbench) {
    assert.ok(names.some((n) => n.endsWith(path.join('fonts', 'fonts.css'))), 'saved typefaces travel with the pack');
    assert.ok(names.some((n) => n.endsWith('PACKAGES.md')), 'React parts come with their package list');
  }
  assert.equal(b.progress.lock, 'done');
});

test('exports carry an honest credit note, once, and it can be switched off', async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-project-'));
  const at = (...p) => path.join(project, ...p);
  const read = (...p) => fs.readFileSync(at(...p), 'utf8');
  const slug = id;
  await api.post(`/api/brands/${id}/install`, { target: project });

  const note = read('design', slug, 'CREDIT.md');
  assert.match(note, /not a requirement/);
  assert.match(note, /Never add it without asking/);
  const meta = JSON.parse(read('design', slug, 'tokens', 'tokens.json')).meta;
  assert.equal(meta.credit.required, false);
  assert.match(meta.credit.suggested, /NS Design by Nullshift/);
  assert.match(read('design', slug, 'tokens', 'tokens.css').split('\n')[0], /^\/\*.*appreciated, not required.*\*\/$/);
  assert.match(read('design', slug, 'tokens', 'tokens.ts').split('\n')[0], /^\/\/ .*appreciated, not required/);
  for (const f of ['CLAUDE.md', 'AGENTS.md']) assert.match(read(f), new RegExp(`design/${slug}/CREDIT\\.md`));
  assert.match(read('.claude', 'skills', `${slug}-design`, 'SKILL.md'), /only added if they say yes/);
  assert.equal(JSON.parse(fs.readFileSync(file('tokens/tokens.json'), 'utf8')).meta.credit, undefined, 'the brand itself is left alone');

  // An answer that was written down survives the next install.
  fs.writeFileSync(at('design', slug, 'CREDIT.md'), note.replace('not asked yet', 'no thank you'));
  await api.post(`/api/brands/${id}/install`, { target: project });
  assert.match(read('design', slug, 'CREDIT.md'), /no thank you/);

  await api.post('/api/settings', { credit: false });
  try {
    const clean = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-project-'));
    await api.post(`/api/brands/${id}/install`, { target: clean });
    assert.ok(!fs.existsSync(path.join(clean, 'design', slug, 'CREDIT.md')));
    for (const f of ['CLAUDE.md', `design/${slug}/tokens/tokens.css`, `design/${slug}/tokens/tokens.json`]) assert.doesNotMatch(fs.readFileSync(path.join(clean, f), 'utf8'), /credit/i);
  } finally { await api.post('/api/settings', { credit: true }); }
});

test('the pack says whose work is in it, and how to take it into Subframe', async () => {
  const css = file('components/slider/slider.css');
  const was = fs.readFileSync(css, 'utf8');
  const packed = (...p) => path.join(file('export'), `${id}-design`, ...p);
  await api.post(`/api/brands/${id}/export`);
  const before = fs.existsSync(packed('LICENCES.md')) ? fs.readFileSync(packed('LICENCES.md'), 'utf8') : '';
  assert.doesNotMatch(before, /Motion Brew|Transitions\.dev/, 'nothing is listed that was not used');
  assert.equal(/shadcn\/ui/.test(before), hasWorkbench);

  fs.writeFileSync(css, `/* Adapted from Motion Brew by Md Eftakher (https://motion-brew.com). MIT. */\n/* Adapted from Transitions.dev by Jakub Antalik (https://transitions.dev). See its licence. */\n${was}`);
  await api.post(`/api/brands/${id}/export`);
  const note = fs.readFileSync(packed('LICENCES.md'), 'utf8');
  assert.match(note, /## Motion Brew[\s\S]*In: Slider\.[\s\S]*Copyright \(c\) 2026 Md Eftakher/);
  assert.match(note, /Permission is hereby granted/);
  assert.match(note, /asks for a paid plan/);
  assert.doesNotMatch(note, /useLayouts/);
  assert.match(fs.readFileSync(packed('README.md'), 'utf8'), /LICENCES\.md/);

  assert.match(fs.readFileSync(packed('SUBFRAME.md'), 'utf8'), /claude mcp add --transport http subframe https:\/\/mcp\.subframe\.com\/mcp/);
  const theme = fs.readFileSync(packed('tokens', 'subframe.css'), 'utf8');
  assert.match(theme, /@theme \{[\s\S]*--color-accent: (#|rgb)/);
  assert.doesNotMatch(theme, /var\(|\{[a-z]+\./, 'every value is written out');

  await api.post('/api/settings', { sources: { subframe: false } });
  try {
    await api.post(`/api/brands/${id}/export`);
    for (const f of ['SUBFRAME.md', path.join('tokens', 'subframe.css')]) assert.ok(!fs.existsSync(packed(f)), f);
  } finally { await api.post('/api/settings', { sources: { subframe: true } }); fs.writeFileSync(css, was); }
});

test('a plain theme follows the roles into the dark', () => {
  const theme = toPlainTheme({
    meta: { brand: 'T' }, palette: { ink: '#111111', sand: '#f4efe6', lost: '{palette.nowhere}' }, color: { bg: '{palette.sand}', text: '{palette.ink}' },
    font: { text: { family: 'Inter' } }, type: { body: { font: 'text', size: '16px', line: '1.5' } }, radius: { md: '10px' }, modes: { dark: { color: { bg: '{palette.ink}' } } },
  });
  assert.match(theme, /@theme \{[^}]*--color-bg: #f4efe6;[^}]*--radius-md: 10px;/s);
  assert.match(theme, /--text-body: 16px;\n {2}--text-body--line-height: 1\.5;/);
  assert.match(theme, /\.dark \{\n {2}--color-bg: #111111;\n\}/);
  assert.doesNotMatch(theme, /lost/);
});

test('a run can be stopped', async () => {
  const started = await api.call('POST', `/api/brands/${id}/run`, { stage: 'takes' });
  assert.equal(started.status, 200);
  const busy = await api.call('POST', `/api/brands/${id}/run`, { stage: 'tokens' });
  assert.equal(busy.status, 409);
  await api.post(`/api/runs/${started.data.id}/stop`);
  for (let i = 0; i < 50 && (await api.brand(id)).run; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal((await api.brand(id)).run, null);
});

test('a signed-out engine is called out, with the way to fix it', async () => {
  const out = await startServer({ env: { NSD_FAKE_SIGNED_OUT: '1' } });
  try {
    const { engines } = await out.get('/api/doctor');
    assert.equal(engines.claude.ok, true);
    assert.equal(engines.claude.signedIn, false);
    assert.equal(engines.codex.signedIn, false);
    const b = (await out.post('/api/brands', { name: 'Signed out', platform: 'web' })).id;
    await seedBoard(out, b, 3);
    const r = await out.run(b, 'read-board');
    assert.equal(r.status, 'failed');
    assert.match(`${r.note} ${r.problems.join(' ')}`, /Claude Code is not signed in on this (Mac|computer).*Sign in to Claude/);

    await out.post('/api/settings', { engine: 'codex' });
    assert.equal((await out.get('/api/engines')).active, 'codex');
    const c = await out.run(b, 'read-board');
    assert.equal(c.status, 'failed');
    assert.match(`${c.note} ${c.problems.join(' ')}`, /Codex is not signed in on this (Mac|computer).*Sign in to Codex/);
  } finally { await out.stop(); }
});

test('with only Codex on the computer, Codex is used without being asked for', async () => {
  const only = await startServer({ env: { NSD_CLAUDE: '/nowhere/claude' } });
  try {
    const { engines } = await only.get('/api/doctor');
    assert.equal(engines.claude.ok, false);
    assert.equal(engines.active, 'codex');
  } finally { await only.stop(); }
});

test('the same steps run on Codex, inside its sandbox, with NS Design taking the pictures', async () => {
  const cx = await startServer({ settings: { engine: 'codex' } });
  try {
    const b = (await cx.post('/api/brands', { name: 'On Codex', oneLiner: 'A calm app', platform: 'ios' })).id;
    await seedBoard(cx, b, 5, { clips: 2 });
    const calls = () => cx.fakeCalls().filter((c) => c.engine === 'codex');
    const at = (rel) => path.join(cx.dirs.brands, b, rel);

    let r = await cx.run(b, 'read-board');
    assert.equal(r.status, 'done', r.problems.join('\n'));
    assert.deepEqual(r.started.engine, { id: 'codex', name: 'Codex' });
    let call = calls().at(-1);
    assert.equal(call.args[0], 'exec');
    assert.equal(argOf(call, '--sandbox'), 'workspace-write');
    assert.equal(argOf(call, '--effort'), 'high');
    assert.ok(!call.args.includes('--model'), 'Codex picks its own model until one is chosen');
    for (const flag of ['--json', '--skip-git-repo-check', '--ignore-user-config', '--no-subagents']) assert.ok(call.args.includes(flag), flag);
    assert.ok(!call.args.some((x) => /danger|bypass|yolo/.test(x)), 'never outside the sandbox');
    assert.match(argOf(call, '--image'), /board\/contact-sheet\.jpg$/);
    assert.equal(call.args.at(-1), '-');
    assert.match(call.prompt, /You are running inside NS Design/);
    assert.match(call.prompt, /view_image/);
    if (hasWorkbench) assert.ok(call.args.some((x) => x.startsWith('mcp_servers.fontpool={command=') && x.includes('default_tools_approval_mode="approve"')), 'Fontpool should be attached to the run');
    assert.ok(r.events.some((e) => e.t === 'status' && e.text === 'Codex has started'));
    assert.ok(r.events.some((e) => e.t === 'tool' && /Reading your notes on each reference|Taking in the whole board/.test(e.text)), 'files read through the shell are named');
    assert.ok(r.events.some((e) => e.t === 'file' && e.file === 'board/reading.json'));
    let brand = await cx.brand(b);
    assert.equal(brand.brand.notes['read-board'].by, 'codex');

    assert.equal((await cx.run(b, 'takes')).status, 'done');
    await cx.doc(b, 'directions/chosen.json', { id: 'a' });
    r = await cx.run(b, 'tokens');
    assert.equal(r.status, 'done', r.problems.join('\n'));
    assert.ok(r.events.some((e) => e.t === 'file' && e.file === 'tokens/tokens.json'));

    cx.setFlags({ break: 'kit-plan', corrupt: 'components/plan.json' });
    r = await cx.run(b, 'kit-plan');
    cx.setFlags({});
    assert.equal(r.status, 'done', r.problems.join('\n'));
    call = calls().at(-1);
    assert.equal(argOf(call, 'resume'), 'fake-thread-0001', 'the repair carries on the same conversation');
    assert.ok(call.args.indexOf('--sandbox') < call.args.indexOf('resume'), 'the sandbox is set before the conversation is picked up');

    r = await cx.run(b, 'component', { part: 'button' });
    assert.equal(r.status, 'done', r.problems.join('\n'));
    assert.match(argOf(calls().at(-1), '--image'), /clips\/c00clipped\.png$/);
    brand = await cx.brand(b);
    assert.equal(brand.parts.find((p) => p.id === 'button').status.render, true, 'the picture came through the door');
    assert.ok(fs.statSync(at('components/button/render.png')).size > 200);
    assert.ok(!fs.existsSync(at('.nsd-door')), 'the door closes with the run');

    r = await cx.run(b, 'component-refine', { part: 'button', cook: { bar: 92, minutes: 30 } });
    assert.equal(r.status, 'done', r.problems.join('\n'));
    assert.ok(calls().at(-1).args.includes('--subagents'));

    await cx.post('/api/settings', { codexModel: 'gpt-6.2-sol', codexEffort: 'xhigh' });
    assert.equal((await cx.run(b, 'kit-plan')).status, 'done');
    call = calls().at(-1);
    assert.equal(argOf(call, '--model'), 'gpt-6.2-sol');
    assert.equal(argOf(call, '--effort'), 'xhigh');
  } finally { await cx.stop(); }
});

test('the door only takes pictures, and only inside the brand', async () => {
  const { openDoor } = await import('../server/codex.mjs');
  const { spawnSync, spawn } = await import('node:child_process');
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-door-')));
  const close = openDoor(dir);
  try {
    const ask = async (body) => {
      const n = `test${Math.random().toString(36).slice(2, 10)}`;
      fs.writeFileSync(path.join(dir, '.nsd-door', `${n}.ask.json`), JSON.stringify(body));
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 100));
        try { return JSON.parse(fs.readFileSync(path.join(dir, '.nsd-door', `${n}.answer.json`), 'utf8')); } catch { /* not yet */ }
      }
      return null;
    };
    assert.equal((await ask({ tool: 'bundle', args: ['x.tsx'] })).code, 1);
    assert.equal((await ask({ tool: '../server', args: [] })).code, 1);
    assert.match((await ask({ tool: 'shot', args: ['/etc/hosts', 'a.png'] })).stderr, /inside the brand folder/);
    fs.writeFileSync(path.join(dir, 'page.html'), '<p>hi</p>');
    fs.symlinkSync(os.tmpdir(), path.join(dir, 'away'));
    assert.match((await ask({ tool: 'shot', args: ['page.html', 'away/out.png'] })).stderr, /not linked from somewhere else/);
    // A command run inside the sandbox is answered through the door, with its own exit code.
    const child = spawn(process.execPath, [path.join(APP, 'bin', 'shot.mjs'), 'missing.html', 'a.png'], { cwd: dir });
    let err = '';
    child.stderr.on('data', (c) => { err += c; });
    const code = await new Promise((r) => child.on('exit', r));
    assert.equal(code, 1);
    assert.match(err, /cannot find the page/);
  } finally { close(); }
  assert.ok(!fs.existsSync(path.join(dir, '.nsd-door')));
  const after = spawnSync(process.execPath, [path.join(APP, 'bin', 'shot.mjs'), 'missing.html', 'a.png'], { cwd: dir, encoding: 'utf8' });
  assert.match(after.stderr, /cannot find the page/, 'with no door open the camera works directly');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('pictures are only fetched from the web, never from this computer or its network', async () => {
  const { webAddress } = await import('../server/app.mjs');
  for (const good of ['https://fedoraproject.org/a.png', 'http://fc2.example/a.png', 'https://i.pinimg.com/x.jpg', 'https://172.example.com/a.png']) assert.ok(webAddress(good), good);
  for (const bad of ['http://localhost/a.png', 'http://127.0.0.1:4747/a.png', 'http://[::1]/a', 'http://10.0.0.4/a', 'http://192.168.1.1/a', 'http://172.20.1.1/a', 'http://printer/a', 'http://nas.local/a', 'http://169.254.1.1/a', 'file:///etc/hosts', 'nonsense']) assert.throws(() => webAddress(bad), undefined, bad);
});

test('a picture keeps its fingerprint, and one that is put back keeps its number', async () => {
  const b = (await api.post('/api/brands', { name: 'Undo me', platform: 'web' })).id;
  await seedBoard(api, b, 3);
  const { board } = await api.brand(b);
  board.items[1].hash = 'a'.repeat(40);
  board.items[2].hash = '<not a fingerprint>';
  let saved = await api.post(`/api/brands/${b}/board`, board);
  assert.equal(saved.items[1].hash, 'a'.repeat(40));
  assert.equal(saved.items[2].hash, '');

  const [one, two, three] = saved.items;
  saved = await api.post(`/api/brands/${b}/board`, { ...saved, items: [one, three] });
  assert.deepEqual(saved.items.map((i) => i.n), [1, 3]);
  saved = await api.post(`/api/brands/${b}/board`, { ...saved, items: [one, two, three] });
  assert.deepEqual(saved.items.map((i) => i.n), [1, 2, 3], 'Undo should give the picture its old number back');
  assert.equal(saved.items[1].addedAt, two.addedAt);

  // A made-up number never displaces one that is in use, and never runs ahead of the count.
  const extra = (n, id) => ({ ...two, id, n, file: two.file, hash: '' });
  saved = await api.post(`/api/brands/${b}/board`, { ...saved, items: [...saved.items, extra(1, 'zzzzzzzz1'), extra(900, 'zzzzzzzz2')] });
  assert.deepEqual(saved.items.map((i) => i.n), [1, 2, 3, 4, 5]);
  await api.call('DELETE', `/api/brands/${b}`);
});

test('a brand can be put away without being deleted', async () => {
  const b = (await api.post('/api/brands', { name: 'Put me away', platform: 'web' })).id;
  assert.ok((await api.get('/api/state')).brands.some((x) => x.id === b));
  assert.equal((await api.call('DELETE', `/api/brands/${b}`)).status, 200);
  assert.ok(!(await api.get('/api/state')).brands.some((x) => x.id === b));
  assert.ok(fs.readdirSync(path.join(api.dirs.brands, '.trash')).some((n) => n.startsWith(`${b}-`)));
});

test('a second copy finds its own port, and says which', async () => {
  const taken = Number(new URL(api.url).port);
  const second = await startServer({ port: taken });
  try {
    assert.notEqual(second.url, api.url);
    assert.equal((await second.get('/api/state')).version, (await api.get('/api/state')).version);
    const made = (await second.post('/api/brands', { name: 'Second copy', oneLiner: '', platform: 'ios' })).id;
    assert.ok(fs.existsSync(path.join(second.dirs.brands, made)), 'and it is the second copy that answers there');
  } finally { await second.stop(); }
});

test('a test copy leaves the real app\'s runtime file alone', async () => {
  const file = path.join(APP, '.runtime.json');
  const read = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  const was = read();
  const extra = await startServer();
  assert.equal(read(), was);
  await extra.stop();
  assert.equal(read(), was);
});
