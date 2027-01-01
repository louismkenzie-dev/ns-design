// Settings: which engine does the work, the sources it builds with, and the skill for other sessions.
import { h, icon, api, oops, toast, modal, ago, clear } from '../lib.js';
import { S, emit, saveSettings, loadDoctor, engineNow, ai, here } from '../state.js';

let poll = 0;
let watch = 0;

const toggle = (onNow, label, onchange, { disabled = false } = {}) => {
  const b = h(`button.switch${onNow ? '.on' : ''}`, { role: 'switch', 'aria-checked': String(onNow), 'aria-label': label, disabled });
  b.addEventListener('click', () => { const next = !b.classList.contains('on'); b.classList.toggle('on', next); b.setAttribute('aria-checked', String(next)); onchange(next); });
  return b;
};
const section = (name, title, text, kids) => h('section.set', { id: `set-${name}` }, h('div', h('h3', title), text ? h('p', text) : null), h('div.stack', kids));

export function openSettings(focus) {
  clearInterval(poll);
  const root = h('div.stack', { style: { gap: '0' } });

  const paint = () => {
    const s = S.app.settings;
    const d = S.doctor;
    const src = S.app.sources;
    const job = src.job;
    const running = job?.status === 'running';
    const wanted = src.list.filter((x) => x.on && !x.installed);
    const missing = wanted.map((x) => x.id);
    // Most sources are text from GitHub. When only those are missing, fetch only those.
    const onlySmall = missing.length > 0 && wanted.every((x) => x.small);

    // ----- The engine -----
    const found = d?.engines;
    const e = engineNow();
    const codex = (e?.id || s.engine) === 'codex';
    const kind = codex ? 'codex' : 'claude';
    const keys = codex ? { model: 'codexModel', effort: 'codexEffort', path: 'codexPath' } : { model: 'model', effort: 'effort', path: 'claudePath' };
    const product = codex ? 'Codex' : 'Claude Code';
    const save = async (patch, { recheck = false } = {}) => { await saveSettings(patch).catch(oops); if (recheck) await loadDoctor(true).catch(() => {}); paint(); };
    const models = S.app.models[kind];
    const custom = h('input.input', { placeholder: 'Another model id', value: models.some((m) => m.id === s[keys.model]) ? '' : s[keys.model], spellcheck: 'false', style: { width: '200px', height: '28px', padding: '0 10px', borderRadius: '999px', fontSize: '12.5px' }, 'aria-label': 'Another model id' });
    custom.addEventListener('change', () => { if (custom.value.trim()) save({ [keys.model]: custom.value.trim() }); });
    const pathIn = h('input.input', { placeholder: 'Found by itself. Only fill this in if it is not.', value: s[keys.path] || '', spellcheck: 'false', 'aria-label': `Path to ${product}` });
    pathIn.addEventListener('change', () => save({ [keys.path]: pathIn.value.trim() }, { recheck: true }));

    // Sign-in happens in the person's own Terminal window. NS Design only opens it, then watches for the result.
    const out = !!e?.ok && e.signedIn === false;
    const signIn = async () => {
      try {
        const r = await api.post(`/api/engines/${kind}/sign-in`, {});
        toast(r.opened ? 'A Terminal window has opened. Sign in on the page it shows, then come back here.' : `Run this in a terminal: ${r.command}`, { ms: r.opened ? 7000 : 20000 });
        clearInterval(watch);
        let tries = 0;
        watch = setInterval(async () => {
          if (++tries > 100 || !root.isConnected) { clearInterval(watch); return; }
          try {
            const now = await api.get('/api/engines');
            if (S.doctor) S.doctor.engines = now;
            if (now[kind].signedIn) { clearInterval(watch); toast(`${now[kind].name} is signed in. You are ready to go.`); emit('app'); paint(); }
          } catch { /* try again */ }
        }, 3000);
      } catch (err) { oops(err); }
    };

    const card = (id, name, what) => {
      const x = found?.[id];
      const on = found ? found.active === id : s.engine === id;
      const state = !x ? 'Checking' : !x.ok ? `Not found on ${here()}` : x.signedIn === false ? 'Needs signing in' : x.signedIn ? 'Ready, signed in' : 'Ready';
      return h(`button.engine-card${on ? '.on' : ''}`, { role: 'radio', 'aria-checked': String(on), onclick: () => { if (!on || s.engine !== id) save({ engine: id }, { recheck: true }); } },
        h('div.row', { style: { gap: '8px' } }, h('b', name), h('div.grow'), on ? h('span.tag.mint', 'In use') : null),
        h('p', what),
        h('div.row.state', h(`span.dot${!x ? '' : x.ok && x.signedIn !== false ? '.ok' : '.bad'}`), h('span', state)),
      );
    };

    const engine = section('engine', 'Who does the work', `NS Design runs the Claude Code or Codex that is already on ${here()}, under your own sign-in and your own plan. It holds no key and has no account of its own.`, [
      h('div.engines', { role: 'radiogroup', 'aria-label': 'Engine' },
        card('claude', 'Claude', 'Claude Code, from Anthropic. The method was written and tuned on it.'),
        card('codex', 'Codex', 'Codex, from OpenAI. Follows the same method with the same checks.'),
      ),
      h('div.row', h(`span.dot${e ? (e.ok && !out ? '.ok' : '.bad') : ''}`), h('span.grow', !e ? 'Checking' : e.ok ? `Found: ${e.version}${out ? ', but not signed in' : e.signedIn ? ', signed in' : ''}` : e.problem), h('button.btn.sm.quiet', { onclick: async () => { await loadDoctor(true).catch(oops); paint(); } }, icon('refresh'), 'Check again')),
      out ? h('div.hint.warn', icon('warn'), h('div',
        h('div', `${product} needs signing in once before NS Design can run it. ${S.app.mac ? 'The button opens a Terminal window with a sign-in page. You sign in there as you normally do, and NS Design never sees what you type.' : 'The button gives you the line to run in a terminal.'}`),
        h('div.row', { style: { marginTop: '10px' } }, h('button.btn.primary.sm', { onclick: signIn }, `Sign in to ${e.name}`), h('span.faint', { style: { fontSize: '12.5px' } }, 'Or choose "Give me the prompt to paste" below, which needs no sign-in.')),
      )) : null,
      e && !e.ok ? h('div.hint.warn', icon('warn'), h('div',
        codex ? 'Install Codex, or open the Codex desktop app once, then press Check again. ' : 'Install Claude Code, or open the Claude desktop app once, then press Check again. ',
        h('a', { href: e.getIt, target: '_blank', rel: 'noreferrer noopener' }, `How to get ${product}`), '. Until then every step gives you a prompt to paste into your own session.')) : null,
      h('div.field', h('span', 'Model'), h('div.chips', models.map((m) => h(`button.chip${s[keys.model] === m.id ? '.on' : ''}`, { title: m.hint, onclick: () => save({ [keys.model]: m.id }) }, m.name)), custom)),
      h('div.field', h('span', 'Effort'), h('div.chips', S.app.efforts[kind].map((x) => h(`button.chip${s[keys.effort] === x.id ? '.on' : ''}`, { onclick: () => save({ [keys.effort]: x.id }) }, x.name))), h('p.faint', { style: { fontSize: '12.5px' } }, codex ? 'Higher effort looks harder and takes longer. Some models and plans do not offer the highest levels.' : 'Higher effort looks harder and takes longer. Extra high suits design work.')),
      h('div.field', h('span', 'How steps run'), h('div.chips',
        h(`button.chip${s.mode === 'auto' ? '.on' : ''}`, { onclick: () => save({ mode: 'auto' }) }, `NS Design runs ${ai()} for me`),
        h(`button.chip${s.mode === 'handoff' ? '.on' : ''}`, { onclick: () => save({ mode: 'handoff' }) }, 'Give me the prompt to paste'),
      )),
      h('div.row', toggle(s.isolate, 'Keep my other settings out of NS Design runs', async (v) => { await saveSettings({ isolate: v }).catch(oops); }), h('div.grow', h('div', codex ? 'Keep my own Codex settings out of these runs' : 'Keep my other skills and plugins out of these runs'), h('div.faint', { style: { fontSize: '12.5px' } }, codex ? 'Recommended. Switch it off if your Codex only works through your own config file, such as a custom provider.' : 'Recommended. Other design skills pull against the method and the results get muddier.'))),
      h('label.field', h('span', `Where ${product} is`), pathIn),
      h('div.row', h(`span.dot${d ? (d.camera.kind !== 'none' ? '.ok' : '.bad') : ''}`), h('span.grow', !d ? 'Checking the camera' : d.camera.kind !== 'none' ? `Camera ready. ${d.camera.detail}` : `No camera: ${d.camera.detail}`)),
      h('p.faint', { style: { fontSize: '12.5px', marginTop: '-6px' } }, `The camera is how ${ai()} photographs what it built and compares it with your reference.`),
    ]);

    // ----- Sources -----
    const sourceRow = (x) => h('div.src',
        toggle(x.on, `${x.name} ${x.on ? 'on' : 'off'}`, async (v) => { await saveSettings({ sources: { [x.id]: v } }).catch(oops); paint(); }),
        h('div.grow',
          h('div.row', { style: { gap: '8px' } }, h('b', x.name), h('span.tag', x.job), x.installed ? h('span.tag.mint', x.version ? `v${String(x.version).replace(/^v/, '')}` : 'Ready') : x.on ? h('span.tag.warn', 'Not installed') : null),
          h('p', x.what),
          x.note ? h('p.faint', x.note) : null,
          x.mind ? h('p.muted', x.mind) : null,
          h('p.faint', h('a', { href: x.url, target: '_blank', rel: 'noreferrer noopener' }, x.url.replace('https://', '')), ` · ${x.licence}`),
        ),
      );
    const sources = section('sources', 'Sources', 'What NS Design builds with and learns from. Switch any of them on or off here. They live inside NS Design, not in your other projects.', [
      h('div.row.wrap',
        h(`button.btn${missing.length ? '.primary' : ''}`, { disabled: running, onclick: async () => { try { S.app.sources = await api.post('/api/sources/install', onlySmall ? { only: missing } : {}); paint(); } catch (err) { oops(err); } } }, icon('download'), running ? 'Installing' : !missing.length ? 'Check for updates' : onlySmall ? 'Get the missing ones' : 'Install the sources'),
        h('span.muted', { style: { fontSize: '12.5px' } }, running ? 'This can take a minute or two and needs the internet.' : onlySmall ? 'Text files from GitHub, under 25 MB in all.' : src.installedAt ? `Last installed ${ago(src.installedAt)}.` : 'About 300 MB, downloaded once from npm and GitHub.'),
      ),
      job ? h('div.stack', { style: { gap: '6px' } }, job.steps.map((st) => h('div.row', { style: { alignItems: 'flex-start' } },
        h(`span.dot${st.status === 'done' ? '.ok' : st.status === 'failed' ? '.bad' : ''}`, { style: { marginTop: '6px', animation: st.status === 'running' ? 'breathe 1.4s infinite' : '' } }),
        h('div.grow', h('div', st.label, st.status === 'running' ? '…' : ''), st.note ? h('div.faint', { style: { fontSize: '12.5px' } }, st.note) : null),
      ))) : null,
      src.stack === 'html' && src.list.find((x) => x.id === 'shadcn')?.on ? h('div.hint', icon('info'), h('div', 'Until shadcn/ui is installed, parts are built as plain HTML and CSS. They still follow your tokens and references.')) : null,
      ...[
        ['', 'Builds with and learns from', 'Used in every brand, from reading the board to the finished parts.'],
        ['pieces', 'Finished pieces it can study', 'When one works the way your reference does, NS Design learns how it moves and builds it again as yours.'],
        ['next', 'Where to take it next', ''],
      ].map(([group, title, text]) => h('div.stack', { style: { gap: '8px', marginTop: '6px' } },
        h('div', h('b', title), text ? h('p.faint', { style: { fontSize: '12.5px' } }, text) : null),
        h('div.srcs', src.list.filter((x) => (x.group || '') === group).map(sourceRow)),
      )),
    ]);

    // ----- Skill -----
    const sk = d?.skills;
    const skill = section('skill', 'The method, in every session', `Installs an "ns-design" skill for Claude and Codex on ${here()}, so any session can use the method and open your brands without anything being pasted in.`, [
      sk ? h('div.stack', { style: { gap: '6px' } }, sk.targets.map((t) => h('div.row', h(`span.dot${t.installed ? (t.current ? '.ok' : '.bad') : ''}`), h('span.grow', `${t.label}: ${t.installed ? (t.current ? 'installed' : `installed, but an older version (${t.version})`) : 'not installed'}`)))) : null,
      h('div.row.wrap',
        h('button.btn', { onclick: async () => { try { await api.post('/api/skills', {}); await loadDoctor(true); toast('The skill is installed.'); paint(); } catch (err) { oops(err); } } }, icon('download'), sk?.targets.some((t) => t.installed) ? 'Update the skill' : 'Install the skill'),
        sk?.targets.some((t) => t.installed) ? h('button.btn.quiet', { onclick: async () => { try { await api.post('/api/skills', { remove: true }); await loadDoctor(true); toast('Removed. The files were moved aside, not deleted.'); paint(); } catch (err) { oops(err); } } }, 'Remove it') : null,
      ),
    ]);

    const credit = section('credit', 'Credit', 'What you make is yours, to use and to sell. A credit to Nullshift is appreciated and helps us keep things like this free.', [
      h('div.row', toggle(s.credit, 'Put a credit note in exports', async (v) => { await saveSettings({ credit: v }).catch(oops); emit(); }), h('div.grow', h('div', 'Put a credit note in what I export'), h('div.faint', { style: { fontSize: '12.5px' } }, 'A short note in the pack, so the AI helping you release asks once whether you would like to credit Nullshift. It is a request, never a requirement, and nothing is added without your yes. Build the pack again after changing this.'))),
    ]);

    const about = section('about', 'About', '', [
      h('div.row', h('span.grow.muted', `NS Design ${S.app.version}`), h('button.btn.sm.quiet', { onclick: () => api.post('/api/reveal', {}).then((r) => { if (!S.app.mac) toast(r.path); }).catch(oops) }, icon('folder'), 'Show the app folder')),
      h('p.faint', { style: { fontSize: '12.5px' } }, `Brands are kept in ${S.app.brandsDir}. Each one is an ordinary folder you can open, copy or back up.`),
    ]);

    clear(root).append(engine, sources, skill, credit, about);
    clearInterval(poll);
    if (running) poll = setInterval(async () => { try { S.app.sources = await api.get('/api/sources'); if (S.app.sources.job?.status !== 'running') { clearInterval(poll); await loadDoctor(true).catch(() => {}); } paint(); } catch { /* try again */ } }, 1500);
  };

  paint();
  if (!S.doctor) loadDoctor().then(paint).catch(() => {});
  const m = modal({ title: 'Settings', wide: true, body: root, onclose: () => { clearInterval(poll); clearInterval(watch); } });
  if (focus) setTimeout(() => m.el.querySelector(`#set-${focus}`)?.scrollIntoView({ block: 'start' }), 60);
}
