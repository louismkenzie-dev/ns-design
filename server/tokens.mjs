// Design tokens: one JSON file in, CSS variables and other formats out.
// The shape is documented for people (and agents) in pack/method/tokens.md.

export const GROUPS = ['palette', 'font', 'color', 'type', 'space', 'radius', 'size', 'border', 'shadow', 'motion', 'material', 'component'];
const META_KEYS = new Set(['role', 'from', 'note']);
const TYPE_PROPS = ['font', 'size', 'line', 'weight', 'tracking', 'case'];
const ALIAS_RE = /\{([a-z0-9][a-z0-9.\-]*)\}/gi;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isLeaf = (v) => typeof v === 'string' || typeof v === 'number' || (isObj(v) && 'value' in v);
const leafValue = (v) => String(isObj(v) ? v.value : v);

/** Token path (array of keys) to CSS variable name, without the leading dashes. */
export function varName(parts) {
  const [group, ...rest] = parts;
  if (group === 'motion' && rest[0] === 'duration') return ['dur', ...rest.slice(1)].join('-');
  if (group === 'motion' && rest[0] === 'ease') return ['ease', ...rest.slice(1)].join('-');
  if (group === 'component') return rest.join('-');
  return [group, ...rest].join('-');
}

function fontStack(font) {
  const family = String(font.family || '').replace(/["']/g, '').trim();
  const fallback = String(font.fallback || 'system-ui, sans-serif').trim();
  if (!family) return fallback;
  return `"${family}", ${fallback}`;
}

/**
 * Walk every token. Returns a flat list:
 * { path: ['color','accent'], name: 'color-accent', raw: '{palette.gold-500}', group, meta }
 * `source` lets callers walk a mode's overrides with the same naming.
 */
export function flatten(tokens, source = tokens) {
  const out = [];
  const walk = (node, parts) => {
    for (const [key, val] of Object.entries(node || {})) {
      const p = [...parts, key];
      if (isLeaf(val)) {
        const meta = {};
        if (isObj(val)) for (const k of Object.keys(val)) if (META_KEYS.has(k)) meta[k] = val[k];
        out.push({ path: p, name: varName(p), raw: leafValue(val), group: p[0], meta });
      } else if (isObj(val)) {
        walk(val, p);
      }
    }
  };
  for (const group of GROUPS) {
    const node = source[group];
    if (!isObj(node)) continue;
    if (group === 'font') {
      for (const [key, font] of Object.entries(node)) {
        if (!isObj(font)) continue;
        out.push({ path: ['font', key], name: `font-${key}`, raw: fontStack(font), group, meta: { family: font.family, url: font.url, source: font.source } });
      }
    } else if (group === 'type') {
      for (const [key, style] of Object.entries(node)) {
        if (!isObj(style)) continue;
        for (const prop of TYPE_PROPS) {
          if (style[prop] === undefined) continue;
          const raw = prop === 'font' ? `{font.${style.font}}` : String(style[prop]);
          out.push({ path: ['type', key, prop], name: `type-${key}-${prop}`, raw, group, meta: {} });
        }
      }
    } else {
      walk(node, [group]);
    }
  }
  return out;
}

/** Replace {alias} with var(--name). */
export function aliasToVar(raw) {
  return String(raw).replace(ALIAS_RE, (_, p) => `var(--${varName(p.split('.'))})`);
}

/** Follow aliases to a concrete value (for swatches, contrast checks and native exports). */
export function resolve(tokens, raw, depth = 0) {
  if (depth > 12) return String(raw);
  const index = resolve.cache.get(tokens) || buildIndex(tokens);
  resolve.cache.set(tokens, index);
  return String(raw).replace(ALIAS_RE, (whole, p) => {
    const hit = index.get(p.toLowerCase());
    return hit === undefined ? whole : resolve(tokens, hit, depth + 1);
  });
}
resolve.cache = new WeakMap();

function buildIndex(tokens) {
  const index = new Map();
  for (const t of flatten(tokens)) index.set(t.path.join('.').toLowerCase(), t.raw);
  return index;
}

function cssBlock(selector, entries) {
  const lines = entries.map((t) => `  --${t.name}: ${aliasToVar(t.raw)};`);
  return `${selector} {\n${lines.join('\n')}\n}`;
}

const CASE = { none: 'none', uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize' };

/** tokens.json -> tokens.css */
export function toCss(tokens, { localFonts = false } = {}) {
  const all = flatten(tokens);
  const fontUrls = [...new Set(Object.values(tokens.font || {}).map((f) => isObj(f) && f.url).filter((u) => typeof u === 'string' && /^https:\/\//.test(u)))];
  const header = [
    `/* ${tokens.meta?.brand || 'Brand'} design tokens. Made by NS Design from tokens.json: edit that file, not this one. */`,
    // Fonts saved inside the brand (fonts/fonts.css) load first, so nothing depends on the internet.
    ...(localFonts ? ['@import url("../fonts/fonts.css");'] : []),
    ...fontUrls.map((u) => `@import url("${u.replace(/"/g, '%22')}");`),
  ];

  const sections = [];
  const label = {
    palette: 'Tier 1. Palette: the raw brand values',
    font: 'Tier 2. Roles',
    component: 'Tier 3. Part variables',
  };
  const lines = [':root {'];
  for (const group of GROUPS) {
    const entries = all.filter((t) => t.group === group);
    if (!entries.length) continue;
    if (label[group]) lines.push(`\n  /* ${label[group]} */`);
    lines.push(`  /* ${group} */`);
    for (const t of entries) {
      const value = t.name.startsWith('type-') && t.name.endsWith('-case') ? CASE[t.raw] || 'none' : aliasToVar(t.raw);
      lines.push(`  --${t.name}: ${value};`);
    }
  }
  lines.push('}');
  sections.push(lines.join('\n'));

  const shadcn = Object.entries(shadcnVars(tokens));
  if (shadcn.length) {
    sections.push(`/* The same brand under the names shadcn/ui parts expect. In class names, "primary" is the brand's accent\n   and "accent" is the soft selected surface. */\n:root {\n${shadcn.map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`);
  }

  for (const [mode, overrides] of Object.entries(tokens.modes || {})) {
    if (!isObj(overrides)) continue;
    const entries = flatten(tokens, overrides);
    if (entries.length) sections.push(cssBlock(`[data-theme="${String(mode).replace(/[^a-z0-9\-]/gi, '')}"]`, entries));
  }

  const typeClasses = Object.keys(tokens.type || {}).filter((k) => isObj(tokens.type[k])).map((k) => {
    const s = tokens.type[k];
    const decl = [];
    if (s.font !== undefined) decl.push(`font-family: var(--type-${k}-font);`);
    if (s.size !== undefined) decl.push(`font-size: var(--type-${k}-size);`);
    if (s.line !== undefined) decl.push(`line-height: var(--type-${k}-line);`);
    if (s.weight !== undefined) decl.push(`font-weight: var(--type-${k}-weight);`);
    if (s.tracking !== undefined) decl.push(`letter-spacing: var(--type-${k}-tracking);`);
    if (s.case !== undefined) decl.push(`text-transform: var(--type-${k}-case);`);
    return `.t-${k} { ${decl.join(' ')} }`;
  });
  if (typeClasses.length) sections.push(`/* Type styles */\n${typeClasses.join('\n')}`);

  return `${header.join('\n')}\n\n${sections.join('\n\n')}\n`;
}

// ---------- colour maths (for contrast checks and native exports) ----------

export function parseColor(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map((x) => (x.endsWith('%') ? (parseFloat(x) / 100) * 255 : parseFloat(x)));
    if (p.length >= 3 && p.slice(0, 3).every((x) => Number.isFinite(x))) {
      let a = 1;
      if (p.length >= 4) {
        const rawA = m[1].split(/[\s,\/]+/).filter(Boolean)[3];
        a = rawA.endsWith('%') ? parseFloat(rawA) / 100 : parseFloat(rawA);
      }
      return { r: p[0], g: p[1], b: p[2], a: Number.isFinite(a) ? a : 1 };
    }
  }
  return null;
}

function luminance({ r, g, b }) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrast(a, b) {
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (!ca || !cb || ca.a < 1 || cb.a < 1) return null;
  const la = luminance(ca);
  const lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const looksLikeColor = (v) => /^(#|rgb|hsl|oklch|oklab|lab|lch|color\(|color-mix\(|transparent$|currentcolor$|var\()/i.test(String(v).trim());

// ---------- validation ----------

export function validate(tokens) {
  const errors = [];
  const warnings = [];
  if (!isObj(tokens)) return { ok: false, errors: ['The tokens file is not a JSON object.'], warnings };

  for (const need of ['palette', 'font', 'color', 'type', 'space', 'radius']) {
    if (!isObj(tokens[need]) || !Object.keys(tokens[need]).length) errors.push(`The "${need}" group is missing or empty.`);
  }
  const unknown = Object.keys(tokens).filter((k) => !GROUPS.includes(k) && !['meta', 'modes'].includes(k));
  if (unknown.length) warnings.push(`Unknown top-level groups are ignored: ${unknown.join(', ')}.`);

  const all = flatten(tokens);
  const known = new Set(all.map((t) => t.path.join('.').toLowerCase()));
  for (const t of all) {
    for (const m of t.raw.matchAll(ALIAS_RE)) {
      if (!known.has(m[1].toLowerCase())) errors.push(`${t.path.join('.')} points at {${m[1]}}, which does not exist.`);
    }
    if (/[;{}]/.test(aliasToVar(t.raw).replace(/var\(--[a-z0-9\-]+\)/gi, ''))) errors.push(`${t.path.join('.')} has a value that is not a single CSS value.`);
    if (!/^[a-z0-9\-]+$/.test(t.name)) errors.push(`${t.path.join('.')} has a key with characters other than lowercase letters, numbers and hyphens.`);
  }
  for (const [key, font] of Object.entries(tokens.font || {})) {
    if (!isObj(font) || !font.family) errors.push(`font.${key} needs a "family".`);
    else if (font.url && !/^https:\/\//.test(font.url)) errors.push(`font.${key}.url must be an https stylesheet URL.`);
  }
  for (const [key, style] of Object.entries(tokens.type || {})) {
    if (!isObj(style)) { errors.push(`type.${key} must be an object.`); continue; }
    if (style.font !== undefined && !(tokens.font || {})[style.font]) errors.push(`type.${key}.font is "${style.font}", which is not a key under "font".`);
    if (!style.size) errors.push(`type.${key} needs a "size".`);
  }
  for (const t of all.filter((x) => x.group === 'palette' || x.group === 'color')) {
    const v = resolve(tokens, t.raw);
    if (!looksLikeColor(v)) errors.push(`${t.path.join('.')} is "${t.raw}", which is not a colour.`);
  }
  for (const need of ['bg', 'text', 'accent']) {
    if (isObj(tokens.color) && tokens.color[need] === undefined) errors.push(`color.${need} is required.`);
  }

  // Contrast floor (only checkable when both sides resolve to solid colours).
  const col = (key) => (isObj(tokens.color) && tokens.color[key] !== undefined ? resolve(tokens, leafValue(tokens.color[key])) : null);
  const check = (fg, bg, min, what) => {
    const a = col(fg);
    const b = col(bg);
    if (!a || !b) return;
    const c = contrast(a, b);
    if (c !== null && c < min) warnings.push(`${what}: color.${fg} on color.${bg} is ${c.toFixed(1)} to 1 (the floor is ${min} to 1).`);
  };
  check('text', 'bg', 4.5, 'Main text is hard to read');
  check('text', 'surface', 4.5, 'Main text on panels is hard to read');
  check('text-muted', 'bg', 4.5, 'Secondary text is hard to read');
  check('on-accent', 'accent', 4.5, 'Text on the accent is hard to read');
  check('accent', 'bg', 3, 'The accent is faint on the background');

  return { ok: errors.length === 0, errors: [...new Set(errors)].slice(0, 20), warnings: [...new Set(warnings)] };
}

// ---------- other formats ----------

const camel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

/** Flat JSON with aliases resolved: the simplest thing for any tool to read. */
export function toFlatJson(tokens) {
  const out = {};
  for (const t of flatten(tokens)) out[t.name] = resolve(tokens, t.raw);
  return JSON.stringify(out, null, 2) + '\n';
}

export function toTs(tokens) {
  const lines = [`// ${tokens.meta?.brand || 'Brand'} design tokens. Made by NS Design from tokens.json.`, 'export const tokens = {'];
  for (const t of flatten(tokens)) lines.push(`  ${JSON.stringify(camel(t.name))}: ${JSON.stringify(resolve(tokens, t.raw))},`);
  lines.push('} as const;', '', 'export type TokenName = keyof typeof tokens;', '');
  return lines.join('\n');
}

/**
 * shadcn/ui reads a fixed set of variable names (--background, --primary, --border ...).
 * This maps the brand's roles onto them, so any shadcn/ui part takes on the brand without edits.
 */
export function shadcnVars(tokens) {
  const color = tokens.color || {};
  const pick = (...keys) => { const k = keys.find((x) => color[x] !== undefined); return k ? `var(--color-${k})` : null; };
  const map = {
    background: pick('bg'),
    foreground: pick('text'),
    card: pick('surface', 'bg'),
    'card-foreground': pick('text'),
    popover: pick('surface-raised', 'surface', 'bg'),
    'popover-foreground': pick('text'),
    primary: pick('accent'),
    'primary-foreground': pick('on-accent', 'bg'),
    secondary: pick('surface-raised', 'surface'),
    'secondary-foreground': pick('text'),
    muted: pick('surface', 'surface-raised'),
    'muted-foreground': pick('text-muted', 'text'),
    accent: pick('accent-soft', 'surface-raised', 'surface'),
    'accent-foreground': pick('text'),
    destructive: pick('danger', 'accent'),
    border: pick('line', 'line-strong'),
    input: pick('line-strong', 'line'),
    ring: pick('focus', 'accent'),
    'chart-1': pick('accent'),
    'chart-2': pick('support', 'success', 'text-muted'),
    'chart-3': pick('text-muted', 'text'),
    'chart-4': pick('danger', 'line-strong'),
    'chart-5': pick('text-faint', 'line-strong', 'line'),
    sidebar: pick('surface', 'bg'),
    'sidebar-foreground': pick('text'),
    'sidebar-primary': pick('accent'),
    'sidebar-primary-foreground': pick('on-accent', 'bg'),
    'sidebar-accent': pick('accent-soft', 'surface-raised', 'surface'),
    'sidebar-accent-foreground': pick('text'),
    'sidebar-border': pick('line', 'line-strong'),
    'sidebar-ring': pick('focus', 'accent'),
  };
  const radius = tokens.radius || {};
  const base = ['md', 'lg', 'sm'].find((k) => radius[k] !== undefined) || Object.keys(radius)[0];
  if (base) map.radius = `var(--radius-${base})`;
  return Object.fromEntries(Object.entries(map).filter(([, v]) => v));
}

const TW_RADIUS = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'];
const TW_SHADOW = ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'];

/** Tailwind v4 theme in shadcn/ui's names. Import "tailwindcss" and tokens.css first, then this file. */
export function toTailwind(tokens) {
  const vars = shadcnVars(tokens);
  const lines = [
    `/* ${tokens.meta?.brand || 'Brand'}: Tailwind v4 theme, in shadcn/ui's names. Made by NS Design: edit tokens.json, not this file.`,
    '   Import "tailwindcss" and tokens.css first, then this file. bg-primary is the brand accent; bg-accent is the soft',
    '   selected surface. For any other brand value use the variable itself, like bg-(--color-surface-raised). */',
    '@theme inline {',
    ...Object.keys(vars).filter((k) => k !== 'radius').map((k) => `  --color-${k}: var(--${k});`),
    ...TW_RADIUS.filter((k) => (tokens.radius || {})[k] !== undefined).map((k) => `  --radius-${k}: var(--radius-${k});`),
    ...TW_SHADOW.filter((k) => (tokens.shadow || {})[k] !== undefined).map((k) => `  --shadow-${k}: var(--shadow-${k});`),
    ...(tokens.font?.text ? ['  --font-sans: var(--font-text);'] : []),
    ...Object.keys(tokens.font || {}).filter((k) => k !== 'text' && k !== 'sans').map((k) => `  --font-${k}: var(--font-${k});`),
    ...Object.keys(tokens.motion?.ease || {}).map((k) => `  --ease-${k}: var(--ease-${k});`),
    '}',
    '',
  ];
  return lines.join('\n');
}

/**
 * The brand as a plain Tailwind v4 theme with every value written out, for tools that import a theme and cannot
 * follow our variables, such as Subframe. A dark mode goes in a .dark block, which is where such tools look for it.
 */
export function toPlainTheme(tokens) {
  const rows = (source, known) => {
    const out = [];
    for (const t of flatten(known, source)) {
      const value = resolve(known, t.raw).trim();
      const [group, ...rest] = t.path;
      if (!value || value.includes('{')) continue; // an alias that leads nowhere
      const key = rest.join('-');
      if (group === 'color' || group === 'palette') { if (parseColor(value)) out.push([`color-${key}`, value]); }
      else if (group === 'radius' || group === 'shadow' || group === 'font') out.push([`${group}-${key}`, value]);
      else if (group === 'type') {
        const [style, prop] = rest;
        const to = { size: '', line: '--line-height', weight: '--font-weight', tracking: '--letter-spacing' }[prop];
        if (to !== undefined) out.push([`text-${style}${to}`, value]);
      }
    }
    return [...new Map(out)].map(([k, v]) => `  --${k}: ${v};`);
  };
  const dark = tokens.modes?.dark;
  const lines = [`/* ${tokens.meta?.brand || 'Brand'}: the whole theme with every value written out. Made by NS Design from tokens.json. */`, '@theme {', ...rows(tokens, tokens), '}'];
  if (isObj(dark)) {
    // Roles in the dark mode may point at palette values that only the full set has.
    const merged = { ...tokens, color: { ...tokens.color, ...dark.color }, shadow: { ...tokens.shadow, ...dark.shadow } };
    const over = rows({ color: dark.color, shadow: dark.shadow }, merged);
    if (over.length) lines.push('', '.dark {', ...over, '}');
  }
  return `${lines.join('\n')}\n`;
}

const px = (v) => {
  const m = String(v).trim().match(/^(-?\d*\.?\d+)(px)?$/);
  return m ? Number(m[1]) : null;
};
const ms = (v) => {
  const m = String(v).trim().match(/^(-?\d*\.?\d+)(ms|s)$/);
  return m ? (m[2] === 's' ? Number(m[1]) : Number(m[1]) / 1000) : null;
};

export function toSwift(tokens) {
  const name = String(tokens.meta?.brand || 'Brand').replace(/[^A-Za-z0-9]/g, '') || 'Brand';
  const out = [
    `// ${tokens.meta?.brand || 'Brand'} design tokens. Made by NS Design from tokens.json.`,
    'import SwiftUI',
    '',
    `enum ${name}Tokens {`,
  ];
  const section = (title, rows) => {
    if (!rows.length) return;
    out.push(`    // ${title}`, ...rows.map((r) => `    ${r}`), '');
  };
  const colourRows = [];
  for (const t of flatten(tokens).filter((x) => x.group === 'color' || x.group === 'palette')) {
    const c = parseColor(resolve(tokens, t.raw));
    if (!c) continue;
    const f = (v) => (v / 255).toFixed(3);
    colourRows.push(`static let ${camel(t.name)} = Color(.sRGB, red: ${f(c.r)}, green: ${f(c.g)}, blue: ${f(c.b)}, opacity: ${c.a.toFixed(2)})`);
  }
  section('Colour', colourRows);
  const num = (group, label) => section(label, flatten(tokens).filter((x) => x.group === group).map((t) => {
    const v = px(resolve(tokens, t.raw));
    return v === null ? null : `static let ${camel(t.name)}: CGFloat = ${v}`;
  }).filter(Boolean));
  num('space', 'Spacing');
  num('radius', 'Radius');
  num('size', 'Sizes');
  section('Motion (seconds)', flatten(tokens).filter((x) => x.name.startsWith('dur-')).map((t) => {
    const v = ms(resolve(tokens, t.raw));
    return v === null ? null : `static let ${camel(t.name)}: Double = ${v}`;
  }).filter(Boolean));
  section('Fonts (family names; add the font files to the app)', Object.entries(tokens.font || {}).filter(([, f]) => isObj(f) && f.family).map(([k, f]) => `static let font${k[0].toUpperCase()}${camel(k.slice(1))} = ${JSON.stringify(f.family)}`));
  section('Type sizes', Object.entries(tokens.type || {}).filter(([, s]) => isObj(s) && px(s.size) !== null).map(([k, s]) => `static let type${k[0].toUpperCase()}${camel(k.slice(1))}Size: CGFloat = ${px(s.size)}`));
  if (out[out.length - 1] === '') out.pop();
  out.push('}', '');
  return out.join('\n');
}

/** Everything the UI needs to draw an editor row for each token. */
export function describe(tokens) {
  return flatten(tokens).map((t) => ({
    path: t.path,
    name: t.name,
    raw: t.raw,
    resolved: resolve(tokens, t.raw),
    group: t.group,
    meta: t.meta,
  }));
}

/** Set a token by path, keeping the object-with-value shape where it exists. */
export function setToken(tokens, pathArr, value) {
  let node = tokens;
  for (let i = 0; i < pathArr.length - 1; i++) {
    if (!isObj(node[pathArr[i]])) node[pathArr[i]] = {};
    node = node[pathArr[i]];
  }
  const key = pathArr[pathArr.length - 1];
  if (isObj(node[key]) && 'value' in node[key]) node[key].value = value;
  else node[key] = value;
  return tokens;
}
