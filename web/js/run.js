// Asking the engine (Claude or Codex) to do a step, and the small panel that shows what it is doing.
import { h, add, icon, api, TOKEN, toast, oops, modal, copyText, elapsed, clear } from './lib.js';
import { S, emit, refreshBrand, ai, engineNow } from './state.js';
import { openSettings } from './views/settings.js';

let source = null;
let bar = null;
let ticker = 0;
let open = false;

/**
 * Start a step. In "copy the prompt" mode (or when no engine is found) this opens the prompt instead.
 * Resolves with the finished run, or null when nothing was started.
 */
export async function startRun(stage, params = {}) {
  if (!S.brand) return null;
  if (S.run?.status === 'running') { toast(`${ai()} is still working on the last thing. Wait for it, or press Stop.`); return null; }
  const id = S.brand.brand.id;
  const handoff = S.app.settings.mode === 'handoff' || (S.doctor && !engineNow()?.ok);
  if (handoff) return handoffFlow(id, stage, params);
  let run;
  try { run = await api.post(`/api/brands/${id}/run`, { stage, params }); } catch (err) {
    if (err.status === 424) return handoffFlow(id, stage, params);
    oops(err); return null;
  }
  return attach(run);
}

/** Follow a run that is already going (after a reload, say). */
export function attach(run) {
  source?.close();
  S.run = { ...run, events: [], now: `Starting ${run.engine?.name || ai()}` };
  open = false;
  emit('run', { phase: 'start' });
  paint();
  return new Promise((resolve) => {
    const es = new EventSource(`/api/runs/${run.id}/events?t=${TOKEN}`);
    source = es;
    es.onopen = () => { if (S.run?.id === run.id) S.run.events = []; };
    es.onmessage = async (msg) => {
      if (S.run?.id !== run.id) { es.close(); return; }
      let e; try { e = JSON.parse(msg.data); } catch { return; }
      if (e.t === 'file') { emit('file', e.file); return; }
      if (e.t === 'done') {
        es.close(); source = null;
        Object.assign(S.run, { status: e.status, note: e.note || '', problems: e.problems || [], endedAt: e.at });
        open = false;
        try { await refreshBrand(); } catch (err) { console.warn(err); }
        emit('run', { phase: 'end' });
        paint();
        resolve(S.run);
        return;
      }
      S.run.events.push(e);
      S.run.now = e.text;
      paint(true);
    };
    es.onerror = () => {
      // The browser reconnects by itself. If the app was closed, say so once.
      if (es.readyState === EventSource.CLOSED && S.run?.id === run.id && S.run.status === 'running') {
        Object.assign(S.run, { status: 'failed', note: '', problems: ['The connection to NS Design was lost. Reload the page to see where things stand.'] });
        emit('run', { phase: 'end' }); paint(); resolve(S.run);
      }
    };
  });
}

export async function stopRun() {
  if (!S.run || S.run.status !== 'running') return;
  try { await api.post(`/api/runs/${S.run.id}/stop`); toast('Stopping. What was already written is kept.'); } catch (err) { oops(err); }
}

export function dismissRun() {
  if (S.run?.status === 'running') return;
  S.run = null;
  paint();
  emit('run', { phase: 'clear' });
}

// ---------- the panel ----------

const HEAD = { running: null, done: 'Done', partial: 'Finished, with something to check', failed: 'That did not work', stopped: 'Stopped' };

