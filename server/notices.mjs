// Other people's work inside an exported brand: what is there, whose it is, and what its licence asks.
// Parts say where they were adapted from in their first line (see pack/method/libraries.md). This reads those lines,
// so the licence notes are about what is really in the pack and not about everything that was switched on.
import fs from 'node:fs';
import path from 'node:path';

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export const OUTSIDE = [
  { name: 'shadcn/ui', url: 'https://ui.shadcn.com', find: null, mit: 'Copyright (c) 2023 shadcn' }, // every React part starts from it
  { name: 'Animate UI', url: 'https://animate-ui.com', find: /@animate-ui\/react/, terms: 'MIT with Commons Clause. Free to use inside a product. You may not sell the components themselves as a kit.' },
  { name: 'useLayouts', url: 'https://uselayouts.com', find: /uselayouts\.com/i, mit: 'Copyright (c) 2025 Urvish Mali' },
  { name: 'Motion Brew', url: 'https://motion-brew.com', find: /motion-brew\.com/i, mit: 'Copyright (c) 2026 Md Eftakher' },
  { name: 'Tactile UI', url: 'https://tactileui.dev', find: /tactileui\.dev/i, mit: 'Copyright (c) 2026 Ciprian Titire' },
  { name: 'Transitions.dev', url: 'https://transitions.dev', find: /transitions\.dev/i, terms: 'Copyright (c) 2026 Jakub Antalik / Transitions.dev. Free to use in your own products and your clients\' products. **If you sell or give away this kit itself, as a template, theme, starter kit or UI kit, its maker asks for a paid plan**, and the transitions.dev line in the code must stay. Full terms: https://transitions.dev/terms.html' },
];

const SOURCE = /\.(tsx|jsx|ts|js|mjs|css)$/;
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
/** The text of one file, or of the code in one folder. Built files are left out: the bundler strips comments. */
function sourceOf(file) {
  try {
    if (!fs.statSync(file).isDirectory()) return read(file);
    return fs.readdirSync(file).filter((f) => SOURCE.test(f) && !f.includes('.bundle.')).map((f) => read(path.join(file, f))).join('\n');
  } catch { return ''; }
}

/** `made` is a list of { name, react, files } for each part and screen. Returns what was found, each with where. */
export function findOutside(made) {
  const all = made.map((m) => ({ ...m, text: m.files.map(sourceOf).join('\n') }));
  return OUTSIDE.map((o) => ({ ...o, in: all.filter((m) => (o.find ? o.find.test(m.text) : m.react)).map((m) => m.name) })).filter((o) => o.in.length);
}

export function licencesMd(brandName, found) {
  const mit = found.filter((o) => o.mit);
  return `# Other people's work in this pack

${brandName} is yours, to use and to sell. Some of its parts were built on or adapted from work that other people share freely. Their licences ask you to keep this note, and the line at the top of any file that names them, with the code.

${found.map((o) => `## ${o.name}\n\n${o.url}\n\nIn: ${o.in.join(', ')}.\n\n${o.mit ? `MIT licence, below. ${o.mit}.` : o.terms}`).join('\n\n')}
${mit.length ? `\n## The MIT licence\n\n${mit.map((o) => `${o.name}: ${o.mit}`).join('\n\n')}\n\n${MIT}\n` : ''}
The working previews (files ending \`.bundle.js\`) also hold the packages a part imports, such as React, Motion and Lucide. Each keeps its own licence. \`components/PACKAGES.md\` lists them.
`;
}
