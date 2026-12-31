// Reading and changing design tokens in the browser. Mirrors the naming rules in server/tokens.mjs.

const ALIAS_RE = /\{([a-z0-9][a-z0-9.\-]*)\}/gi;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Token path to CSS variable name (without the dashes in front). */
export function varName(parts) {
  const [group, ...rest] = parts;
  if (group === 'motion' && rest[0] === 'duration') return ['dur', ...rest.slice(1)].join('-');
  if (group === 'motion' && rest[0] === 'ease') return ['ease', ...rest.slice(1)].join('-');
  if (group === 'component') return rest.join('-');
  return [group, ...rest].join('-');
}
export const aliasToVar = (raw) => String(raw).replace(ALIAS_RE, (_, p) => `var(--${varName(p.split('.'))})`);
export const aliasOf = (raw) => (String(raw).trim().match(/^\{([a-z0-9][a-z0-9.\-]*)\}$/i) || [])[1] || null;

/** Every token as { path, name, raw, group }, the same list the server makes. */
export function flatten(tokens) {
  const out = [];
  const walk = (node, parts) => {
    for (const [key, val] of Object.entries(node || {})) {
      const p = [...parts, key];
      if (typeof val === 'string' || typeof val === 'number') out.push({ path: p, name: varName(p), raw: String(val), group: p[0] });
      else if (isObj(val) && 'value' in val) out.push({ path: p, name: varName(p), raw: String(val.value), group: p[0], meta: val });
      else if (isObj(val)) walk(val, p);
    }
  };
  for (const group of ['palette', 'color', 'space', 'radius', 'size', 'border', 'shadow', 'motion', 'material', 'component']) if (isObj(tokens[group])) walk(tokens[group], [group]);
  for (const [k, f] of Object.entries(tokens.font || {})) if (isObj(f)) out.push({ path: ['font', k], name: `font-${k}`, raw: `"${f.family}", ${f.fallback || 'sans-serif'}`, group: 'font', meta: f });
  for (const [k, style] of Object.entries(tokens.type || {})) {
    if (!isObj(style)) continue;
    for (const prop of ['font', 'size', 'line', 'weight', 'tracking', 'case']) if (style[prop] !== undefined) out.push({ path: ['type', k, prop], name: `type-${k}-${prop}`, raw: prop === 'font' ? `{font.${style.font}}` : String(style[prop]), group: 'type' });
  }
  return out;
}

/** A function that follows {aliases} to the real value. */
export function resolver(tokens) {
  const index = new Map(flatten(tokens).map((t) => [t.path.join('.').toLowerCase(), t.raw]));
  const resolve = (raw, depth = 0) => (depth > 12 ? String(raw) : String(raw).replace(ALIAS_RE, (whole, p) => { const hit = index.get(p.toLowerCase()); return hit === undefined ? whole : resolve(hit, depth + 1); }));
  return resolve;
}

export function getToken(tokens, path) {
  let node = tokens;
  for (const key of path) { if (!isObj(node)) return undefined; node = node[key]; }
  return isObj(node) && 'value' in node ? node.value : node;
}
export function setToken(tokens, path, value) {
  let node = tokens;
  for (let i = 0; i < path.length - 1; i++) { if (!isObj(node[path[i]])) node[path[i]] = {}; node = node[path[i]]; }
  const key = path.at(-1);
  if (isObj(node[key]) && 'value' in node[key]) node[key].value = value; else node[key] = value;
}

export const isColour = (v) => /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch|oklab|lab|lch|color|color-mix)\(.*\))$/i.test(String(v).trim());
export const isHex6 = (v) => /^#[0-9a-f]{6}$/i.test(String(v).trim());
/** "48px" -> { n: 48, unit: "px" } */
export function measure(v) {
  const m = String(v).trim().match(/^(-?\d*\.?\d+)(px|rem|em|ms|s|%|)$/i);
  return m ? { n: Number(m[1]), unit: m[2].toLowerCase() } : null;
}

/** Turn any CSS colour into #rrggbb, using the browser to do the sums. */
let probe = null;
export function toHex(colour) {
  probe ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  try {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000'; probe.fillStyle = colour;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  } catch { return '#000000'; }
}

const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lumOf = (hex) => { const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.2126 * lin(n[0]) + 0.7152 * lin(n[1]) + 0.0722 * lin(n[2]); };
/** Contrast between two colours, as the "4.5 to 1" kind of number. */
export function contrast(a, b) {
  const la = lumOf(toHex(a)); const lb = lumOf(toHex(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
