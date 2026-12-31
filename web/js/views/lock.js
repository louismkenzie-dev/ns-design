// Step 7. Write the rules down, then put the whole system where every new session will find it.
import { h, icon, api, oops, toast, md, ago, plural, copyText } from '../lib.js';
import { S, go, busy, refreshBrand, ai, here } from '../state.js';
import { head, body, note } from '../ui.js';
import { startRun } from '../run.js';
import { openSettings } from './settings.js';

const local = { brand: null, target: '', result: null };
const CREDIT = 'Designed with NS Design by Nullshift (nullshift.co.uk)';

export default function lock({ id, brand }) {
  if (local.brand !== id) Object.assign(local, { brand: id, target: '', result: null });
  const p = brand.progress; const c = p.counts;
  const checks = [
    [c.references >= 8, 'Inspiration', c.references >= 8 ? plural(c.references, 'reference') : `${plural(c.references, 'reference')}. Eight or more is better.`, 'inspiration'],
    [!!brand.reading, 'Mood board read', brand.reading ? `${ai()} has read the board` : 'Not read yet', 'moodboard'],
    [!!brand.brief, 'Character', brand.brief ? brand.brief.essence : 'Not written yet', 'character'],
    [!!brand.tokens && brand.tokenCheck?.ok, 'Design tokens', brand.tokens ? (brand.tokenCheck?.ok ? `${brand.tokenRows?.length || 0} tokens, all valid` : 'There are problems to fix') : 'Not built yet', 'system'],
    [c.parts > 0 && c.partsBuilt === c.parts, 'Parts', c.parts ? `${c.partsBuilt} of ${c.parts} built` : 'No kit planned yet', 'parts'],
    [c.screens > 0 && c.screensBuilt === c.screens, 'Screens', c.screens ? `${c.screensBuilt} of ${c.screens} composed` : 'No moments yet', 'screens'],
    [!!brand.designMd, 'Rules written down', brand.designMd ? 'DESIGN.md is written' : 'Not locked yet', null],
  ];
  const pack = brand.exportReady;
  const target = h('input.input', { placeholder: '~/code/my-app', value: local.target, spellcheck: 'false', 'aria-label': 'Project folder' });
  target.addEventListener('input', () => { local.target = target.value; });

  const install = async () => {
    if (!local.target.trim()) { target.focus(); return; }
    try {
      local.result = await api.post(`/api/brands/${id}/install`, { target: local.target.trim() });
      await refreshBrand();
      toast('Installed.');
    } catch (err) { oops(err); }
  };
  const choose = async () => {
    try { const r = await api.post('/api/pick-folder'); if (r.path) { local.target = r.path; target.value = r.path; } } catch (err) { oops(err); }
  };
  const starter = pack ? `Read design/${brand.brand.id}/DESIGN.md and follow it for all interface work in this project. Build with the tokens in design/${brand.brand.id}/tokens and reuse the parts in design/${brand.brand.id}/components before making anything new.` : '';

  return {
    nodes: [
      head({ step: 'lock', title: 'Lock and export', text: 'Turn everything you decided into rules, then put them inside a project so every new Claude or Codex session starts from them without being told.' }),
      body(h('div.lock-grid',
        h('div.stack.lg',
          h('div.card.pad.stack',
            h('div.checklist', checks.map(([ok, name, detail, step]) => h(`div${ok ? '.yes' : ''}`, h('span.c', ok ? icon('check') : null), h('b', { style: { fontWeight: '500' } }, name, h('span', { style: { marginLeft: '10px' } }, detail)), step && !ok ? h('button.btn.quiet.sm', { onclick: () => go(id, step) }, 'Go', icon('right')) : h('span')))),
            h('div.row', { style: { marginTop: '8px' } },
              h('button.btn.primary', { disabled: busy() || !brand.tokens, title: brand.tokens ? '' : 'Build the design tokens first', onclick: () => startRun('lock') }, icon('lock'), brand.designMd ? 'Lock it again' : 'Lock the system'),
              h('span.muted', { style: { fontSize: '13px' } }, brand.designMd ? 'Run this again after you change tokens or parts.' : 'You can lock before every part is built, and lock again later.'),
            ),
            note('lock'),
          ),
          brand.designMd ? h('div.card.pad', h('div.row', { style: { marginBottom: '12px' } }, h('span.label.grow', 'DESIGN.md'), h('button.btn.quiet.sm', { onclick: () => api.post('/api/reveal', { brand: id, rel: 'DESIGN.md' }).then((r) => { if (!S.app.mac) toast(r.path); }).catch(oops) }, icon('folder'), 'Show the file')), md(brand.designMd)) : null,
        ),
        h('div.stack',
          h('div.card.pad.stack',
            h('span.label', 'Use it in a project'),
            h('p.muted', { style: { fontSize: '13px' } }, 'This copies the pack into the project and adds a skill and a pointer in CLAUDE.md and AGENTS.md, so sessions there load the rules by themselves. Nothing of yours is overwritten.'),
            h('div.row', h('div.grow', target), S.app.mac ? h('button.btn', { onclick: choose }, 'Choose') : null),
            h('button.btn.primary', { disabled: !brand.tokens, onclick: install }, icon('download'), 'Install into this project'),
            local.result ? h('div.note', h('div.who', 'Done', h('span', local.result.target)), h('ul.did', local.result.did.map((d) => h('li', icon('check'), h('span', d))))) : null,
            pack?.installs?.length ? h('div.stack', { style: { gap: '6px' } }, h('span.label', 'Installed before'), pack.installs.slice(0, 5).map((i) => h('button.btn.quiet.sm', { style: { justifyContent: 'flex-start' }, title: 'Use this folder again', onclick: () => { local.target = i.target; target.value = i.target; } }, i.target, h('span.faint', ago(i.at))))) : null,
          ),
          h('div.card.pad.stack',
            h('span.label', 'The pack'),
            pack ? h('p', { style: { fontSize: '13px' } }, `${plural(pack.files, 'file')}, ${plural(pack.parts, 'part')}, ${plural(pack.screens, 'screen')}. Built ${ago(pack.builtAt)}.`) : h('p.muted', { style: { fontSize: '13px' } }, 'Tokens in CSS, Tailwind, TypeScript and Swift, the parts with their specs, your references and DESIGN.md, in one folder.'),
            h('div.row.wrap',
              h('button.btn.sm', { disabled: !brand.tokens, onclick: async () => { try { await api.post(`/api/brands/${id}/export`); await refreshBrand(); toast('The pack is built.'); } catch (err) { oops(err); } } }, icon('refresh'), pack ? 'Build it again' : 'Build the pack'),
              pack ? h('button.btn.sm', { onclick: () => api.post('/api/reveal', { brand: id, rel: `export/${pack.name}` }).then((r) => { if (!S.app.mac) toast(r.path); }).catch(oops) }, icon('folder'), 'Show it') : null,
            ),
            pack ? h('div.stack', { style: { gap: '6px' } }, h('span.label', 'To start a session by hand'), h('div.codebox', starter), h('button.btn.quiet.sm', { style: { justifySelf: 'start' }, onclick: async () => toast((await copyText(starter)) ? 'Copied.' : 'Select and copy it by hand.') }, icon('copy'), 'Copy')) : null,
          ),
          h('div.card.pad.stack',
            h('span.label', 'The method, in every session'),
            h('p.muted', { style: { fontSize: '13px' } }, `Install the NS Design skill once and any Claude or Codex session on ${here()} can use the method, with nothing to paste in.`),
            h('button.btn.sm', { style: { justifySelf: 'start' }, onclick: () => openSettings('skill') }, icon('gear'), 'Open Settings'),
          ),
          brand.designMd ? h('div.card.pad.stack',
            h('span.label', 'Sharing it?'),
            h('p.muted', { style: { fontSize: '13px' } }, 'What you made is yours, to use and to sell. If you show it to people, a credit to Nullshift would be really appreciated. It helps us keep things like this free, with the source open to everyone.'),
            h('div.codebox', CREDIT),
            h('div.row.wrap',
              h('button.btn.sm', { onclick: async () => toast((await copyText(CREDIT)) ? 'Copied. Thank you.' : 'Select and copy it by hand.') }, icon('copy'), 'Copy the credit'),
              h('button.btn.quiet.sm', { onclick: () => openSettings('credit') }, icon('gear'), 'Change this'),
            ),
            h('p.faint', { style: { fontSize: '12.5px' } }, S.app.settings.credit ? 'The pack carries a short note, CREDIT.md, so your AI asks you about this once before you release. It never adds a credit by itself.' : 'The note that reminds your AI about this is switched off.'),
          ) : null,
        ),
      )),
    ],
  };
}
