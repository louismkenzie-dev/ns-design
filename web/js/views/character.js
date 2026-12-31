// Step 3. A few questions drawn from the board, then the brand's character written down.
import { h, icon, api, oops, debounce, fill } from '../lib.js';
import { go, busy, ai } from '../state.js';
import { head, body, empty, note, next } from '../ui.js';
import { startRun } from '../run.js';

const local = { brand: null, asking: false, answers: {} };

/** Text you can click and change in place. Saves when you click away. */
export function editable(obj, key, { tag = 'span', onsave, placeholder = 'Click to write' } = {}) {
  const el = h(`${tag}.edit`, { contenteditable: 'plaintext-only', spellcheck: 'true', role: 'textbox', 'aria-label': placeholder, data: { placeholder } }, obj[key] || '');
  if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } if (e.key === 'Escape') { el.textContent = obj[key] || ''; el.blur(); } });
  el.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); });
  el.addEventListener('blur', () => { const v = el.textContent.replace(/\s+/g, ' ').trim(); if (el.textContent !== v) el.textContent = v; if (v !== (obj[key] || '')) { obj[key] = v; onsave(); } });
  return el;
}

export default function character({ id, brand, rerender }) {
  if (local.brand !== id) Object.assign(local, { brand: id, asking: false, answers: structuredClone(brand.answers?.answers || {}) });
  const { questions, brief, reading } = brand;
  const saveAnswers = debounce(() => api.doc(id, 'brief/answers.json', { answers: local.answers, at: Date.now() }).then(() => { brand.answers = { answers: local.answers }; }).catch(oops), 400);
  const saveBrief = debounce(() => api.doc(id, 'brief/brief.json', brief).catch(oops), 300);

  const write = async () => {
    try { await saveAnswers.flush(); } catch (err) { oops(err); return; }
    local.asking = false;
    await startRun('character-write');
  };
  const askQuestions = () => startRun('character-questions');

  const nodes = [];
  let acts = null;

  if (!questions) {
    nodes.push(h('div.narrow', empty({
      glyph: 'pencil', title: 'Who is this brand?',
      text: reading ? `${ai()} asks a handful of questions drawn from your own board: what it should feel like in two words, who it is for, what they already love, and what it must never be. Your answers become the brief everything else is held to.` : `Have ${ai()} read your mood board first. The questions are drawn from your own pictures, so they need the reading.`,
      action: reading ? h('button.btn.primary', { disabled: busy(), onclick: askQuestions }, icon('spark'), 'Ask me the questions') : h('button.btn.primary', { onclick: () => go(id, 'moodboard') }, 'Go to the mood board'),
    }), note('character-questions')));
  } else if (!brief || local.asking) {
    // ----- the questions -----
    const answered = () => questions.questions.filter((q) => (local.answers[q.id]?.picks?.length || local.answers[q.id]?.text?.trim())).length;
    const count = h('span.muted');
    const writeBtn = h('button.btn.primary', { disabled: busy(), onclick: write }, icon('spark'), brief ? 'Rewrite the character' : 'Write the character');
    const tally = () => { const n = answered(); count.textContent = `${n} of ${questions.questions.length} answered`; writeBtn.disabled = busy() || n < Math.min(3, questions.questions.length); };
    nodes.push(h('div.narrow.stack.lg',
      questions.intro ? h('p.headline', { style: { fontSize: '22px' } }, questions.intro) : null,
      questions.questions.map((q, qi) => {
        const a = (local.answers[q.id] ||= { picks: [], text: '' });
        const opts = h('div.opts');
        const paint = () => fill(opts, ...q.options.map((o) => {
          const on = a.picks.includes(o.label);
          return h(`button.opt${on ? '.on' : ''}${q.multi ? '.multi' : ''}`, { role: q.multi ? 'checkbox' : 'radio', 'aria-checked': String(on), onclick: () => {
            if (q.multi) a.picks = on ? a.picks.filter((p) => p !== o.label) : [...a.picks, o.label];
            else a.picks = on ? [] : [o.label];
            paint(); tally(); saveAnswers();
          } }, h('span.tick', icon('check')), h('span', h('b', o.label), o.detail ? h('span', o.detail) : null));
        }));
        paint();
        const own = h('input.input', { placeholder: q.multi ? 'Anything else, in your own words' : 'Or say it in your own words', maxlength: '300', 'aria-label': 'Your own answer' });
        own.value = a.text || '';
        own.addEventListener('input', () => { a.text = own.value; tally(); saveAnswers(); });
        return h('section.q', { style: { animationDelay: `${qi * 50}ms` } },
          h('div', h('span.label', `Question ${qi + 1}${q.multi ? ' · choose any' : ''}`)),
          h('h3', q.ask), q.why ? h('p.why', q.why) : null, opts, q.allow_text === false ? null : own);
      }),
      h('div.row', count, h('div.grow'), brief ? h('button.btn.quiet', { onclick: () => { local.asking = false; rerender(); } }, 'Cancel') : null, writeBtn),
      note('character-write'),
    ));
    tally();
    acts = [h('button.btn.quiet', { disabled: busy(), title: 'Throw these questions away and have new ones written', onclick: askQuestions }, icon('refresh'), 'Different questions')];
  } else {
    // ----- the character -----
    const ed = (obj, key, o = {}) => editable(obj, key, { onsave: saveBrief, ...o });
    brief.audience ||= {}; brief.voice ||= {}; brief.feel ||= []; brief.never ||= []; brief.moments ||= [];
    const list = (arr, placeholder) => {
      const box = h('div.stack', { style: { gap: '6px' } });
      const paint = () => fill(box, 
        ...arr.map((_, i) => { const holder = { v: arr[i] }; return h('div.row', h('span.faint', '–'), h('div.grow', editable(holder, 'v', { placeholder, onsave: () => { if (holder.v) arr[i] = holder.v; else arr.splice(i, 1); saveBrief(); paint(); } }))); }),
        h('button.btn.quiet.sm', { style: { justifySelf: 'start' }, onclick: () => { arr.push(placeholder); saveBrief(); paint(); } }, icon('plus'), 'Add'),
      );
      paint();
      return box;
    };
    const moments = h('div.moments');
    const paintMoments = () => fill(moments, 
      ...brief.moments.map((m, i) => h('div.moment',
        h('span.n', String(i + 1)),
        h('div.stack', { style: { gap: '4px' } },
          h('div.row', h('b.grow', { style: { fontWeight: '550' } }, ed(m, 'name', { placeholder: 'Name of the moment' })),
            brief.moments.length > 2 ? h('button.btn.quiet.sm.icon', { 'aria-label': `Remove ${m.name}`, onclick: () => { brief.moments.splice(i, 1); saveBrief(); paintMoments(); } }, icon('x')) : null),
          h('div.muted', ed(m, 'job', { placeholder: 'What this screen is for' })),
          h('div.row', h('span.tag', 'One action'), h('div.grow', ed(m, 'action', { placeholder: 'The one thing you do here' }))),
        ),
      )),
      brief.moments.length < 8 ? h('button.btn.quiet.sm', { style: { justifySelf: 'start' }, onclick: () => {
        let n = brief.moments.length + 1; while (brief.moments.some((m) => m.id === `moment-${n}`)) n++;
        brief.moments.push({ id: `moment-${n}`, name: 'New moment', job: '', action: '' }); saveBrief(); paintMoments();
      } }, icon('plus'), 'Add a moment') : null,
    );
    paintMoments();
    nodes.push(h('div.narrow', { style: { maxWidth: '980px' } },
      h('div.label', { style: { marginBottom: '14px' } }, 'The brand in two words'),
      h('div.essence', ed(brief, 'essence', { placeholder: 'Two words' })),
      h('p', { style: { marginTop: '20px', fontSize: '17px', lineHeight: '1.5', maxWidth: '62ch', color: 'var(--text)' } }, ed(brief, 'character', { placeholder: 'The brand as a person' })),
      h('div.brief-grid', { style: { marginTop: '32px' } },
        h('div', h('h4', 'How it should feel'), h('div.stack', brief.feel.map((f) => h('div', h('b', { style: { fontWeight: '550', fontSize: '15px' } }, ed(f, 'word', { placeholder: 'A word' })), h('div.muted', { style: { fontSize: '13px' } }, ed(f, 'means', { placeholder: 'What that means on screen' })))))),
        h('div', h('h4', 'Never'), list(brief.never, 'Something it must never be')),
        h('div', h('h4', 'Who it is for'), h('div.stack',
          h('div', ed(brief.audience, 'who', { placeholder: 'Who they are' })),
          h('div', h('span.label', 'What else they love'), h('div', { style: { marginTop: '8px' } }, list(brief.audience.world ||= [], 'A brand or product'))),
          h('div', h('span.label', 'How to speak to them'), h('div', { style: { marginTop: '6px' } }, ed(brief.audience, 'tone', { placeholder: 'The tone' }))),
        )),
        h('div', h('h4', 'Its voice'), h('div.stack',
          h('div.muted', ed(brief.voice, 'summary', { placeholder: 'How it speaks' })),
          h('div.pairs', h('div.pair', h('span.label', 'It says'), h('span.label', 'Not')), (brief.voice.pairs || []).map((p) => h('div.pair', h('span', ed(p, 'say', { placeholder: 'It says' })), h('span.not', ed(p, 'not', { placeholder: 'Not this' }))))),
        )),
        h('div.full', h('h4', 'The key moments. These become your screens.'), moments),
      ),
      h('p.faint', { style: { marginTop: '12px', fontSize: '12.5px' } }, 'Click any line to change it. Changes save by themselves.'),
      h('div', { style: { marginTop: '16px' } }, note('character-write')),
      h('div.row', { style: { marginTop: '24px' } }, h('div.grow'), next('Next: your board as a design system', 'system')),
    ));
    acts = [
      h('button.btn.quiet', { onclick: () => { local.asking = true; rerender(); } }, icon('pencil'), 'Change my answers'),
      h('button.btn', { disabled: busy(), title: 'Write it again from your answers', onclick: () => startRun('character-write') }, icon('refresh'), 'Rewrite'),
    ];
  }

  return {
    nodes: [
      head({ step: 'character', title: 'Character', text: 'Brand design is about how it feels. This fixes the feeling in words before anything is drawn, so every later choice has something to answer to.', acts }),
      body(nodes, { key: acts?.length > 1 ? 'brief' : 'questions' }),
    ],
  };
}