let closer = 0;
function paint(light = false) {
  const run = S.run;
  clearInterval(ticker);
  clearTimeout(closer);
  if (!run) { bar?.remove(); bar = null; return; }
  if (!bar) { bar = h('div.runbar', { role: 'status', 'aria-live': 'polite' }); document.body.append(bar); }
  const running = run.status === 'running';
  bar.className = `runbar ${run.status}${open ? ' open' : ''}`;

  if (light && bar.dataset.run === run.id && bar.querySelector('.now')) {
    // Only the latest line changed: swap it without rebuilding the panel.
    const now = bar.querySelector('.now');
    now.textContent = run.now || '';
    now.classList.remove('swap'); void now.offsetWidth; now.classList.add('swap');
    const list = bar.querySelector('.feed ol');
    if (list) { const e = run.events.at(-1); list.append(h(`li${e.t === 'say' ? '.say' : ''}`, h('span', e.text))); if (open) list.parentElement.scrollTop = list.parentElement.scrollHeight; }
    tick(); ticker = setInterval(tick, 1000);
    return;
  }
  bar.dataset.run = run.id;
  const time = h('span.elapsed');
  const cook = run.cook ? ` to ${run.cook.bar}` : '';
  add(clear(bar), [
    h('div.top',
      h('div.orb', icon(running ? (run.cook ? 'flame' : 'spark') : run.status === 'done' ? 'check' : run.status === 'stopped' ? 'stop' : 'warn')),
      h('div', { style: { minWidth: '0' } },
        h('b', running ? `${run.label}${cook}` : `${HEAD[run.status]}: ${run.label.charAt(0).toLowerCase()}${run.label.slice(1)}`),
        h('span.now', running ? (run.now || '') : (run.status === 'done' ? `${run.engine?.name || ai()}'s note is on the page.` : '')),
      ),
      h('div.acts',
        running ? time : null,
        running ? h('button.btn.quiet.sm.icon', { title: open ? 'Hide the steps' : 'Show the steps', 'aria-expanded': String(open), onclick: () => { open = !open; paint(); } }, icon('chev')) : null,
        running ? h('button.btn.sm', { onclick: stopRun }, icon('stop'), 'Stop') : h('button.btn.quiet.sm.icon', { 'aria-label': 'Close', onclick: dismissRun }, icon('x')),
      ),
    ),
    running ? h('div.feed', h('ol', run.events.map((e) => h(`li${e.t === 'say' ? '.say' : ''}`, h('span', e.text))))) : null,
    !running && run.status !== 'done' && (run.note || run.problems?.length) ? h('div.result',
      run.note ? h('div', run.note) : null,
      run.problems?.length ? h('ul', run.problems.map((p) => h('li', p))) : null,
      /not signed in/i.test([run.note, ...(run.problems || [])].join(' ')) ? h('div.row', { style: { marginTop: '10px' } }, h('button.btn.primary.sm', { onclick: () => openSettings('engine') }, 'Open Settings to sign in')) : null,
    ) : null,
  ]);
  const chev = bar.querySelector('.acts .btn.icon svg');
  if (chev && running) chev.style.transform = open ? 'rotate(-90deg)' : 'rotate(90deg)';
  function tick() { const t = bar?.querySelector('.elapsed'); if (t && S.run?.status === 'running') t.textContent = elapsed(Date.now() - S.run.startedAt); }
  if (running) { tick(); ticker = setInterval(tick, 1000); }
  // A clean finish says so and gets out of the way. Anything else waits to be read.
  if (run.status === 'done') closer = setTimeout(function later() { if (S.run !== run) return; if (bar?.matches(':hover')) { closer = setTimeout(later, 2500); return; } dismissRun(); }, 5200);
}

// ---------- "copy the prompt" mode ----------

async function handoffFlow(id, stage, params) {
  let prompt;
  try { ({ prompt } = await api.post(`/api/brands/${id}/prompt`, { stage, params })); } catch (err) { oops(err); return null; }
  return new Promise((resolve) => {
    let settled = false;
    const status = h('div');
    const found = engineNow()?.ok;
    modal({
      title: 'Run this step in your own session', wide: true,
      onclose: () => { if (!settled) resolve(null); },
      body: [
        h('p.muted', found
          ? 'You have NS Design set to hand prompts over. Paste this into a Claude Code or Codex session. It tells the session where the brand folder is and what to make.'
          : `${engineNow()?.product || 'Claude Code'} was not found on this computer, so NS Design cannot run the step itself. Paste this into any Claude Code or Codex session instead.`),
        h('div.codebox', { tabindex: '0' }, prompt),
        status,
      ],
      foot: (close) => [
        h('button.btn.quiet', { onclick: () => close() }, 'Cancel'),
        h('button.btn', { onclick: async () => { toast((await copyText(prompt)) ? 'Prompt copied.' : 'Select the text and copy it by hand.'); } }, icon('copy'), 'Copy the prompt'),
        h('button.btn.primary', {
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              const r = await api.post(`/api/brands/${id}/settle`, { stage, params });
              await refreshBrand();
              if (r.ok) { settled = true; toast('Checked. Everything is in place.'); close(); resolve({ status: 'done', stage }); return; }
              clear(status).append(h('div.note.partial', h('div.who', 'NS Design checked the files'), h('ul', r.problems.map((p) => h('li', p)))));
            } catch (err) { oops(err); }
            e.currentTarget.disabled = false;
          },
        }, icon('check'), 'It has finished'),
      ],
    });
  });
}

/** After a reload: if a step is still going on this brand, pick it back up. */
export function resume() {
  const active = S.brand?.run;
  if (active && active.status === 'running' && S.run?.id !== active.id) attach(active);
  else if (!active && S.run && S.run.brandId !== S.brand?.brand.id) { S.run = null; paint(); }
}
