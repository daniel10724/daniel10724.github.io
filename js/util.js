export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'value') el.value = value;
      else if (key === 'checked' || key === 'selected' || key === 'disabled' || key === 'hidden') el[key] = !!value;
      else el.setAttribute(key, value === true ? '' : value);
    }
  }
  append(el, children);
  return el;
}

export function append(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return parent;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function ext(path) {
  const clean = String(path || '').split('?')[0].split('#')[0];
  const i = clean.lastIndexOf('.');
  return i === -1 ? '' : clean.slice(i + 1).toLowerCase();
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function cleanUrl(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
  if (/^[\w.-]+@[\w.-]+\.\w+$/.test(v)) return `mailto:${v}`;
  return `https://${v}`;
}

export function safeHref(value) {
  const v = String(value || '').trim();
  return /^(https?:|mailto:|tel:|data\/)/i.test(v) ? v : '#';
}

export function debounce(fn, ms = 150) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g;

function inline(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(h('a', { href: m[0], target: '_blank', rel: 'noopener noreferrer' }, m[0].replace(/^https?:\/\//, '')));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function richText(text) {
  const root = document.createElement('div');
  root.className = 'prose';
  const blocks = String(text || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
      root.append(h('ul', null, lines.map((l) => h('li', null, inline(l.replace(/^\s*[-*]\s+/, ''))))));
    } else if (/^##\s+/.test(lines[0])) {
      root.append(h('h3', null, lines[0].replace(/^##\s+/, '')));
      if (lines.length > 1) root.append(h('p', null, inline(lines.slice(1).join(' '))));
    } else {
      const p = h('p');
      lines.forEach((l, i) => {
        if (i) p.append(document.createElement('br'));
        append(p, inline(l));
      });
      root.append(p);
    }
  }
  return root;
}

export function embedUrl(url) {
  const u = String(url || '').trim();
  let m = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return /^https:\/\//i.test(u) ? u : '';
}

export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg'];
export const VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v'];
export const MODEL_EXT = ['stl', 'glb', 'gltf', 'obj', 'ply'];

export function mediaTypeOf(path) {
  const e = ext(path);
  if (IMAGE_EXT.includes(e)) return 'image';
  if (VIDEO_EXT.includes(e)) return 'video';
  if (MODEL_EXT.includes(e)) return 'model';
  return 'document';
}

export function toast(message, kind = '') {
  const host = document.getElementById('toasts');
  const el = h('div', { class: `toast ${kind}` }, message);
  host.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3200);
}
